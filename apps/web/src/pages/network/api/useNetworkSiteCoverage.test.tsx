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
import {
  WarehouseStockForecastService,
  WarehouseStockForecastState,
} from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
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

import { useNetworkSiteCoverage } from './useNetworkSiteCoverage';

afterEach(cleanup);

it('reads only the selected private warehouse and drops non-ready or out-of-scope coverage', async () => {
  const id = '80000000-0000-4000-8000-000000000001';
  let state = WarehouseStockForecastState.READY;
  let hasReadError = false;
  const readForecast = vi.fn(() => {
    if (hasReadError) {
      throw new ConnectError('Forecast unavailable', Code.Unavailable);
    }
    return { forecast: { coverageDaysHundredths: 200n, productName: 'Яблоки', state } };
  });
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, { getSession: () => ({ permissions: [{ permission: 'inventory_view', warehouseIds: [id] }] }) });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 0, worldTime: timestampFromMs(0) }) });
      router.service(WarehouseStockForecastService, { getWarehouseStockForecast: readForecast });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}><QueryClientProvider client={client}>{children}</QueryClientProvider></ApiRuntimeProvider>
  );
  const site = { id, isOwn: true, organizationId: TEST_ORGANIZATION_ID };
  const hook = renderHook(useNetworkSiteCoverage, { initialProps: site, wrapper });
  await waitFor(() => {
    expect(hook.result.current?.coverageDaysHundredths).toBe(200n);
  });
  expect(readForecast).toHaveBeenCalledTimes(1);

  state = WarehouseStockForecastState.INSUFFICIENT_HISTORY;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(id), new Set(['stockChanged'])));
  await waitFor(() => {
    expect(hook.result.current).toBeUndefined();
  });
  expect(readForecast).toHaveBeenCalledTimes(2);
  state = WarehouseStockForecastState.READY;
  await act(() => client.invalidateQueries({ queryKey: ['warehouse-workspace', TEST_ORGANIZATION_ID, TEST_USER_ID, id] }));
  await waitFor(() => {
    expect(hook.result.current?.coverageDaysHundredths).toBe(200n);
  });
  hasReadError = true;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(id), new Set(['stockChanged'])));
  await waitFor(() => {
    expect(hook.result.current).toBeUndefined();
  });
  hasReadError = false;
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(id), new Set(['stockChanged'])));
  await waitFor(() => {
    expect(hook.result.current?.coverageDaysHundredths).toBe(200n);
  });
  hook.rerender({ ...site, isOwn: false });
  expect(hook.result.current).toBeUndefined();
  hook.rerender({ ...site, organizationId: 'other' });
  expect(hook.result.current).toBeUndefined();
  hook.rerender({ ...site, id: '80000000-0000-4000-8000-000000000002' });
  await act(() => invalidateQueriesByChannel(client, inventoryChannel(id), new Set(['stockChanged'])));
  expect(hook.result.current).toBeUndefined();
  expect(readForecast).toHaveBeenCalledTimes(5);
});
