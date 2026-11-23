import type {
  ReactElement,
  ReactNode,
} from 'react';

import { AccessService } from '@skladburg/contracts/access/v1/access';
import { NotificationService } from '@skladburg/contracts/notification/v1/notification';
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

import { ApiRuntimeProvider } from '@/shared/api';
import { createTestRuntime } from '@/shared/api/index.testing';

import { useVisibleNotificationsQuery } from './useVisibleNotificationsQuery';

const ORGANIZATION_ID = 'f0000001-0000-4000-8000-000000000000';
const WAREHOUSE_ID = '80000000-0000-4000-8000-000000000001';
const PRODUCT_ID = '80000000-0000-4000-8000-000000000002';

it('hides a cached proposal and its unread badge when access to its warehouse is revoked', async () => {
  let hasInventory = true;
  const list = vi.fn(() => ({
    notifications: [
      {
        id: 'proposal',
        params: { case: 'replenishmentProposalReady' as const, value: { productId: PRODUCT_ID, warehouseId: WAREHOUSE_ID } },
      },
      { id: 'ordinary' },
    ],
    unreadCount: 2,
  }));
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({
          actingOrganizationId: ORGANIZATION_ID,
          memberships: [{ organizationId: ORGANIZATION_ID }],
          permissions: [
            { isOrganizationWide: true, permission: 'auto_order_view' },
            { isOrganizationWide: true, permission: 'marketplace_view' },
            { permission: 'warehouse_view', warehouseIds: [WAREHOUSE_ID] },
            ...(hasInventory ? [{ permission: 'inventory_view', warehouseIds: [WAREHOUSE_ID] }] : []),
          ],
        }),
      });
      router.service(NotificationService, { listNotifications: list });
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const { result } = renderHook(useVisibleNotificationsQuery, { wrapper });
  await waitFor(() => {
    expect(result.current.data?.notifications.map(notification => notification.id)).toEqual(['proposal', 'ordinary']);
  });

  hasInventory = false;
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['session'] });
  });

  await waitFor(() => {
    expect(result.current.data?.notifications.map(notification => notification.id)).toEqual(['ordinary']);
    expect(result.current.data?.unreadCount).toBe(1);
  });
  expect(list).toHaveBeenCalledTimes(1);
});
