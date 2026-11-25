import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import {
  create,
  toJsonString,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  DeliveryMethod,
  DeliveryQuoteSchema,
} from '@skladburg/contracts/catalog/v1/showcase';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  ReplenishmentApprovalMode,
  type ReplenishmentProposal,
  type ReplenishmentProposalOffer,
  ReplenishmentProposalOfferSchema,
  ReplenishmentProposalSchema,
  ReplenishmentProposalState,
  ReplenishmentProposalWarning,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import { WarehouseStockForecastState } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';

import type { CalendarDateValue } from '../../calendar/index';
import type { IModuleRuntime } from '../moduleRuntime';
import type { ReplenishmentArrivalValue } from './replenishmentInbound';
import type {
  ReplenishmentQuoteOptionValue,
  ReplenishmentQuoteResultValue,
} from './replenishmentQuote';

import {
  addCalendarDays,
  getStartOfDayInstant,
  toCalendarDate,
} from '../../calendar/index';
import { readWarehouseStockForecastDemo } from '../../seed/warehouseStockForecastDemo';
import { rub } from '../deals/dealRules';
import { sha256 } from '../documents/sha256';
import {
  isReplenishmentDealActive,
  readLatestReplenishmentReceipt,
  readReplenishmentReceiptDeal,
} from './replenishmentApprovalRecords';
import { readReplenishmentInbound } from './replenishmentInbound';
import {
  readReplenishmentCounterparty,
  readReplenishmentPolicy,
} from './replenishmentPolicyRecords';
import { readReplenishmentQuote } from './replenishmentQuote';
import { readReplenishmentSuppliers } from './replenishmentSuppliers';
import { calculateWarehouseStockForecast } from './warehouseStockForecast';
import { readForecastAvailableQuantity } from './warehouseStockForecastRecords';

interface ReplenishmentProposalCalculationValue {
  activeDealId?: string | undefined;
  approvalMode?: ReplenishmentApprovalMode | undefined;
  latestSequence: number;
  proposal: ReplenishmentProposal;
  shipFromWarehouseId?: string | undefined;
}

const assertSerializableAmounts = (runtime: IModuleRuntime, proposal: ReplenishmentProposal): void => {
  const amounts = [
    proposal.availableQuantityBase,
    proposal.consumedQuantityBase,
    proposal.excessQuantityBase,
    proposal.incomingQuantityBase,
    proposal.neededQuantityBase,
    proposal.orderQuantityBase,
    proposal.positionQuantityBase,
    proposal.reorderPointQuantityBase,
    proposal.targetQuantityBase,
  ];
  if (amounts.some(amount => amount !== undefined && BigInt.asIntN(64, amount) !== amount)) {
    throw runtime.errors.internal();
  }
};

const finishProposal = (
  runtime: IModuleRuntime,
  proposal: ReplenishmentProposal,
  warehouse: Warehouse,
  product: Product,
  nowMs: number,
  today: CalendarDateValue,
  arrivals: readonly ReplenishmentArrivalValue[],
  option: ReplenishmentQuoteOptionValue | undefined,
  priorReceiptId: string | undefined,
): ReplenishmentProposal => {
  assertSerializableAmounts(runtime, proposal);
  const basis = proposal.state === ReplenishmentProposalState.READY && option !== undefined
    ? [warehouse.tenantId, warehouse.id, product.id, warehouse.timeZone, priorReceiptId,
        toJsonString(ReplenishmentProposalSchema, proposal),
        arrivals.map(arrival => [arrival.dealId, arrival.arrivalAtMs, arrival.quantityBase.toString()]),
        [option.shipFrom.id, option.route.legIds, option.route.driveMinutes,
          option.listing.version.toString(), option.listingPrice.version.toString(), option.terms.version.toString()],
      ]
    : undefined;
  const localMidnight = getStartOfDayInstant(addCalendarDays(today, 1), warehouse.timeZone);
  const refreshAt = arrivals.reduce((earliest, arrival) => Math.min(earliest, arrival.arrivalAtMs), localMidnight);
  return {
    ...proposal,
    asOf: timestampFromMs(nowMs),
    calculationToken: basis === undefined ? '' : sha256(new TextEncoder().encode(JSON.stringify(basis))),
    nextRefreshAt: refreshAt < localMidnight ? timestampFromMs(refreshAt) : undefined,
    timeZone: warehouse.timeZone,
  };
};

