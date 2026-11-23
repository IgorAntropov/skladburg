import type { ReplenishmentPolicy } from '@skladburg/contracts/wms/v1/replenishment_policy';
import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  ReplenishmentAutoApprovalReason,
  ReplenishmentAutoApprovalStatus,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  useCallback,
  useRef,
} from 'react';

import {
  isPermissionGranted,
  useCommandAccess,
  useSessionQuery,
} from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import {
  ActionButton,
  Button,
} from '@/shared/ui';

import { useCanViewReplenishmentProposal } from '../../api/useCanViewReplenishmentProposal';
import { useSetReplenishmentAutoApproval } from '../../api/useReplenishmentPolicy';
import { replenishmentAutoApprovalMessages } from '../../i18n/replenishmentAutoApprovalRu';

interface ApprovalActionsProps extends AutoApprovalProps {
  onFocusHeading: () => void;
}

interface AutoApprovalProps {
  hasReadError: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  policy: ReplenishmentPolicy;
}

const SEND_PERMISSIONS = [
  PermissionCode.AUTO_ORDER_APPROVE, PermissionCode.DEAL_CREATE, PermissionCode.DEAL_VIEW, PermissionCode.DEAL_APPROVE,
] as const;
const ORGANIZATION_SCOPE = { kind: 'organization' } as const;
const REASONS = {
  [ReplenishmentAutoApprovalReason.ACCESS_REVOKED]: 'autoApproval.accessRevoked',
  [ReplenishmentAutoApprovalReason.ORDER_STOPPED]: 'autoApproval.orderStopped',
  [ReplenishmentAutoApprovalReason.POLICY_CHANGED]: 'autoApproval.policyChanged',
  [ReplenishmentAutoApprovalReason.UNSPECIFIED]: undefined,
} as const;

const ApprovalActions = ({ hasReadError, isRefreshing, onFocusHeading, onRefresh, policy }: ApprovalActionsProps): null | ReactElement => {
  const { createSectionTranslator } = useI18n();
  const { data: session } = useSessionQuery();
  const canReadProposal = useCanViewReplenishmentProposal(policy.warehouseId);
  const scope = { productId: policy.productId, warehouseId: policy.warehouseId };
  const enable = useSetReplenishmentAutoApproval(scope, policy.version, true);
  const disable = useSetReplenishmentAutoApproval(scope, policy.version, false);
  const access = useCommandAccess(enable.method, ORGANIZATION_SCOPE);
  const t = createSectionTranslator(replenishmentAutoApprovalMessages);
  const handleActionsRef = useCallback((element: HTMLDivElement | null): (() => void) | undefined => {
    if (element === null) {
      return undefined;
    }
    return () => {
      if (element.contains(element.ownerDocument.activeElement)) {
        onFocusHeading();
      }
    };
  }, [onFocusHeading]);
  const isEnabled = policy.autoApprovalStatus === ReplenishmentAutoApprovalStatus.ENABLED;
  const needsAuthorization = policy.autoApprovalStatus === ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION;
  const canSend = canReadProposal && SEND_PERMISSIONS.every(code =>
    isPermissionGranted(session?.permissions ?? [], code, ORGANIZATION_SCOPE));
  const hasLimit = (policy.settings?.autoApprovalLimit?.amountMinor ?? 0n) > 0n;
  const hasConflict = enable.apiError?.code === ErrorCode.VERSION_CONFLICT || disable.apiError?.code === ErrorCode.VERSION_CONFLICT;
  const isBlocked = isRefreshing || enable.isPending || disable.isPending || hasConflict || hasReadError;
  const label = isEnabled ? 'autoApproval.disable' : needsAuthorization ? 'autoApproval.enableAgain' : 'autoApproval.enable';

  if (access.status !== 'allowed') {
    return null;
  }
  return (
    <div className="flex flex-wrap items-start gap-2 empty:hidden" ref={handleActionsRef}>
      {(isEnabled || canSend) && (
        <ActionButton
          access={access}
          command={isEnabled ? disable : enable}
          data-testid="warehouse-supply-policy-auto-approval-toggle"
          isDisabled={isBlocked || (!isEnabled && !hasLimit)}
          variant="secondary"
        >
          {t(label)}
        </ActionButton>
      )}
      {needsAuthorization && (
        <ActionButton
          access={access}
          command={disable}
          data-testid="warehouse-supply-policy-auto-approval-disable"
          isDisabled={isBlocked}
          variant="ghost"
        >
          {t('autoApproval.disable')}
        </ActionButton>
      )}
      {hasConflict && !hasReadError && (
        <Button disabled={isRefreshing} onClick={onRefresh} variant="secondary">{t('autoApproval.refresh')}</Button>
      )}
    </div>
  );
};

export const WarehouseReplenishmentAutoApproval = (props: AutoApprovalProps): ReactElement => {
  const { createSectionTranslator, locale } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const handleFocusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const { policy } = props;
  const t = createSectionTranslator(replenishmentAutoApprovalMessages);
  const isEnabled = policy.autoApprovalStatus === ReplenishmentAutoApprovalStatus.ENABLED;
  const needsAuthorization = policy.autoApprovalStatus === ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION;
  const state = isEnabled ? 'enabled' : needsAuthorization ? 'reauthorization-required' : 'off';
  const status = isEnabled ? 'autoApproval.enabled' : needsAuthorization ? 'autoApproval.reauthorize' : 'autoApproval.off';
  const reason = needsAuthorization ? REASONS[policy.autoApprovalReason] : undefined;
  const limit = policy.settings?.autoApprovalLimit;
  return (
    <section
      className="flex flex-col gap-2 border-t border-line pt-3"
      data-state={state}
      data-testid="warehouse-supply-policy-auto-approval"
    >
      <h4 className="text-sm font-semibold" data-testid="warehouse-supply-policy-auto-approval-heading" ref={headingRef} tabIndex={-1}>
        {t('autoApproval.title')}
      </h4>
      <p className="text-sm" role="status">
        {t(status)}
        {reason !== undefined && ` ${t(reason)}`}
      </p>
      <p className="text-sm text-on-panel-muted">
        {limit !== undefined && limit.amountMinor > 0n
          ? t('autoApproval.limit', { limit: formatMoney(locale, limit) })
          : t('autoApproval.noLimit')}
      </p>
      {props.hasReadError && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p role="status">{t('autoApproval.refreshFailed')}</p>
          <Button disabled={props.isRefreshing} onClick={props.onRefresh} variant="secondary">{t('autoApproval.refresh')}</Button>
        </div>
      )}
      <ApprovalActions {...props} key={`${String(policy.version)}:${state}`} onFocusHeading={handleFocusHeading} />
    </section>
  );
};
