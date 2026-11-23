import type {
  Listing,
  PriceList,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type { WarehouseExpiryPromotionOffer } from '@skladburg/contracts/wms/v1/expiry_promotion';

import { create } from '@bufbuild/protobuf';
import {
  ExpiryPromotionBlockReason,
  WarehouseExpiryPromotionOfferSchema,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { CalendarDateValue } from '../../calendar/index';
import type { IStateReader } from '../../state/index';
import type { ExpiryPromotionBatchValue } from './expiryPromotionStock';

import {
  compareCalendarDates,
  formatCalendarDateIso,
} from '../../calendar/index';
import { SUPPORTED_CURRENCY_CODE } from '../catalog/catalogRules';
import { checkOrderQuantity } from '../catalog/quote/orderQuantity';
import {
  computeGoodsTotal,
  resolveTier,
} from '../catalog/quote/tierPricing';
import { MAX_DEAL_INTEGER } from '../deals/dealRules';
import { sha256 } from '../documents/sha256';

const FULL_PRICE_BASIS_POINTS = 10_000;

interface ExpiryPromotionQuoteValue {
  batch: ExpiryPromotionBatchValue;
  discountBasisPoints: number | undefined;
  listing: Listing | undefined;
  priceList: PriceList | undefined;
  product: Product;
  today: CalendarDateValue;
  warehouseId: string;
}

export const quoteExpiryPromotion = (
  reader: IStateReader,
  input: ExpiryPromotionQuoteValue,
): ExpiryPromotionBlockReason | WarehouseExpiryPromotionOffer => {
  const { batch, discountBasisPoints, listing, priceList, product, today, warehouseId } = input;
  const { quantityBase: quantity, units } = batch;
  if (product.isDiscountForbidden) {
    return ExpiryPromotionBlockReason.DISCOUNT_FORBIDDEN;
  }
  if (discountBasisPoints === undefined || discountBasisPoints <= 0 || discountBasisPoints > FULL_PRICE_BASIS_POINTS) {
    return ExpiryPromotionBlockReason.RULE_UNAVAILABLE;
  }
  const priceUnit = listing?.priceUnit;
  const listingPrice = listing === undefined ? undefined : reader.get('listingPrices', listing.id);
  if (listing === undefined || !listing.isPublished || !listing.availability.some(entry => entry.warehouseId === warehouseId)
    || priceUnit === undefined || priceUnit.baseQuantity <= 0n || priceList?.tenantId !== product.tenantId
    || listingPrice?.tenantId !== product.tenantId || listingPrice.priceListId !== priceList.id
    || (priceList.validUntil !== undefined && compareCalendarDates(priceList.validUntil, today) < 0)) {
    return ExpiryPromotionBlockReason.PRICE_UNAVAILABLE;
  }
  if (units.reduce((total, unit) => total + unit.quantityBase, 0n) !== quantity
    || checkOrderQuantity({ minOrderQuantity: listing.minOrderQuantity, orderStep: listing.orderStep, quantity }).length > 0) {
    return ExpiryPromotionBlockReason.BATCH_UNAVAILABLE;
  }
  const tierPrice = resolveTier(listingPrice.tiers, quantity)?.price;
  const { minPrice } = product;
  if (tierPrice?.currencyCode !== SUPPORTED_CURRENCY_CODE || tierPrice.amountMinor <= 0n
    || (minPrice !== undefined && (minPrice.currencyCode !== SUPPORTED_CURRENCY_CODE || minPrice.amountMinor < 0n))) {
    return ExpiryPromotionBlockReason.PRICE_UNAVAILABLE;
  }

  const discounted = tierPrice.amountMinor * BigInt(FULL_PRICE_BASIS_POINTS - discountBasisPoints) / BigInt(FULL_PRICE_BASIS_POINTS);
  const floor = minPrice?.amountMinor ?? 0n;
  const proposed = discounted < floor ? floor : discounted;
  if (proposed <= 0n || proposed >= tierPrice.amountMinor) {
    return ExpiryPromotionBlockReason.DISCOUNT_UNAVAILABLE;
  }
  const goodsTotal = computeGoodsTotal(quantity, proposed, priceUnit.baseQuantity);
  if (goodsTotal <= 0n || goodsTotal > MAX_DEAL_INTEGER) {
    return ExpiryPromotionBlockReason.PRICE_UNAVAILABLE;
  }

  const basis = [
    product.tenantId, warehouseId, product.id, String(product.version), batch.batchId, batch.batchNumber,
    formatCalendarDateIso(batch.expiresOn), formatCalendarDateIso(today),
    String(quantity), units.map(unit => [unit.id, String(unit.quantityBase), unit.version]),
    listing.id, String(listing.version), priceList.id, String(priceList.version), String(listingPrice.version),
    priceUnit.name, String(priceUnit.baseQuantity), String(tierPrice.amountMinor), String(floor), discountBasisPoints, String(proposed),
  ];
  return create(WarehouseExpiryPromotionOfferSchema, {
    discountBasisPoints,
    goodsTotal: { amountMinor: goodsTotal, currencyCode: SUPPORTED_CURRENCY_CODE },
    listingId: listing.id,
    minPrice,
    priceUnit,
    proposalToken: sha256(new TextEncoder().encode(JSON.stringify(basis))),
    proposedPrice: { amountMinor: proposed, currencyCode: SUPPORTED_CURRENCY_CODE },
    quantityBase: quantity,
    tierPrice,
  });
};
