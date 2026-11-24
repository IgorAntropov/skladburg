import type {
  ProfileRating,
  RatingMetric,
  RatingPolicy,
} from '@skladburg/contracts/reputation/v1/organization_rating';
import type { ReactElement } from 'react';

import { RatingMetricKind } from '@skladburg/contracts/reputation/v1/organization_rating';

import { ProfileBadge } from '@/entities/organization';
import { useI18n } from '@/shared/i18n';

import type { RatingTranslate } from '../../i18n/organization-rating/ratingSection';

import { useRatingScoreText } from './useRatingScoreText';

interface ProfileRatingItemProps {
  policy: RatingPolicy | undefined;
  profile: ProfileRating;
  t: RatingTranslate;
}

interface RatingMetricItemProps {
  metric: RatingMetric;
  responseWindowHours: number | undefined;
  t: RatingTranslate;
}

const getMetricLabel = (kind: RatingMetricKind, responseWindowHours: string | undefined, t: RatingTranslate): string => {
  switch (kind) {
    case RatingMetricKind.DELIVERY_ON_TIME: {
      return t('organizationRating.metric.delivery');
    }
    case RatingMetricKind.RECEIPT_WITHOUT_DISCREPANCIES: {
      return t('organizationRating.metric.discrepancies');
    }
    case RatingMetricKind.RESPONSE_WITHIN_DAY: {
      return responseWindowHours === undefined
        ? t('organizationRating.metric.responseGeneric')
        : t('organizationRating.metric.response', { hours: responseWindowHours });
    }
    case RatingMetricKind.REVIEWS: {
      return t('organizationRating.metric.reviews');
    }
    default: {
      return t('organizationRating.metric.unknown');
    }
  }
};

const RatingMetricItem = ({ metric, responseWindowHours, t }: RatingMetricItemProps): ReactElement => {
  const { formatNumber } = useI18n();
  const getScoreText = useRatingScoreText(t);
  const { kind, sampleCount, scoreBasisPoints, weightPercent } = metric;
  const responseHours = responseWindowHours === undefined ? undefined : formatNumber(responseWindowHours);

  return (
    <div
      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
      data-sample-count={sampleCount}
      data-testid={`profile-rating-metric-${String(kind)}`}
      data-value={scoreBasisPoints}
    >
      <dt className="min-w-0 text-sm font-medium">{getMetricLabel(kind, responseHours, t)}</dt>
      <dd className="text-sm tabular-nums">{getScoreText(scoreBasisPoints)}</dd>
      <dd className="flex w-full flex-wrap gap-x-3 text-sm text-on-panel-muted tabular-nums">
        <span>{t('organizationRating.sample', { count: formatNumber(sampleCount) })}</span>
        <span>{t('organizationRating.weight', { weight: formatNumber(weightPercent / 100, { style: 'percent' }) })}</span>
      </dd>
    </div>
  );
};

export const ProfileRatingItem = ({ policy, profile, t }: ProfileRatingItemProps): ReactElement => {
  const { formatNumber } = useI18n();
  const getScoreText = useRatingScoreText(t);

  const { closedDealCount, metrics, openDisputeCount, pastDisputeCount, role, scoreBasisPoints, verificationLevel } = profile;
  const activity = [
    { count: closedDealCount, label: t('organizationRating.closedDeals') },
    { count: openDisputeCount, label: t('organizationRating.openDisputes') },
    { count: pastDisputeCount, label: t('organizationRating.pastDisputes') },
  ];

  return (
    <li className="flex min-w-0 flex-col gap-3 p-3 text-on-panel" data-testid={`profile-rating-${String(role)}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ProfileBadge kind={role} level={verificationLevel} />
        <p className="text-sm font-semibold tabular-nums" data-testid="profile-rating-score" data-value={scoreBasisPoints}>
          {getScoreText(scoreBasisPoints)}
        </p>
      </div>
      <dl className="flex flex-col gap-1.5 text-sm text-on-panel-muted">
        {activity.map(({ count, label }) => (
          <div className="flex justify-between gap-3" key={label}>
            <dt>{label}</dt>
            <dd className="tabular-nums">{formatNumber(count)}</dd>
          </div>
        ))}
      </dl>
      {metrics.length > 0 && (
        <dl className="divide-y divide-line">
          {metrics.map(metric => (
            <RatingMetricItem key={metric.kind} metric={metric} responseWindowHours={policy?.responseWindowHours} t={t} />
          ))}
        </dl>
      )}
    </li>
  );
};
