import { userChannel } from '@skladburg/contracts/runtime';

import type { ApiQueryMetaValue } from '@/shared/api';

import { createOrganizationQueryMeta } from '@/shared/api';

export const createRatingQueryMeta = (organizationId: string | undefined, userId: string | undefined): ApiQueryMetaValue => {
  const { channels, eventCases } = createOrganizationQueryMeta(organizationId, ['organizationRatingChanged', 'userChanged']);

  return { channels: [...(channels ?? []), ...(userId === undefined ? [] : [userChannel(userId)])], eventCases };
};
