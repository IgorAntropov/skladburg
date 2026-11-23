import type { WarehouseStockForecast } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import type { ReactElement } from 'react';

import { BaseUnit } from '@skladburg/contracts/catalog/v1/catalog';
import {
  WarehouseStockForecastSource,
  WarehouseStockForecastState,
} from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';

import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useWarehouseStockForecast } from '../../api/useWarehouseStockForecast';
import { warehouseStockForecastMessages } from '../../i18n/warehouseStockForecastRu';
import { WarehouseReplenishmentPolicySlot } from './WarehouseReplenishmentPolicySlot';

interface ForecastDetailsProps {
  forecast: WarehouseStockForecast;
  t: WarehouseWorkTranslate;
}

interface WarehouseStockForecastProps {
  onEditingSupplyChange: (isEditing: boolean) => void;
  t: WarehouseWorkTranslate;
  warehouseId: string;
}

const formatDecimal = (locale: string, amount: bigint, fractionDigits: number): string => {
  const scale = 10n ** BigInt(fractionDigits);
  const format = new Intl.NumberFormat(locale);
  const whole = format.format(amount / scale);
  const fraction = amount % scale;
  if (fraction === 0n) {
    return whole;
  }
  const decimal = format.formatToParts(0.1).find(part => part.type === 'decimal')?.value ?? '.';
  const fractionFormat = new Intl.NumberFormat(locale, { minimumIntegerDigits: fractionDigits, useGrouping: false });
  return whole + decimal + fractionFormat.format(fraction);
};

const STATE = {
  [WarehouseStockForecastState.INSUFFICIENT_HISTORY]: 'insufficient-history',
  [WarehouseStockForecastState.READY]: 'ready',
  [WarehouseStockForecastState.UNSPECIFIED]: 'insufficient-history',
  [WarehouseStockForecastState.WMS_UNAVAILABLE]: 'wms-unavailable',
  [WarehouseStockForecastState.ZERO_CONSUMPTION]: 'zero-consumption',
} as const;

