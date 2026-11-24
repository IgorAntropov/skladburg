import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { ListWarehouseExpiryPromotionsResponse } from '@skladburg/contracts/wms/v1/expiry_promotion';
import type { UseQueryResult } from '@tanstack/react-query';

import {
  inventoryChannel,
  organizationChannel,
} from '@skladburg/contracts/runtime';
import { WarehouseExpiryPromotionService } from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import type { PageRequestValue } from '@/shared/api';

import {
  COLLECTED_PAGE_SIZE,
  collectPages,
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
import { useCanViewExpiryPromotions } from './useCanViewExpiryPromotions';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

interface ExpiryPromotionsQueryValue extends Pick<UseQueryResult<ListWarehouseExpiryPromotionsResponse>, 'data' | 'error' | 'isFetching'> {
  refetch: () => void;
}

export const useWarehouseExpiryPromotions = (warehouse: Pick<Warehouse, 'id' | 'tenantId'>): ExpiryPromotionsQueryValue => {
  const api = useApiClient();
  const { organizationId, userId } = useActingContext();
  const warehouseId = warehouse.id;
  const canRead = useCanViewExpiryPromotions(warehouse) && organizationId !== undefined;
  const { data: clock } = useQuery({ ...createWorldClockQueryOptions(api), enabled: canRead });
  const query = useQuery({
    gcTime: 0,
    meta: canRead
      ? {
          channels: [inventoryChannel(warehouseId), organizationChannel(organizationId)],
          eventCases: ['stockChanged', 'listingsChanged', 'expiryPromotionsChanged'],
        }
      : undefined,
    queryFn: canRead
      ? async ({ signal }) => {
        const service = api.service(WarehouseExpiryPromotionService);
        const read = (page: PageRequestValue): Promise<ListWarehouseExpiryPromotionsResponse> =>
          service.listWarehouseExpiryPromotions({ page, warehouseId }, { signal });
        const first = await read({ pageSize: COLLECTED_PAGE_SIZE, pageToken: '' });
        if (!first.page?.nextPageToken) {
          return first;
        }
        const items = await collectPages(async (page) => {
          signal.throwIfAborted();
          const response = page.pageToken === '' ? first : await read(page);
          return { items: response.items, nextPageToken: response.page?.nextPageToken ?? '' };
        });
        return { ...first, items, page: undefined };
      }
      : skipToken,
    queryKey: canRead
      ? [...warehouseWorkspaceKey({ organizationId, userId, warehouseId }), 'expiry-promotions']
      : ['expiry-promotions-disabled'],
    refetchInterval: ({ state }) => {
      const data = state.data;
      if (state.status !== 'success' || data?.localDate === undefined || data.timeZone === '' || clock === undefined) {
        return false;
      }
      const { receivedAtMs, snapshot } = clock;
      const worldTime = projectWorldTime(snapshot, receivedAtMs, performance.now());
      const { localDate, timeZone } = data;
      const parts = new Intl.DateTimeFormat('en', {
        calendar: 'gregory', day: 'numeric', month: 'numeric', numberingSystem: 'latn', timeZone, year: 'numeric',
      }).formatToParts(worldTime);
      const isCurrentDay = parts.every(({ type, value }) =>
        (type !== 'day' && type !== 'month' && type !== 'year') || Number(value) === localDate[type]);
      const deadline = isCurrentDay ? readNextForecastDay(worldTime, data.timeZone) : worldTime;
      return readForecastRefreshInterval(deadline, worldTime, snapshot.timeScale);
    },
    refetchOnWindowFocus: true,
  });
  return {
    data: canRead && query.error === null && query.data?.warehouseId === warehouseId ? query.data : undefined,
    error: query.error,
    isFetching: query.isFetching,
    refetch: () => void query.refetch(),
  };
};
