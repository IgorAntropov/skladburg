import type { WarehouseStorageZone } from '@skladburg/contracts/wms/v1/topology';
import type {
  WarehouseSensorChannel,
  WarehouseSensorReading,
} from '@skladburg/contracts/wms/v1/warehouse_sensors';
import type { ReactElement } from 'react';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { WarehouseSensorChannelKind } from '@skladburg/contracts/wms/v1/warehouse_sensors';
import {
  Check,
  ChevronDown,
  Thermometer,
  TriangleAlert,
} from 'lucide-react';
import {
  useId,
  useState,
} from 'react';

import { formatWarehouseSensorAlert } from '@/entities/notification';
import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  Button,
  EmptyState,
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useWarehouseSensors } from '../../api/useWarehouseSensors';
import { warehouseSensorMessages } from '../../i18n/warehouseSensorsRu';

const CHANNEL_LABELS = {
  [WarehouseSensorChannelKind.CO2]: 'warehouseSensors.co2',
  [WarehouseSensorChannelKind.DOOR]: 'warehouseSensors.door',
  [WarehouseSensorChannelKind.HUMIDITY]: 'warehouseSensors.humidity',
  [WarehouseSensorChannelKind.TEMPERATURE]: 'warehouseSensors.temperature',
  [WarehouseSensorChannelKind.UNSPECIFIED]: 'warehouseSensors.unknownChannel',
} as const satisfies Record<WarehouseSensorChannelKind, keyof typeof warehouseSensorMessages>;

interface SensorChannelProps {
  channel: WarehouseSensorChannel;
  timeZone: string;
}

interface WarehouseSensorsProps {
  t: WarehouseWorkTranslate;
  timeZone: string;
  warehouseId: string;
  zones: readonly WarehouseStorageZone[] | undefined;
}

const SensorStatus = ({ channel, timeZone }: SensorChannelProps): ReactElement => {
  const { createSectionTranslator, formatDateTime } = useI18n();
  const t = createSectionTranslator(warehouseSensorMessages);
  const { alert } = channel;
  const state = alert === undefined ? 'normal' : alert.resolvedAt === undefined ? 'active' : 'resolved';
  const Icon = state === 'active' ? TriangleAlert : Check;
  const changedAt = alert?.resolvedAt ?? alert?.openedAt;
  return (
    <div
      aria-live="polite"
      className="flex items-start gap-2 pb-3 text-sm"
      data-state={state}
      data-testid={`warehouse-sensor-status-${channel.id}`}
    >
      <Icon aria-hidden className={state === 'active' ? 'mt-0.5 size-4 shrink-0 text-status-alarm' : 'mt-0.5 size-4 shrink-0'} />
      <div>
        <p>{alert === undefined ? t('warehouseSensors.noAlert') : formatWarehouseSensorAlert(createSectionTranslator, alert)}</p>
        {changedAt !== undefined && (
          <p className="text-on-panel-muted">
            {t(state === 'active' ? 'warehouseSensors.openedAt' : 'warehouseSensors.resolvedAt', {
              time: formatDateTime(timestampMs(changedAt), { timeZone }),
            })}
          </p>
        )}
      </div>
    </div>
  );
};