const projectOffer = (
  runtime: IModuleRuntime,
  warehouse: Warehouse,
  selected: ReplenishmentQuoteOptionValue,
  selection: ReplenishmentQuoteResultValue,
  preferredCarrierId: string | undefined,
  historicalCarrierId: string | undefined,
): ReplenishmentProposalOffer => {
  const { read } = runtime;
  const { listing, priceUnitQuantityBase, quote, shipFrom, supplier } = selected;
  const preferredCarrier = readReplenishmentCounterparty(read, warehouse.tenantId, preferredCarrierId, ProfileKind.CARRIER)
    ?? readReplenishmentCounterparty(read, warehouse.tenantId, historicalCarrierId, ProfileKind.CARRIER);
  return create(ReplenishmentProposalOfferSchema, {
    destinationCityName: read.get('cities', warehouse.cityId)?.name,
    listingId: listing.id,
    minOrderQuantityBase: listing.minOrderQuantity,
    orderStepBase: listing.orderStep,
    preferredCarrierName: preferredCarrier?.name,
    preferredCarrierOrganizationId: preferredCarrier?.id,
    priceUnitQuantityBase,
    quote: quote === undefined
      ? undefined
      : create(DeliveryQuoteSchema, {
          deliveryPrice: rub(quote.deliveryPriceMinor),
          distanceKm: quote.distanceKm,
          etaDate: quote.etaDate,
          goodsTotal: rub(quote.goodsTotalMinor),
          method: DeliveryMethod.SUPPLIER,
          quantity: quote.quantity,
          shipFromCityId: quote.shipFromCityId,
          total: rub(quote.totalMinor),
          unitPrice: rub(quote.unitPriceMinor),
        }),
    rankingReason: selection.rankingReason,
    shipFromCityName: read.get('cities', shipFrom.cityId)?.name,
    supplierName: supplier.name,
    supplierOrganizationId: supplier.id,
    supplierSource: selection.source,
  });
};

