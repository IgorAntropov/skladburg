import type { GetReplenishmentProposalResponse } from '@skladburg/contracts/wms/v1/replenishment_proposal';
import type { UseQueryResult } from '@tanstack/react-query';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import {
  inventoryChannel,
  marketChannel,
  organizationChannel,
} from '@skladburg/contracts/runtime';
import { ReplenishmentProposalService } from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import { useCan } from '@/entities/session';
import {
  useActingContext,
  useApiClient,
} from '@/shared/api';
import {
  createWorldClockQueryOptions,
  projectWorldTime,
} from '@/widgets/top-bar';

import {
  readForecastRefreshInterval,
  readNextForecastDay,
} from '../model/warehouseForecastRefresh';
import { useCanViewReplenishmentProposal } from './useCanViewReplenishmentProposal';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

type ProposalQueryValue = Pick<UseQueryResult<GetReplenishmentProposalResponse>, 'data' | 'error' | 'isFetching'> & {
  refetch: () => void;
};

export const useReplenishmentProposal = (warehouseId: string, productId: string): ProposalQueryValue => {
  const api = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = useCanViewReplenishmentProposal(warehouseId) && organizationId !== undefined;
  const canViewDeals = useCan(PermissionCode.DEAL_VIEW, { kind: 'organization' });
  const { data: clock } = useQuery({ ...createWorldClockQueryOptions(api), enabled: canRead });
  const query = useQuery({
    gcTime: 0,
    meta: canRead
      ? {
          channels: [inventoryChannel(warehouseId), organizationChannel(organizationId), marketChannel()],
          eventCases: ['stockChanged', 'dealChanged', 'replenishmentPolicyChanged', 'listingsChanged', 'organizationRatingChanged'],
        }
      : undefined,
    queryFn: canRead
      ? ({ signal }) => api.service(ReplenishmentProposalService).getReplenishmentProposal({ productId, warehouseId }, { signal })
      : skipToken,
    queryKey: canRead
      ? [...warehouseWorkspaceKey({ organizationId, userId, warehouseId }), 'replenishment-proposal', productId, canViewDeals]
      : ['replenishment-proposal-disabled'],
    refetchInterval: ({ state }) => {
      const proposal = state.data?.proposal;
      if (proposal?.asOf === undefined || proposal.timeZone === '' || clock === undefined || state.status !== 'success') {
        return false;
      }
      const dayBoundary = readNextForecastDay(timestampMs(proposal.asOf), proposal.timeZone);
      const change = proposal.nextRefreshAt === undefined ? dayBoundary : Math.min(dayBoundary, timestampMs(proposal.nextRefreshAt));
      const { receivedAtMs, snapshot } = clock;
      return readForecastRefreshInterval(change, projectWorldTime(snapshot, receivedAtMs, performance.now()), snapshot.timeScale);
    },
    refetchOnWindowFocus: true,
  });

  return {
    data: canRead && query.error === null ? query.data : undefined,
    error: query.error,
    isFetching: query.isFetching,
    refetch: () => void query.refetch(),
  };
};
