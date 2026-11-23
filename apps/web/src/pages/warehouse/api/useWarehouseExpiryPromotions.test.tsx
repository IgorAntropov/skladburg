import type {
  ReactElement,
  ReactNode,
} from 'react';

import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  Code,
  ConnectError,
} from '@connectrpc/connect';
import { AccessService } from '@skladburg/contracts/access/v1/access';
import { ClockService } from '@skladburg/contracts/clock/v1/clock';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  inventoryChannel,
  marketChannel,
  organizationChannel,
} from '@skladburg/contracts/runtime';
import { WarehouseExpiryPromotionService } from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  cleanup,
  renderHook,
  waitFor,
} from '@testing-library/react';
import {
  afterEach,
  expect,
  it,
  vi,
} from 'vitest';

import {
  ApiRuntimeProvider,
  invalidateQueriesByChannel,
} from '@/shared/api';
import {
  createTestRuntime,
  TEST_ORGANIZATION_ID,
  TEST_USER_ID,
} from '@/shared/api/index.testing';

import { useWarehouseExpiryPromotions } from './useWarehouseExpiryPromotions';

const WAREHOUSE = { id: '80000000-0000-4000-8000-000000000001', tenantId: TEST_ORGANIZATION_ID };
const OTHER_ID = '80000000-0000-4000-8000-000000000002';
const MIDNIGHT_MS = Date.UTC(2026, 9, 12, 21);

const createWrapper = (
  runtime: ReturnType<typeof createTestRuntime>, client: QueryClient,
): ((props: { children: ReactNode }) => ReactElement) =>
  ({ children }) => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );

const advance = async (delayMs: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(delayMs);
  });
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('collects the current supplier’s batches and refreshes them on stock, private prices and the warehouse day boundary', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  const dateFormatPrototype: { readonly format: unknown } = Intl.DateTimeFormat.prototype;
  vi.spyOn(dateFormatPrototype, 'format', 'get').mockImplementation(function (this: Intl.DateTimeFormat) {
    return (instant: Date | number | undefined): string => this.formatToParts(instant).map(part => part.value).join(' ');
  });
  const readWorldTime = (): number => MIDNIGHT_MS - 6_000 + performance.now() * 2;
  let canViewPromotions = true;
  let hasMembership = true;
  let isVerified = true;
  let isDenied = false;
  let profileKind = ProfileKind.SUPPLIER;
  const readPage = vi.fn((pageToken: string) => {
    if (isDenied) {
      throw new ConnectError('Expired access', Code.PermissionDenied);
    }
    const isFirst = pageToken === '';
    return {
      isWmsEnabled: true,
      items: [{ batchNumber: isFirst ? 'first' : 'second' }],
      localDate: { day: readWorldTime() < MIDNIGHT_MS ? 12 : 13, month: 10, year: 2026 },
      page: { nextPageToken: isFirst ? '2' : '' },
      timeZone: 'Europe/Moscow',
      warehouseId: WAREHOUSE.id,
    };
  });
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({
          actingOrganizationId: TEST_ORGANIZATION_ID,
          memberships: hasMembership ? [{ organizationId: TEST_ORGANIZATION_ID, userId: TEST_USER_ID }] : [],
          organizations: [{ id: TEST_ORGANIZATION_ID, profiles: [{ kind: profileKind, verificationLevel: isVerified ? 1 : 0 }] }],
          permissions: [
            { permission: 'inventory_view', warehouseIds: [WAREHOUSE.id] },
            { permission: 'warehouse_view', warehouseIds: [WAREHOUSE.id] },
            ...(canViewPromotions ? [{ isOrganizationWide: true, permission: 'promotion_view' }] : []),
          ],
          user: { id: TEST_USER_ID },
        }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 2, worldTime: timestampFromMs(readWorldTime()) }) });
      router.service(WarehouseExpiryPromotionService, { listWarehouseExpiryPromotions: ({ page }) => readPage(page?.pageToken ?? '') });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = createWrapper(runtime, client);
  const refreshSession = async (): Promise<void> => {
    await act(() => client.invalidateQueries({ queryKey: ['session'] }));
    await advance(5);
    await advance(5);
  };
  const hook = renderHook(warehouse => useWarehouseExpiryPromotions(warehouse), { initialProps: WAREHOUSE, wrapper });
  await advance(5);
  await advance(5);
  expect(hook.result.current.data?.items.map(item => item.batchNumber)).toEqual(['first', 'second']);
  expect(readPage.mock.calls).toEqual([[''], ['2']]);
  await act(async () => {
    await invalidateQueriesByChannel(client, marketChannel(), new Set(['listingsChanged']));
    await invalidateQueriesByChannel(client, inventoryChannel(OTHER_ID), new Set(['stockChanged']));
    await invalidateQueriesByChannel(client, organizationChannel(TEST_ORGANIZATION_ID), new Set(['listingsChanged']));
    await invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE.id), new Set(['stockChanged']));
  });
  expect(readPage).toHaveBeenCalledTimes(6);
  await advance(3_040);
  await advance(5);
  expect(hook.result.current.data?.localDate?.day).toBe(13);
  expect(readPage).toHaveBeenCalledTimes(8);

  isDenied = true;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE.id), new Set(['stockChanged'])));
  await advance(5);
  expect(hook.result.current.error).toMatchObject({ code: Code.PermissionDenied });
  expect(hook.result.current.data).toBeUndefined();
  isDenied = false;
  act(() => {
    hook.result.current.refetch();
  });
  await advance(5);
  expect(hook.result.current.data?.items).toHaveLength(2);

  canViewPromotions = false;
  await refreshSession();
  expect(hook.result.current.data).toBeUndefined();
  canViewPromotions = true;
  hasMembership = false;
  await refreshSession();
  profileKind = ProfileKind.CUSTOMER;
  hasMembership = true;
  await refreshSession();
  profileKind = ProfileKind.SUPPLIER;
  isVerified = false;
  await refreshSession();
  expect(readPage).toHaveBeenCalledTimes(11);
  isVerified = true;
  await refreshSession();
  expect(hook.result.current.data?.items).toHaveLength(2);
  hook.rerender({ ...WAREHOUSE, id: OTHER_ID });
  expect(hook.result.current.data).toBeUndefined();
  hook.rerender({ ...WAREHOUSE, tenantId: OTHER_ID });
  expect(hook.result.current.data).toBeUndefined();
  act(() => {
    runtime.actingContext.set({ organizationId: OTHER_ID, userId: OTHER_ID });
  });
  hook.rerender(WAREHOUSE);
  expect(hook.result.current.data).toBeUndefined();
  await advance(50);
  expect(readPage).toHaveBeenCalledTimes(13);
});

