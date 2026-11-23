import type {
  ReactElement,
  ReactNode,
} from 'react';

import { create } from '@bufbuild/protobuf';
import { organizationChannel } from '@skladburg/contracts/runtime';
import {
  type GetReplenishmentPolicyResponse,
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicySchema,
  ReplenishmentPolicyService,
  type SetReplenishmentAutoApprovalRequest,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  renderHook,
  waitFor,
} from '@testing-library/react';
import {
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

import {
  useReplenishmentPolicy,
  useSetReplenishmentAutoApproval,
} from './useReplenishmentPolicy';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

const scope = { productId: '80000000-0000-4000-8000-000000000002', warehouseId: '80000000-0000-4000-8000-000000000001' };

it('shows only the confirmed policy, refreshes on deal changes and sends the displayed version and explicit intent', async () => {
  let current = create(ReplenishmentPolicySchema, {
    ...scope, autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF, organizationId: TEST_ORGANIZATION_ID, settings: {}, version: 1n,
  });
  let release: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const setMode = vi.fn(async ({ isEnabled }: SetReplenishmentAutoApprovalRequest) => {
    const confirmed = create(ReplenishmentPolicySchema, {
      ...current,
      autoApprovalStatus: isEnabled ? ReplenishmentAutoApprovalStatus.ENABLED : ReplenishmentAutoApprovalStatus.OFF,
      version: 2n,
    });
    current = confirmed;
    await pending;
    return { policy: confirmed };
  });
  const runtime = createTestRuntime({
    routes: router => router.service(ReplenishmentPolicyService, {
      getReplenishmentPolicy: () => ({ policy: current }), setReplenishmentAutoApproval: setMode,
    }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}><QueryClientProvider client={client}>{children}</QueryClientProvider></ApiRuntimeProvider>
  );
  const { result } = renderHook(() => {
    const query = useReplenishmentPolicy(scope);
    const command = useSetReplenishmentAutoApproval(scope, query.data?.policy?.version ?? 0n, true);
    return { command, query };
  }, { wrapper });
  await waitFor(() => {
    expect(result.current.query.data?.policy?.version).toBe(1n);
  });
  act(() => {
    result.current.command.run();
  });
  await waitFor(() => {
    expect(setMode).toHaveBeenCalledWith(expect.objectContaining({
      ...scope, expectedVersion: 1n, isEnabled: true,
    }), expect.anything());
  });
  expect(setMode.mock.calls[0]?.[0].idempotencyKey).toMatch(/^[\da-f-]{36}$/u);
  expect(result.current.query.data?.policy?.autoApprovalStatus).toBe(ReplenishmentAutoApprovalStatus.OFF);
  await act(() => invalidateQueriesByChannel(client, organizationChannel(TEST_ORGANIZATION_ID), new Set(['replenishmentPolicyChanged'])));
  await waitFor(() => {
    expect(result.current.query.data?.policy?.autoApprovalStatus).toBe(ReplenishmentAutoApprovalStatus.ENABLED);
  });
  current = create(ReplenishmentPolicySchema, {
    ...current, autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION,
  });
  await act(() => invalidateQueriesByChannel(client, organizationChannel(TEST_ORGANIZATION_ID), new Set(['dealChanged'])));
  await waitFor(() => {
    expect(result.current.query.data?.policy?.autoApprovalStatus).toBe(ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION);
  });
  const key = [
    ...warehouseWorkspaceKey({ ...scope, organizationId: TEST_ORGANIZATION_ID, userId: TEST_USER_ID }),
    'replenishment-policy', scope.productId,
  ];
  const observed: (ReplenishmentAutoApprovalStatus | undefined)[] = [];
  const unsubscribe = client.getQueryCache().subscribe(() => {
    observed.push(client.getQueryData<GetReplenishmentPolicyResponse>(key)?.policy?.autoApprovalStatus);
  });
  await act(async () => {
    release?.();
    await pending;
  });
  await waitFor(() => {
    expect(result.current.command.isPending).toBe(false);
  });
  unsubscribe();
  expect(observed).not.toContain(ReplenishmentAutoApprovalStatus.ENABLED);
  expect(setMode).toHaveBeenCalledTimes(1);
});
