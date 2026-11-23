import type { GetWarehouseStockForecastResponse } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import type { UseQueryResult } from '@tanstack/react-query';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { inventoryChannel } from '@skladburg/contracts/runtime';
import { WarehouseStockForecastService } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import {
  isReadAccessDenied,
  useActingContext,
  useApiClient,
} from '@/shared/api';
import {
  createWorldClockQueryOptions,
  projectWorldTime,
} from '@/widgets/top-bar';

import {
  readForecastRefreshInterval,
  readNextForecastDay,
} from '../model/warehouseForecastRefresh';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

type WarehouseStockForecastQueryValue = Pick<UseQueryResult<GetWarehouseStockForecastResponse>, 'data' | 'error' | 'isFetching'> & {
  refetch: () => void;
};

export const useWarehouseStockForecast = (warehouseId: string, productId?: string): WarehouseStockForecastQueryValue => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const session = useSessionQuery();
  const isSessionDenied = isReadAccessDenied(session.error);
  const canRead = organizationId !== undefined && userId !== undefined && !isSessionDenied
    && isPermissionGranted(session.data?.permissions ?? [], PermissionCode.INVENTORY_VIEW, { kind: 'warehouse', warehouseId });
  const { data: clock } = useQuery({ ...createWorldClockQueryOptions(client), enabled: canRead });
  const query = useQuery({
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
      if (forecast?.asOf === undefined || clock === undefined || state.status !== 'success') {
        return false;
      }
      const { receivedAtMs, snapshot } = clock;
      const nextDayMs = readNextForecastDay(timestampMs(forecast.asOf), forecast.timeZone);
      return readForecastRefreshInterval(nextDayMs, projectWorldTime(snapshot, receivedAtMs, performance.now()), snapshot.timeScale);
    },
    refetchOnWindowFocus: true,
  });

  if (session.isError && (isSessionDenied || session.data === undefined)) {
    return { data: undefined, error: session.error, isFetching: session.isFetching, refetch: () => void session.refetch() };
  }
  if (query.isError && isReadAccessDenied(query.error)) {
    return { data: undefined, error: query.error, isFetching: query.isFetching, refetch: () => void query.refetch() };
  }
  return query;
};