export const calculateReplenishmentProposal = (
  runtime: IModuleRuntime,
  warehouse: Warehouse,
  product: Product,
): ReplenishmentProposalCalculationValue => {
  const { errors, read } = runtime;
  const nowMs = runtime.getWorldTimeMs();
  const today = toCalendarDate(nowMs, warehouse.timeZone);
  const key = { organizationId: warehouse.tenantId, productId: product.id, warehouseId: warehouse.id };
  const receipt = readLatestReplenishmentReceipt(read, errors, key);
  const latestSequence = receipt?.sequence ?? 0;
  const policy = readReplenishmentPolicy(read, errors, key);
  const common = {
    baseUnit: product.baseUnit, localDate: today, orderBudget: policy?.settings?.orderBudget, policyVersion: policy?.version,
  };
  const finish = (
    result: Partial<Omit<ReplenishmentProposal, '$typeName' | '$unknown'>>,
    arrivals: readonly ReplenishmentArrivalValue[] = [],
    option?: ReplenishmentQuoteOptionValue,
  ): ReplenishmentProposalCalculationValue => ({
    latestSequence,
    proposal: finishProposal(runtime, create(ReplenishmentProposalSchema, { ...common, ...result }),
      warehouse, product, nowMs, today, arrivals, option, receipt?.id),
    shipFromWarehouseId: result.state === ReplenishmentProposalState.READY ? option?.shipFrom.id : undefined,
  });
  if (receipt !== undefined && isReplenishmentDealActive(readReplenishmentReceiptDeal(read, errors, key, receipt))) {
    return {
      ...finish({ state: ReplenishmentProposalState.ORDER_PENDING }),
      activeDealId: receipt.dealId,
      approvalMode: receipt.autoApprovalPolicyVersion === undefined
        ? ReplenishmentApprovalMode.MANUAL
        : ReplenishmentApprovalMode.AUTOMATIC,
    };
  }
  const settings = policy?.settings;
  if (settings === undefined) {
    return finish({ state: ReplenishmentProposalState.NO_POLICY });
  }
  if (!warehouse.isWmsEnabled) {
    return finish({ state: ReplenishmentProposalState.WMS_UNAVAILABLE });
  }
  const { safetyStockDays, targetStockDays } = settings;
  if (safetyStockDays === undefined || targetStockDays === undefined) {
    throw errors.internal();
  }

  const history = readWarehouseStockForecastDemo(read, errors, product.id, warehouse.tenantId, warehouse.id, warehouse.timeZone)?.history;
  const availableQuantityBase = readForecastAvailableQuantity(read, errors, warehouse, product, today);
  const { consumedQuantityBase, observedDays, state } = calculateWarehouseStockForecast(today, availableQuantityBase, history);
  const forecast = { availableQuantityBase, consumedQuantityBase, observedDays };
  if (state !== WarehouseStockForecastState.READY || consumedQuantityBase === undefined) {
    return finish({ ...forecast, state: state === WarehouseStockForecastState.ZERO_CONSUMPTION
      ? ReplenishmentProposalState.ZERO_CONSUMPTION
      : ReplenishmentProposalState.INSUFFICIENT_HISTORY });
  }
  const { arrivals, hasPendingReceipt } = readReplenishmentInbound(read, errors, warehouse, product, nowMs);
  const suppliers = readReplenishmentSuppliers(read, warehouse, product);
  const selection = readReplenishmentQuote(runtime, {
    demand: { arrivals, availableQuantityBase, consumedQuantityBase, observedDays, safetyStockDays, targetStockDays },
    nowMs,
    orderBudgetMinor: settings.orderBudget?.amountMinor,
    preferredSupplierId: settings.preferredSupplierOrganizationId,
    product,
    suppliers,
    today,
    warehouse,
  });
  const warnings: ReplenishmentProposalWarning[] = hasPendingReceipt ? [ReplenishmentProposalWarning.PENDING_RECEIPT] : [];
  const { option } = selection;
  if (option === undefined) {
    return finish({ ...forecast, state: selection.state, warnings }, arrivals);
  }

  const { demand, leadDays, listing, orderQuantityBase } = option;
  const needed = demand?.neededQuantityBase;
  const excessQuantityBase = needed === undefined || orderQuantityBase === undefined ? undefined : orderQuantityBase - needed;
  const { historicalCarrier } = suppliers;
  const hasHistoricalRoute = historicalCarrier?.supplierId === option.supplier.id
    && historicalCarrier.shipFromCityId === option.shipFrom.cityId;
  const historicalCarrierId = hasHistoricalRoute ? historicalCarrier.carrierId : undefined;
  if (demand?.hasShortageBeforeArrival === true) {
    warnings.push(ReplenishmentProposalWarning.SHORTAGE_BEFORE_ARRIVAL);
  }
  if (needed !== undefined && orderQuantityBase !== undefined && needed > 0n) {
    if (listing.minOrderQuantity > needed) {
      warnings.push(ReplenishmentProposalWarning.MINIMUM_ORDER);
    }
    if (orderQuantityBase > needed && orderQuantityBase > listing.minOrderQuantity) {
      warnings.push(ReplenishmentProposalWarning.ORDER_STEP);
    }
  }
  return finish({
    ...forecast,
    excessQuantityBase,
    incomingQuantityBase: demand?.incomingQuantityBase,
    leadDays,
    neededQuantityBase: needed,
    offer: projectOffer(runtime, warehouse, option, selection, settings.preferredCarrierOrganizationId, historicalCarrierId),
    orderQuantityBase,
    positionQuantityBase: demand?.positionQuantityBase,
    reorderPointQuantityBase: demand?.reorderPointQuantityBase,
    state: option.state,
    targetQuantityBase: demand?.targetQuantityBase,
    warnings,
  }, arrivals, option);
};

export const projectReplenishmentProposal = (runtime: IModuleRuntime, warehouse: Warehouse, product: Product): ReplenishmentProposal =>
  calculateReplenishmentProposal(runtime, warehouse, product).proposal;
