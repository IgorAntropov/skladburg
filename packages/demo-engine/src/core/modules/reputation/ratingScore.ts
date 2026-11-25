import type { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import { fromBinary } from '@bufbuild/protobuf';
import { ProfileRatingSchema } from '@skladburg/contracts/reputation/v1/organization_rating';

import type { IStateReader } from '../../state/index';

import { profileRatingKey } from '../../state/ratingRecords';

export const readProfileRating = (read: IStateReader, organizationId: string, role: ProfileKind): number | undefined => {
  const record = read.get('profileRatings', profileRatingKey(organizationId, role));
  return record === undefined ? undefined : fromBinary(ProfileRatingSchema, record.bytes).scoreBasisPoints;
};

export const compareProfileRatings = (current: number | undefined, prev: number | undefined): number =>
  (prev ?? -1) - (current ?? -1);
