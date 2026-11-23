import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { useCan } from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  AccessButton,
  Button,
  Skeleton,
  useFocusHandoff,
  WidgetStates,
} from '@/shared/ui';

import type { ReplenishmentPolicyScopeValue } from '../../api/useReplenishmentPolicy';

import { useReplenishmentPolicy } from '../../api/useReplenishmentPolicy';
import { useReplenishmentPolicyPartners } from '../../api/useReplenishmentPolicyPartners';
import { replenishmentPolicyMessages } from '../../i18n/replenishmentPolicyRu';
import { WarehouseReplenishmentAutoApproval } from './WarehouseReplenishmentAutoApproval';
import { WarehouseReplenishmentPolicyForm } from './WarehouseReplenishmentPolicyForm';
import { WarehouseReplenishmentPolicyValues } from './WarehouseReplenishmentPolicyValues';

interface WarehouseReplenishmentPolicyProps extends ReplenishmentPolicyScopeValue {
  onClose: () => void;
  onEditingChange: (isEditing: boolean) => void;
  productName: string;
}

export const WarehouseReplenishmentPolicy = ({
  onClose, onEditingChange, productId, productName, warehouseId,
}: WarehouseReplenishmentPolicyProps): ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const t = createSectionTranslator(replenishmentPolicyMessages);
  const scope = { productId, warehouseId };
  const query = useReplenishmentPolicy(scope);
  const canManage = useCan(PermissionCode.AUTO_ORDER_MANAGE, { kind: 'organization' });
  const [isEditing, setIsEditing] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { ref: editButtonRef, requestFocus: requestEditFocus } = useFocusHandoff<HTMLButtonElement>('warehouse-supply-policy-edit');
  const isReadDenied = isReadAccessDenied(query.error);
  const settings = isReadDenied ? undefined : query.data?.policy?.settings;
  const hasPreferences = settings?.preferredSupplierOrganizationId !== undefined || settings?.preferredCarrierOrganizationId !== undefined;
  const partners = useReplenishmentPolicyPartners(!isReadDenied && (isEditing || hasPreferences));

  const handleRefresh = (): void => {
    void query.refetch();
  };

  const handleEdit = (): void => {
    setHasSaved(false);
    setIsEditing(true);
    onEditingChange(true);
    headingRef.current?.focus();
  };

  const handleCancel = (): void => {
    setIsEditing(false);
    onEditingChange(false);
    requestEditFocus();
  };

  const handleSave = (): void => {
    setHasSaved(true);
    handleCancel();
  };

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    return () => {
      onEditingChange(false);
    };
  }, [onEditingChange]);

  return (
    <section
      aria-labelledby={headingId}
      className="@container flex min-w-0 flex-col gap-3 rounded-control border border-line bg-panel-solid p-3"
      data-testid="warehouse-supply-policy"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold" id={headingId} ref={headingRef} tabIndex={-1}>{t('supplyPolicy.open')}</h3>
          <p className="text-sm text-on-panel-muted wrap-anywhere" translate="no">{productName}</p>
        </div>
        {(!isEditing || isReadDenied) && (
          <Button data-testid="warehouse-supply-policy-close" onClick={onClose} variant="secondary">{t('supplyPolicy.close')}</Button>
        )}
      </div>
      {isReadDenied
        ? <p role="status">{t('supplyPolicy.noAccess')}</p>
        : (
            <WidgetStates
              data={query.data}
              error={query.error}
              isRetrying={query.isFetching}
              loadingLabel={baseText('routing.section.loading')}
              onRetry={handleRefresh}
              skeleton={<Skeleton className="h-24 w-full" />}
            >
              {({ policy }) => isEditing
                ? (
                    <WarehouseReplenishmentPolicyForm
                      current={policy}
                      hasRefreshError={query.isError}
                      isRefreshing={query.isFetching}
                      onCancel={handleCancel}
                      onRefresh={handleRefresh}
                      onSave={handleSave}
                      partners={partners}
                      scope={scope}
                      t={t}
                    />
                  )
                : (
                    <>
                      {hasSaved && (
                        <p className="text-sm" data-testid="warehouse-supply-policy-saved" role="status">{t('supplyPolicy.saved')}</p>
                      )}
                      {policy?.settings === undefined
                        ? (
                            <p className="text-sm text-on-panel-muted" data-testid="warehouse-supply-policy-empty">
                              {t('supplyPolicy.empty')}
                            </p>
                          )
                        : (
                            <>
                              <WarehouseReplenishmentPolicyValues partners={partners.data} settings={policy.settings} t={t} />
                              <WarehouseReplenishmentAutoApproval
                                hasReadError={query.isError}
                                isRefreshing={query.isFetching}
                                onRefresh={handleRefresh}
                                policy={policy}
                              />
                            </>
                          )}
                      {canManage
                        ? (
                            <AccessButton
                              access={{ status: 'allowed' }}
                              className="self-start"
                              data-testid="warehouse-supply-policy-edit"
                              onClick={handleEdit}
                              ref={editButtonRef}
                              variant="secondary"
                            >
                              {t(policy === undefined ? 'supplyPolicy.setup' : 'supplyPolicy.edit')}
                            </AccessButton>
                          )
                        : (
                            <p className="text-sm text-on-panel-muted" data-testid="warehouse-supply-policy-read-only">
                              {t('supplyPolicy.readOnly')}
                            </p>
                          )}
                    </>
                  )}
            </WidgetStates>
          )}
    </section>
  );
};
