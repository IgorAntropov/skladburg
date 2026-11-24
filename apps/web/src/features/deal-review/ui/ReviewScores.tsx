import type { ReviewRatings } from '@skladburg/contracts/reputation/v1/reputation';
import type { ReactElement } from 'react';

import { useI18n } from '@/shared/i18n';

import type { ReviewTranslate } from '../i18n/reviewSection';
import type { ReviewRatingFieldValue } from '../model/reviewFields';

import { REVIEW_FIELDS } from '../model/reviewFields';

interface ReviewScoresProps {
  ratings: ReviewRatings;
  t: ReviewTranslate;
}

type ReviewScoreValue = [ReviewRatingFieldValue, number];

const readScores = ({ value }: ReviewRatings): ReviewScoreValue[] => {
  switch (value.case) {
    case 'carrier':
      return REVIEW_FIELDS.carrier.map(field => [field, value.value[field]]);
    case 'customer':
      return REVIEW_FIELDS.customer.map(field => [field, value.value[field]]);
    case 'supplier':
      return REVIEW_FIELDS.supplier.map(field => [field, value.value[field]]);
    case undefined:
      return [];
  }
};

export const ReviewScores = ({ ratings, t }: ReviewScoresProps): null | ReactElement => {
  const { formatNumber } = useI18n();
  const scores = readScores(ratings);

  if (scores.length === 0) {
    return null;
  }

  return (
    <dl className="flex min-w-0 flex-col gap-1 text-sm">
      {scores.map(([field, score]) => (
        <div className="flex justify-between gap-3" data-testid={`review-score-${field}`} data-value={score} key={field}>
          <dt className="text-on-panel-muted">{t(`review.${field}`)}</dt>
          <dd className="shrink-0 font-semibold tabular-nums">{t('review.score', { value: formatNumber(score) })}</dd>
        </div>
      ))}
    </dl>
  );
};
