import type { Deal } from '@skladburg/contracts/deal/v1/deal';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';

import { compareIds } from '../../state/table';

export const isSuccessfullyClosedDeal = (deal: Deal): boolean =>
  deal.status === DealStatus.CLOSED && !deal.transitions.some(transition => transition.to === DealStatus.CLAIM);

const closedAt = (deal: Deal): number => {
  const timestamp = deal.transitions.findLast(transition => transition.to === DealStatus.CLOSED)?.at ?? deal.updatedAt;
  return timestamp === undefined ? 0 : timestampMs(timestamp);
};

export const compareRecentlyClosedDeals = (current: Deal, prev: Deal): number =>
  closedAt(prev) - closedAt(current) || compareIds(current.id, prev.id);
