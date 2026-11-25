import type { CalendarDate } from '@skladburg/contracts/common/v1/date';
import type { Money } from '@skladburg/contracts/common/v1/money';
import type { ReplenishmentProposal } from '@skladburg/contracts/wms/v1/replenishment_proposal';
import type {
  ReactElement,
  ReactNode,
} from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import {
  ReplenishmentApprovalMode,
  ReplenishmentProposalState,
  ReplenishmentProposalWarning,
  ReplenishmentRankingReason,
  ReplenishmentSupplierSource,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { useCan } from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import {
  Button,
  Skeleton,
  TextLink,
  useFocusHandoff,
  WidgetStates,
} from '@/shared/ui';

import type { ReplenishmentProposalTranslate } from '../../i18n/replenishmentProposalRu';
import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useReplenishmentProposal } from '../../api/useReplenishmentProposal';
import { replenishmentProposalMessages } from '../../i18n/replenishmentProposalRu';
import { warehouseStockForecastMessages } from '../../i18n/warehouseStockForecastRu';
import { formatForecastQuantity } from '../../model/formatForecastValue';
import { WarehouseReplenishmentApproval } from './WarehouseReplenishmentApproval';

type MessageKeyValue = Exclude<Parameters<ReplenishmentProposalTranslate>[0],
  'proposal.approvalLimit' | 'proposal.dealLimit' | 'proposal.routeValue'>;

interface ProposalDetailsProps {
  action: ReactNode;
  isAutoApproved: boolean;
  proposal: ReplenishmentProposal;
  state: ReplenishmentProposalState;
  t: ReplenishmentProposalTranslate;
  warehouseText: WarehouseWorkTranslate;
}

interface ProposalFactValue {
  display: string;
  raw: string;
}

interface ProposalReceiptValue {
  dealId: string;
  token: string;
}

interface ProposalRowsProps {
  isEmphasized?: boolean | undefined;
  rows: readonly ProposalRowValue[];
  t: ReplenishmentProposalTranslate;
}

interface ProposalRowValue {
  id: string;
  label: MessageKeyValue;
  value: ProposalFactValue | undefined;
}

interface WarehouseReplenishmentProposalProps {
  onClose: () => void;
  productId: string;
  productName: string;
  t: WarehouseWorkTranslate;
  warehouseId: string;
}

const STATES = {
  [ReplenishmentProposalState.BUDGET_EXCEEDED]: { id: 'budget-exceeded', label: 'proposal.budgetExceeded' },
  [ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED]: { id: 'delivery-quote-required', label: 'proposal.deliveryQuoteRequired' },
  [ReplenishmentProposalState.INSUFFICIENT_HISTORY]: { id: 'insufficient-history', label: 'proposal.insufficientHistory' },
  [ReplenishmentProposalState.INSUFFICIENT_SUPPLY]: { id: 'insufficient-supply', label: 'proposal.insufficientSupply' },
  [ReplenishmentProposalState.NO_POLICY]: { id: 'no-policy', label: 'proposal.noPolicy' },
  [ReplenishmentProposalState.ORDER_PENDING]: { id: 'order-pending', label: 'proposal.orderPending' },
  [ReplenishmentProposalState.QUOTE_UNAVAILABLE]: { id: 'quote-unavailable', label: 'proposal.quoteUnavailable' },
  [ReplenishmentProposalState.READY]: { id: 'ready', label: 'proposal.ready' },
  [ReplenishmentProposalState.STOCK_SUFFICIENT]: { id: 'stock-sufficient', label: 'proposal.stockSufficient' },
  [ReplenishmentProposalState.SUPPLIER_REQUIRED]: { id: 'supplier-required', label: 'proposal.supplierRequired' },
  [ReplenishmentProposalState.UNSPECIFIED]: { id: 'unavailable', label: 'proposal.unavailable' },
  [ReplenishmentProposalState.WMS_UNAVAILABLE]: { id: 'wms-unavailable', label: 'proposal.wmsUnavailable' },
  [ReplenishmentProposalState.ZERO_CONSUMPTION]: { id: 'zero-consumption', label: 'proposal.zeroConsumption' },
} as const;

