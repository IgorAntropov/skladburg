import type { Money } from '@skladburg/contracts/common/v1/money';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { WarehouseExpiryPromotionRisk } from '@skladburg/contracts/wms/v1/expiry_promotion';
import type { ReactElement } from 'react';

import {
  ExpiryPromotionBlockReason,
  ExpiryPromotionDecision,
  ExpiryPromotionForecastSource,
  ExpiryPromotionState,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import {
  Card,
  Skeleton,
  WidgetStates,
} from '@/shared/ui';

import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useWarehouseExpiryPromotions } from '../../api/useWarehouseExpiryPromotions';
import { expiryPromotionsMessages } from '../../i18n/expiryPromotionsRu';
import { warehouseStockForecastMessages } from '../../i18n/warehouseStockForecastRu';
import { formatForecastQuantity } from '../../model/formatForecastValue';
import { WarehouseExpiryPromotionDecision } from './WarehouseExpiryPromotionDecision';

interface ExpiryFactProps {
  display: string;
  id: string;
  label: string;
  value: bigint | number;
}

interface ExpiryPromotionRowProps {
  isRefreshing: boolean;
  item: WarehouseExpiryPromotionRisk;
  onRefresh: () => void;
  warehouseId: string;
  warehouseText: WarehouseWorkTranslate;
}

interface WarehouseExpiryPromotionsProps {
  t: WarehouseWorkTranslate;
  warehouse: Warehouse;
}

const STATES = {
  [ExpiryPromotionState.EXPIRED]: { id: 'expired', label: 'expiryPromotions.expired' },
  [ExpiryPromotionState.INSUFFICIENT_HISTORY]: { id: 'insufficient-history', label: 'expiryPromotions.insufficientHistory' },
  [ExpiryPromotionState.OFFER_READY]: { id: 'offer-ready', label: 'expiryPromotions.offerReady' },
  [ExpiryPromotionState.RISK_WITHOUT_OFFER]: { id: 'risk-without-offer', label: 'expiryPromotions.riskWithoutOffer' },
  [ExpiryPromotionState.UNSPECIFIED]: { id: 'unknown', label: 'expiryPromotions.unknown' },
  [ExpiryPromotionState.ZERO_DISPATCH]: { id: 'zero-dispatch', label: 'expiryPromotions.zeroDispatch' },
} as const;

const REASONS = {
  [ExpiryPromotionBlockReason.BATCH_UNAVAILABLE]: 'expiryPromotions.batchUnavailable',
  [ExpiryPromotionBlockReason.DISCOUNT_FORBIDDEN]: 'expiryPromotions.discountForbidden',
  [ExpiryPromotionBlockReason.DISCOUNT_UNAVAILABLE]: 'expiryPromotions.discountUnavailable',
  [ExpiryPromotionBlockReason.PRICE_UNAVAILABLE]: 'expiryPromotions.priceUnavailable',
  [ExpiryPromotionBlockReason.RULE_UNAVAILABLE]: 'expiryPromotions.ruleUnavailable',
  [ExpiryPromotionBlockReason.UNSPECIFIED]: undefined,
} as const;

const ExpiryFact = ({ display, id, label, value }: ExpiryFactProps): ReactElement => (
  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5">
    <dt className="text-on-panel-muted">{label}</dt>
    <dd
      className="font-semibold tabular-nums wrap-anywhere"
      data-testid={`warehouse-expiry-promotion-value-${id}`}
      data-value={String(value)}
    >
      {display}
    </dd>
  </div>
);

