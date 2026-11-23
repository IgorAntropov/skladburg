import type { ReplenishmentPolicy } from '@skladburg/contracts/wms/v1/replenishment_policy';
import type {
  ReactElement,
  SyntheticEvent,
} from 'react';

import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import { useState } from 'react';

import { useCommandAccess } from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import { useNavigationGuard } from '@/shared/routing';
import {
  ActionButton,
  Button,
  CommandErrorNotice,
  LeaveConfirm,
  SelectField,
  TextField,
} from '@/shared/ui';

import type { ReplenishmentPolicyScopeValue } from '../../api/useReplenishmentPolicy';
import type { useReplenishmentPolicyPartners } from '../../api/useReplenishmentPolicyPartners';
import type { ReplenishmentPolicyTranslate } from '../../i18n/replenishmentPolicyRu';

import { useReplenishmentPolicyForm } from '../../api/useReplenishmentPolicy';
import { WarehouseReplenishmentPolicyValues } from './WarehouseReplenishmentPolicyValues';

interface WarehouseReplenishmentPolicyFormProps {
  current: ReplenishmentPolicy | undefined;
  hasRefreshError: boolean;
  isRefreshing: boolean;
  onCancel: () => void;
  onRefresh: () => void;
  onSave: () => void;
  partners: ReturnType<typeof useReplenishmentPolicyPartners>;
  scope: ReplenishmentPolicyScopeValue;
  t: ReplenishmentPolicyTranslate;
}

const TEXT_FIELDS = [
  { hint: undefined, id: 'target', inputMode: 'numeric', label: 'supplyPolicy.target', name: 'targetStockDays' },
  { hint: undefined, id: 'safety', inputMode: 'numeric', label: 'supplyPolicy.safety', name: 'safetyStockDays' },
  { hint: 'supplyPolicy.budgetHint', id: 'budget', inputMode: 'decimal', label: 'supplyPolicy.budget', name: 'orderBudget' },
  { hint: 'supplyPolicy.limitHint', id: 'limit', inputMode: 'decimal', label: 'supplyPolicy.limit', name: 'autoApprovalLimit' },
] as const;

const PARTNER_FIELDS = [
  { directory: 'suppliers', id: 'supplier', label: 'supplyPolicy.supplier', name: 'preferredSupplierOrganizationId' },
  { directory: 'carriers', id: 'carrier', label: 'supplyPolicy.carrier', name: 'preferredCarrierOrganizationId' },
] as const;

