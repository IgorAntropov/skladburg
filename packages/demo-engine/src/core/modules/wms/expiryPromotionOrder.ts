import type { Money } from '@skladburg/contracts/common/v1/money';
import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type {
  ExpiryPromotionDestinationQuote,
  GetExpiryPromotionRequest,
  GetExpiryPromotionResponse,
  OrderExpiryPromotionRequest,
  OrderExpiryPromotionResponse,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import {
  create,
  equals,
} from '@bufbuild/protobuf';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { MoneySchema } from '@skladburg/contracts/common/v1/money';
import {
  DealSource,
  DealStatus,
  DraftDealLineSchema,
} from '@skladburg/contracts/deal/v1/deal';
import { DealChange } from '@skladburg/contracts/deal/v1/deal_events';
import { DealNotice } from '@skladburg/contracts/notification/v1/notification';
import {
  ExpiryPromotionAvailability,
  GetExpiryPromotionResponseSchema,
  OrderExpiryPromotionResponseSchema,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { PermissionCallerValue } from '../../access/index';
import type { ExpiryPromotionRecordValue } from '../../state/expiryPromotionRecord';
import type {
  IStateReader,
  IStateTransaction,
} from '../../state/index';
import type { DealAvailabilityValue } from '../deals/dealCatalog';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  compareCalendarDates,
  parseCalendarDate,
} from '../../calendar/index';
import { prepareDealSubmission } from '../deals/dealCatalog';
import { writeUserDealTransition } from '../deals/dealCommand';
import { prepareDealDraft } from '../deals/dealDraft';
import { dealMachine } from '../deals/dealMachine';
import { readVisiblePromotionDestinations } from './expiryPromotionAccess';
import { failPromotionTermsChanged } from './expiryPromotionDecision';
import { publishExpiryPromotionsChanged } from './expiryPromotionEvents';
import { quotePromotionForDestination } from './expiryPromotionPurchaseQuote';
import { createOutboundAvailability } from './outboundAvailability';

interface VisibleExpiryPromotionValue {
  destinations: Warehouse[];
  promotion: ExpiryPromotionRecordValue;
}

const isSameMoney = (current: Money | undefined, prev: Money | undefined): boolean =>
  current !== undefined && prev !== undefined && equals(MoneySchema, current, prev);

const readVisiblePromotion = (
  runtime: IModuleRuntime, reader: IStateReader, caller: PermissionCallerValue, promotionId: string,
): VisibleExpiryPromotionValue => {
  const promotion = reader.get('expiryPromotions', promotionId);
  if (caller.admission.kind !== 'membership' || promotion === undefined) {
    throw runtime.errors.notFound(EntityKind.LISTING);
  }
  const destinations = readVisiblePromotionDestinations(reader, caller.permissions, caller.organizationId, promotion);
  if (destinations.length === 0) {
    throw runtime.errors.notFound(EntityKind.LISTING);
  }
  return { destinations, promotion };
};

const readActivePromotionDeal = (reader: IStateReader, promotion: ExpiryPromotionRecordValue): Deal | undefined => {
  const deal = promotion.dealId === '' ? undefined : reader.get('deals', promotion.dealId);
  return deal?.status === DealStatus.CANCELLED || deal?.status === DealStatus.REJECTED ? undefined : deal;
};

export const getExpiryPromotion = (
  runtime: IModuleRuntime, request: GetExpiryPromotionRequest, headers: Headers,
): GetExpiryPromotionResponse => {
  const { errors, guard, read } = runtime;
  const caller = guard.guardPermissionCall(read, WarehouseExpiryPromotionService.method.getExpiryPromotion, request, headers);
  const { destinations, promotion } = readVisiblePromotion(runtime, read, caller, request.promotionId);
  const supplier = read.get('organizations', promotion.supplierOrganizationId);
  const product = read.get('products', promotion.productId);
  const listing = read.get('listings', promotion.listingId);
  if (supplier === undefined || product === undefined || listing === undefined) {
    throw errors.notFound(EntityKind.LISTING);
  }
  const deal = readActivePromotionDeal(read, promotion);
  const nowMs = runtime.getWorldTimeMs();
  const quotes = deal === undefined
    ? destinations.flatMap((destination) => {
        const quote = quotePromotionForDestination(runtime, read, promotion, destination, nowMs);
        return quote === undefined ? [] : [quote];
      })
    : [];
  const canViewDeal = deal?.customerOrganizationId === caller.organizationId
    && caller.permissions.some(grant => grant.permission === 'deal_view' && grant.isOrganizationWide);
  return create(GetExpiryPromotionResponseSchema, {
    activeDealId: canViewDeal ? deal.id : '',
    availability: deal === undefined
      ? (quotes.length > 0 ? ExpiryPromotionAvailability.READY : ExpiryPromotionAvailability.UNAVAILABLE)
      : ExpiryPromotionAvailability.ORDERED,
    baseUnit: product.baseUnit,
    expiresOn: parseCalendarDate(promotion.expiryDate),
    priceUnit: listing.priceUnit,
    productName: product.name,
    quotes,
    supplierName: supplier.name,
  });
};

const submitPromotionDeal = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  caller: PermissionCallerValue,
  promotion: ExpiryPromotionRecordValue,
  quote: ExpiryPromotionDestinationQuote,
): string => {
  const { errors } = runtime;
  const { delivery } = quote;
  if (delivery?.etaDate === undefined || delivery.unitPrice === undefined || delivery.goodsTotal === undefined
    || delivery.deliveryPrice === undefined) {
    throw errors.internal();
  }
  const transactionRuntime: IModuleRuntime = { ...runtime, getWorldTimeMs: () => transaction.worldTimeMs, read: transaction };
  const availability = createOutboundAvailability(transactionRuntime, transaction);
  const availabilityFor: DealAvailabilityValue = () => listing => availability(listing)
    .filter(entry => entry.warehouseId === promotion.warehouseId);
  const dealId = runtime.random.uuid();
  if (transaction.get('deals', dealId) !== undefined) {
    throw errors.unavailable();
  }
  const draft = prepareDealDraft(transactionRuntime, transaction, caller.organizationId, {
    dealId,
    desiredDate: delivery.etaDate,
    lines: [create(DraftDealLineSchema, { listingId: promotion.listingId, quantity: promotion.quantityBase })],
    shipFromCityId: delivery.shipFromCityId,
    shipToWarehouseId: quote.warehouseId,
    supplierOrganizationId: promotion.supplierOrganizationId,
  }, availabilityFor);
  const [line] = draft.lines;
  if (line === undefined || !isSameMoney(draft.deliveryTotal, delivery.deliveryPrice)) {
    return failPromotionTermsChanged(errors, 'quote_token');
  }
  draft.source = DealSource.PROMOTION;
  draft.shipFromWarehouseId = promotion.warehouseId;
  draft.goodsTotal = delivery.goodsTotal;
  line.price = delivery.unitPrice;
  line.amount = delivery.goodsTotal;
  const next = prepareDealSubmission(transactionRuntime, transaction, caller, draft, delivery.goodsTotal, availabilityFor);
  const { status } = dealMachine.requireTransition(errors, 'submitDeal', draft, draft.version);
  writeUserDealTransition(transactionRuntime, transaction, caller, draft, next, {
    change: DealChange.STATUS, notice: DealNotice.RECEIVED, reason: '', status,
  });
  const orderedPromotion = { ...promotion, dealId, orderToken: quote.quoteToken };
  transaction.put('expiryPromotions', orderedPromotion);
  publishExpiryPromotionsChanged(transaction, runtime.outbox, orderedPromotion);
  return dealId;
};

