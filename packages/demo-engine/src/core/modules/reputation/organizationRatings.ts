import type { Organization } from '@skladburg/contracts/organization/v1/organization';

import {
  create,
  equals,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { OrganizationRatingChangedSchema } from '@skladburg/contracts/event/v1/event';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  ProfileRatingSchema,
  RatingChangeReason,
  RatingChangeSchema,
} from '@skladburg/contracts/reputation/v1/organization_rating';
import {
  marketChannel,
  organizationChannel,
} from '@skladburg/contracts/runtime';

import type {
  IStateReader,
  IStateTransaction,
  TableName,
} from '../../state/index';
import type { IEventOutbox } from '../moduleRuntime';

import { profileRatingKey } from '../../state/ratingRecords';
import {
  isOrganizationVerified,
  isProfileVerified,
} from '../../visibility/index';
import { readTripForDeal } from '../logistics/tripRecords';
import { calculateProfileRating } from './profileRating';

interface RatingChangesValue {
  hasLevelChange: boolean;
  hasRatingChange: boolean;
  hasSupplierScoreChange: boolean;
}

type RatingSourceChangesValue = ReadonlyMap<TableName, readonly string[]>;

const writeProfileRatings = (
  transaction: IStateTransaction, organization: Organization, reason: RatingChangeReason,
): RatingChangesValue => {
  let hasLevelChange = false;
  let hasRatingChange = false;
  let hasSupplierScoreChange = false;
  for (const { kind, verificationLevel: baseLevel } of organization.profiles) {
    if (kind === ProfileKind.UNSPECIFIED) {
      continue;
    }
    const organizationId = organization.id;
    const id = profileRatingKey(organizationId, kind);
    const record = transaction.get('profileRatings', id);
    const previous = record === undefined ? undefined : fromBinary(ProfileRatingSchema, record.bytes);
    const rating = calculateProfileRating(transaction, organization, kind);
    const hasEvidence = rating.closedDealCount > 0 || rating.openDisputeCount > 0
      || rating.metrics.some(metric => metric.sampleCount > 0);
    if (previous === undefined ? !hasEvidence : equals(ProfileRatingSchema, previous, rating)) {
      continue;
    }

    const { scoreBasisPoints, verificationLevel } = rating;
    const revision = (record?.revision ?? 0) + 1;
    const changeId = `${id}:${String(revision)}`;
    const occurredAtMs = transaction.worldTimeMs;
    const change = create(RatingChangeSchema, {
      id: changeId,
      occurredAt: timestampFromMs(occurredAtMs),
      previousScoreBasisPoints: previous?.scoreBasisPoints,
      previousVerificationLevel: previous?.verificationLevel,
      reason,
      role: kind,
      scoreBasisPoints,
      verificationLevel,
    });
    transaction.put('profileRatings', { bytes: toBinary(ProfileRatingSchema, rating), id, organizationId, revision, verificationLevel });
    transaction.put('ratingChanges', { bytes: toBinary(RatingChangeSchema, change), id: changeId, organizationId, revision });
    hasLevelChange ||= verificationLevel !== (previous?.verificationLevel ?? Math.min(baseLevel, 3));
    hasRatingChange = true;
    hasSupplierScoreChange ||= kind === ProfileKind.SUPPLIER && scoreBasisPoints !== previous?.scoreBasisPoints
      && isProfileVerified(organization, ProfileKind.SUPPLIER);
  }

  return { hasLevelChange, hasRatingChange, hasSupplierScoreChange };
};

export const initializeOrganizationRatings = (transaction: IStateTransaction): void => {
  for (const organization of transaction.list('organizations')) {
    writeProfileRatings(transaction, organization, RatingChangeReason.INITIAL);
  }
};

const findChangedOrganizations = (read: IStateReader, changes: RatingSourceChangesValue): Map<string, RatingChangeReason> => {
  const affected = new Map<string, RatingChangeReason>();
  for (const organizationId of changes.get('organizations') ?? []) {
    affected.set(organizationId, RatingChangeReason.VERIFICATION_CHANGED);
  }
  for (const id of changes.get('deals') ?? []) {
    const deal = read.get('deals', id);
    if (deal !== undefined) {
      affected.set(deal.customerOrganizationId, RatingChangeReason.DEAL_FACTS_CHANGED);
      affected.set(deal.supplierOrganizationId, RatingChangeReason.DEAL_FACTS_CHANGED);
    }
    const carrierId = readTripForDeal(read, id)?.transportOrder?.carrierOrganizationId;
    if (carrierId !== undefined) {
      affected.set(carrierId, RatingChangeReason.DEAL_FACTS_CHANGED);
    }
  }
  for (const id of changes.get('trips') ?? []) {
    const carrierId = read.get('trips', id)?.transportOrder?.carrierOrganizationId;
    if (carrierId !== undefined) {
      affected.set(carrierId, RatingChangeReason.DEAL_FACTS_CHANGED);
    }
  }
  for (const id of changes.get('dealReviews') ?? []) {
    const targetId = read.get('dealReviews', id)?.targetOrganizationId;
    if (targetId !== undefined) {
      affected.set(targetId, RatingChangeReason.REVIEW_PUBLISHED);
    }
  }

  return affected;
};

export const updateOrganizationRatings = (
  transaction: IStateTransaction, previous: IStateReader, changes: RatingSourceChangesValue, outbox: IEventOutbox,
): void => {
  const affected = findChangedOrganizations(previous, changes);
  for (const [organizationId, reason] of findChangedOrganizations(transaction, changes)) {
    affected.set(organizationId, reason);
  }
  const updated = new Set<string>();
  let hasMarketChange = false;
  for (const [organizationId, reason] of affected) {
    const organization = transaction.get('organizations', organizationId);
    if (organization !== undefined) {
      const changes = writeProfileRatings(transaction, organization, reason);
      if (changes.hasRatingChange) {
        updated.add(organizationId);
      }
      hasMarketChange ||= changes.hasLevelChange || changes.hasSupplierScoreChange;
    }
  }
  if (updated.size > 0) {
    const payload = { case: 'organizationRatingChanged', value: create(OrganizationRatingChangedSchema) } as const;
    for (const organization of transaction.list('organizations')) {
      if (updated.has(organization.id) || isOrganizationVerified(organization)) {
        outbox.add(transaction, organizationChannel(organization.id), payload);
      }
    }
    if (hasMarketChange) {
      outbox.add(transaction, marketChannel(), payload);
    }
  }
};
