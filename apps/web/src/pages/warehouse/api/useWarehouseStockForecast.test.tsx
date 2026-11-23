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
import { inventoryChannel } from '@skladburg/contracts/runtime';
import { WarehouseStockForecastService } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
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
import { createTestRuntime } from '@/shared/api/index.testing';

import { useWarehouseStockForecast } from './useWarehouseStockForecast';

const WAREHOUSE = '80000000-0000-4000-8000-000000000001';
const OTHER_WAREHOUSE = '80000000-0000-4000-8000-000000000002';
const MIDNIGHT_MS = Date.UTC(2026, 9, 12, 21);

const advance = async (delayMs: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(delayMs);
  });
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('refreshes on the warehouse stock event and when the world crosses local midnight', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  const readWorldTime = (): number => MIDNIGHT_MS - 6_000 + performance.now() * 2;
  const readForecast = vi.fn(() => ({
    forecast: {
      asOf: timestampFromMs(readWorldTime()),
      observedDays: readWorldTime() < MIDNIGHT_MS ? 28 : 27,
      timeZone: 'Europe/Moscow',
    },
  }));
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({ permissions: [{ permission: 'inventory_view', warehouseIds: [WAREHOUSE] }] }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 2, worldTime: timestampFromMs(readWorldTime()) }) });
      router.service(WarehouseStockForecastService, { getWarehouseStockForecast: readForecast });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const hook = renderHook((warehouseId: string) => useWarehouseStockForecast(warehouseId).data?.forecast, {
    initialProps: WAREHOUSE, wrapper,
  });

  await advance(5);
  await advance(5);
  expect(hook.result.current?.observedDays).toBe(28);
  expect(readForecast).toHaveBeenCalledTimes(1);

  await act(async () => {
    await invalidateQueriesByChannel(client, inventoryChannel(OTHER_WAREHOUSE), new Set(['stockChanged']));
    await invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE), new Set(['stockChanged']));
  });
  await advance(2_980);
  expect(readForecast).toHaveBeenCalledTimes(2);
  await advance(30);
  await advance(5);
  expect(readForecast).toHaveBeenCalledTimes(3);
  expect(hook.result.current?.observedDays).toBe(27);
  hook.rerender(OTHER_WAREHOUSE);
  expect(hook.result.current).toBeUndefined();
  await advance(1_000);
  expect(readForecast).toHaveBeenCalledTimes(3);
});

it('keeps the mounted forecast on a transient error and hides it when access is denied', async () => {
  let error: Code | undefined;
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({ permissions: [{ permission: 'inventory_view', warehouseIds: [WAREHOUSE] }] }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 0, worldTime: timestampFromMs(MIDNIGHT_MS) }) });
      router.service(WarehouseStockForecastService, {
        getWarehouseStockForecast: () => {
          if (error !== undefined) {
            throw new ConnectError('Forecast unavailable', error);
          }
          return { forecast: { observedDays: 28 } };
        },
      });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const { result } = renderHook(() => useWarehouseStockForecast(WAREHOUSE), { wrapper });
  await waitFor(() => {
    expect(result.current.data?.forecast?.observedDays).toBe(28);
  });

  error = Code.Unavailable;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE), new Set(['stockChanged'])));
  await waitFor(() => {
    expect(result.current.error).toBeInstanceOf(ConnectError);
  });
  expect(result.current.data?.forecast?.observedDays).toBe(28);

  error = Code.PermissionDenied;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE), new Set(['stockChanged'])));
  await waitFor(() => {
    expect(result.current.data).toBeUndefined();
  });
});
