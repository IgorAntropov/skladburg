import type {
  Listing,
  ListingPrice,
  Product,
  SalesTerms,
  WarehouseAvailability,
} from '@skladburg/contracts/catalog/v1/catalog';
import type {
  Organization,
  Warehouse,
} from '@skladburg/contracts/organization/v1/organization';

import { AvailabilityStatus } from '@skladburg/contracts/catalog/v1/catalog';
import {
  ReplenishmentProposalState,
  ReplenishmentSupplierSource,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { CalendarDateValue } from '../../calendar/index';
import type { QuoteValue } from '../catalog/quote/quoteListing';
import type { IModuleRuntime } from '../moduleRuntime';
import type { RouteValue } from '../network/routeGraph';
import type { ReplenishmentSuppliersValue } from './replenishmentSuppliers';

import { compareCalendarDates } from '../../calendar/index';
import { RU_BUSINESS_CALENDAR } from '../../calendar/ruBusinessCalendar';
import { compareIds } from '../../state/table';
import { isShowcaseListingVisible } from '../../visibility/showcaseListing';
import {
  findPriceList,
  readSalesTerms,
} from '../catalog/catalogRecords';
import {
  MAX_CATALOG_QUANTITY,
  SUPPORTED_CURRENCY_CODE,
} from '../catalog/catalogRules';
import { checkOrderQuantity } from '../catalog/quote/orderQuantity';
import { quoteListing } from '../catalog/quote/quoteListing';
import { resolveTier } from '../catalog/quote/tierPricing';
import { MAX_DEAL_INTEGER } from '../deals/dealRules';
import { findInterWarehouseRoutes } from '../network/localDelivery';
import { createOutboundAvailability } from './outboundAvailability';
import { planOutboundStock } from './outboundStockPlan';
import {
  calculateReplenishmentDemand,
  roundReplenishmentQuantity,
} from './replenishmentDemand';

export interface ReplenishmentQuoteOptionValue extends ReplenishmentQuoteListingValue {
  demand?: ProposalDemandValue | undefined;
  leadDays?: number | undefined;
  orderQuantityBase?: bigint | undefined;
  quote?: QuoteValue | undefined;
  route: RouteValue;
  shipFrom: Warehouse;
  state: ReplenishmentProposalState;
}
type ProposalDemandInputValue = Omit<Parameters<typeof calculateReplenishmentDemand>[0], 'leadDays'>;

type ProposalDemandValue = ReturnType<typeof calculateReplenishmentDemand>;

interface ReplenishmentQuoteInputValue {
  demand: ProposalDemandInputValue;
  nowMs: number;
  orderBudgetMinor: bigint | undefined;
  preferredSupplierId: string | undefined;
  product: Product;
  suppliers: ReplenishmentSuppliersValue;
  today: CalendarDateValue;
  warehouse: Warehouse;
}

interface ReplenishmentQuoteListingValue {
  listing: Listing;
  listingPrice: ListingPrice;
  priceUnitQuantityBase: bigint;
  supplier: Organization;
  terms: SalesTerms;
}

interface ReplenishmentQuoteResultValue {
  option?: ReplenishmentQuoteOptionValue | undefined;
  source: ReplenishmentSupplierSource;
  state: ReplenishmentProposalState;
}

const isAvailable = (entry: WarehouseAvailability): boolean =>
  entry.status === AvailabilityStatus.IN_STOCK || entry.status === AvailabilityStatus.LOW;

const quoteAtQuantity = (
  input: ReplenishmentQuoteInputValue,
  listing: ReplenishmentQuoteListingValue,
  routes: ReadonlyMap<string, RouteValue>,
  shipFrom: Warehouse,
  quantity: bigint,
): QuoteValue | undefined => {
  const { listingPrice, priceUnitQuantityBase, terms } = listing;
  const tier = resolveTier(listingPrice.tiers, quantity);
  if (tier?.price?.currencyCode !== SUPPORTED_CURRENCY_CODE || tier.price.amountMinor <= 0n) {
    return undefined;
  }
  const [quote] = quoteListing({
    calendar: RU_BUSINESS_CALENDAR,
    cities: [{ cityId: shipFrom.cityId, mapNodeId: shipFrom.mapNodeId, quantity, status: AvailabilityStatus.IN_STOCK }],
    ownDelivery: terms.ownDelivery,
    preparationWorkingDays: terms.preparationWorkingDays,
    priceUnitBaseQuantity: priceUnitQuantityBase,
    quantity,
    routes,
    tiers: listingPrice.tiers,
    timeZone: input.warehouse.timeZone,
    worldTimeMs: input.nowMs,
  });
  return quote !== undefined && quote.totalMinor <= MAX_DEAL_INTEGER ? quote : undefined;
};

const readOption = (
  runtime: IModuleRuntime,
  input: ReplenishmentQuoteInputValue,
  listing: ReplenishmentQuoteListingValue,
  routes: ReadonlyMap<string, RouteValue>,
  route: RouteValue,
  shipFrom: Warehouse,
  quantityAvailable: bigint,
): ReplenishmentQuoteOptionValue => {
  const { minOrderQuantity, orderStep } = listing.listing;
  const option = { ...listing, route, shipFrom };
  const minimum = quoteAtQuantity(input, listing, routes, shipFrom, minOrderQuantity);
  if (minimum?.etaDate === undefined) {
    return { ...option, state: ReplenishmentProposalState.QUOTE_UNAVAILABLE };
  }
  if (!minimum.isSupplierDelivery) {
    return { ...option, state: quantityAvailable >= minOrderQuantity
      ? ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED
      : ReplenishmentProposalState.INSUFFICIENT_SUPPLY };
  }
  const leadDays = compareCalendarDates(minimum.etaDate, input.today);
  if (leadDays < 0) {
    return { ...option, state: ReplenishmentProposalState.QUOTE_UNAVAILABLE };
  }
  const demand = calculateReplenishmentDemand({ ...input.demand, leadDays });
  const orderQuantityBase = roundReplenishmentQuantity(demand.neededQuantityBase, minOrderQuantity, orderStep);
  const withDemand = { ...option, demand, leadDays, orderQuantityBase };
  if (orderQuantityBase === 0n) {
    return { ...withDemand, state: ReplenishmentProposalState.STOCK_SUFFICIENT };
  }
  if (orderQuantityBase > quantityAvailable || orderQuantityBase > MAX_CATALOG_QUANTITY) {
    return { ...withDemand, state: ReplenishmentProposalState.INSUFFICIENT_SUPPLY };
  }
  const quote = quoteAtQuantity(input, listing, routes, shipFrom, orderQuantityBase);
  if (quote?.etaDate === undefined) {
    return { ...withDemand, state: ReplenishmentProposalState.QUOTE_UNAVAILABLE };
  }
  if (runtime.wmsOutboundWarehouseIds?.has(shipFrom.id) === true && planOutboundStock(
    runtime.read,
    runtime,
    { desiredDate: quote.etaDate, supplierOrganizationId: listing.supplier.id },
    shipFrom.id,
    [{ listingId: listing.listing.id, quantity: orderQuantityBase }],
    input.nowMs,
  ).kind !== 'ready') {
    return { ...withDemand, state: ReplenishmentProposalState.INSUFFICIENT_SUPPLY };
  }
  return {
    ...withDemand,
    quote,
    state: input.orderBudgetMinor !== undefined && quote.totalMinor > input.orderBudgetMinor
      ? ReplenishmentProposalState.BUDGET_EXCEEDED
      : ReplenishmentProposalState.READY,
  };
};

const readVisibleListing = (
  { read }: IModuleRuntime,
  input: ReplenishmentQuoteInputValue,
  viewer: Organization,
  listing: Listing,
): ReplenishmentQuoteListingValue | undefined => {
  const supplier = read.get('organizations', listing.tenantId);
  const sourceProduct = read.get('products', listing.productId);
  const listingPrice = read.get('listingPrices', listing.id);
  const priceList = findPriceList(read, listing.tenantId);
  const priceUnitQuantityBase = listing.priceUnit?.baseQuantity;
  if (supplier === undefined || sourceProduct?.tenantId !== listing.tenantId || sourceProduct.baseUnit !== input.product.baseUnit
    || listingPrice?.tenantId !== listing.tenantId || listingPrice.priceListId !== priceList?.id
    || priceUnitQuantityBase === undefined || priceUnitQuantityBase <= 0n || listing.orderStep <= 0n || listing.minOrderQuantity <= 0n
    || checkOrderQuantity({ ...listing, quantity: listing.minOrderQuantity }).length > 0
    || !isShowcaseListingVisible({ listing, listingPrice, priceList, supplier, today: input.today, viewer })) {
    return undefined;
  }
  const terms = readSalesTerms(read, supplier.id);
  const { ownDelivery } = terms;
  if (ownDelivery !== undefined && [ownDelivery.minimumCharge, ownDelivery.pricePerKm]
    .some(money => money?.currencyCode !== SUPPORTED_CURRENCY_CODE || money.amountMinor < 0n)) {
    return undefined;
  }
  return { listing, listingPrice, priceUnitQuantityBase, supplier, terms };
};

const OPTION_PRIORITY: Readonly<Partial<Record<ReplenishmentProposalState, number>>> = {
  [ReplenishmentProposalState.BUDGET_EXCEEDED]: 1,
  [ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED]: 2,
  [ReplenishmentProposalState.INSUFFICIENT_SUPPLY]: 3,
  [ReplenishmentProposalState.READY]: 1,
  [ReplenishmentProposalState.STOCK_SUFFICIENT]: 0,
};

const optionPriority = (state: ReplenishmentProposalState): number => OPTION_PRIORITY[state] ?? 4;

const compareOptions = (first: ReplenishmentQuoteOptionValue, second: ReplenishmentQuoteOptionValue): number => {
  const priorityDifference = optionPriority(first.state) - optionPriority(second.state);
  if (priorityDifference !== 0) {
    return priorityDifference;
  }
  if (first.quote !== undefined && second.quote !== undefined && first.quote.totalMinor !== second.quote.totalMinor) {
    return first.quote.totalMinor < second.quote.totalMinor ? -1 : 1;
  }
  return first.route.distanceKm - second.route.distanceKm || compareIds(first.listing.id, second.listing.id)
    || compareIds(first.shipFrom.id, second.shipFrom.id);
};

export const readReplenishmentQuote = (runtime: IModuleRuntime, input: ReplenishmentQuoteInputValue): ReplenishmentQuoteResultValue => {
  const { read } = runtime;
  const viewer = read.get('organizations', input.warehouse.tenantId);
  if (viewer === undefined) {
    throw runtime.errors.internal();
  }
  const routes = findInterWarehouseRoutes(read, input.warehouse);
  const liveAvailability = createOutboundAvailability(runtime, read);
  const all = input.suppliers.listings.flatMap((listing) => {
    const visible = readVisibleListing(runtime, input, viewer, listing);
    if (visible === undefined) {
      return [];
    }
    const live = new Map(liveAvailability(listing).filter(isAvailable).map(entry => [entry.warehouseId, entry.quantity]));
    return listing.availability.flatMap(({ warehouseId }) => {
      const warehouse = read.get('warehouses', warehouseId);
      const route = warehouse === undefined ? undefined : routes.get(warehouse.mapNodeId);
      if (warehouse?.tenantId !== visible.supplier.id || route === undefined) {
        return [];
      }
      return [readOption(runtime, input, visible, routes, route, warehouse, live.get(warehouseId) ?? 0n)];
    });
  }).sort(compareOptions);
  const usable = all.filter(option => optionPriority(option.state) <= 1);
  const exchange = all.filter(option => option.state === ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED);
  const ranked = usable.length > 0 ? usable : exchange.length > 0 ? exchange : all;

  for (const [supplierId, source] of [
    [input.preferredSupplierId, ReplenishmentSupplierSource.PREFERRED],
    [input.suppliers.historicalSupplierId, ReplenishmentSupplierSource.LAST_SUCCESSFUL_DEAL],
  ] as const) {
    const option = ranked.find(current => current.supplier.id === supplierId);
    if (option !== undefined) {
      return { option, source, state: option.state };
    }
  }
  const [option] = ranked;
  if (option !== undefined && ranked.every(current => current.supplier.id === option.supplier.id)) {
    return { option, source: ReplenishmentSupplierSource.PRODUCT_LINK, state: option.state };
  }
  const fallbackState = input.suppliers.hasProductLinks
    ? option?.state ?? ReplenishmentProposalState.QUOTE_UNAVAILABLE
    : ReplenishmentProposalState.SUPPLIER_REQUIRED;
  return { source: ReplenishmentSupplierSource.UNSPECIFIED,
    state: usable.length > 0 ? ReplenishmentProposalState.SUPPLIER_REQUIRED : fallbackState };
};