const ForecastDetails = ({ forecast, t }: ForecastDetailsProps): ReactElement => {
  const { createSectionTranslator, formatCalendarDate, locale } = useI18n();
  const text = createSectionTranslator(warehouseStockForecastMessages);
  const {
    availableQuantityBase, baseUnit, consumedQuantityBase, coverageDaysHundredths, dailyForecastQuantityBase,
    historyFrom, historyUntilExclusive, observedDays, productName, seasonFactorPermille, source, state, weekdayFactorPermille,
  } = forecast;
  const formatQuantity = (value: bigint): string => {
    const format = new Intl.NumberFormat(locale);
    switch (baseUnit) {
      case BaseUnit.GRAM:
        return text('warehouseStockForecast.kilogram', { quantity: formatDecimal(locale, value, 3) });
      case BaseUnit.MILLILITER:
        return text('warehouseStockForecast.liter', { quantity: formatDecimal(locale, value, 3) });
      case BaseUnit.PIECE:
        return t('warehouseWork.unitPiece', { quantity: format.format(value) });
      default:
        return t('warehouseWork.unitUnknown', { quantity: format.format(value) });
    }
  };
  const metrics = [
    { id: 'available', label: 'warehouseStockForecast.available', value: availableQuantityBase },
    { id: 'consumed', label: 'warehouseStockForecast.consumed', value: consumedQuantityBase },
    { id: 'daily', label: 'warehouseStockForecast.daily', value: dailyForecastQuantityBase },
    { id: 'coverage', label: 'warehouseStockForecast.coverage', value: coverageDaysHundredths },
  ] as const;
  const endDate = historyUntilExclusive === undefined
    ? undefined
    : new Date(Date.UTC(historyUntilExclusive.year, historyUntilExclusive.month - 1, historyUntilExclusive.day - 1));
  const hasHistory = historyFrom !== undefined && endDate !== undefined && observedDays > 0;
  const hasDemoHistory = source === WarehouseStockForecastSource.DEMO_HISTORY;
  const hasFactors = weekdayFactorPermille !== undefined && seasonFactorPermille !== undefined;
  const stateText = state === WarehouseStockForecastState.ZERO_CONSUMPTION
    ? text('warehouseStockForecast.zero')
    : state === WarehouseStockForecastState.WMS_UNAVAILABLE
      ? text('warehouseStockForecast.wmsUnavailable')
      : state === WarehouseStockForecastState.READY ? undefined : text('warehouseStockForecast.incomplete');
  return (
    <section
      className="flex min-w-0 flex-col gap-3 rounded-control border border-line bg-panel-solid p-3"
      data-observed-days={observedDays}
      data-source={hasDemoHistory ? 'demo-history' : undefined}
      data-state={Object.hasOwn(STATE, state) ? STATE[state] : STATE[WarehouseStockForecastState.UNSPECIFIED]}
      data-testid="warehouse-stock-forecast"
    >
      <div className="min-w-0">
        <h3 className="font-semibold wrap-anywhere" translate="no">{productName}</h3>
        {hasDemoHistory && (
          <p className="text-sm text-on-panel-muted">{text('warehouseStockForecast.demoHistory')}</p>
        )}
      </div>
      <dl className="flex flex-col divide-y divide-line text-sm">
        {metrics.map(({ id, label, value }) => value !== undefined && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5" key={id}>
            <dt>{text(label)}</dt>
            <dd className="font-semibold tabular-nums" data-testid={`warehouse-stock-forecast-${id}`} data-value={String(value)}>
              {id === 'coverage' ? formatDecimal(locale, value, 2) : formatQuantity(value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1 text-sm text-on-panel-muted">
        {stateText !== undefined && <p role="status">{stateText}</p>}
        {hasHistory && (
          <p>
            {text('warehouseStockForecast.period', {
              from: formatCalendarDate(historyFrom),
              to: formatCalendarDate({
                day: endDate.getUTCDate(), month: endDate.getUTCMonth() + 1, year: endDate.getUTCFullYear(),
              }),
            })}
          </p>
        )}
        {state === WarehouseStockForecastState.INSUFFICIENT_HISTORY && (
          <p>{text('warehouseStockForecast.recordedDays', { observed: observedDays })}</p>
        )}
        {hasFactors && (
          <p>
            {text('warehouseStockForecast.factors', {
              season: formatDecimal(locale, BigInt(seasonFactorPermille), 3),
              weekday: formatDecimal(locale, BigInt(weekdayFactorPermille), 3),
            })}
          </p>
        )}
      </div>
    </section>
  );
};

export const WarehouseStockForecastPanel = ({ onEditingSupplyChange, t, warehouseId }: WarehouseStockForecastProps): ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const query = useWarehouseStockForecast(warehouseId);
  const text = createSectionTranslator(warehouseStockForecastMessages);
  if (isReadAccessDenied(query.error)) {
    return <p role="status">{t('warehouseWork.noAccess')}</p>;
  }
  return (
    <WidgetStates
      data={query.data}
      empty={<p className="text-sm" data-testid="warehouse-stock-forecast-empty" role="status">{text('warehouseStockForecast.empty')}</p>}
      error={query.error}
      isEmpty={result => result.forecast === undefined}
      isRetrying={query.isFetching}
      loadingLabel={baseText('routing.section.loading')}
      onRetry={query.refetch}
      skeleton={<Skeleton className="h-36 w-full" />}
    >
      {({ forecast }) => forecast === undefined
        ? null
        : (
            <div className="flex min-w-0 flex-col gap-3">
              <ForecastDetails forecast={forecast} t={t} />
              <WarehouseReplenishmentPolicySlot
                key={forecast.productId}
                onEditingChange={onEditingSupplyChange}
                productId={forecast.productId}
                productName={forecast.productName}
                warehouseId={warehouseId}
              />
            </div>
          )}
    </WidgetStates>
  );
};
