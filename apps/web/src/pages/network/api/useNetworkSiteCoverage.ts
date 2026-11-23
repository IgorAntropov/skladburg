import type { WarehouseStockForecast } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { WarehouseStockForecastState } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import { useQuery } from '@tanstack/react-query';

import type { NetworkMapSiteValue } from '@/entities/network';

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

export const useNetworkSiteCoverage = (
  site: Pick<NetworkMapSiteValue, 'id' | 'isOwn' | 'organizationId'>,
): undefined | WarehouseStockForecast => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const session = useSessionQuery();
  const canRead = site.isOwn && site.organizationId === organizationId && userId !== undefined && !isReadAccessDenied(session.error)
    && isPermissionGranted(session.data?.permissions ?? [], PermissionCode.INVENTORY_VIEW, { kind: 'warehouse', warehouseId: site.id });
  const { data: clock } = useQuery({ ...createWorldClockQueryOptions(client), enabled: canRead });
  const query = useQuery(createStockForecastQueryOptions({
    canRead, client, organizationId,
    readWorldTime: nowMs => clock === undefined ? undefined : projectWorldTime(clock.snapshot, clock.receivedAtMs, nowMs),
    timeScale: clock?.snapshot.timeScale, userId, warehouseId: site.id,
  }));
  const forecast = query.data?.forecast;
  const hasCoverage = forecast?.state === WarehouseStockForecastState.READY && forecast.coverageDaysHundredths !== undefined;
  return canRead && query.error === null && hasCoverage ? forecast : undefined;
};