export const orderExpiryPromotion = (
  runtime: IModuleRuntime, request: OrderExpiryPromotionRequest, headers: Headers,
): Promise<OrderExpiryPromotionResponse> => runtime.command((transaction) => {
  const { errors, guard, idempotency } = runtime;
  const { orderExpiryPromotion: method } = WarehouseExpiryPromotionService.method;
  const caller = guard.guardPermissionCall(transaction, method, request, headers);
  const { destinations, promotion } = readVisiblePromotion(runtime, transaction, caller, request.promotionId);
  for (const permission of ['deal_create', 'deal_view']) {
    if (!caller.permissions.some(grant => grant.permission === permission && grant.isOrganizationWide)) {
      throw errors.permissionDenied(permission);
    }
  }
  const { expectedGoodsTotal, expectedTotal, quoteToken, warehouseId } = request;
  const destination = destinations.find(warehouse => warehouse.id === warehouseId);
  if (destination === undefined) {
    throw errors.notFound(EntityKind.WAREHOUSE);
  }
  return idempotency.run(transaction, {
    handler: () => {
      const active = readActivePromotionDeal(transaction, promotion);
      if (active !== undefined) {
        if (active.customerOrganizationId === caller.organizationId && active.shipToWarehouseId === warehouseId
          && promotion.orderToken === quoteToken && isSameMoney(active.goodsTotal, expectedGoodsTotal)
          && expectedTotal?.currencyCode === 'RUB'
          && expectedTotal.amountMinor === (active.goodsTotal?.amountMinor ?? 0n) + (active.deliveryTotal?.amountMinor ?? 0n)) {
          return create(OrderExpiryPromotionResponseSchema, { dealId: active.id });
        }
        throw errors.validationFailed([{ fieldPath: 'promotion_id', ruleId: 'promotion.already_ordered' }]);
      }
      const quote = quotePromotionForDestination(runtime, transaction, promotion, destination, transaction.worldTimeMs);
      if (quote?.quoteToken !== quoteToken || !isSameMoney(quote.delivery?.goodsTotal, expectedGoodsTotal)
        || !isSameMoney(quote.delivery?.total, expectedTotal)) {
        return failPromotionTermsChanged(errors, 'quote_token');
      }
      const dealId = submitPromotionDeal(runtime, transaction, caller, promotion, quote);
      return create(OrderExpiryPromotionResponseSchema, { dealId });
    },
    idempotencyKey: request.idempotencyKey,
    method,
    request,
    scope: caller.organizationId,
  });
});

export const requirePromotionConfirmation = (
  runtime: IModuleRuntime, transaction: IStateTransaction, deal: Deal,
): string => {
  const [promotion] = transaction.listBy('expiryPromotions', 'dealId', deal.id);
  const destination = transaction.get('warehouses', deal.shipToWarehouseId);
  const quote = promotion === undefined || destination?.tenantId !== deal.customerOrganizationId
    ? undefined
    : quotePromotionForDestination(runtime, transaction, promotion, destination, transaction.worldTimeMs);
  if (promotion === undefined || !promotion.isApproved || deal.shipFromWarehouseId !== promotion.warehouseId
    || quote?.delivery?.method !== DeliveryMethod.SUPPLIER || quote.delivery.etaDate === undefined || deal.desiredDate === undefined
    || compareCalendarDates(quote.delivery.etaDate, deal.desiredDate) > 0 || !isSameMoney(quote.delivery.goodsTotal, deal.goodsTotal)
    || !isSameMoney(quote.delivery.deliveryPrice, deal.deliveryTotal)) {
    return failPromotionTermsChanged(runtime.errors, 'deal_id');
  }
  return promotion.batchId;
};