const ExpiryPromotionRow = ({ isRefreshing, item, onRefresh, warehouseId, warehouseText }: ExpiryPromotionRowProps): ReactElement => {
  const { createSectionTranslator, formatCalendarDate, locale } = useI18n();
  const decisionRef = useRef<HTMLParagraphElement>(null);
  const shouldFocusDecision = useRef(false);
  const [areTermsChanged, setAreTermsChanged] = useState(false);
  const t = createSectionTranslator(expiryPromotionsMessages);
  const quantityText = createSectionTranslator(warehouseStockForecastMessages);
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, style: 'percent' });
  const {
    availableQuantityBase, dailyForecastQuantityBase, daysUntilExpiry, expiresOn, forecastSource, observedDays, sellThroughDays,
  } = item;
  const state = Object.hasOwn(STATES, item.state) ? STATES[item.state] : STATES[ExpiryPromotionState.UNSPECIFIED];
  const reason = REASONS[item.reason];
  const offer = item.state === ExpiryPromotionState.OFFER_READY ? item.offer : undefined;
  const isDemo = forecastSource === ExpiryPromotionForecastSource.DEMO_HISTORY;
  const isStockHistory = forecastSource === ExpiryPromotionForecastSource.STOCK_SHIPMENTS;
  const status = state.label === 'expiryPromotions.insufficientHistory' ? t(state.label, { days: observedDays }) : t(state.label);
  const priceUnit = offer?.priceUnit?.name;
  const formatQuantity = (value: bigint): string => formatForecastQuantity(item.baseUnit, value, locale, warehouseText, quantityText);
  const formatPrice = (value: Money): string => {
    const price = formatMoney(locale, value);
    return priceUnit === undefined || priceUnit === '' ? price : t('expiryPromotions.priceWithUnit', { price, unit: priceUnit });
  };
  const prices = [
    { id: 'tier-price', label: 'expiryPromotions.tierPrice', value: offer?.tierPrice },
    { id: 'min-price', label: 'expiryPromotions.minPrice', value: offer?.minPrice },
    { id: 'proposed-price', label: 'expiryPromotions.proposedPrice', value: offer?.proposedPrice },
    { id: 'goods-total', label: 'expiryPromotions.goodsTotal', value: offer?.goodsTotal },
  ] as const;
  const isAtMinimum = offer?.minPrice !== undefined && offer.minPrice.amountMinor === offer.proposedPrice?.amountMinor;
  const decision = item.decision === ExpiryPromotionDecision.APPROVED
    ? t('expiryPromotions.approved')
    : item.decision === ExpiryPromotionDecision.REJECTED ? t('expiryPromotions.rejected') : undefined;
  const feedback = decision ?? (areTermsChanged ? t('expiryPromotions.termsChanged') : undefined);
  const handleDecided = (): void => {
    shouldFocusDecision.current = true;
    onRefresh();
  };
  const handleTermsChanged = (): void => {
    setAreTermsChanged(true);
    onRefresh();
  };
  useLayoutEffect(() => {
    if (shouldFocusDecision.current && decision !== undefined) {
      decisionRef.current?.focus();
      shouldFocusDecision.current = false;
    }
  }, [decision]);
  return (
    <li
      data-product-id={item.productId}
      data-source={isDemo ? 'demo-history' : isStockHistory ? 'stock-shipments' : undefined}
      data-state={state.id}
      data-testid="warehouse-expiry-promotion-row"
      data-token={offer?.proposalToken}
    >
      <Card className="flex min-w-0 flex-col gap-3 p-3">
        <div className="min-w-0 wrap-anywhere">
          <h3 className="font-semibold" translate="no">{item.productName}</h3>
          <p className="text-sm">{warehouseText('warehouseWork.batch', { number: item.batchNumber })}</p>
          {expiresOn !== undefined && (
            <p className="text-sm">{warehouseText('warehouseWork.expires', { date: formatCalendarDate(expiresOn) })}</p>
          )}
        </div>
        <div className="text-sm">
          {decision === undefined && <p className="font-medium">{status}</p>}
          {reason !== undefined && <p>{t(reason)}</p>}
        </div>
        <dl className="divide-y divide-line text-sm">
          <ExpiryFact
            display={formatQuantity(availableQuantityBase)}
            id="available"
            label={t('expiryPromotions.available')}
            value={availableQuantityBase}
          />
          {dailyForecastQuantityBase !== undefined && (
            <ExpiryFact
              display={formatQuantity(dailyForecastQuantityBase)}
              id="daily"
              label={t('expiryPromotions.daily')}
              value={dailyForecastQuantityBase}
            />
          )}
          <ExpiryFact
            display={number.format(daysUntilExpiry)}
            id="days-to-expiry"
            label={t('expiryPromotions.daysToExpiry')}
            value={daysUntilExpiry}
          />
          {sellThroughDays !== undefined && (
            <ExpiryFact
              display={number.format(sellThroughDays)}
              id="sell-through"
              label={t('expiryPromotions.sellThrough')}
              value={sellThroughDays}
            />
          )}
        </dl>
        {(isDemo || isStockHistory) && (
          <p className="text-sm text-on-panel-muted">
            {t(isDemo ? 'expiryPromotions.demoHistory' : 'expiryPromotions.history', { days: observedDays })}
          </p>
        )}
        {offer !== undefined && (
          <div className="border-t border-line pt-2">
            <dl className="divide-y divide-line text-sm">
              <ExpiryFact
                display={formatQuantity(offer.quantityBase)}
                id="quantity"
                label={t('expiryPromotions.quantity')}
                value={offer.quantityBase}
              />
              <ExpiryFact
                display={percent.format(offer.discountBasisPoints / 10_000)}
                id="discount"
                label={t('expiryPromotions.discount')}
                value={offer.discountBasisPoints}
              />
              {prices.map(({ id, label, value }) => value !== undefined && (
                <ExpiryFact
                  display={id === 'goods-total' ? formatMoney(locale, value) : formatPrice(value)}
                  id={id}
                  key={id}
                  label={t(label)}
                  value={value.amountMinor}
                />
              ))}
            </dl>
            {isAtMinimum && <p className="mt-1 text-sm text-on-panel-muted">{t('expiryPromotions.minimumReached')}</p>}
          </div>
        )}
        {offer !== undefined && decision === undefined && (
          <WarehouseExpiryPromotionDecision
            isRefreshing={isRefreshing}
            item={item}
            key={offer.proposalToken}
            onDecided={handleDecided}
            onTermsChanged={handleTermsChanged}
            warehouseId={warehouseId}
          />
        )}
        <p
          aria-live="polite"
          className={feedback === undefined ? 'sr-only' : 'text-sm font-semibold'}
          data-testid="promotion-decision"
          ref={decisionRef}
          tabIndex={-1}
        >
          {feedback}
        </p>
      </Card>
    </li>
  );
};

