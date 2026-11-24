import type { DealReviewCounterparty } from '@skladburg/contracts/reputation/v1/reputation';
import type {
  MouseEvent,
  ReactElement,
} from 'react';

import {
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';

import {
  SideBadge,
  toOrganizationSide,
} from '@/entities/organization';
import { useCommandAccess } from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import {
  useCatalogSection,
  useI18n,
} from '@/shared/i18n';
import { createCachedModuleLoader } from '@/shared/lib/module-loader';
import {
  AccessButton,
  Button,
  ErrorNotice,
  Skeleton,
  SkeletonGroup,
  WidgetStates,
} from '@/shared/ui';

import {
  createDealReviewMethod,
  useApplyPublishedReview,
  useDealReviewContext,
} from '../api/useDealReviewContext';
import { reviewSection } from '../i18n/reviewSection';
import { ReviewsChunk } from './ReviewsChunk';
import { ReviewScores } from './ReviewScores';

interface DealReviewsProps {
  dealId: string;
}

const loadReviewForm = createCachedModuleLoader(() => import('./DealReviewForm'));

export const DealReviews = ({ dealId }: DealReviewsProps): null | ReactElement => {
  const { t: baseText } = useI18n();
  const { retry, status, t } = useCatalogSection(reviewSection);
  const access = useCommandAccess(createDealReviewMethod, { kind: 'organization' });
  const query = useDealReviewContext(dealId);
  const applyPublishedReview = useApplyPublishedReview(dealId);
  const { refetch } = query;
  const titleId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const pendingFocus = useRef<string | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);

  const activeCounterparty = query.data?.counterparties.find(counterparty => (
    counterparty.organizationId === selectedId && counterparty.submittedRatings === undefined
  ));

  const handleOpen = (event: MouseEvent<HTMLButtonElement>): void => {
    console.log('> DealReviews -> handleOpen:', {});
    setSelectedId(event.currentTarget.dataset.reviewTarget);
  };

  const handlePrewarm = (): void => {
    if (access.status === 'allowed') {
      void loadReviewForm().catch(() => undefined);
    }
  };

  const handleClose = (): void => {
    console.log('> DealReviews -> handleClose:', {});
    pendingFocus.current = selectedId;
    setSelectedId(undefined);
  };

  const handleFocusTarget = useCallback((element: HTMLElement | null): void => {
    if (element !== null && pendingFocus.current !== undefined && element.dataset.reviewTarget === pendingFocus.current) {
      pendingFocus.current = undefined;
      element.focus();
    }
  }, []);

  const handlePublished = (counterparty: DealReviewCounterparty, shouldFocus: boolean): void => {
    console.log('> DealReviews -> handlePublished:', { shouldFocus });
    pendingFocus.current = shouldFocus ? counterparty.organizationId : undefined;
    if (shouldFocus) {
      const selector = `[role="status"][data-review-target="${CSS.escape(counterparty.organizationId)}"]`;
      handleFocusTarget(sectionRef.current?.querySelector<HTMLElement>(selector) ?? null);
    }
    applyPublishedReview(counterparty);
    setSelectedId(undefined);
  };

  const handleRefresh = useCallback((): void => {
    console.log('> DealReviews -> handleRefresh:', {});
    void refetch();
  }, [refetch]);

  if (isReadAccessDenied(query.error)) {
    return null;
  }
  if (t === undefined) {
    return status === 'error'
      ? <ErrorNotice error={null} onRetry={retry} />
      : <SkeletonGroup isFilled label={baseText('routing.section.loading')}><Skeleton className="h-16" /></SkeletonGroup>;
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2" data-testid="deal-reviews" ref={sectionRef}>
      <h3 className="text-base font-semibold text-on-panel" id={titleId}>{t('review.title')}</h3>
      {query.isRefetchError && <ErrorNotice error={query.error} isRetrying={query.isFetching} onRetry={handleRefresh} />}
      <WidgetStates
        data={query.data}
        empty={<p className="text-sm text-on-panel-muted">{t('review.dealEmpty')}</p>}
        error={query.error}
        isEmpty={({ counterparties }) => counterparties.length === 0}
        isRetrying={query.isFetching}
        loadingLabel={t('review.title')}
        onRetry={handleRefresh}
        skeleton={<Skeleton className="h-16" />}
      >
        {({ counterparties }) => (
          <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
            {counterparties.map((counterparty) => {
              const { organizationId, organizationName, role, submittedRatings } = counterparty;
              const side = toOrganizationSide(role);
              const isEditing = side !== undefined && activeCounterparty?.organizationId === organizationId;
              const isActionShown = side !== undefined && !isEditing && submittedRatings === undefined;

              return (
                <li className="flex min-w-0 flex-col items-start gap-2 p-3" key={organizationId}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold wrap-break-word" translate="no">{organizationName}</span>
                    {side !== undefined && <SideBadge side={side} />}
                  </div>
                  {submittedRatings !== undefined && (
                    <div className="flex w-full flex-col gap-2" data-testid={`deal-review-submitted-${organizationId}`}>
                      <p
                        className="text-sm text-on-panel-muted"
                        data-review-target={organizationId}
                        data-testid="deal-review-published-status"
                        ref={handleFocusTarget}
                        role="status"
                        tabIndex={-1}
                      >
                        {t('review.published')}
                      </p>
                      <ReviewScores ratings={submittedRatings} t={t} />
                    </div>
                  )}
                  {isActionShown && (
                    <AccessButton
                      access={access}
                      aria-label={t('review.openFor', { name: organizationName })}
                      data-review-target={organizationId}
                      data-testid={`deal-review-open-${organizationId}`}
                      isDisabled={activeCounterparty !== undefined}
                      onClick={handleOpen}
                      onFocus={handlePrewarm}
                      onPointerEnter={handlePrewarm}
                      ref={handleFocusTarget}
                      variant="secondary"
                    >
                      {t('review.open')}
                    </AccessButton>
                  )}
                  {isEditing && (
                    <div className="flex w-full flex-col items-start gap-2">
                      <ReviewsChunk
                        fallbackActions={<Button onClick={handleClose} variant="secondary">{t('review.cancel')}</Button>}
                        loader={loadReviewForm}
                      >
                        {({ DealReviewForm }) => (
                          <DealReviewForm
                            access={access}
                            dealId={dealId}
                            kind={side}
                            onClose={handleClose}
                            onPublished={handlePublished}
                            onRefresh={handleRefresh}
                            organizationId={organizationId}
                            organizationName={organizationName}
                            t={t}
                          />
                        )}
                      </ReviewsChunk>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </WidgetStates>
    </section>
  );
};
