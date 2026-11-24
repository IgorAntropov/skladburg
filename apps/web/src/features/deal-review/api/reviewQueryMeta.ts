import { userChannel } from '@skladburg/contracts/runtime';

import type { ApiQueryMetaValue } from '@/shared/api';

import { createOrganizationQueryMeta } from '@/shared/api';

export const createReviewQueryMeta = (
  organizationId: string | undefined,
  userId: string | undefined,
): ApiQueryMetaValue => {
  const { channels, eventCases } = createOrganizationQueryMeta(organizationId, ['organizationReviewsChanged', 'userChanged']);

  return { channels: [...(channels ?? []), ...(userId === undefined ? [] : [userChannel(userId)])], eventCases };
};