export const WarehouseExpiryPromotions = ({ t: warehouseText, warehouse }: WarehouseExpiryPromotionsProps): ReactElement => {
  const { createSectionTranslator, formatCalendarDate, t: baseText } = useI18n();
  const t = createSectionTranslator(expiryPromotionsMessages);
  const query = useWarehouseExpiryPromotions(warehouse);
  if (isReadAccessDenied(query.error)) {
    return <p role="status">{warehouseText('warehouseWork.noAccess')}</p>;
  }
  return (
    <WidgetStates
      data={query.data}
      empty={<p className="text-sm" role="status">{t('expiryPromotions.empty')}</p>}
      error={query.error}
      isEmpty={result => result.isWmsEnabled && result.items.length === 0}
      isRetrying={query.isFetching}
      loadingLabel={baseText('routing.section.loading')}
      onRetry={query.refetch}
      skeleton={<Skeleton className="h-36 w-full" />}
    >
      {({ isWmsEnabled, items, localDate }) => isWmsEnabled
        ? (
            <div className="flex min-w-0 flex-col gap-2">
              {localDate !== undefined && (
                <p className="text-sm text-on-panel-muted">{t('expiryPromotions.asOf', { date: formatCalendarDate(localDate) })}</p>
              )}
              <ul className="grid min-w-0 gap-3 @lg:grid-cols-2">
                {items.map(item => (
                  <ExpiryPromotionRow
                    isRefreshing={query.isFetching}
                    item={item}
                    key={item.batchId}
                    onRefresh={query.refetch}
                    warehouseId={warehouse.id}
                    warehouseText={warehouseText}
                  />
                ))}
              </ul>
            </div>
          )
        : <p className="text-sm" role="status">{t('expiryPromotions.wmsUnavailable')}</p>}
    </WidgetStates>
  );
};
