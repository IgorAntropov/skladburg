import { WarehouseStockForecastState } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';

import type { CalendarDateValue } from '../../calendar/index';

import {
  addCalendarDays,
  formatCalendarDateIso,
} from '../../calendar/index';
import { WAREHOUSE_STOCK_FORECAST_DAYS } from '../../seed/warehouseStockForecastDemo';

export const FORECAST_NEUTRAL_FACTOR_PERMILLE = 1_000;

const COVERAGE_SCALE = 100n;

interface WarehouseStockForecastCalculationValue {
  consumedQuantityBase?: bigint | undefined;
  coverageDaysHundredths?: bigint | undefined;
  dailyForecastQuantityBase?: bigint | undefined;
  observedDays: number;
  state: WarehouseStockForecastState;
}

export const calculateWarehouseStockForecast = (
  today: CalendarDateValue,
  availableQuantityBase: bigint,
  history: ReadonlyMap<string, bigint> | undefined,
): WarehouseStockForecastCalculationValue => {
  let observedDays = 0;
  let consumedQuantityBase = 0n;
  for (let offset = -WAREHOUSE_STOCK_FORECAST_DAYS; offset < 0; offset += 1) {
    const quantityBase = history?.get(formatCalendarDateIso(addCalendarDays(today, offset)));
    if (quantityBase !== undefined) {
      observedDays += 1;
      consumedQuantityBase += quantityBase;
    }
  }

  if (observedDays < WAREHOUSE_STOCK_FORECAST_DAYS) {
    return {
      consumedQuantityBase: observedDays === 0 ? undefined : consumedQuantityBase,
      observedDays,
      state: WarehouseStockForecastState.INSUFFICIENT_HISTORY,
    };
  }
  if (consumedQuantityBase === 0n) {
    return { consumedQuantityBase, dailyForecastQuantityBase: 0n, observedDays, state: WarehouseStockForecastState.ZERO_CONSUMPTION };
  }

  const dayCount = BigInt(observedDays);
  return {
    consumedQuantityBase,
    coverageDaysHundredths: availableQuantityBase * dayCount * COVERAGE_SCALE / consumedQuantityBase,
    dailyForecastQuantityBase: (consumedQuantityBase + dayCount - 1n) / dayCount,
    observedDays,
    state: WarehouseStockForecastState.READY,
  };
};
