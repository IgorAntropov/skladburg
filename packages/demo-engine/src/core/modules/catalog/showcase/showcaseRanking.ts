import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type { IStateReader } from '../../../state/index';

import { readProfileRating } from '../../reputation/ratingScore';

export { paginateOrdered } from '../../orderedPagination';
export { compareProfileRatings } from '../../reputation/ratingScore';

export const createSupplierRatingReader = (read: IStateReader): ((organizationId: string) => number | undefined) => {
  const scores = new Map<string, number | undefined>();
  return (organizationId) => {
    if (!scores.has(organizationId)) {
      scores.set(organizationId, readProfileRating(read, organizationId, ProfileKind.SUPPLIER));
    }
    return scores.get(organizationId);
  };
};