const readProposalState = (state: ReplenishmentProposalState): typeof STATES[ReplenishmentProposalState] =>
  Object.hasOwn(STATES, state) ? STATES[state] : STATES[ReplenishmentProposalState.UNSPECIFIED];

const SOURCES = new Map<ReplenishmentSupplierSource, { id: string; label: MessageKeyValue }>([
  [ReplenishmentSupplierSource.LAST_SUCCESSFUL_DEAL, { id: 'last-successful-deal', label: 'proposal.sourceLastSuccessful' }],
  [ReplenishmentSupplierSource.PREFERRED, { id: 'preferred', label: 'proposal.sourcePreferred' }],
  [ReplenishmentSupplierSource.PRODUCT_LINK, { id: 'product-link', label: 'proposal.sourceLink' }],
  [ReplenishmentSupplierSource.RANKED, { id: 'ranked', label: 'proposal.sourceRanked' }],
]);

const RANKING_REASONS = new Map<ReplenishmentRankingReason, MessageKeyValue>([
  [ReplenishmentRankingReason.EQUAL_TERMS, 'proposal.rankingEqualTerms'],
  [ReplenishmentRankingReason.LOWEST_TOTAL, 'proposal.rankingLowestTotal'],
  [ReplenishmentRankingReason.RATING, 'proposal.rankingRating'],
]);

const WARNINGS = new Map<ReplenishmentProposalWarning, { id: string; label: MessageKeyValue }>([
  [ReplenishmentProposalWarning.MINIMUM_ORDER, { id: 'minimum-order', label: 'proposal.minimumWarning' }],
  [ReplenishmentProposalWarning.ORDER_STEP, { id: 'order-step', label: 'proposal.stepWarning' }],
  [ReplenishmentProposalWarning.PENDING_RECEIPT, { id: 'pending-receipt', label: 'proposal.pendingReceipt' }],
  [ReplenishmentProposalWarning.SHORTAGE_BEFORE_ARRIVAL, { id: 'shortage-before-arrival', label: 'proposal.shortage' }],
]);

const textValue = (value: string | undefined): ProposalFactValue | undefined =>
  value === undefined || value === '' ? undefined : { display: value, raw: value };

const isoDate = ({ day, month, year }: CalendarDate): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const ProposalRows = ({ isEmphasized = false, rows, t }: ProposalRowsProps): ReactElement => (
  <dl className="flex min-w-0 flex-col divide-y divide-line text-sm">
    {rows.map(({ id, label, value }) => value !== undefined && (
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5" key={id}>
        <dt className={isEmphasized ? 'font-semibold' : 'text-on-panel-muted'}>{t(label)}</dt>
        <dd
          className="min-w-0 font-medium tabular-nums wrap-anywhere"
          data-testid={`warehouse-replenishment-proposal-value-${id}`}
          data-value={value.raw}
        >
          {value.display}
        </dd>
      </div>
    ))}
  </dl>
);

