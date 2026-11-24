import { fromBinary } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  ProfileRatingSchema,
  RatingChangeReason,
  RatingChangeSchema,
} from '@skladburg/contracts/reputation/v1/organization_rating';
import { deepStrictEqual } from 'node:assert/strict';
import { expect } from 'vitest';

import type { EngineSnapshotValue } from '../../ports/index';

import { TABLE_DEFINITIONS } from '../../state/index';

export const withoutRatingHistory = (snapshot: EngineSnapshotValue): EngineSnapshotValue => ({
  ...snapshot,
  collections: { ...snapshot.collections, profileRatings: new Map(), ratingChanges: new Map() },
});

export const expectInitialRatingBackfill = (current: EngineSnapshotValue | undefined, previous: EngineSnapshotValue): void => {
  if (current === undefined) {
    throw new Error('Missing migrated world');
  }
  deepStrictEqual(withoutRatingHistory(current), withoutRatingHistory(previous));

  const { profileRatings, ratingChanges } = current.collections;
  expect(profileRatings.size).toBeGreaterThan(0);
  expect(ratingChanges.size).toBe(profileRatings.size);
  for (const [id, storedRating] of profileRatings) {
    const record = TABLE_DEFINITIONS.profileRatings.decode(storedRating);
    const rating = fromBinary(ProfileRatingSchema, record.bytes);
    const changeId = `${id}:1`;
    const storedChange = ratingChanges.get(changeId);
    if (storedChange === undefined) {
      throw new Error('Missing initial rating change');
    }
    const changeRecord = TABLE_DEFINITIONS.ratingChanges.decode(storedChange);
    const change = fromBinary(RatingChangeSchema, changeRecord.bytes);
    expect(changeRecord).toMatchObject({ organizationId: record.organizationId, revision: 1 });
    expect(record.revision).toBe(1);
    expect(change).toMatchObject({
      id: changeId,
      occurredAt: timestampFromMs(current.meta.worldTimeMs),
      reason: RatingChangeReason.INITIAL,
      role: rating.role,
      verificationLevel: rating.verificationLevel,
    });
    expect(change.scoreBasisPoints).toBe(rating.scoreBasisPoints);
    expect(change.previousScoreBasisPoints).toBeUndefined();
    expect(change.previousVerificationLevel).toBeUndefined();
  }
};
