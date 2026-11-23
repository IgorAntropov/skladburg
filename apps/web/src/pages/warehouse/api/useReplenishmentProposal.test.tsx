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
import {
  inventoryChannel,
  marketChannel,
  organizationChannel,
} from '@skladburg/contracts/runtime';
import {
  ReplenishmentApprovalMode,
  ReplenishmentProposalService,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  cleanup,
  renderHook,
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

import { useReplenishmentProposal } from './useReplenishmentProposal';

const ORGANIZATION = 'f0000001-0000-4000-8000-000000000000';
const WAREHOUSE = '80000000-0000-4000-8000-000000000001';
const OTHER_WAREHOUSE = '80000000-0000-4000-8000-000000000002';
const PRODUCT = '80000000-0000-4000-8000-000000000003';
const START_WORLD_MS = Date.UTC(2026, 9, 12, 10);
const ARRIVAL_MS = START_WORLD_MS + 10_000;

const advance = async (delayMs: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(delayMs);
  });
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('refreshes on events and a world-clock deadline, clears stale quotes on errors and restores them on retry', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  const readWorldTime = (): number => START_WORLD_MS + performance.now() * 2;
  let isProposalUnavailable = false;
  let canViewDeals = true;
  const readProposal = vi.fn(() => {
    if (isProposalUnavailable) {
      throw new ConnectError('Unavailable', Code.Unavailable);
    }
    return {
      proposal: {
        activeDealId: canViewDeals ? 'a0000000-0000-4000-8000-000000000001' : undefined,
        approvalMode: canViewDeals ? ReplenishmentApprovalMode.AUTOMATIC : ReplenishmentApprovalMode.UNSPECIFIED,
        asOf: timestampFromMs(readWorldTime()),
        calculationToken: readWorldTime() < ARRIVAL_MS ? 'before' : 'after',
        nextRefreshAt: readWorldTime() < ARRIVAL_MS ? timestampFromMs(ARRIVAL_MS) : undefined,
        timeZone: 'Europe/Moscow',
      },
    };
  });
  let canViewMarket = true;
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({
          actingOrganizationId: ORGANIZATION,
          memberships: [{ organizationId: ORGANIZATION }],
          permissions: [
            { isOrganizationWide: true, permission: 'auto_order_view' },
            { permission: 'inventory_view', warehouseIds: [WAREHOUSE] },
            { permission: 'warehouse_view', warehouseIds: [WAREHOUSE] },
            ...(canViewDeals ? [{ isOrganizationWide: true, permission: 'deal_view' }] : []),
            ...(canViewMarket ? [{ isOrganizationWide: true, permission: 'marketplace_view' }] : []),
          ],
        }),
      });
      router.service(ClockService, { getWorldClock: () => ({ timeScale: 2, worldTime: timestampFromMs(readWorldTime()) }) });
      router.service(ReplenishmentProposalService, { getReplenishmentProposal: readProposal });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const { result } = renderHook(() => useReplenishmentProposal(WAREHOUSE, PRODUCT), { wrapper });
  await advance(5);
  await advance(5);
  expect(result.current.data?.proposal?.calculationToken).toBe('before');
  expect(readProposal).toHaveBeenCalledTimes(1);

  await act(async () => {
    await invalidateQueriesByChannel(client, inventoryChannel(OTHER_WAREHOUSE), new Set(['stockChanged']));
    await invalidateQueriesByChannel(client, inventoryChannel(WAREHOUSE), new Set(['stockChanged']));
    await invalidateQueriesByChannel(client, organizationChannel(ORGANIZATION), new Set(['replenishmentPolicyChanged']));
    await invalidateQueriesByChannel(client, marketChannel(), new Set(['listingsChanged']));
  });
  expect(readProposal).toHaveBeenCalledTimes(4);
  await advance(5_030);
  await advance(5);
  expect(result.current.data?.proposal?.calculationToken).toBe('after');
  expect(readProposal).toHaveBeenCalledTimes(5);

  isProposalUnavailable = true;
  await act(async () => {
    await invalidateQueriesByChannel(client, marketChannel(), new Set(['listingsChanged']));
  });
  await advance(5);
  expect(result.current.error).toMatchObject({ code: Code.Unavailable });
  expect(result.current.data).toBeUndefined();

  isProposalUnavailable = false;
  act(() => {
    result.current.refetch();
  });
  await advance(5);
  expect(result.current.error).toBeNull();
  expect(result.current.data?.proposal?.calculationToken).toBe('after');
  expect(readProposal).toHaveBeenCalledTimes(7);

  expect(result.current.data?.proposal?.approvalMode).toBe(ReplenishmentApprovalMode.AUTOMATIC);
  canViewDeals = false;
  await act(() => client.invalidateQueries({ queryKey: ['session'] }));
  await advance(5);
  await advance(5);
  expect(result.current.data?.proposal?.approvalMode).toBe(ReplenishmentApprovalMode.UNSPECIFIED);
  expect(result.current.data?.proposal?.activeDealId).toBeUndefined();
  expect(readProposal).toHaveBeenCalledTimes(8);

  canViewMarket = false;
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['session'] });
  });
  await advance(5);
  expect(result.current.data).toBeUndefined();
  expect(readProposal).toHaveBeenCalledTimes(8);
});
