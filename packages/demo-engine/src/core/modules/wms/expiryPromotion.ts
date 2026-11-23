import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { WarehouseExpiryPromotionRisk } from '@skladburg/contracts/wms/v1/expiry_promotion';

import { create } from '@bufbuild/protobuf';
import {
  ExpiryPromotionState,
  WarehouseExpiryPromotionRiskSchema,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { CalendarDateValue } from '../../calendar/index';
import type { IModuleRuntime } from '../moduleRuntime';

import { compareCalendarDates } from '../../calendar/index';
import { WAREHOUSE_STOCK_FORECAST_DAYS } from '../../seed/warehouseStockForecastDemo';
import { findPriceList } from '../catalog/catalogRecords';
import { readExpiryPromotionHistories } from './expiryPromotionHistory';
import { quoteExpiryPromotion } from './expiryPromotionQuote';
import { readExpiryPromotionBatches } from './expiryPromotionStock';

const ceilRatio = (numerator: bigint, denominator: bigint): bigint => (numerator + denominator - 1n) / denominator;
const HISTORY_DAY_COUNT = BigInt(WAREHOUSE_STOCK_FORECAST_DAYS);

export const projectExpiryPromotionRisks = (
  runtime: Pick<IModuleRuntime, 'errors' | 'read'>,
  warehouse: Warehouse,
  today: CalendarDateValue,
  nowMs: number,
): WarehouseExpiryPromotionRisk[] => {
  const { errors, read } = runtime;
  const batches = readExpiryPromotionBatches(read, errors, warehouse, today);
  if (batches.length === 0) {
    return [];
  }
  const histories = readExpiryPromotionHistories(read, errors, warehouse, today, new Set(batches.map(batch => batch.productId)), nowMs);
  const listings = new Map(read.listBy('listings', 'tenantId', warehouse.tenantId).map(listing => [listing.productId, listing]));
  const priceList = findPriceList(read, warehouse.tenantId);
  const cumulative = new Map<string, bigint>();
  const risks: WarehouseExpiryPromotionRisk[] = [];
  let groupEnd = 0;
  for (const [index, batch] of batches.entries()) {
    const { batchId, batchNumber, expiresOn, productId, quantityBase } = batch;
    const daysUntilExpiry = compareCalendarDates(expiresOn, today);
    if (daysUntilExpiry >= 0 && index === groupEnd) {
      for (; groupEnd < batches.length; groupEnd += 1) {
        const other = batches[groupEnd];
        if (other === undefined || compareCalendarDates(other.expiresOn, expiresOn) !== 0) {
          break;
        }
        cumulative.set(other.productId, (cumulative.get(other.productId) ?? 0n) + other.quantityBase);
      }
    }
    else if (daysUntilExpiry < 0) {
      groupEnd = index + 1;
    }

    const product = read.get('products', productId);
    const history = histories.get(productId);
    if (product?.tenantId !== warehouse.tenantId || history === undefined) {
      throw errors.internal();
    }
    const { consumedQuantityBase, discountBasisPoints, forecastSource, observedDays } = history;
    const hasFullHistory = observedDays === WAREHOUSE_STOCK_FORECAST_DAYS;
    const dailyForecastQuantityBase = hasFullHistory ? ceilRatio(consumedQuantityBase, HISTORY_DAY_COUNT) : undefined;
    const accumulated = cumulative.get(productId) ?? 0n;
    const sellThroughDays = daysUntilExpiry >= 0 && hasFullHistory && consumedQuantityBase > 0n
      ? ceilRatio(accumulated * HISTORY_DAY_COUNT, consumedQuantityBase)
      : undefined;
    if (sellThroughDays !== undefined && sellThroughDays <= BigInt(daysUntilExpiry)) {
      continue;
    }
    const amounts = [quantityBase, dailyForecastQuantityBase, sellThroughDays];
    if (amounts.some(amount => amount !== undefined && BigInt.asIntN(64, amount) !== amount)) {
      throw errors.internal();
    }

    const row = create(WarehouseExpiryPromotionRiskSchema, {
      availableQuantityBase: quantityBase,
      baseUnit: product.baseUnit,
      batchId,
      batchNumber,
      dailyForecastQuantityBase,
      daysUntilExpiry,
      expiresOn,
      forecastSource,
      observedDays,
      productId,
      productName: product.name,
      sellThroughDays,
    });
    if (daysUntilExpiry < 0) {
      row.state = ExpiryPromotionState.EXPIRED;
    }
    else if (!hasFullHistory) {
      row.state = ExpiryPromotionState.INSUFFICIENT_HISTORY;
    }
    else if (consumedQuantityBase === 0n) {
      row.state = ExpiryPromotionState.ZERO_DISPATCH;
    }
    else {
      const quote = quoteExpiryPromotion(read, { batch, discountBasisPoints, listing: listings.get(productId),
        priceList, product, today, warehouseId: warehouse.id });
      if (typeof quote === 'number') {
        row.reason = quote;
        row.state = ExpiryPromotionState.RISK_WITHOUT_OFFER;
      }
      else {
        row.offer = quote;
        row.state = ExpiryPromotionState.OFFER_READY;
      }
    }
    risks.push(row);
  }
  return risks;
};
