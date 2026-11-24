import type { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type { StoredRecordValue } from '../ports/index';
import type { IStateReader } from './stateReader';

export interface ProfileRatingRecordValue extends RatingChangeRecordValue {
  verificationLevel: number;
}

export interface RatingChangeRecordValue {
  bytes: Uint8Array;
  id: string;
  organizationId: string;
  revision: number;
}

export const parseRatingChangeRecord = (record: StoredRecordValue): RatingChangeRecordValue => {
  if (record instanceof Uint8Array) {
    throw new TypeError('Invalid rating record');
  }
  const { bytes, id, organizationId, revision } = record;
  if (!(bytes instanceof Uint8Array) || typeof id !== 'string' || typeof organizationId !== 'string'
    || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) {
    throw new TypeError('Invalid rating record');
  }

  return { bytes, id, organizationId, revision };
};

export const parseProfileRatingRecord = (record: StoredRecordValue): ProfileRatingRecordValue => {
  const base = parseRatingChangeRecord(record);
  const level = record instanceof Uint8Array ? undefined : record.verificationLevel;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 4) {
    throw new TypeError('Invalid rating record');
  }

  return { ...base, verificationLevel: level };
};

export const profileRatingKey = (organizationId: string, role: ProfileKind): string => `${organizationId}:${String(role)}`;

export const effectiveVerificationLevel = (
  read: IStateReader, organizationId: string, role: ProfileKind, administrativeLevel: number,
): number => read.get('profileRatings', profileRatingKey(organizationId, role))?.verificationLevel ?? Math.min(administrativeLevel, 3);
