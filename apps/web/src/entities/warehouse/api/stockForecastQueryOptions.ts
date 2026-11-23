import type { GetWarehouseStockForecastResponse } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import type { UndefinedInitialDataOptions } from '@tanstack/react-query';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { inventoryChannel } from '@skladburg/contracts/runtime';
import { WarehouseStockForecastService } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import { skipToken } from '@tanstack/react-query';

import type { ApiClient } from '@/shared/api';

import {
  readForecastRefreshInterval,
  readNextForecastDay,
} from '../lib/warehouseForecastRefresh';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

interface StockForecastQueryOptionsValue {
  canRead: boolean;
  client: ApiClient;
  organizationId: string | undefined;
  productId?: string | undefined;
  readWorldTime: (nowMs: number) => number | undefined;
  timeScale: number | undefined;
  userId: string | undefined;
  warehouseId: string;
}

export const createStockForecastQueryOptions = ({
  canRead, client, organizationId, productId, readWorldTime, timeScale, userId, warehouseId,
}: StockForecastQueryOptionsValue): UndefinedInitialDataOptions<GetWarehouseStockForecastResponse> => ({
  gcTime: 0,
  meta: canRead ? { channels: [inventoryChannel(warehouseId)], eventCases: ['stockChanged'] } : undefined,
  queryFn: canRead
    ? ({ signal }) => client.service(WarehouseStockForecastService).getWarehouseStockForecast({ productId, warehouseId }, { signal })
    : skipToken,
  queryKey: canRead
    ? [...warehouseWorkspaceKey({ organizationId, userId, warehouseId }), 'stock-forecast', productId]
    : ['warehouse-stock-forecast-disabled'],
  refetchInterval: ({ state }) => {
    const forecast = state.data?.forecast;
    if (forecast?.asOf === undefined || timeScale === undefined || state.status !== 'success') {
      return false;
    }
    const worldTimeMs = readWorldTime(performance.now());
    if (worldTimeMs === undefined) {
      return false;
    }
    const nextDayMs = readNextForecastDay(timestampMs(forecast.asOf), forecast.timeZone);
    return readForecastRefreshInterval(nextDayMs, worldTimeMs, timeScale);
  },
  refetchOnWindowFocus: true,
});
