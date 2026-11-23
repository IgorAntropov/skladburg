import type { ReplenishmentPolicy } from '@skladburg/contracts/wms/v1/replenishment_policy';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import {
  ReplenishmentAutoApprovalReason,
  ReplenishmentAutoApprovalStatus,
} from '@skladburg/contracts/wms/v1/replenishment_policy';

import type { PermissionCallerValue } from '../../access/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';
import type { ReplenishmentAutoApprovalValue } from '../../state/replenishmentRecords';
import type { ReplenishmentPolicyKeyValue } from './replenishmentPolicyRecords';

import { resolveEffectivePermissions } from '../../access/effectivePermissions';
import { canDelegateReplenishment } from './replenishmentAccess';
import { readReplenishmentReceiptDeal } from './replenishmentApprovalRecords';
import { replenishmentPolicyRecordId } from './replenishmentPolicyRecords';

interface AutoApprovalProjectionValue {
  autoApprovalReason: ReplenishmentAutoApprovalReason;
  autoApprovalStatus: ReplenishmentAutoApprovalStatus;
}

interface AutoApprovalStateValue extends AutoApprovalProjectionValue {
  caller?: PermissionCallerValue | undefined;
  delegation?: ReplenishmentAutoApprovalValue | undefined;
}

const readDelegate = (
  reader: IStateReader,
  key: ReplenishmentPolicyKeyValue,
  membershipId: string,
): PermissionCallerValue | undefined => {
  const membership = reader.get('memberships', membershipId);
  const user = membership === undefined ? undefined : reader.get('users', membership.userId);
  if (membership?.organizationId !== key.organizationId || user === undefined) {
    return undefined;
  }
  const caller: PermissionCallerValue = {
    admission: { kind: 'membership', membership },
    organizationId: key.organizationId,
    permissions: resolveEffectivePermissions(reader, membership),
    scope: { isOrganizationWide: true, warehouseIds: [] },
    user,
  };
  return canDelegateReplenishment(caller, key.warehouseId) ? caller : undefined;
};

export const readReplenishmentAutoApproval = (
  reader: IStateReader,
  errors: IDomainErrors,
  policy: ReplenishmentPolicy,
): AutoApprovalStateValue => {
  const pairId = replenishmentPolicyRecordId(policy);
  const delegation = reader.get('replenishmentAutoApprovals', pairId);
  if (delegation === undefined) {
    return { autoApprovalReason: ReplenishmentAutoApprovalReason.UNSPECIFIED, autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF };
  }
  const isSameVersion = delegation.policyVersion === policy.version;
  if (!isSameVersion) {
    return { autoApprovalReason: ReplenishmentAutoApprovalReason.POLICY_CHANGED,
      autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION, delegation };
  }
  const hasStoppedOrder = reader.listBy('replenishmentApprovalReceipts', 'pairKey', pairId).some((receipt) => {
    if (receipt.autoApprovalPolicyVersion !== delegation.policyVersion) {
      return false;
    }
    const { status } = readReplenishmentReceiptDeal(reader, errors, policy, receipt);
    return status === DealStatus.CANCELLED || status === DealStatus.REJECTED;
  });
  if (hasStoppedOrder) {
    return { autoApprovalReason: ReplenishmentAutoApprovalReason.ORDER_STOPPED,
      autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION, delegation };
  }
  const caller = delegation.isAccessRevoked ? undefined : readDelegate(reader, policy, delegation.membershipId);
  if (caller === undefined) {
    return { autoApprovalReason: ReplenishmentAutoApprovalReason.ACCESS_REVOKED,
      autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION, delegation };
  }
  return { autoApprovalReason: ReplenishmentAutoApprovalReason.UNSPECIFIED, autoApprovalStatus: ReplenishmentAutoApprovalStatus.ENABLED,
    caller, delegation };
};

export const projectReplenishmentPolicy = (
  reader: IStateReader,
  errors: IDomainErrors,
  policy: ReplenishmentPolicy,
): ReplenishmentPolicy => {
  const { autoApprovalReason, autoApprovalStatus } = readReplenishmentAutoApproval(reader, errors, policy);
  return { ...policy, autoApprovalReason, autoApprovalStatus };
};
