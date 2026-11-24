import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { useId } from 'react';

import {
  SideBadge,
  toOrganizationSide,
} from '@/entities/organization';
import { useCan } from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import {
  useCatalogSection,
  useI18n,
} from '@/shared/i18n';
import {
  Button,
  ErrorNotice,
  Skeleton,
  SkeletonGroup,
  WidgetStates,
} from '@/shared/ui';

import { useOrganizationReviews } from '../api/useOrganizationReviews';
import { reviewSection } from '../i18n/reviewSection';
import { ReviewScores } from './ReviewScores';

interface OrganizationReviewsProps {
  organizationId: string;
}

export const OrganizationReviews = ({ organizationId }: OrganizationReviewsProps): null | ReactElement => {
  const { t: baseText } = useI18n();
  const canView = useCan(PermissionCode.NETWORK_VIEW, { kind: 'organization' });
  const { retry, status, t } = useCatalogSection(reviewSection);
  const query = useOrganizationReviews(organizationId, canView);
  const titleId = useId();

  const reviews = query.data?.pages.flatMap(page => page.reviews);
  const hasNextPage = query.hasNextPage;

  const handleRefresh = (): void => {
    console.log('> OrganizationReviews -> handleRefresh:', {});
    void query.refetch();
  };

  const handleLoadMore = (): void => {
    console.log('> OrganizationReviews -> handleLoadMore:', {});
    void query.fetchNextPage();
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
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2" data-testid="organization-reviews">
      <h3 className="text-base font-semibold text-on-panel" id={titleId}>{t('review.title')}</h3>
      <WidgetStates
        data={reviews}
        empty={<p className="text-sm text-on-panel-muted" data-testid="organization-reviews-empty">{t('review.organizationEmpty')}</p>}
        error={query.error}
        isEmpty={current => current.length === 0}
        isRetrying={query.isFetching}
        loadingLabel={t('review.title')}
        onRetry={handleRefresh}
        skeleton={<Skeleton className="h-16" />}
      >
        {current => (
          <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
            {current.map(({ id, ratings, role }) => {
              const side = toOrganizationSide(role);

              return (
                <li className="flex min-w-0 flex-col gap-2 p-3" data-testid="organization-review-item" key={id}>
                  {side !== undefined && <div className="self-start"><SideBadge side={side} /></div>}
                  {ratings !== undefined && <ReviewScores ratings={ratings} t={t} />}
                </li>
              );
            })}
          </ul>
        )}
      </WidgetStates>
      {query.isRefetchError && <ErrorNotice error={query.error} isRetrying={query.isFetching} onRetry={handleRefresh} />}
      {query.isFetchNextPageError && <ErrorNotice error={query.error} />}
      {hasNextPage && (
        <Button className="self-start" onClick={handleLoadMore} pending={query.isFetchingNextPage} variant="secondary">
          {t('review.more')}
        </Button>
      )}
    </section>
  );
};
