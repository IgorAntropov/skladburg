import { marketChannel } from '@skladburg/contracts/runtime';

import type { ApiQueryMetaValue } from '@/shared/api';

import { createOrganizationQueryMeta } from '@/shared/api';

export const createShowcaseQueryMeta = (): ApiQueryMetaValue => ({
  channels: [marketChannel()],
  eventCases: ['listingsChanged', 'organizationRatingChanged'],
});

export const createOwnListingQueryMeta = (organizationId: string | undefined): ApiQueryMetaValue => (
  createOrganizationQueryMeta(organizationId, ['listingsChanged'])
);
