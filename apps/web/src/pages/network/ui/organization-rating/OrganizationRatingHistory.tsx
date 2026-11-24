import type { RatingChange } from '@skladburg/contracts/reputation/v1/organization_rating';
import type { ReactElement } from 'react';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { RatingChangeReason } from '@skladburg/contracts/reputation/v1/organization_rating';
import { useId } from 'react';

import {
  SideBadge,
  toOrganizationSide,
  VerificationBadge,
} from '@/entities/organization';
import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  Button,
  ErrorNotice,
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { RatingTranslate } from '../../i18n/organization-rating/ratingSection';

import { useOrganizationRatingHistory } from '../../api/rating/useOrganizationRatingHistory';
import { useRatingScoreText } from './useRatingScoreText';

interface RatingHistoryItemProps {
  change: RatingChange;
  t: RatingTranslate;
}

interface RatingHistoryProps {
  organizationId: string;
  t: RatingTranslate;
}

const getReasonLabel = (reason: RatingChangeReason, t: RatingTranslate): string => {
  switch (reason) {
    case RatingChangeReason.DEAL_FACTS_CHANGED: {
      return t('organizationRating.reason.deal');
    }
    case RatingChangeReason.INITIAL: {
      return t('organizationRating.reason.initial');
    }
    case RatingChangeReason.REVIEW_PUBLISHED: {
      return t('organizationRating.reason.review');
    }
    case RatingChangeReason.VERIFICATION_CHANGED: {
      return t('organizationRating.reason.verification');
    }
    default: {
      return t('organizationRating.reason.unknown');
    }
  }
};

const RatingHistoryItem = ({ change, t }: RatingHistoryItemProps): ReactElement => {
  const { formatDateTime, userTimeZone } = useI18n();
  const getScoreText = useRatingScoreText(t);

  const { occurredAt, previousScoreBasisPoints, previousVerificationLevel, reason, role, scoreBasisPoints, verificationLevel } = change;
  const instantMs = occurredAt === undefined ? undefined : timestampMs(occurredAt);
  const side = toOrganizationSide(role);
  const hasPreviousRating = previousScoreBasisPoints !== undefined || previousVerificationLevel !== undefined;
  const hasRatingChange = previousScoreBasisPoints !== scoreBasisPoints || previousVerificationLevel !== verificationLevel;

  return (
    <li className="flex min-w-0 flex-col gap-2 p-3 text-sm text-on-panel" data-testid="organization-rating-history-item">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="font-semibold">{getReasonLabel(reason, t)}</p>
        {side !== undefined && <SideBadge side={side} />}
      </div>
      {instantMs !== undefined && (
        <time className="text-on-panel-muted" dateTime={new Date(instantMs).toISOString()}>
          {formatDateTime(instantMs, {
            format: { day: 'numeric', hour: '2-digit', minute: '2-digit', month: 'short', year: 'numeric' },
            timeZone: userTimeZone,
          })}
        </time>
      )}
      {hasRatingChange
        ? (
            <dl className="flex flex-wrap gap-x-4 gap-y-2">
              {hasPreviousRating && (
                <div>
                  <dt className="text-on-panel-muted">{t('organizationRating.historyPrevious')}</dt>
                  <dd className="flex items-center gap-2 tabular-nums">
                    {getScoreText(previousScoreBasisPoints)}
                    {previousVerificationLevel !== undefined && <VerificationBadge isCompact level={previousVerificationLevel} />}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-on-panel-muted">{t('organizationRating.historyCurrent')}</dt>
                <dd className="flex items-center gap-2 tabular-nums">
                  {getScoreText(scoreBasisPoints)}
                  <VerificationBadge isCompact level={verificationLevel} />
                </dd>
              </div>
            </dl>
          )
        : <p className="text-on-panel-muted">{t('organizationRating.historyObservations')}</p>}
    </li>
  );
};

export const OrganizationRatingHistory = ({ organizationId, t }: RatingHistoryProps): null | ReactElement => {
  const query = useOrganizationRatingHistory(organizationId);
  const titleId = useId();

  const changes = query.data?.pages.flatMap(page => page.changes);

  const handleRefresh = (): void => {
    void query.refetch();
  };

  const handleLoadMore = (): void => {
    void query.fetchNextPage();
  };

  if (isReadAccessDenied(query.error)) {
    return null;
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2" data-testid="organization-rating-history">
      <h4 className="sr-only" id={titleId}>{t('organizationRating.history')}</h4>
      <WidgetStates
        data={changes}
        empty={<p className="text-sm text-on-panel-muted">{t('organizationRating.historyEmpty')}</p>}
        error={query.error}
        isEmpty={current => current.length === 0}
        isRetrying={query.isFetching}
        loadingLabel={t('organizationRating.history')}
        onRetry={handleRefresh}
        skeleton={<Skeleton className="h-16" />}
      >
        {current => (
          <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
            {current.map(change => <RatingHistoryItem change={change} key={change.id} t={t} />)}
          </ul>
        )}
      </WidgetStates>
      {query.isRefetchError && <ErrorNotice error={query.error} isRetrying={query.isFetching} onRetry={handleRefresh} />}
      {query.isFetchNextPageError
        ? <ErrorNotice error={query.error} isRetrying={query.isFetchingNextPage} onRetry={handleLoadMore} />
        : query.hasNextPage && (
          <Button className="self-start" onClick={handleLoadMore} pending={query.isFetchingNextPage} variant="secondary">
            {t('organizationRating.more')}
          </Button>
        )}
    </section>
  );
};
