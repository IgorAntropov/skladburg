import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { ExpiryPromotionDestinationQuote } from '@skladburg/contracts/wms/v1/expiry_promotion';

import { create } from '@bufbuild/protobuf';
import { AvailabilityStatus } from '@skladburg/contracts/catalog/v1/catalog';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { ExpiryPromotionDestinationQuoteSchema } from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { ExpiryPromotionRecordValue } from '../../state/expiryPromotionRecord';
import type { IStateReader } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  addCalendarDays,
  compareCalendarDates,
  formatCalendarDateIso,
  getStartOfDayInstant,
  parseCalendarDate,
  toCalendarDate,
} from '../../calendar/index';
import { RU_BUSINESS_CALENDAR } from '../../calendar/ruBusinessCalendar';
import { isShowcaseListingVisible } from '../../visibility/showcaseListing';
import {
  findPriceList,
  readSalesTerms,
} from '../catalog/catalogRecords';
import { SUPPORTED_CURRENCY_CODE } from '../catalog/catalogRules';
import { checkOrderQuantity } from '../catalog/quote/orderQuantity';
import { quoteListing } from '../catalog/quote/quoteListing';
import {
  computeGoodsTotal,
  resolveTier,
} from '../catalog/quote/tierPricing';
import {
  MAX_DEAL_INTEGER,
  rub,
} from '../deals/dealRules';
import { sha256 } from '../documents/sha256';
import { findInterWarehouseRoutes } from '../network/localDelivery';
import { planOutboundStock } from './outboundStockPlan';

export const quotePromotionForDestination = (
  runtime: IModuleRuntime, reader: IStateReader, promotion: ExpiryPromotionRecordValue, destination: Warehouse, nowMs: number,
): ExpiryPromotionDestinationQuote | undefined => {
  const { listingId, priceUnitQuantityBase, productId, quantityBase, supplierOrganizationId, unitPriceMinor, warehouseId } = promotion;
  const source = reader.get('warehouses', warehouseId);
  const listing = reader.get('listings', listingId);
  const listingPrice = reader.get('listingPrices', listingId);
  const product = reader.get('products', productId);
  const supplier = reader.get('organizations', supplierOrganizationId);
  const customer = reader.get('organizations', destination.tenantId);
  const priceList = findPriceList(reader, supplierOrganizationId);
  const expiresOn = parseCalendarDate(promotion.expiryDate);
  if (source?.tenantId !== supplierOrganizationId || !source.isWmsEnabled || !runtime.wmsOutboundWarehouseIds?.has(source.id)
    || listing?.tenantId !== supplierOrganizationId || listing.productId !== productId || product?.tenantId !== supplierOrganizationId
    || listingPrice?.priceListId !== priceList?.id || priceList === undefined || listingPrice === undefined
    || product.isDiscountForbidden || listing.priceUnit?.baseQuantity !== priceUnitQuantityBase
    || !listing.availability.some(entry => entry.warehouseId === source.id)
    || (product.minPrice !== undefined && (product.minPrice.currencyCode !== SUPPORTED_CURRENCY_CODE
      || product.minPrice.amountMinor > unitPriceMinor))
    || supplier === undefined || customer === undefined
    || compareCalendarDates(toCalendarDate(nowMs, source.timeZone), expiresOn) > 0) {
    return undefined;
  }
  if (!isShowcaseListingVisible({
    listing, listingPrice, priceList, supplier, today: toCalendarDate(nowMs, destination.timeZone), viewer: customer,
  }) || checkOrderQuantity({
    minOrderQuantity: listing.minOrderQuantity, orderStep: listing.orderStep, quantity: quantityBase,
  }).length > 0) {
    return undefined;
  }
  const tierPrice = resolveTier(listingPrice.tiers, quantityBase)?.price;
  if (tierPrice?.currencyCode !== SUPPORTED_CURRENCY_CODE || tierPrice.amountMinor <= unitPriceMinor) {
    return undefined;
  }

  const terms = readSalesTerms(reader, supplierOrganizationId);
  const [quote] = quoteListing({
    calendar: RU_BUSINESS_CALENDAR,
    cities: [{ cityId: source.cityId, mapNodeId: source.mapNodeId, quantity: quantityBase, status: AvailabilityStatus.IN_STOCK }],
    ownDelivery: terms.ownDelivery,
    preparationWorkingDays: terms.preparationWorkingDays,
    priceUnitBaseQuantity: priceUnitQuantityBase,
    quantity: quantityBase,
    routes: findInterWarehouseRoutes(reader, destination),
    tiers: listingPrice.tiers,
    timeZone: destination.timeZone,
    worldTimeMs: nowMs,
  });
  if (quote?.etaDate === undefined || !quote.isSupplierDelivery
    || getStartOfDayInstant(addCalendarDays(quote.etaDate, 1), destination.timeZone)
    > getStartOfDayInstant(addCalendarDays(expiresOn, 1), source.timeZone)) {
    return undefined;
  }
  const plan = planOutboundStock(reader, runtime, { desiredDate: quote.etaDate, supplierOrganizationId },
    source.id, [{ listingId, quantity: quantityBase }], nowMs, promotion.batchId);
  if (plan.kind !== 'ready') {
    return undefined;
  }

  const goodsMinor = computeGoodsTotal(quantityBase, unitPriceMinor, priceUnitQuantityBase);
  const totalMinor = goodsMinor + quote.deliveryPriceMinor;
  if (goodsMinor <= 0n || totalMinor > MAX_DEAL_INTEGER) {
    return undefined;
  }
  const quoteToken = sha256(new TextEncoder().encode(JSON.stringify([
    promotion.id, promotion.proposalToken, promotion.dealId, destination.tenantId, destination.id, quote.distanceKm,
    formatCalendarDateIso(quote.etaDate), String(goodsMinor), String(totalMinor),
  ])));
  return create(ExpiryPromotionDestinationQuoteSchema, {
    cityName: reader.get('cities', destination.cityId)?.name ?? '',
    delivery: {
      deliveryPrice: rub(quote.deliveryPriceMinor), distanceKm: quote.distanceKm, etaDate: quote.etaDate,
      goodsTotal: rub(goodsMinor), method: DeliveryMethod.SUPPLIER, quantity: quantityBase, shipFromCityId: source.cityId,
      total: rub(totalMinor), unitPrice: rub(unitPriceMinor),
    },
    quoteToken,
    warehouseAddress: destination.address,
    warehouseId: destination.id,
    warehouseName: destination.name,
  });
};
