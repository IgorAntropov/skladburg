import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  Organization,
  ProfileKind,
} from '@skladburg/contracts/organization/v1/organization';
import type {
  ProfileRating,
  RatingMetricSchema,
  RatingPolicy,
} from '@skladburg/contracts/reputation/v1/organization_rating';

import { create } from '@bufbuild/protobuf';
import {
  ProfileRatingSchema,
  RatingMetricKind,
  RatingPolicySchema,
} from '@skladburg/contracts/reputation/v1/organization_rating';

import type { IStateReader } from '../../state/index';

import { collectRatingFacts } from './ratingFacts';

export const RATING_POLICY: RatingPolicy = create(RatingPolicySchema, {
  minSampleCount: 3,
  reliableBaseVerificationLevel: 3,
  reliableMinClosedDealCount: 3,
  reliableScoreBasisPoints: 8000,
  responseWindowHours: 24,
});

const RATING_METRICS = [
  { key: 'delivery', kind: RatingMetricKind.DELIVERY_ON_TIME, weightPercent: 30 },
  { key: 'receipt', kind: RatingMetricKind.RECEIPT_WITHOUT_DISCREPANCIES, weightPercent: 25 },
  { key: 'response', kind: RatingMetricKind.RESPONSE_WITHIN_DAY, weightPercent: 20 },
  { key: 'reviews', kind: RatingMetricKind.REVIEWS, weightPercent: 25 },
] as const;

export const calculateProfileRating = (read: IStateReader, organization: Organization, role: ProfileKind): ProfileRating => {
  const facts = collectRatingFacts(read, organization.id, role, RATING_POLICY.responseWindowHours);
  const metrics: MessageInitShape<typeof RatingMetricSchema>[] = [];
  let hasMeasuredOperations = false;
  let weightTotal = 0;
  let weightedScore = 0;
  for (const { key, kind, weightPercent } of RATING_METRICS) {
    const { sampleCount, totalBasisPoints } = facts[key];
    const score = sampleCount === 0 ? undefined : totalBasisPoints / sampleCount;
    if (score !== undefined && sampleCount >= RATING_POLICY.minSampleCount) {
      hasMeasuredOperations ||= kind !== RatingMetricKind.REVIEWS;
      weightTotal += weightPercent;
      weightedScore += weightPercent * score;
    }

    metrics.push({ kind, sampleCount, scoreBasisPoints: score === undefined ? undefined : Math.round(score), weightPercent });
  }

  const { closedDealCount, openDisputeCount, pastDisputeCount } = facts;
  const scoreBasisPoints = hasMeasuredOperations ? Math.round(weightedScore / weightTotal) : undefined;
  const configuredLevel = organization.profiles.find(profile => profile.kind === role)?.verificationLevel ?? 0;
  const baseLevel = Math.min(Math.max(configuredLevel, 0), RATING_POLICY.reliableBaseVerificationLevel);
  const isReliable = baseLevel === RATING_POLICY.reliableBaseVerificationLevel
    && closedDealCount >= RATING_POLICY.reliableMinClosedDealCount && openDisputeCount === 0
    && scoreBasisPoints !== undefined && scoreBasisPoints >= RATING_POLICY.reliableScoreBasisPoints;

  return create(ProfileRatingSchema, {
    closedDealCount,
    metrics,
    openDisputeCount,
    pastDisputeCount,
    role,
    scoreBasisPoints,
    verificationLevel: isReliable ? baseLevel + 1 : baseLevel,
  });
};
