import type { GetWarehouseSensorsResponse } from '@skladburg/contracts/wms/v1/warehouse_sensors';
import type { UseQueryResult } from '@tanstack/react-query';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { sensorsChannel } from '@skladburg/contracts/runtime';
import { WarehouseSensorService } from '@skladburg/contracts/wms/v1/warehouse_sensors';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import {
  isReadAccessDenied,
  useActingContext,
  useApiClient,
} from '@/shared/api';
import { createWorldClockQueryOptions } from '@/widgets/top-bar';

import { readWarehouseSensorZones } from '../model/warehouseSensorZones';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

type SensorQueryValue<TData> = Pick<UseQueryResult<TData>, 'data' | 'error' | 'isFetching'> & { refetch: () => void };

const useSensorQuery = <TData = GetWarehouseSensorsResponse>(
  warehouseId: string,
  isEnabled: boolean,
  shouldRefreshReadings: boolean,
  select?: (response: GetWarehouseSensorsResponse) => TData,
): SensorQueryValue<TData> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const session = useSessionQuery();
  const canRead = isEnabled && organizationId !== undefined && userId !== undefined && !session.isError
    && isPermissionGranted(session.data?.permissions ?? [], PermissionCode.SENSOR_VIEW, { kind: 'warehouse', warehouseId });
  const clock = useQuery({ ...createWorldClockQueryOptions(client), enabled: canRead && shouldRefreshReadings });
  const timeScale = clock.data?.snapshot.timeScale ?? 1;
  const query = useQuery({
    gcTime: 0,
    meta: canRead ? { channels: [sensorsChannel(warehouseId)], eventCases: ['warehouseSensorAlertsChanged'] } : undefined,
    queryFn: canRead
      ? ({ signal }) => client.service(WarehouseSensorService).getWarehouseSensors({ warehouseId }, { signal })
      : skipToken,
    queryKey: canRead ? [...warehouseWorkspaceKey({ organizationId, userId, warehouseId }), 'sensors'] : ['warehouse-sensors-disabled'],
    refetchInterval: current => canRead && shouldRefreshReadings && timeScale > 0 && Boolean(current.state.data?.devices.length)
      && !isReadAccessDenied(current.state.error)
      ? Math.max(1_000, Math.ceil(60_000 / timeScale))
      : false,
    refetchOnWindowFocus: true,
    select,
  });

  if (session.isError) {
    return { data: undefined, error: session.error, isFetching: session.isFetching, refetch: () => void session.refetch() };
  }
  if (query.isError) {
    return { data: undefined, error: query.error, isFetching: query.isFetching, refetch: () => void query.refetch() };
  }
  return query;
};

export const useWarehouseSensors = (warehouseId: string): SensorQueryValue<GetWarehouseSensorsResponse> =>
  useSensorQuery(warehouseId, true, true);

export const useWarehouseSensorZones = (warehouseId: string, isEnabled: boolean): ReadonlyMap<string, boolean> | undefined => {
  const { data } = useSensorQuery(warehouseId, isEnabled, false, readWarehouseSensorZones);
  return useMemo(() => data === undefined ? undefined : new Map(data), [data]);
};
