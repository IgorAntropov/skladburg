import type {
  ReactElement,
  ReactNode,
} from 'react';

import {
  Code,
  ConnectError,
} from '@connectrpc/connect';
import { AccessService } from '@skladburg/contracts/access/v1/access';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { OrganizationShowcaseService } from '@skladburg/contracts/organization/v1/showcase';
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
} from 'vitest';

import { ApiRuntimeProvider } from '@/shared/api';
import { createTestRuntime } from '@/shared/api/index.testing';

import { useReplenishmentPolicyPartners } from './useReplenishmentPolicyPartners';

afterEach(cleanup);

it('hides previously loaded partners when the request or the current grant denies access', async () => {
  let hasNetworkView = true;
  let deniesDirectory = false;
  const runtime = createTestRuntime({
    routes: (router) => {
      router.service(AccessService, {
        getSession: () => ({ permissions: hasNetworkView ? [{ isOrganizationWide: true, permission: 'network_view' }] : [] }),
      });
      router.service(OrganizationShowcaseService, {
        listOrganizationShowcases: ({ profileKind }) => {
          if (deniesDirectory) {
            throw new ConnectError('Directory denied', Code.PermissionDenied);
          }
          return { organizations: [{ id: String(profileKind), name: 'Displayed partner' }] };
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
  const { result } = renderHook(() => useReplenishmentPolicyPartners(true), { wrapper });
  const expectDirectory = (): void => {
    expect(result.current.data?.carriers[0]?.id).toBe(String(ProfileKind.CARRIER));
  };
  await waitFor(expectDirectory);

  deniesDirectory = true;
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => {
    expect(result.current.data).toBeUndefined();
  });

  deniesDirectory = false;
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(expectDirectory);

  hasNetworkView = false;
  await act(() => client.invalidateQueries());
  await waitFor(() => {
    expect(result.current.canRead).toBe(false);
  });
  expect(result.current.data).toBeUndefined();
});