it('keeps the first supplier’s batches hidden while a second authorized supplier waits for their own list', async () => {
  const second = { id: '80000000-0000-4000-8000-000000000003', tenantId: OTHER_ID };
  let warehouse = WAREHOUSE;
  let userId = TEST_USER_ID;
  let finishSecond = (): void => undefined;
  const secondPage = new Promise<void>((resolve) => {
    finishSecond = resolve;
  });
  const readWarehouse = vi.fn(async (warehouseId: string) => {
    if (warehouseId === second.id) {
      await secondPage;
    }
    return { items: [{ batchNumber: warehouseId === second.id ? 'second supplier' : 'first supplier' }], warehouseId };
  });
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({
          actingOrganizationId: warehouse.tenantId,
          memberships: [{ organizationId: warehouse.tenantId, userId }],
          organizations: [{ id: warehouse.tenantId, profiles: [{ kind: ProfileKind.SUPPLIER, verificationLevel: 2 }] }],
          permissions: [
            { isOrganizationWide: true, permission: 'promotion_view' },
            { permission: 'warehouse_view', warehouseIds: [warehouse.id] },
            { permission: 'inventory_view', warehouseIds: [warehouse.id] },
          ],
          user: { id: userId },
        }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 0, worldTime: timestampFromMs(MIDNIGHT_MS) }) });
      router.service(WarehouseExpiryPromotionService, { listWarehouseExpiryPromotions: ({ warehouseId }) => readWarehouse(warehouseId) });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const hook = renderHook(site => useWarehouseExpiryPromotions(site), { initialProps: WAREHOUSE, wrapper: createWrapper(runtime, client) });
  await waitFor(() => {
    expect(hook.result.current.data?.items[0]?.batchNumber).toBe('first supplier');
  });

  warehouse = second;
  userId = OTHER_ID;
  act(() => {
    runtime.actingContext.set({ organizationId: second.tenantId, userId });
  });
  expect(hook.result.current.data).toBeUndefined();
  hook.rerender(second);
  await waitFor(() => {
    expect(readWarehouse).toHaveBeenCalledWith(second.id);
  });
  expect(hook.result.current.data).toBeUndefined();
  finishSecond();
  await waitFor(() => {
    expect(hook.result.current.data?.items[0]?.batchNumber).toBe('second supplier');
  });
});
