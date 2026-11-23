import type { ReactElement } from 'react';

import { create } from '@bufbuild/protobuf';
import { AccessService } from '@skladburg/contracts/access/v1/access';
import {
  ReplenishmentAutoApprovalStatus,
  type ReplenishmentPolicy,
  ReplenishmentPolicySchema,
  ReplenishmentPolicyService,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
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
} from '@/shared/api/index.testing';
import { withTestLocalizer } from '@/shared/i18n/index.testing';

import { WarehouseReplenishmentAutoApproval } from './WarehouseReplenishmentAutoApproval';

afterEach(cleanup);

it('lets a policy manager revoke a stopped delegation without the right to send another order', async () => {
  const policy = create(ReplenishmentPolicySchema, {
    autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION,
    organizationId: TEST_ORGANIZATION_ID,
    productId: '80000000-0000-4000-8000-000000000002',
    settings: { autoApprovalLimit: { amountMinor: 5_796_000n, currencyCode: 'RUB' } },
    version: 3n,
    warehouseId: '80000000-0000-4000-8000-000000000001',
  });
  const updatedPolicy = { ...policy, autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF, version: 4n };
  const setMode = vi.fn(() => ({ policy: updatedPolicy }));
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({
          actingOrganizationId: TEST_ORGANIZATION_ID,
          memberships: [{ organizationId: TEST_ORGANIZATION_ID }],
          permissions: [
            { isOrganizationWide: true, permission: 'auto_order_manage' },
            { isOrganizationWide: true, permission: 'auto_order_view' },
            { permission: 'warehouse_view', warehouseIds: [policy.warehouseId] },
          ],
        }),
      });
      router.service(ReplenishmentPolicyService, { setReplenishmentAutoApproval: setMode });
    },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const renderApproval = (current: ReplenishmentPolicy): ReactElement => withTestLocalizer(
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={queryClient}>
        <WarehouseReplenishmentAutoApproval hasReadError={false} isRefreshing={false} onRefresh={vi.fn()} policy={current} />
      </QueryClientProvider>
    </ApiRuntimeProvider>,
  );
  const { rerender } = render(renderApproval(policy));
  const disable = await screen.findByTestId('warehouse-supply-policy-auto-approval-disable');
  expect(screen.queryByTestId('warehouse-supply-policy-auto-approval-toggle')).toBeNull();
  fireEvent.click(disable);
  await waitFor(() => {
    expect(setMode).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 3n, isEnabled: false }), expect.anything());
  });
  rerender(renderApproval(updatedPolicy));
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 4 }));
});
