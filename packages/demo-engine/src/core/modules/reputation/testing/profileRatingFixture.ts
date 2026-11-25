import {
  create,
  toBinary,
} from '@bufbuild/protobuf';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { ProfileRatingSchema } from '@skladburg/contracts/reputation/v1/organization_rating';

import type { IStateTransaction } from '../../../state/index';

import { profileRatingKey } from '../../../state/ratingRecords';

export const setTestProfileRating = (
  transaction: IStateTransaction, organizationId: string, role: ProfileKind, scoreBasisPoints: number,
): void => {
  const id = profileRatingKey(organizationId, role);
  transaction.put('profileRatings', {
    bytes: toBinary(ProfileRatingSchema, create(ProfileRatingSchema, { role, scoreBasisPoints, verificationLevel: 3 })),
    id,
    organizationId,
    revision: 1,
    verificationLevel: 3,
  });
};