const SensorChannel = ({ channel, timeZone }: SensorChannelProps): ReactElement => {
  const { createSectionTranslator, formatDateTime, formatNumber } = useI18n();
  const t = createSectionTranslator(warehouseSensorMessages);
  const historyId = useId();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const last = channel.readings.at(-1);
  const name = t(Object.hasOwn(CHANNEL_LABELS, channel.kind) ? CHANNEL_LABELS[channel.kind] : 'warehouseSensors.unknownChannel');
  const hasStatus = channel.alert !== undefined || (channel.kind === WarehouseSensorChannelKind.TEMPERATURE && last !== undefined);
  const handleToggleHistory = (): void => {
    setIsHistoryOpen(current => !current);
  };
  const formatReading = (reading: undefined | WarehouseSensorReading): string => {
    const value = reading?.value;
    switch (value?.case) {
      case 'co2Ppm':
        return t('warehouseSensors.co2Value', { value: value.value });
      case 'deciCelsius':
        return formatNumber(value.value / 10, { style: 'unit', unit: 'celsius' });
      case 'doorOpen':
        return t(value.value ? 'warehouseSensors.open' : 'warehouseSensors.closed');
      case 'relativeHumidityPercent':
        return formatNumber(value.value / 100, { style: 'percent' });
      default:
        return t('warehouseSensors.noReadings');
    }
  };
  return (
    <li className="min-w-0">
      <Button
        aria-controls={historyId}
        aria-expanded={isHistoryOpen}
        className="w-full gap-3 px-0 text-left"
        disabled={last === undefined}
        onClick={handleToggleHistory}
        variant="neutral"
      >
        <span className="grow">{name}</span>
        <span className="text-right">
          <span className="block font-semibold tabular-nums" data-testid={`warehouse-sensor-reading-${channel.id}`}>
            {formatReading(last)}
          </span>
          {last?.measuredAt !== undefined && (
            <span className="block text-sm font-normal text-on-panel-muted">
              {formatDateTime(timestampMs(last.measuredAt), { timeZone })}
            </span>
          )}
        </span>
        <span className="sr-only">{t('warehouseSensors.history')}</span>
        <ChevronDown aria-hidden className={isHistoryOpen ? 'size-4 shrink-0 rotate-180' : 'size-4 shrink-0'} />
      </Button>
      {hasStatus && <SensorStatus channel={channel} timeZone={timeZone} />}
      <div
        aria-label={t('warehouseSensors.historyOf', { channel: name })}
        className="max-h-60 overflow-y-auto rounded-control focus-visible:outline-2 focus-visible:outline-focus"
        hidden={!isHistoryOpen}
        id={historyId}
        role="region"
        tabIndex={0}
      >
        {isHistoryOpen && (
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 bg-hover p-2 text-sm tabular-nums">
            {channel.readings.toReversed().map(reading => reading.measuredAt !== undefined && (
              <div
                className="col-span-2 grid grid-cols-subgrid border-b border-line py-1 last:border-0"
                key={reading.measuredAt.seconds.toString()}
              >
                <dt>{formatDateTime(timestampMs(reading.measuredAt), { timeZone })}</dt>
                <dd className="text-right">{formatReading(reading)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
};

export const WarehouseSensors = ({ t, timeZone, warehouseId, zones }: WarehouseSensorsProps): ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const query = useWarehouseSensors(warehouseId);
  const label = createSectionTranslator(warehouseSensorMessages);
  if (isReadAccessDenied(query.error)) {
    return <EmptyState icon={Thermometer} text={t('warehouseWork.noAccess')} />;
  }
  return (
    <WidgetStates
      data={query.data}
      empty={<EmptyState data-testid="warehouse-sensors-empty" icon={Thermometer} text={label('warehouseSensors.empty')} />}
      error={query.error}
      isEmpty={data => data.devices.length === 0}
      isRetrying={query.isFetching}
      loadingLabel={baseText('routing.section.loading')}
      onRetry={query.refetch}
      skeleton={<Skeleton className="h-36 w-full" />}
    >
      {({ devices }) => (
        <div className="flex min-w-0 flex-col gap-5" data-testid="warehouse-sensors">
          {devices.map((device) => {
            const zoneCode = zones?.find(zone => zone.id === device.zoneId)?.code
              ?? device.channels.find(channel => channel.alert !== undefined)?.alert?.zoneCode;
            return (
              <section className="rounded-control bg-panel-solid p-3" key={device.id}>
                <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
                  <h3 className="font-semibold">{label('warehouseSensors.device', { code: device.code })}</h3>
                  {zoneCode !== undefined && (
                    <span className="text-sm text-on-panel-muted">{label('warehouseSensors.zone', { code: zoneCode })}</span>
                  )}
                </header>
                <ul className="divide-y divide-line">
                  {device.channels.map(channel => <SensorChannel channel={channel} key={channel.id} timeZone={timeZone} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </WidgetStates>
  );
};
