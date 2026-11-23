import { WarehouseStockForecastState } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import {
  expect,
  it,
} from 'vitest';

import {
  addCalendarDays,
  formatCalendarDateIso,
} from '../../calendar/index';
import { calculateWarehouseStockForecast } from './warehouseStockForecast';

const TODAY = { day: 12, month: 10, year: 2026 };

const historyFor = (quantityBase: bigint): Map<string, bigint> =>
  new Map(Array.from({ length: 28 }, (_, index) => [formatCalendarDateIso(addCalendarDays(TODAY, index - 28)), quantityBase]));

it('counts known zero days and ignores dates outside the 28 days preceding the warehouse date', () => {
  const history = historyFor(0n);
  history.set('2026-09-13', 2_000n);
  history.set('2026-10-12', 3_000n);

  expect(calculateWarehouseStockForecast(TODAY, 10n, history)).toEqual({
    consumedQuantityBase: 0n,
    dailyForecastQuantityBase: 0n,
    observedDays: 28,
    state: WarehouseStockForecastState.ZERO_CONSUMPTION,
  });
});

it('distinguishes a missing day from zero and never estimates coverage on incomplete history', () => {
  const history = historyFor(4n);
  history.delete('2026-09-14');
  expect(calculateWarehouseStockForecast(TODAY, 10n, history)).toEqual({
    consumedQuantityBase: 108n,
    observedDays: 27,
    state: WarehouseStockForecastState.INSUFFICIENT_HISTORY,
  });
  expect(calculateWarehouseStockForecast(TODAY, 10n, undefined)).toEqual({
    consumedQuantityBase: undefined,
    observedDays: 0,
    state: WarehouseStockForecastState.INSUFFICIENT_HISTORY,
  });
});

it('uses the exact rate for hundredths of a day and rounds the displayed daily quantity upward', () => {
  const history = historyFor(1n);
  history.set('2026-10-11', 3n);
  expect(calculateWarehouseStockForecast(TODAY, 1n, history)).toEqual({
    consumedQuantityBase: 30n,
    coverageDaysHundredths: 93n,
    dailyForecastQuantityBase: 2n,
    observedDays: 28,
    state: WarehouseStockForecastState.READY,
  });
  expect(calculateWarehouseStockForecast(TODAY, 0n, history)).toMatchObject({
    coverageDaysHundredths: 0n,
    state: WarehouseStockForecastState.READY,
  });
});
