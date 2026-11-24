import type { RatingPolicy } from '@skladburg/contracts/reputation/v1/organization_rating';
import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { ChevronDown } from 'lucide-react';
import {
  useId,
  useState,
} from 'react';

import { useCan } from '@/entities/session';
import {
  isReadAccessDenied,
  useActingContext,
} from '@/shared/api';
import {
  useCatalogSection,
  useI18n,
} from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import {
  Button,
  ChunkLoadNotice,
  ErrorNotice,
  Skeleton,
  SkeletonGroup,
  WidgetStates,
} from '@/shared/ui';

import type { RatingTranslate } from '../../i18n/organization-rating/ratingSection';

import { useOrganizationRating } from '../../api/rating/useOrganizationRating';
import { ratingSection } from '../../i18n/organization-rating/ratingSection';
import { ProfileRatingItem } from './ProfileRatingItem';

interface OrganizationRatingBodyProps extends OrganizationRatingProps {
  isOwn: boolean;
}

interface OrganizationRatingProps {
  organizationId: string;
}

interface RatingFormulaProps {
  policy: RatingPolicy;
  t: RatingTranslate;
}

const loadRatingHistory = createCachedModuleLoader(() => import('./OrganizationRatingHistory'));

const RatingFormula = ({ policy, t }: RatingFormulaProps): ReactElement => {
  const { formatNumber } = useI18n();

  return (
    <details className="group rounded-control border border-line" data-testid="organization-rating-formula">
      <summary
        className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-control px-3 py-2 text-sm font-medium
          text-on-panel hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus
          [&::-webkit-details-marker]:hidden"
      >
        {t('organizationRating.formula')}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-on-panel-muted group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2 px-3 pt-1 pb-3 text-sm text-on-panel-muted">
        <p>
          {t('organizationRating.sampleRule', { count: formatNumber(policy.minSampleCount) })}
          {' '}
          {t('organizationRating.factRule')}
        </p>
        <p>{t('organizationRating.reviewRule')}</p>
        <p>
          {t('organizationRating.reliableRule', {
            baseLevel: formatNumber(policy.reliableBaseVerificationLevel),
            deals: formatNumber(policy.reliableMinClosedDealCount),
            score: formatNumber(policy.reliableScoreBasisPoints / 100, { maximumFractionDigits: 2 }),
          })}
          {' '}
          {t('organizationRating.reliableDisputes')}
        </p>
      </div>
    </details>
  );
};

const OrganizationRatingBody = ({ isOwn, organizationId }: OrganizationRatingBodyProps): null | ReactElement => {
  const { t: baseText } = useI18n();
  const canView = useCan(PermissionCode.NETWORK_VIEW, { kind: 'organization' });
  const query = useOrganizationRating(organizationId, canView);
  const { retry, status, t } = useCatalogSection(ratingSection);
  const { load, state: historyChunk } = useChunkLoader(loadRatingHistory);
  const titleId = useId();
  const historyId = useId();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const handleRefresh = (): void => {
    void query.refetch();
  };

  const handleHistoryToggle = (): void => {
    if (isHistoryOpen) {
      setIsHistoryOpen(false);

      return;
    }

    load();
    setIsHistoryOpen(true);
  };

  if (!canView || isReadAccessDenied(query.error)) {
    return null;
  }

  if (t === undefined) {
    return status === 'error'
      ? <ErrorNotice error={null} onRetry={retry} />
      : <SkeletonGroup isFilled label={baseText('routing.section.loading')}><Skeleton className="h-16" /></SkeletonGroup>;
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2" data-testid="organization-rating">
      <h3 className="text-base font-semibold text-on-panel" id={titleId}>{t('organizationRating.title')}</h3>
      <WidgetStates
        data={query.data}
        error={query.error}
        isRetrying={query.isFetching}
        loadingLabel={t('organizationRating.title')}
        onRetry={handleRefresh}
        skeleton={<Skeleton className="h-16" />}
      >
        {({ policy, profiles }) => (
          <>
            {profiles.length === 0
              ? <p className="text-sm text-on-panel-muted">{t('organizationRating.empty')}</p>
              : (
                  <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
                    {profiles.map(profile => <ProfileRatingItem key={profile.role} policy={policy} profile={profile} t={t} />)}
                  </ul>
                )}
            {policy !== undefined && <RatingFormula policy={policy} t={t} />}
          </>
        )}
      </WidgetStates>
      {query.isRefetchError && <ErrorNotice error={query.error} isRetrying={query.isFetching} onRetry={handleRefresh} />}
      {isOwn && (
        <>
          <Button
            aria-controls={historyId}
            aria-expanded={isHistoryOpen}
            className="self-start"
            data-testid="organization-rating-history-open"
            onClick={handleHistoryToggle}
            variant="secondary"
          >
            {t('organizationRating.history')}
          </Button>
          <div className="empty:hidden" hidden={!isHistoryOpen} id={historyId}>
            {isHistoryOpen && historyChunk.kind === 'loaded' && (
              <historyChunk.module.OrganizationRatingHistory organizationId={organizationId} t={t} />
            )}
            {isHistoryOpen && historyChunk.kind === 'loading' && (
              <SkeletonGroup isFilled label={t('organizationRating.history')}><Skeleton className="h-16" /></SkeletonGroup>
            )}
            {isHistoryOpen && historyChunk.kind === 'failed' && (
              <ChunkLoadNotice
                message={baseText('routing.chunkError.message')}
                onRetry={load}
                recovery={historyChunk.recovery}
                repeatedMessage={baseText('routing.chunkError.repeated')}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
};

export const OrganizationRating = ({ organizationId }: OrganizationRatingProps): null | ReactElement => {
  const { organizationId: actingOrganizationId, userId } = useActingContext();

  if (actingOrganizationId === undefined || userId === undefined) {
    return null;
  }

  return (
    <OrganizationRatingBody
      isOwn={organizationId === actingOrganizationId}
      key={`${actingOrganizationId}:${userId}:${organizationId}`}
      organizationId={organizationId}
    />
  );
};
