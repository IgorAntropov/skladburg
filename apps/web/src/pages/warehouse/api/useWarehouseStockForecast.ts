import type { GetWarehouseStockForecastResponse } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import type { UseQueryResult } from '@tanstack/react-query';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { useQuery } from '@tanstack/react-query';

import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import { createStockForecastQueryOptions } from '@/entities/warehouse';
import {
  isReadAccessDenied,
  useActingContext,
  useApiClient,
} from '@/shared/api';
import {
  createWorldClockQueryOptions,
  projectWorldTime,
} from '@/widgets/top-bar';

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
  const query = useQuery(createStockForecastQueryOptions({
    canRead, client, organizationId, productId,
    readWorldTime: nowMs => clock === undefined ? undefined : projectWorldTime(clock.snapshot, clock.receivedAtMs, nowMs),
    timeScale: clock?.snapshot.timeScale, userId, warehouseId,
  }));

  if (session.isError && (isSessionDenied || session.data === undefined)) {
    return { data: undefined, error: session.error, isFetching: session.isFetching, refetch: () => void session.refetch() };
  }
  if (query.isError && isReadAccessDenied(query.error)) {
    return { data: undefined, error: query.error, isFetching: query.isFetching, refetch: () => void query.refetch() };
  }
  return query;
};
