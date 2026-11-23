import type { GetWarehouseSensorsResponse } from '@skladburg/contracts/wms/v1/warehouse_sensors';
import type { RenderHookResult } from '@testing-library/react';
import type {
  ReactElement,
  ReactNode,
} from 'react';

import { create } from '@bufbuild/protobuf';
import {
  Code,
  ConnectError,
} from '@connectrpc/connect';
import {
  AccessService,
  GetSessionResponseSchema,
} from '@skladburg/contracts/access/v1/access';
import { ClockService } from '@skladburg/contracts/clock/v1/clock';
import { sensorsChannel } from '@skladburg/contracts/runtime';
import {
  GetWarehouseSensorsResponseSchema,
  WarehouseSensorChannelKind,
  WarehouseSensorService,
} from '@skladburg/contracts/wms/v1/warehouse_sensors';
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

import { ApiRuntimeProvider } from '@/shared/api';
import {
  createTestRuntime,
  TEST_ORGANIZATION_ID,
  TEST_USER_ID,
} from '@/shared/api/index.testing';

import {
  useWarehouseSensors,
  useWarehouseSensorZones,
} from './useWarehouseSensors';

const WAREHOUSE = '80000000-0000-4000-8000-000000000001';
const OTHER_WAREHOUSE = '80000000-0000-4000-8000-000000000002';

interface SensorHarnessValue {
  client: QueryClient;
  control: { calls: number; deciCelsius: number; error: Code | undefined };
  hook: RenderHookResult<{
    readings: GetWarehouseSensorsResponse | undefined;
    zones: ReadonlyMap<string, boolean> | undefined;
  }, string>;
}

const mountSensors = (timeScale: number): SensorHarnessValue => {
  const control: SensorHarnessValue['control'] = { calls: 0, deciCelsius: 40, error: undefined };
  const readSensors = (): GetWarehouseSensorsResponse => {
    control.calls += 1;
    if (control.error !== undefined) {
      throw new ConnectError('Warehouse read failed', control.error);
    }
    return create(GetWarehouseSensorsResponseSchema, { devices: [{ channels: [{
      kind: WarehouseSensorChannelKind.TEMPERATURE, readings: [{ value: { case: 'deciCelsius', value: control.deciCelsius } }],
    }], zoneId: 'zone' }] });
  };
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({ permissions: [{ permission: 'sensor_view', warehouseIds: [WAREHOUSE] }] }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale, worldTime: { seconds: 0n } }) });
      router.service(WarehouseSensorService, { getWarehouseSensors: readSensors });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const hook = renderHook((warehouseId: string) => ({
    readings: useWarehouseSensors(warehouseId).data, zones: useWarehouseSensorZones(warehouseId, true),
  }), { initialProps: WAREHOUSE, wrapper });
  return { client, control, hook };
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('shares authorized sensor readings, keeps the floor stable and clears both observers after access changes', async () => {
  const { client, control, hook } = mountSensors(0);
  await waitFor(() => {
    expect(hook.result.current.zones?.get('zone')).toBe(false);
  });
  const initialZones = hook.result.current.zones;
  const queryKey = ['warehouse-workspace', TEST_ORGANIZATION_ID, TEST_USER_ID, WAREHOUSE, 'sensors'];
  expect(client.getQueryCache().find({ queryKey })?.meta).toEqual({
    channels: [sensorsChannel(WAREHOUSE)], eventCases: ['warehouseSensorAlertsChanged'],
  });
  expect(control.calls).toBe(1);

  control.deciCelsius = 95;
  await act(async () => {
    await client.invalidateQueries({ queryKey });
  });
  await waitFor(() => {
    expect(hook.result.current.readings?.devices[0]?.channels[0]?.readings[0]?.value.value).toBe(95);
    expect(hook.result.current.zones).toBe(initialZones);
  });

  control.error = Code.PermissionDenied;
  await act(async () => {
    await client.invalidateQueries({ queryKey });
  });
  await waitFor(() => {
    expect(hook.result.current.readings).toBeUndefined();
    expect(hook.result.current.zones).toBeUndefined();
  });

  control.error = Code.Unavailable;
  await act(async () => {
    await client.invalidateQueries({ queryKey });
  });
  expect(hook.result.current.readings).toBeUndefined();
  expect(hook.result.current.zones).toBeUndefined();

  control.error = undefined;
  await act(async () => {
    await client.invalidateQueries({ queryKey });
  });
  await waitFor(() => {
    expect(hook.result.current.readings?.devices).toHaveLength(1);
    expect(hook.result.current.zones?.get('zone')).toBe(false);
  });
  hook.rerender(OTHER_WAREHOUSE);
  expect(hook.result.current.readings).toBeUndefined();
  expect(hook.result.current.zones).toBeUndefined();
  act(() => {
    client.setQueryData(['session', 'current', TEST_ORGANIZATION_ID, TEST_USER_ID], create(GetSessionResponseSchema));
  });
  hook.rerender(WAREHOUSE);
  expect(hook.result.current.readings).toBeUndefined();
  expect(control.calls).toBe(5);
});

it.each([[10, 2], [0, 1]])('refreshes visible readings at world speed %i without an alert event', async (timeScale, expectedCalls) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  const { control, hook } = mountSensors(timeScale);
  const advance = async (delayMs: number): Promise<void> => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(delayMs);
    });
  };
  await advance(5);
  await advance(5);
  expect(hook.result.current.readings?.devices).toHaveLength(1);

  control.deciCelsius = 55;
  await advance(6_000);
  await advance(5);
  expect(control.calls).toBe(expectedCalls);
  expect(hook.result.current.readings?.devices[0]?.channels[0]?.readings[0]?.value.value).toBe(timeScale === 0 ? 40 : 55);
});
