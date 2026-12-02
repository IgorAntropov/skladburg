import type { ReactElement } from 'react';

import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import { useProfileSummary } from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import {
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { NetworkTripsStateValue } from '../api/useNetworkTrips';

import { useNetworkDeals } from '../api/useNetworkDeals';
import { networkActivityCatalog } from '../i18n/networkActivityRu';
import { readNetworkIndicators } from '../model/readNetworkIndicators';

interface NetworkActivityKpisProps {
  trips: NetworkTripsStateValue;
}

export const NetworkActivityKpis = ({ trips }: NetworkActivityKpisProps): ReactElement => {
  const { createSectionTranslator, formatNumber, t: base } = useI18n();
  const profile = useProfileSummary();
  const deals = useNetworkDeals();
  const t = createSectionTranslator(networkActivityCatalog);

  const summary = profile.kind === 'ready' ? profile.summary : undefined;
  const canCountDeals = deals.canView
    && summary?.sides.some(side => side === ProfileKind.CUSTOMER || side === ProfileKind.SUPPLIER) === true;
  const canCountTrips = trips.canView && summary?.sides.includes(ProfileKind.CARRIER) === true;
  const isPending = profile.kind === 'pending' || (canCountDeals && deals.query.isPending) || (canCountTrips && trips.query.isPending);
  const error = (canCountDeals ? deals.query.error : null) ?? (canCountTrips ? trips.query.error : null);
  const counts = summary === undefined
    ? []
    : readNetworkIndicators({
        deals: canCountDeals ? deals.query.data : undefined,
        organizationId: summary.organizationId,
        sides: summary.sides,
        trips: canCountTrips ? trips.query.data?.trips : undefined,
      });
  const indicators = isPending || (error !== null && counts.length === 0) ? undefined : counts;

  const handleRetry = (): void => {
    if (canCountDeals && deals.query.error !== null) {
      void deals.query.refetch();
    }
    if (canCountTrips && trips.query.error !== null) {
      void trips.query.refetch();
    }
  };

  return (
    <WidgetStates
      data={indicators}
      empty={<p className="text-sm text-on-panel-muted">{t('networkActivity.indicatorUnavailable')}</p>}
      error={error}
      isEmpty={records => records.length === 0}
      isRetrying={deals.query.isFetching || trips.query.isFetching}
      loadingLabel={base('routing.section.loading')}
      onRetry={handleRetry}
      skeleton={<Skeleton className="h-24" />}
    >
      {records => (
        <dl className="divide-y divide-line" data-testid="network-indicators">
          {records.map(({ count, kind }) => (
            <div className="flex items-center justify-between gap-3 py-2" data-indicator={kind} key={kind}>
              <dt className="text-sm text-on-panel-muted">{t(`networkActivity.indicator.${kind}`)}</dt>
              <dd className="text-lg font-semibold tabular-nums" data-value={count}>{formatNumber(count)}</dd>
            </div>
          ))}
        </dl>
      )}
    </WidgetStates>
  );
};
