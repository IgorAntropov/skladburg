import type { Money } from '@skladburg/contracts/common/v1/money';
import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { getPermissionName } from '@skladburg/contracts/runtime';
import { ReplenishmentProposalService } from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { CommandAccessValue } from '@/shared/api';

import {
  findOrganizationApprovalLimit,
  isPermissionGranted,
  useOrganizationApprovalAccess,
  useSessionQuery,
} from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import {
  ActionButton,
  CommandErrorNotice,
} from '@/shared/ui';

import type { ReplenishmentProposalTranslate } from '../../i18n/replenishmentProposalRu';

import {
  isReplenishmentTermsChanged,
  useApproveReplenishmentProposal,
} from '../../api/useApproveReplenishmentProposal';

interface WarehouseReplenishmentApprovalProps {
  calculationToken: string;
  goodsTotal: Money;
  isRefreshing: boolean;
  onApproved: (dealId: string) => void;
  onTermsChanged: () => void;
  productId: string;
  t: ReplenishmentProposalTranslate;
  total: Money;
  warehouseId: string;
}

const DEAL_PERMISSIONS = [PermissionCode.DEAL_CREATE, PermissionCode.DEAL_VIEW, PermissionCode.DEAL_APPROVE] as const;
const ORGANIZATION_SCOPE = { kind: 'organization' } as const;

export const WarehouseReplenishmentApproval = ({
  calculationToken, goodsTotal, isRefreshing, onApproved, onTermsChanged, productId, t, total, warehouseId,
}: WarehouseReplenishmentApprovalProps): ReactElement => {
  const { locale } = useI18n();
  const approval = useOrganizationApprovalAccess(
    ReplenishmentProposalService.method.approveReplenishmentProposal, total, 'auto_order_approve',
  );
  const { data: session } = useSessionQuery();
  const command = useApproveReplenishmentProposal({ calculationToken, expectedTotal: total, productId, warehouseId }, {
    onApproved, onTermsChanged,
  });
  const permissions = session?.permissions ?? [];
  const missingPermission = DEAL_PERMISSIONS.find(code => !isPermissionGranted(permissions, code, ORGANIZATION_SCOPE));
  const access: CommandAccessValue = approval.access.status === 'allowed' && missingPermission !== undefined
    ? { permission: getPermissionName(missingPermission), status: 'denied' }
    : approval.access;
  const limit = approval.limit ?? findOrganizationApprovalLimit(permissions, goodsTotal, getPermissionName(PermissionCode.DEAL_APPROVE));
  const limitKey = approval.limit === undefined ? 'proposal.dealLimit' : 'proposal.approvalLimit';

  return (
    <div className="flex flex-col items-start gap-2">
      <ActionButton
        access={access}
        command={command}
        data-testid="warehouse-replenishment-proposal-approve"
        errorPlacement="external"
        isDisabled={limit !== undefined || isRefreshing}
        pendingLabel={t('proposal.approving')}
      >
        {t('proposal.approve')}
      </ActionButton>
      {access.status === 'allowed' && limit !== undefined && (
        <p className="text-sm text-on-panel-muted">{t(limitKey, { limit: formatMoney(locale, limit) })}</p>
      )}
      {!isReplenishmentTermsChanged(command.apiError) && <CommandErrorNotice command={command} />}
    </div>
  );
};