export const WarehouseReplenishmentPolicyForm = ({
  current, hasRefreshError, isRefreshing, onCancel, onRefresh, onSave, partners, scope, t,
}: WarehouseReplenishmentPolicyFormProps): ReactElement => {
  const [initialPolicy] = useState(current);
  const [expectedVersion, setExpectedVersion] = useState(initialPolicy?.version ?? 0n);
  const [isComparing, setIsComparing] = useState(false);
  const form = useReplenishmentPolicyForm(scope, initialPolicy, expectedVersion, onSave, t);
  const access = useCommandAccess(form.command.method, { kind: 'organization' });
  const { cancelLeave, confirmLeave, isLeavePending, requestLeave } = useNavigationGuard(
    form.isDirty || form.command.isPending, undefined, { isContextChangeGuarded: true },
  );
  const latestVersion = current?.version ?? 0n;
  const isVersionChanged = latestVersion !== expectedVersion;
  const hasConflict = isVersionChanged || form.command.apiError?.code === ErrorCode.VERSION_CONFLICT;
  const canWrite = access.status === 'allowed' && !isReadAccessDenied(form.command.error);
  const isSubmitBlocked = hasConflict || isLeavePending || form.command.isPending || !form.isDirty;
  const isDirectoryError = partners.isError && partners.data === undefined;

  const handleCompare = (): void => {
    setIsComparing(true);
    onRefresh();
  };

  const handleKeepDraft = (): void => {
    form.command.reset();
    setExpectedVersion(latestVersion);
    setIsComparing(false);
  };

  const handleCancel = (): void => {
    requestLeave(onCancel);
  };

  const handleRetryDirectory = (): void => {
    void partners.refetch();
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    if (isSubmitBlocked || !canWrite) {
      event.preventDefault();
      return;
    }
    form.handleSubmit(event);
  };

  return (
    <form className="flex min-w-0 flex-col gap-3" data-testid="warehouse-supply-policy-form" noValidate onSubmit={handleSubmit}>
      {!canWrite && <p role="status">{t('supplyPolicy.writeDenied')}</p>}
      <div className="grid gap-x-4 gap-y-2 @md:grid-cols-2">
        {TEXT_FIELDS.map(({ hint, id, inputMode, label, name }) => {
          const field = form.getFieldProps(name);
          return (
            <div className="min-w-0" data-testid={`warehouse-supply-policy-${id}`} key={name}>
              <TextField
                {...field}
                hint={hint === undefined ? undefined : t(hint)}
                inputMode={inputMode}
                isReadOnly={!canWrite || field.isReadOnly}
                label={t(label)}
                messageLines={2}
              />
            </div>
          );
        })}
        {PARTNER_FIELDS.map(({ directory, id, label, name }) => {
          const field = form.getFieldProps(name);
          const choices = partners.data?.[directory] ?? [];
          const selectedId = form.watchField(name);
          const isSelectedUnavailable = selectedId !== '' && !choices.some(choice => choice.id === selectedId);
          return (
            <div className="min-w-0" data-testid={`warehouse-supply-policy-${id}`} key={name}>
              <SelectField
                {...field}
                isReadOnly={!canWrite || field.isReadOnly || (choices.length === 0 && selectedId === '')}
                label={t(label)}
              >
                <option value="">{t('supplyPolicy.emptyPreference')}</option>
                {isSelectedUnavailable && <option value={selectedId}>{t('supplyPolicy.selectedUnavailable')}</option>}
                {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
              </SelectField>
            </div>
          );
        })}
      </div>
      {!partners.canRead && <p className="text-sm text-on-panel-muted" role="status">{t('supplyPolicy.noDirectoryAccess')}</p>}
      {isDirectoryError && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm" role="status">{t('supplyPolicy.directoryError')}</p>
          <Button disabled={partners.isFetching} onClick={handleRetryDirectory} variant="secondary">{t('supplyPolicy.retry')}</Button>
        </div>
      )}
      {hasConflict && (
        <div
          className="flex min-w-0 flex-col items-start gap-2 rounded-control border border-line-strong p-3"
          data-testid="warehouse-supply-policy-conflict"
        >
          <p role="status">{t('supplyPolicy.conflict')}</p>
          <Button data-testid="warehouse-supply-policy-compare" disabled={isRefreshing} onClick={handleCompare} variant="secondary">
            {t('supplyPolicy.compare')}
          </Button>
          {isComparing && hasRefreshError && <p className="text-sm" role="status">{t('supplyPolicy.refreshError')}</p>}
          {isComparing && isVersionChanged && (
            <>
              <div className="w-full min-w-0" data-testid="warehouse-supply-policy-current">
                <p className="font-medium">{t('supplyPolicy.current')}</p>
                {current?.settings === undefined
                  ? <p className="text-sm">{t('supplyPolicy.empty')}</p>
                  : <WarehouseReplenishmentPolicyValues partners={partners.data} settings={current.settings} t={t} />}
              </div>
              <Button
                data-testid="warehouse-supply-policy-keep-draft"
                disabled={isRefreshing || hasRefreshError}
                onClick={handleKeepDraft}
                variant="secondary"
              >
                {t('supplyPolicy.keepDraft')}
              </Button>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-2">
        {canWrite && (
          <ActionButton
            access={access}
            command={form.command}
            data-testid="warehouse-supply-policy-save"
            errorPlacement="external"
            isDisabled={isSubmitBlocked}
            type="submit"
          >
            {t('supplyPolicy.save')}
          </ActionButton>
        )}
        <Button
          data-testid="warehouse-supply-policy-cancel"
          disabled={form.command.isPending || isLeavePending}
          onClick={handleCancel}
          variant="secondary"
        >
          {t('supplyPolicy.cancel')}
        </Button>
      </div>
      {!hasConflict && canWrite && <CommandErrorNotice command={form.command} />}
      {isLeavePending && (
        <LeaveConfirm
          data-testid="warehouse-supply-policy-discard"
          leaveLabel={t('supplyPolicy.leaveAction')}
          message={t('supplyPolicy.leave')}
          onLeave={confirmLeave}
          onStay={cancelLeave}
          stayLabel={t('supplyPolicy.stay')}
        />
      )}
    </form>
  );
};