const ProposalDetails = ({ action, isAutoApproved, proposal, state, t, warehouseText }: ProposalDetailsProps): ReactElement => {
  const { createSectionTranslator, formatCalendarDate, locale } = useI18n();
  const text = createSectionTranslator(warehouseStockForecastMessages);
  const { offer, orderQuantityBase } = proposal;
  const quote = offer?.quote;
  const stateText = readProposalState(state);
  const source = offer === undefined ? undefined : SOURCES.get(offer.supplierSource);
  const rankingReason = offer === undefined ? undefined : RANKING_REASONS.get(offer.rankingReason);
  const sourceLabel = rankingReason ?? source?.label;
  const amount = (value: bigint | undefined): ProposalFactValue | undefined => value === undefined
    ? undefined
    : ({
        display: formatForecastQuantity(proposal.baseUnit, value, locale, warehouseText, text), raw: String(value),
      });
  const money = (value: Money | undefined): ProposalFactValue | undefined =>
    value === undefined ? undefined : { display: formatMoney(locale, value), raw: String(value.amountMinor) };
  const day = (value: CalendarDate | undefined): ProposalFactValue | undefined =>
    value === undefined ? undefined : { display: formatCalendarDate(value), raw: isoDate(value) };
  const warnings = [...new Set(proposal.warnings)].map(warning => WARNINGS.get(warning)).filter(warning => warning !== undefined);
  const route = offer !== undefined && offer.shipFromCityName !== '' && offer.destinationCityName !== ''
    ? textValue(t('proposal.routeValue', { from: offer.shipFromCityName, to: offer.destinationCityName }))
    : undefined;
  const orderRows: ProposalRowValue[] = [
    { id: 'order', label: 'proposal.order', value: amount(orderQuantityBase) },
    { id: 'total', label: 'proposal.total', value: money(quote?.total) },
    { id: 'arrival', label: 'proposal.arrival', value: day(quote?.etaDate) },
    { id: 'supplier', label: 'proposal.supplier', value: textValue(offer?.supplierName) },
  ];
  const stockRows: ProposalRowValue[] = [
    { id: 'available', label: 'proposal.available', value: amount(proposal.availableQuantityBase) },
    { id: 'incoming', label: 'proposal.incoming', value: amount(proposal.incomingQuantityBase) },
    { id: 'position', label: 'proposal.position', value: amount(proposal.positionQuantityBase) },
    { id: 'reorder-point', label: 'proposal.reorderPoint', value: amount(proposal.reorderPointQuantityBase) },
    { id: 'target', label: 'proposal.target', value: amount(proposal.targetQuantityBase) },
    { id: 'needed', label: 'proposal.needed', value: amount(proposal.neededQuantityBase) },
    { id: 'excess', label: 'proposal.excess', value: amount(proposal.excessQuantityBase === 0n ? undefined : proposal.excessQuantityBase) },
  ];
  const offerRows: ProposalRowValue[] = [
    { id: 'route', label: 'proposal.route', value: route },
    { id: 'lead', label: 'proposal.lead', value: proposal.leadDays === undefined ? undefined : textValue(String(proposal.leadDays)) },
    { id: 'minimum', label: 'proposal.minimum', value: amount(offer?.minOrderQuantityBase) },
    { id: 'step', label: 'proposal.step', value: amount(offer?.orderStepBase) },
    { id: 'goods', label: 'proposal.goods', value: money(quote?.goodsTotal) },
    { id: 'delivery', label: 'proposal.delivery', value: money(quote?.deliveryPrice) },
    { id: 'budget', label: 'proposal.budget', value: money(proposal.orderBudget) },
    { id: 'preferred-carrier', label: 'proposal.preferredCarrier', value: textValue(offer?.preferredCarrierName) },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="font-medium" data-testid={isAutoApproved ? 'warehouse-replenishment-proposal-auto-approved' : undefined} role="status">
        {t(isAutoApproved ? 'proposal.autoApproved' : stateText.label)}
      </p>
      {orderRows.some(row => row.value !== undefined) && <ProposalRows isEmphasized rows={orderRows} t={t} />}
      {warnings.length > 0 && (
        <ul className="list-disc space-y-1 ps-5 text-sm text-on-panel-muted">
          {warnings.map(({ id, label }) => (
            <li data-testid={`warehouse-replenishment-proposal-warning-${id}`} key={id}>{t(label)}</li>
          ))}
        </ul>
      )}
      {action}
      {stockRows.some(row => row.value !== undefined) && (
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">{t('proposal.stock')}</h4>
          <ProposalRows rows={stockRows} t={t} />
        </div>
      )}
      {offerRows.some(row => row.value !== undefined) && (
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">{t('proposal.quote')}</h4>
          {sourceLabel !== undefined && <p className="mt-1 text-sm text-on-panel-muted">{t(sourceLabel)}</p>}
          {quote?.method === DeliveryMethod.SUPPLIER && <p className="text-sm text-on-panel-muted">{t('proposal.supplierDelivery')}</p>}
          <ProposalRows rows={offerRows} t={t} />
        </div>
      )}
    </div>
  );
};

