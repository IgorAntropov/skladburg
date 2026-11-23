import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { ExpiryPromotionForecastSource } from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  StockMovementKind,
  StockStatus,
} from '@skladburg/contracts/wms/v1/stock';

import type { CalendarDateValue } from '../../calendar/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import {
  addCalendarDays,
  compareCalendarDates,
  getStartOfDayInstant,
  toCalendarDate,
} from '../../calendar/index';
import { EXPIRY_PROMOTION_DEMO } from '../../seed/expiryPromotionDemo';
import { WAREHOUSE_STOCK_FORECAST_DAYS } from '../../seed/warehouseStockForecastDemo';
import { readStockMovement } from './stockRecords';

export interface ExpiryPromotionHistoryValue {
  consumedQuantityBase: bigint;
  discountBasisPoints: number | undefined;
  forecastSource: ExpiryPromotionForecastSource;
  observedDays: number;
}

interface DispatchValue {
  earliestMovementMs: number;
  quantityBase: bigint;
}

const countObservedDays = (firstMovementMs: number, today: CalendarDateValue, timeZone: string): number => {
  const firstDate = toCalendarDate(firstMovementMs, timeZone);
  const isFullFirstDay = firstMovementMs === getStartOfDayInstant(firstDate, timeZone);
  return Math.min(WAREHOUSE_STOCK_FORECAST_DAYS, Math.max(0, compareCalendarDates(today, firstDate) - Number(!isFullFirstDay)));
};

export const readExpiryPromotionHistories = (
  reader: IStateReader,
  errors: IDomainErrors,
  warehouse: Warehouse,
  today: CalendarDateValue,
  productIds: ReadonlySet<string>,
  nowMs: number,
): ReadonlyMap<string, ExpiryPromotionHistoryValue> => {
  const { id, tenantId, timeZone } = warehouse;
  const demo = EXPIRY_PROMOTION_DEMO;
  const isDemoPair = id === demo.warehouseId && tenantId === demo.tenantId && productIds.has(demo.productId);
  const windowStart = addCalendarDays(today, -WAREHOUSE_STOCK_FORECAST_DAYS);
  const windowStartMs = getStartOfDayInstant(windowStart, timeZone);
  const todayStartMs = getStartOfDayInstant(today, timeZone);
  const dispatches = new Map<string, DispatchValue>();
  let demoStart: CalendarDateValue | undefined;
  for (const record of reader.listBy('stockMovements', 'scopeId', id)) {
    const occurredAtMs = Number(record.lookupKey);
    if (occurredAtMs > nowMs) {
      continue;
    }
    const movement = readStockMovement(record, tenantId, errors);
    for (const { batch, quantityBase, status } of movement.lines) {
      if (batch === undefined || !productIds.has(batch.productId) || quantityBase <= 0n) {
        continue;
      }
      if (batch.tenantId !== tenantId) {
        throw errors.internal();
      }
      let dispatch = dispatches.get(batch.productId);
      if (dispatch === undefined) {
        dispatch = { earliestMovementMs: occurredAtMs, quantityBase: 0n };
        dispatches.set(batch.productId, dispatch);
      }
      dispatch.earliestMovementMs = Math.min(dispatch.earliestMovementMs, occurredAtMs);
      if (movement.kind === StockMovementKind.SHIPMENT && occurredAtMs >= windowStartMs && occurredAtMs < todayStartMs) {
        dispatch.quantityBase += quantityBase;
      }
      if (isDemoPair && batch.productId === demo.productId && movement.kind === StockMovementKind.OPENING_BALANCE
        && movement.sourceDocumentNumber === demo.documentNumber && movement.actorUserId === '' && quantityBase === demo.quantityBase
        && status === StockStatus.AVAILABLE && batch.expiresOn !== undefined) {
        const date = toCalendarDate(occurredAtMs, timeZone);
        if (compareCalendarDates(batch.expiresOn, date) === demo.expiresAfterDays
          && (demoStart === undefined || compareCalendarDates(date, demoStart) < 0)) {
          demoStart = date;
        }
      }
    }
  }

  const histories = new Map<string, ExpiryPromotionHistoryValue>();
  for (const productId of productIds) {
    const dispatch = dispatches.get(productId);
    const observedDays = dispatch === undefined ? 0 : countObservedDays(dispatch.earliestMovementMs, today, timeZone);
    const demoDays = demoStart === undefined || productId !== demo.productId
      ? 0
      : Math.max(0, WAREHOUSE_STOCK_FORECAST_DAYS - Math.abs(compareCalendarDates(today, demoStart)));
    const isDemoHistory = demoDays > observedDays;
    histories.set(productId, {
      consumedQuantityBase: isDemoHistory ? BigInt(demoDays) * demo.dailyQuantityBase : dispatch?.quantityBase ?? 0n,
      discountBasisPoints: isDemoPair && productId === demo.productId ? demo.discountBasisPoints : undefined,
      forecastSource: isDemoHistory
        ? ExpiryPromotionForecastSource.DEMO_HISTORY
        : observedDays > 0 ? ExpiryPromotionForecastSource.STOCK_SHIPMENTS : ExpiryPromotionForecastSource.UNSPECIFIED,
      observedDays: isDemoHistory ? demoDays : observedDays,
    });
  }
  return histories;
};
