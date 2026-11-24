import type { FormRulesValue } from '@skladburg/contracts/forms';
import type {
  DealReviewCounterparty,
  ReviewRatings,
} from '@skladburg/contracts/reputation/v1/reputation';

import { create } from '@bufbuild/protobuf';
import {
  CarrierReviewRatingsFormRules,
  CustomerReviewRatingsFormRules,
  SupplierReviewRatingsFormRules,
} from '@skladburg/contracts/forms/reputation/v1/reputation';
import {
  ReputationService,
  ReviewRatingsSchema,
} from '@skladburg/contracts/reputation/v1/reputation';

import type { CommandFormValue } from '@/shared/lib/form';

import { useApiClient } from '@/shared/api';
import { useCommandForm } from '@/shared/lib/form';

import type {
  ReviewRatingFieldValue,
  ReviewRatingKindValue,
} from '../../model/reviewFields';

import { REVIEW_FIELDS } from '../../model/reviewFields';
import { createDealReviewMethod } from '../useDealReviewContext';

interface PublishDealReviewOptionsValue {
  dealId: string;
  kind: ReviewRatingKindValue;
  onPublished: (counterparty: DealReviewCounterparty) => void;
  organizationId: string;
}
type ReviewDraftValue = Partial<Record<ReviewRatingFieldValue, string>>;

type ReviewScoresValue = Partial<Record<ReviewRatingFieldValue, number>>;

const requireRatings = ({ fields }: FormRulesValue): FormRulesValue => ({
  fields: Object.fromEntries(Object.entries(fields).map(([name, rule]) => [name, { ...rule, isRequired: true }])),
});

const RULES_BY_KIND = {
  carrier: requireRatings(CarrierReviewRatingsFormRules),
  customer: requireRatings(CustomerReviewRatingsFormRules),
  supplier: requireRatings(SupplierReviewRatingsFormRules),
} satisfies Record<ReviewRatingKindValue, FormRulesValue>;

const createRatings = (kind: ReviewRatingKindValue, scores: ReviewScoresValue): ReviewRatings => {
  switch (kind) {
    case 'carrier':
      return create(ReviewRatingsSchema, { value: { case: kind, value: scores } });
    case 'customer':
      return create(ReviewRatingsSchema, { value: { case: kind, value: scores } });
    case 'supplier':
      return create(ReviewRatingsSchema, { value: { case: kind, value: scores } });
  }
};

const readRatingFieldPath = (path: string): string => path.replace(/^ratings\.(carrier|customer|supplier)\./u, '');

export const usePublishDealReview = ({
  dealId,
  kind,
  onPublished,
  organizationId,
}: PublishDealReviewOptionsValue): CommandFormValue<ReviewDraftValue> => {
  const client = useApiClient();

  return useCommandForm<ReviewDraftValue, DealReviewCounterparty, ReviewScoresValue>({
    defaultValues: Object.fromEntries(REVIEW_FIELDS[kind].map(field => [field, ''])),
    execute: async (scores, idempotencyKey) => {
      const { counterparty } = await client.service(ReputationService).createDealReview({
        dealId,
        idempotencyKey,
        ratings: createRatings(kind, scores),
        targetOrganizationId: organizationId,
      });
      if (counterparty?.submittedRatings === undefined || counterparty.organizationId !== organizationId) {
        throw new Error('The server did not return the published review');
      }
      return counterparty;
    },
    mapViolationPath: readRatingFieldPath,
    method: createDealReviewMethod,
    onSuccess: onPublished,
    rules: RULES_BY_KIND[kind],
  });
};
