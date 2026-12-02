import type { ReactElement } from 'react';

import { useI18n } from '@/shared/i18n';
import {
  Button,
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { NetworkTripsStateValue } from '../api/useNetworkTrips';
import type { NetworkActivitySelectionValue } from '../model/networkActivitySelection';

import { useNetworkDeals } from '../api/useNetworkDeals';
import { networkActivityCatalog } from '../i18n/networkActivityRu';
import { NetworkDealProgress } from './NetworkDealProgress';
import { NetworkTripProgress } from './NetworkTripProgress';

interface NetworkActivityUnavailableProps {
  onClose: () => void;
}

interface NetworkSelectedActivityProps {
  onSelect: (selection: NetworkActivitySelectionValue) => void;
  selection: NetworkActivitySelectionValue;
  trips: NetworkTripsStateValue;
}

const NetworkActivityUnavailable = ({ onClose }: NetworkActivityUnavailableProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const t = createSectionTranslator(networkActivityCatalog);

  return (
    <div className="space-y-2">
      <p className="text-sm text-on-panel-muted">{t('networkActivity.status.unavailable')}</p>
      <Button onClick={onClose} variant="ghost">{t('networkActivity.closeProgress')}</Button>
    </div>
  );
};

interface NetworkSelectedDealProps {
  id: string;
  onClose: () => void;
}

const NetworkSelectedDeal = ({ id, onClose }: NetworkSelectedDealProps): ReactElement => {
  const { t } = useI18n();
  const { canView, query } = useNetworkDeals();

  const handleRetry = (): void => {
    void query.refetch();
  };

  return (
    <WidgetStates
      data={canView ? query.data : []}
      error={query.error}
      isRetrying={query.isFetching}
      loadingLabel={t('routing.section.loading')}
      onRetry={handleRetry}
      skeleton={<Skeleton className="h-24" />}
    >
      {(deals) => {
        const deal = deals.find(row => row.id === id);

        return deal === undefined ? <NetworkActivityUnavailable onClose={onClose} /> : <NetworkDealProgress deal={deal} />;
      }}
    </WidgetStates>
  );
};

export const NetworkSelectedActivity = ({ onSelect, selection, trips }: NetworkSelectedActivityProps): ReactElement => {
  const handleClose = (): void => {
    onSelect(selection);
  };

  if (selection.kind === 'deal') {
    return <NetworkSelectedDeal id={selection.id} onClose={handleClose} />;
  }

  const trip = trips.canView ? trips.query.data?.trips?.find(row => row.id === selection.id) : undefined;

  return trip === undefined
    ? <NetworkActivityUnavailable onClose={handleClose} />
    : <NetworkTripProgress onClose={handleClose} trip={trip} />;
};
