import { useI18n } from '@/shared/i18n';

import type { RatingTranslate } from '../../i18n/organization-rating/ratingSection';

export const useRatingScoreText = (t: RatingTranslate): ((scoreBasisPoints: number | undefined) => string) => {
  const { formatNumber } = useI18n();

  return scoreBasisPoints => scoreBasisPoints === undefined
    ? t('organizationRating.unknownScore')
    : t('organizationRating.score', { score: formatNumber(scoreBasisPoints / 100, { maximumFractionDigits: 2 }) });
};
