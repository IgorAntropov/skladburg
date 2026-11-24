import type { OrganizationShowcase } from '@skladburg/contracts/organization/v1/showcase';
import type { UseQueryResult } from '@tanstack/react-query';

import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import {
  createOrganizationQueryMeta,
  getOrganizationScope,
  useActingContext,
  useApiClient,
} from '@/shared/api';

import type { OrganizationDirectoryFilterValue } from '../../model/organizationDirectoryFilter';

import { organizationShowcaseKeys } from '../organizationShowcaseKeys';
import { fetchOrganizationShowcases } from './fetchOrganizationShowcases';

const SHOWCASE_STALE_TIME_MS = 30_000;

export const useOrganizationShowcasesQuery = (
  filter: OrganizationDirectoryFilterValue,
): UseQueryResult<readonly OrganizationShowcase[]> => {
  const client = useApiClient();
  const { organizationId } = useActingContext();
  const organizationScope = getOrganizationScope(organizationId);

  return useQuery({
    meta: createOrganizationQueryMeta(organizationId, ['organizationRatingChanged']),
    placeholderData: (previous, query) => query?.queryKey[2] === organizationScope ? previous : undefined,
    queryFn: organizationId === undefined
      ? skipToken
      : (): Promise<readonly OrganizationShowcase[]> => fetchOrganizationShowcases(client, filter),
    queryKey: organizationShowcaseKeys.list(organizationScope, filter),
    staleTime: SHOWCASE_STALE_TIME_MS,
  });
};
