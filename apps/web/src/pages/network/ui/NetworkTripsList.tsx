import type { Trip } from '@skladburg/contracts/logistics/v1/logistics';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { Truck } from 'lucide-react';

import type { NetworkMapModelValue } from '@/entities/network';

import {
  useCatalogSection,
  useI18n,
} from '@/shared/i18n';
import { createCachedModuleLoader } from '@/shared/lib/module-loader';
import { useViewportClass } from '@/shared/lib/viewport';
import { AddressLink } from '@/shared/routing';
import {
  Button,
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { NetworkActivitySelectionValue } from '../model/networkActivitySelection';
import type { NetworkTripListValue } from '../model/networkTripActor';

import { networkTripsSection } from '../i18n/networkTripsSection';
import { NetworkChunkSlot } from './NetworkChunkSlot';
import { NETWORK_ROW_CLASS_NAME } from './networkRowStyles';
import { NetworkSiteListSkeleton } from './NetworkSiteListSkeleton';

interface NetworkTripsListProps {
  empty: ReactElement;
  model: NetworkMapModelValue | undefined;
  onSelect: (selection: NetworkActivitySelectionValue) => void;
  query: UseQueryResult<NetworkTripListValue>;
  selectedId: string | undefined;
}

const loadNetworkTripProgress = createCachedModuleLoader(() => import('./NetworkTripProgress'));

interface NetworkInlineTripProgressProps {
  onClose?: (() => void) | undefined;
  trip: Trip;
}

const NetworkInlineTripProgress = ({ onClose, trip }: NetworkInlineTripProgressProps): ReactElement => (
  <div className="px-2 pt-2">
    <NetworkChunkSlot loader={loadNetworkTripProgress} skeleton={<Skeleton className="h-24" />}>
      {({ NetworkTripProgress }) => <NetworkTripProgress onClose={onClose} trip={trip} />}
    </NetworkChunkSlot>
  </div>
);

export const NetworkTripsList = ({ empty, model, onSelect, query, selectedId }: NetworkTripsListProps): ReactElement => {
  const { t: tBase } = useI18n();
  const { t } = useCatalogSection(networkTripsSection);
  const isInline = useViewportClass() !== 'desktop';
  const { refetch } = query;
  const selectedTrip = isInline ? query.data?.trips?.find(trip => trip.id === selectedId) : undefined;
  const isSelectedTripOnMap = query.data?.rows.some(trip => trip.id === selectedId) === true;

  const handleRetry = (): void => {
    void refetch();
  };

  const handleProgressClose = (): void => {
    if (selectedId !== undefined) {
      onSelect({ id: selectedId, kind: 'trip' });
    }
  };

  if (t === undefined) {
    return <NetworkSiteListSkeleton />;
  }

  const list = (
    <WidgetStates
      data={query.data?.rows}
      empty={empty}
      error={query.error}
      isEmpty={trips => trips.length === 0}
      isRetrying={query.isFetching}
      loadingLabel={tBase('network.trips.loadingList')}
      onRetry={handleRetry}
      skeleton={<NetworkSiteListSkeleton />}
    >
      {trips => (
        <ul className="flex min-w-0 flex-col gap-2">
          {trips.map((trip) => {
            const isLocal = trip.fromNodeId === trip.toNodeId;
            const fromSite = isLocal ? model?.sites.find(site => site.id === trip.pickupSiteId)?.label : undefined;
            const toSite = isLocal ? model?.sites.find(site => site.id === trip.deliverySiteId)?.label : undefined;
            const from = fromSite ?? model?.cities.find(city => city.id === trip.fromNodeId)?.name ?? t('networkTrips.pickup');
            const to = toSite ?? model?.cities.find(city => city.id === trip.toNodeId)?.name ?? t('networkTrips.delivery');
            const vehicle = [trip.brandLabel, trip.registrationNumber].filter(Boolean).join(' · ');
            const isSelected = trip.id === selectedId;

            const handleSelect = (): void => {
              onSelect({ id: trip.id, kind: 'trip' });
            };

            return (
              <li className="min-w-0" key={trip.id}>
                <div className="flex items-start gap-1">
                  <AddressLink
                    className={`${NETWORK_ROW_CLASS_NAME} min-w-0 flex-1`}
                    data-status={trip.status}
                    data-testid="network-trip-row"
                    data-trip-id={trip.id}
                    isFocusRequested
                    to={{ kind: 'object', object: { id: trip.id, type: 'trip' } }}
                  >
                    <span className="font-semibold wrap-break-word text-on-panel">{t('networkTrips.route', { from, to })}</span>
                    <span className="flex items-center gap-1.5 text-sm text-on-panel-muted">
                      <Truck aria-hidden className="size-4 shrink-0" />
                      {t(`networkTrips.${trip.phase}`)}
                    </span>
                    {vehicle !== '' && <span className="text-sm wrap-break-word text-on-panel-muted" translate="no">{vehicle}</span>}
                  </AddressLink>
                  <Button
                    aria-label={t('networkTrips.progress.label')}
                    aria-pressed={isSelected}
                    data-testid="network-trip-select"
                    onClick={handleSelect}
                    variant={isSelected ? 'secondary' : 'ghost'}
                  >
                    {t('networkTrips.progress.action')}
                  </Button>
                </div>
                {isSelected && selectedTrip !== undefined && (
                  <NetworkInlineTripProgress trip={selectedTrip} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WidgetStates>
  );

  return (
    <>
      {selectedTrip !== undefined && !isSelectedTripOnMap && (
        <NetworkInlineTripProgress onClose={handleProgressClose} trip={selectedTrip} />
      )}
      {list}
    </>
  );
};
