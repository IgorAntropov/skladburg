import type { OrganizationShowcase } from '@skladburg/contracts/organization/v1/showcase';
import type { UseQueryResult } from '@tanstack/react-query';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import {
  collectPages,
  getOrganizationScope,
  isReadAccessDenied,
  useActingContext,
  useApiClient,
} from '@/shared/api';

interface ReplenishmentPolicyPartnersQueryValue
  extends Pick<UseQueryResult<ReplenishmentPolicyPartnersValue>, 'isError' | 'isFetching' | 'refetch'> {
  canRead: boolean;
  data: ReplenishmentPolicyPartnersValue | undefined;
}

interface ReplenishmentPolicyPartnersValue {
  carriers: readonly OrganizationShowcase[];
  suppliers: readonly OrganizationShowcase[];
}

export const useReplenishmentPolicyPartners = (
  isEnabled: boolean,
): ReplenishmentPolicyPartnersQueryValue => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const session = useSessionQuery();
  const canRead = organizationId !== undefined && userId !== undefined && !isReadAccessDenied(session.error)
    && isPermissionGranted(session.data?.permissions ?? [], PermissionCode.NETWORK_VIEW, { kind: 'organization' });

  const query = useQuery({
    meta: { channels: [] },
    queryFn: isEnabled && canRead
      ? async ({ signal }) => {
        const { OrganizationShowcaseService } = await import('@skladburg/contracts/organization/v1/showcase');
        const service = client.service(OrganizationShowcaseService);
        const read = (profileKind: ProfileKind): Promise<OrganizationShowcase[]> => collectPages(async (page) => {
          const { organizations, page: response } = await service.listOrganizationShowcases({
            minVerificationLevel: 1, page, profileKind,
          }, { signal });
          return {
            items: organizations.filter(organization => organization.id !== organizationId),
            nextPageToken: response?.nextPageToken ?? '',
          };
        });
        const [carriers, suppliers] = await Promise.all([read(ProfileKind.CARRIER), read(ProfileKind.SUPPLIER)]);
        return { carriers, suppliers };
      }
      : skipToken,
    queryKey: ['replenishment-policy-partners', getOrganizationScope(organizationId), userId],
    staleTime: 30_000,
  });
  return {
    canRead,
    data: canRead && !isReadAccessDenied(query.error) ? query.data : undefined,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
};
