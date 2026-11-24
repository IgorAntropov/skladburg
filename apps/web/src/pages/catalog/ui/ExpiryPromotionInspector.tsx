import type { Money } from '@skladburg/contracts/common/v1/money';
import type {
  ExpiryPromotionDestinationQuote,
  GetExpiryPromotionResponse,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { getPermissionName } from '@skladburg/contracts/runtime';
import {
  ExpiryPromotionAvailability,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import { useState } from 'react';

import type { CommandAccessValue } from '@/shared/api';

import {
  isPermissionGranted,
  useOrganizationApprovalAccess,
  useSessionQuery,
} from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import { useNavigate } from '@/shared/routing';
import {
  ActionButton,
  Skeleton,
  TextLink,
  WidgetStates,
} from '@/shared/ui';

import {
  useExpiryPromotion,
  useOrderExpiryPromotion,
} from '../api/useExpiryPromotion';
import { expiryPromotionMessages } from '../i18n/expiryPromotionRu';
import { formatListingQuantity } from '../lib/formatListingQuantity';
import { useCatalogTexts } from '../model/useCatalogTexts';
import { CatalogTextsGate } from './CatalogTextsGate';

interface ExpiryPromotionInspectorProps {
  promotionId: string;
}

interface PromotionOrderButtonProps extends Pick<PromotionQuoteProps, 'isRefreshing' | 'onRefresh' | 'promotionId' | 'quote'> {
  goodsTotal: Money;
  total: Money;
}

interface PromotionQuoteProps extends ExpiryPromotionInspectorProps {
  isRefreshing: boolean;
  offer: GetExpiryPromotionResponse;
  onRefresh: () => void;
  quote: ExpiryPromotionDestinationQuote;
}

const DEAL_PERMISSIONS = [PermissionCode.DEAL_CREATE, PermissionCode.DEAL_VIEW] as const;
const ORGANIZATION_SCOPE = { kind: 'organization' } as const;

const PromotionOrderButton = ({
  goodsTotal, isRefreshing, onRefresh, promotionId, quote, total,
}: PromotionOrderButtonProps): ReactElement => {
  const { createSectionTranslator, locale } = useI18n();
  const navigate = useNavigate();
  const approval = useOrganizationApprovalAccess(WarehouseExpiryPromotionService.method.orderExpiryPromotion, goodsTotal, 'deal_approve');
  const { data: session } = useSessionQuery();
  const command = useOrderExpiryPromotion({
    expectedGoodsTotal: goodsTotal, expectedTotal: total, promotionId, quoteToken: quote.quoteToken, warehouseId: quote.warehouseId,
  }, (dealId) => {
    navigate({ kind: 'object', object: { id: dealId, type: 'deal' } }, { isFocusRequested: true });
  }, onRefresh);
  const t = createSectionTranslator(expiryPromotionMessages);
  const missingPermission = DEAL_PERMISSIONS.find(code => !isPermissionGranted(session?.permissions ?? [], code, ORGANIZATION_SCOPE));
  const access: CommandAccessValue = approval.access.status === 'allowed' && missingPermission !== undefined
    ? { permission: getPermissionName(missingPermission), status: 'denied' }
    : approval.access;

  return (
    <div className="flex flex-col gap-2">
      <ActionButton
        access={access}
        command={command}
        data-testid="expiry-promotion-order"
        isDisabled={isRefreshing || approval.limit !== undefined}
      >
        {t('expiryPromotion.order')}
      </ActionButton>
      {approval.limit !== undefined && (
        <p className="text-sm text-on-panel-muted">{t('expiryPromotion.limit', { amount: formatMoney(locale, approval.limit) })}</p>
      )}
    </div>
  );
};

const PromotionQuote = ({ isRefreshing, offer, onRefresh, promotionId, quote }: PromotionQuoteProps): null | ReactElement => {
  const { createSectionTranslator, formatCalendarDate, locale } = useI18n();
  const { listingT } = useCatalogTexts();
  const t = createSectionTranslator(expiryPromotionMessages);
  const { delivery } = quote;
  if (delivery?.goodsTotal === undefined || delivery.total === undefined || delivery.deliveryPrice === undefined
    || delivery.unitPrice === undefined || delivery.etaDate === undefined) {
    return null;
  }
  const { deliveryPrice, etaDate, goodsTotal, quantity, total, unitPrice } = delivery;
  const address = [quote.cityName, quote.warehouseAddress].filter(Boolean).join(', ');
  const price = formatMoney(locale, unitPrice);
  const unit = offer.priceUnit?.name;
  const rows = [
    [t('expiryPromotion.quantity'), formatListingQuantity(locale, offer, quantity, listingT)],
    [t('expiryPromotion.price'), unit ? t('expiryPromotion.unitPrice', { price, unit }) : price],
    [t('expiryPromotion.goodsTotal'), formatMoney(locale, goodsTotal)],
    [t('expiryPromotion.delivery'), formatMoney(locale, deliveryPrice)],
    [t('expiryPromotion.eta'), formatCalendarDate(etaDate)],
  ] as const;

  return (
    <li
      className="flex min-w-0 flex-col gap-3 border-t border-line pt-3"
      data-testid="expiry-promotion-quote"
      data-warehouse-id={quote.warehouseId}
    >
      <div>
        <h4 className="font-medium wrap-anywhere" translate="no">{quote.warehouseName}</h4>
        {address !== '' && <p className="text-sm text-on-panel-muted wrap-anywhere" translate="no">{address}</p>}
      </div>
      <dl className="flex flex-col gap-1.5 text-sm">
        {rows.map(([label, value]) => value !== undefined && (
          <div className="flex flex-wrap justify-between gap-x-3" key={label}>
            <dt className="text-on-panel-muted">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-x-3 border-t border-line pt-2 font-semibold">
          <dt>{t('expiryPromotion.total')}</dt>
          <dd className="tabular-nums" data-testid="expiry-promotion-total" data-value={String(total.amountMinor)}>
            {formatMoney(locale, total)}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-on-panel-muted">{t('expiryPromotion.holdHint')}</p>
      <PromotionOrderButton
        goodsTotal={goodsTotal}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        promotionId={promotionId}
        quote={quote}
        total={total}
      />
    </li>
  );
};

const PromotionContent = ({ promotionId }: ExpiryPromotionInspectorProps): ReactElement => {
  const { createSectionTranslator, formatCalendarDate, t: mainText } = useI18n();
  const query = useExpiryPromotion(promotionId);
  const [areTermsChanged, setAreTermsChanged] = useState(false);
  const t = createSectionTranslator(expiryPromotionMessages);
  const handleRefresh = (): void => {
    void query.refetch();
  };
  const handleTermsChanged = (): void => {
    setAreTermsChanged(true);
    handleRefresh();
  };
  return (
    <WidgetStates
      data={query.error === null ? query.data : undefined}
      error={query.error}
      isRetrying={query.isFetching}
      loadingLabel={mainText('routing.section.loading')}
      onRetry={handleRefresh}
      skeleton={<Skeleton className="h-36 w-full" />}
    >
      {offer => (
        <div className="flex min-w-0 flex-col gap-3" data-testid="expiry-promotion-inspector">
          <div>
            <h3 className="font-semibold wrap-anywhere" translate="no">{offer.productName}</h3>
            <p className="text-sm wrap-anywhere" translate="no">{offer.supplierName}</p>
            {offer.expiresOn !== undefined && (
              <p className="text-sm text-on-panel-muted">{t('expiryPromotion.expiry', { date: formatCalendarDate(offer.expiresOn) })}</p>
            )}
          </div>
          {offer.availability === ExpiryPromotionAvailability.READY
            ? (
                <>
                  {areTermsChanged && <p role="status">{t('expiryPromotion.termsChanged')}</p>}
                  <ul className="flex flex-col gap-4">
                    {offer.quotes.map(quote => (
                      <PromotionQuote
                        isRefreshing={query.isFetching}
                        key={quote.quoteToken}
                        offer={offer}
                        onRefresh={handleTermsChanged}
                        promotionId={promotionId}
                        quote={quote}
                      />
                    ))}
                  </ul>
                </>
              )
            : (
                <p role="status">
                  {t(offer.availability === ExpiryPromotionAvailability.ORDERED
                    ? 'expiryPromotion.ordered'
                    : 'expiryPromotion.unavailable')}
                </p>
              )}
          {offer.activeDealId !== '' && (
            <TextLink to={{ kind: 'object', object: { id: offer.activeDealId, type: 'deal' } }}>
              {t('expiryPromotion.openDeal')}
            </TextLink>
          )}
        </div>
      )}
    </WidgetStates>
  );
};

export const ExpiryPromotionInspector = ({ promotionId }: ExpiryPromotionInspectorProps): ReactElement => (
  <CatalogTextsGate skeleton={<Skeleton className="h-36 w-full" />}>
    <PromotionContent key={promotionId} promotionId={promotionId} />
  </CatalogTextsGate>
);
