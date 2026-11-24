import type { ReviewRatings } from '@skladburg/contracts/reputation/v1/reputation';

export type ReviewRatingKindValue = Exclude<ReviewRatings['value']['case'], undefined>;

export const REVIEW_FIELDS = {
  carrier: ['cargoSafety', 'punctuality'],
  customer: ['acceptanceSpeed', 'paymentSpeed'],
  supplier: ['quality', 'timeliness', 'documents'],
} as const satisfies Record<ReviewRatingKindValue, readonly string[]>;

export type ReviewRatingFieldValue = (typeof REVIEW_FIELDS)[ReviewRatingKindValue][number];
