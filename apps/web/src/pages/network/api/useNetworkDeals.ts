import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { UseQueryResult } from '@tanstack/react-query';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { useQuery } from '@tanstack/react-query';

import { createDealsQueryOptions } from '@/entities/deal';
import { useCan } from '@/entities/session';
import {
  useActingContext,
  useApiClient,
} from '@/shared/api';

interface NetworkDealsStateValue {
  canView: boolean;
  query: UseQueryResult<Deal[]>;
}

export const useNetworkDeals = (): NetworkDealsStateValue => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const hasPermission = useCan(PermissionCode.DEAL_VIEW, { kind: 'organization' });
  const canView = hasPermission && organizationId !== undefined && userId !== undefined;
  const query = useQuery(createDealsQueryOptions({ client, organizationId, userId }, canView));

  return { canView, query };
};
