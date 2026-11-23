import type { OrganizationShowcase } from '@skladburg/contracts/organization/v1/showcase';
import type { ReplenishmentPolicySettings } from '@skladburg/contracts/wms/v1/replenishment_policy';
import type { ReactElement } from 'react';

import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';

import type { useReplenishmentPolicyPartners } from '../../api/useReplenishmentPolicyPartners';
import type { ReplenishmentPolicyTranslate } from '../../i18n/replenishmentPolicyRu';

interface WarehouseReplenishmentPolicyValuesProps {
  partners: ReturnType<typeof useReplenishmentPolicyPartners>['data'];
  settings: ReplenishmentPolicySettings;
  t: ReplenishmentPolicyTranslate;
}

export const WarehouseReplenishmentPolicyValues = ({ partners, settings, t }: WarehouseReplenishmentPolicyValuesProps): ReactElement => {
  const { locale } = useI18n();
  const format = new Intl.NumberFormat(locale);
  const {
    autoApprovalLimit, orderBudget, preferredCarrierOrganizationId, preferredSupplierOrganizationId, safetyStockDays, targetStockDays,
  } = settings;
  const empty = t('supplyPolicy.emptyValue');
  const readPartner = (id: string | undefined, choices: readonly OrganizationShowcase[] | undefined): string => (
    id === undefined
      ? t('supplyPolicy.emptyPreference')
      : choices?.find(choice => choice.id === id)?.name ?? t('supplyPolicy.selectedUnavailable')
  );
  const values = [
    { id: 'target', label: 'supplyPolicy.target', value: targetStockDays === undefined ? empty : format.format(targetStockDays) },
    { id: 'safety', label: 'supplyPolicy.safety', value: safetyStockDays === undefined ? empty : format.format(safetyStockDays) },
    { id: 'supplier', label: 'supplyPolicy.preferredSupplier', value: readPartner(preferredSupplierOrganizationId, partners?.suppliers) },
    { id: 'carrier', label: 'supplyPolicy.preferredCarrier', value: readPartner(preferredCarrierOrganizationId, partners?.carriers) },
    { id: 'budget', label: 'supplyPolicy.budget', value: orderBudget === undefined ? empty : formatMoney(locale, orderBudget) },
    { id: 'limit', label: 'supplyPolicy.limit', value: autoApprovalLimit === undefined ? empty : formatMoney(locale, autoApprovalLimit) },
  ] as const;

  return (
    <dl className="flex min-w-0 flex-col divide-y divide-line text-sm">
      {values.map(({ id, label, value }) => (
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1.5" key={id}>
          <dt className="text-on-panel-muted">{t(label)}</dt>
          <dd className="min-w-0 font-medium tabular-nums wrap-anywhere" data-testid={`warehouse-supply-policy-value-${id}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
};