export const WarehouseReplenishmentProposal = ({
  onClose, productId, productName, t: warehouseText, warehouseId,
}: WarehouseReplenishmentProposalProps): ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const t = createSectionTranslator(replenishmentProposalMessages);
  const query = useReplenishmentProposal(warehouseId, productId);
  const canViewDeal = useCan(PermissionCode.DEAL_VIEW, { kind: 'organization' });
  const { ref: dealLinkRef, requestFocus: focusDealLink } = useFocusHandoff<HTMLAnchorElement>('warehouse-replenishment-deal');
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [receipt, setReceipt] = useState<ProposalReceiptValue>();
  const [hasTermsChanged, setHasTermsChanged] = useState(false);
  const proposal = query.data?.proposal;
  const source = proposal?.offer?.supplierSource;
  const token = proposal?.calculationToken;
  const quote = proposal?.offer?.quote;
  const total = quote?.total;
  const goodsTotal = quote?.goodsTotal;
  const dealId = proposal?.activeDealId ?? (receipt?.token === token ? receipt?.dealId : undefined);
  const state = dealId === undefined ? proposal?.state : ReplenishmentProposalState.ORDER_PENDING;
  const canShowApproval = proposal?.state === ReplenishmentProposalState.READY && token !== undefined && token !== ''
    && total !== undefined && goodsTotal !== undefined && dealId === undefined;

  const handleApproved = (approvedDealId: string): void => {
    if (token !== undefined) {
      setReceipt({ dealId: approvedDealId, token });
    }
    if (canViewDeal) {
      focusDealLink();
    }
    setHasTermsChanged(false);
    query.refetch();
  };

  const handleTermsChanged = (): void => {
    headingRef.current?.focus();
    setHasTermsChanged(true);
    query.refetch();
  };

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const isAutoApproved = canViewDeal && proposal?.activeDealId !== undefined
    && proposal.approvalMode === ReplenishmentApprovalMode.AUTOMATIC;
  const action = (
    <>
      {hasTermsChanged && dealId === undefined && <p role="status">{t('proposal.termsChanged')}</p>}
      {canViewDeal && dealId !== undefined && (
        <TextLink
          data-testid="warehouse-replenishment-proposal-deal"
          ref={dealLinkRef}
          to={{ kind: 'object', object: { id: dealId, type: 'deal' } }}
        >
          {t('proposal.openDeal')}
        </TextLink>
      )}
      {canShowApproval && (
        <WarehouseReplenishmentApproval
          calculationToken={token}
          goodsTotal={goodsTotal}
          isRefreshing={query.isFetching}
          key={token}
          onApproved={handleApproved}
          onTermsChanged={handleTermsChanged}
          productId={productId}
          t={t}
          total={total}
          warehouseId={warehouseId}
        />
      )}
    </>
  );

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-control border border-line bg-panel-solid p-3"
      data-source={source === undefined ? undefined : SOURCES.get(source)?.id}
      data-state={state === undefined ? undefined : readProposalState(state).id}
      data-testid="warehouse-replenishment-proposal"
      data-token={token === '' || state === ReplenishmentProposalState.ORDER_PENDING ? undefined : token}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold" id={headingId} ref={headingRef} tabIndex={-1}>{t('proposal.title')}</h3>
          <p className="text-sm text-on-panel-muted wrap-anywhere" translate="no">{productName}</p>
        </div>
        <Button data-testid="warehouse-replenishment-proposal-close" onClick={onClose} variant="secondary">{t('proposal.close')}</Button>
      </div>
      {isReadAccessDenied(query.error)
        ? <p role="status">{t('proposal.unavailable')}</p>
        : (
            <WidgetStates
              data={query.data}
              empty={<p role="status">{t('proposal.unavailable')}</p>}
              error={query.error}
              isEmpty={result => result.proposal === undefined}
              isRetrying={query.isFetching}
              loadingLabel={baseText('routing.section.loading')}
              onRetry={query.refetch}
              skeleton={<Skeleton className="h-32 w-full" />}
            >
              {({ proposal: result }) => result === undefined
                ? null
                : (
                    <ProposalDetails
                      action={action}
                      isAutoApproved={isAutoApproved}
                      proposal={result}
                      state={state ?? result.state}
                      t={t}
                      warehouseText={warehouseText}
                    />
                  )}
            </WidgetStates>
          )}
    </section>
  );
};
