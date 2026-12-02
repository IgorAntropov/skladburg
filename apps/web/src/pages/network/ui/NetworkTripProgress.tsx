import type { Trip } from '@skladburg/contracts/logistics/v1/logistics';
import type { ReactElement } from 'react';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import {
  Check,
  Circle,
  CircleDot,
} from 'lucide-react';

import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import {
  Button,
  TextLink,
} from '@/shared/ui';

import { networkActivityCatalog } from '../i18n/networkActivityRu';

const TRIP_STEPS = [
  'networkActivity.trip.confirmed',
  'networkActivity.trip.assigned',
  'networkActivity.trip.loaded',
  'networkActivity.trip.inTransit',
  'networkActivity.trip.delivered',
  'networkActivity.trip.closed',
] as const;

const STEP_BY_STATUS: Record<TripStatus, number | undefined> = {
  [TripStatus.ARRIVED]: 4,
  [TripStatus.ASSIGNED]: 2,
  [TripStatus.AWAITING_CONFIRMATION]: 0,
  [TripStatus.CANCELLED]: undefined,
  [TripStatus.CLOSED]: TRIP_STEPS.length,
  [TripStatus.CONFIRMED]: 1,
  [TripStatus.DELIVERED]: 5,
  [TripStatus.IN_TRANSIT]: 3,
  [TripStatus.LOADED]: 2,
  [TripStatus.UNSPECIFIED]: undefined,
};

interface NetworkTripProgressProps {
  onClose?: (() => void) | undefined;
  trip: Trip;
}

export const NetworkTripProgress = ({ onClose, trip }: NetworkTripProgressProps): ReactElement => {
  const { createSectionTranslator, formatDateTime, userTimeZone } = useI18n();
  const t = createSectionTranslator(networkActivityCatalog);
  const step = STEP_BY_STATUS[trip.status];
  const arrival = trip.arrivedAt ?? (trip.status === TripStatus.CANCELLED ? undefined : trip.plannedArrivalAt);
  const arrivalText = arrival === undefined
    ? undefined
    : t(
        trip.arrivedAt === undefined ? 'networkActivity.trip.arrivalPlanned' : 'networkActivity.trip.arrived',
        { date: formatDateTime(timestampMs(arrival), { format: { dateStyle: 'short', timeStyle: 'short' }, timeZone: userTimeZone }) },
      );

  return (
    <div className="space-y-2" data-testid="network-trip-progress">
      <h2 className="text-base font-semibold">{t('networkActivity.progress.trip')}</h2>
      {step === undefined
        ? (
            <p className="text-sm">
              {t(trip.status === TripStatus.CANCELLED ? 'networkActivity.status.cancelled' : 'networkActivity.status.unavailable')}
            </p>
          )
        : (
            <ol className="flex flex-wrap gap-x-4 gap-y-2">
              {TRIP_STEPS.map((label, index) => {
                const isDone = index < step;
                const isCurrent = index === step;
                const Icon = isDone ? Check : isCurrent ? CircleDot : Circle;
                const text = isCurrent && trip.status === TripStatus.LOADED ? 'networkActivity.trip.loadFinished' : label;

                return (
                  <li
                    aria-current={isCurrent ? 'step' : undefined}
                    className={cn('inline-flex items-center gap-1.5 text-sm', isCurrent ? 'font-semibold' : 'text-on-panel-muted')}
                    key={label}
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {isDone && <span className="sr-only">{t('networkActivity.trip.done')}</span>}
                    {t(text)}
                  </li>
                );
              })}
            </ol>
          )}
      {arrivalText !== undefined && <p className="text-sm text-on-panel-muted">{arrivalText}</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <TextLink size="sm" to={{ kind: 'object', object: { id: trip.id, type: 'trip' } }}>{t('networkActivity.details.trip')}</TextLink>
        {onClose !== undefined && (
          <Button data-testid="network-trip-progress-close" onClick={onClose} variant="ghost">{t('networkActivity.closeProgress')}</Button>
        )}
      </div>
    </div>
  );
};
