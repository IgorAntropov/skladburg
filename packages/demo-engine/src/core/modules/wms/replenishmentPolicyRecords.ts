import type { Organization } from '@skladburg/contracts/organization/v1/organization';

import {
  create,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { organizationChannel } from '@skladburg/contracts/runtime';
import {
  type ReplenishmentPolicy,
  ReplenishmentPolicySchema,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import { ReplenishmentPolicyChangedSchema } from '@skladburg/contracts/wms/v1/replenishment_policy_events';

import type { IDomainErrors } from '../../errors/index';
import type {
  IStateReader,
  IStateTransaction,
} from '../../state/index';
import type { WarehouseStockRecordValue } from '../../state/records';
import type { IEventOutbox } from '../moduleRuntime';

import {
  isOrganizationVisibleToViewer,
  isProfileVerified,
} from '../../visibility/organizationVisibility';

export const MAX_POLICY_VERSION = 2_147_483_647n;

export interface ReplenishmentPolicyKeyValue {
  organizationId: string;
  productId: string;
  warehouseId: string;
}

export const replenishmentPolicyRecordId = ({ organizationId, productId, warehouseId }: ReplenishmentPolicyKeyValue): string =>
  `${organizationId}/${warehouseId}/${productId}`;

export const readReplenishmentPolicyKey = (record: WarehouseStockRecordValue): ReplenishmentPolicyKeyValue | undefined => {
  const { id, lookupKey: organizationId, scopeId: warehouseId } = record;
  const [policyOrganizationId, policyWarehouseId, productId, extra] = id.split('/');
  return policyOrganizationId === organizationId && policyWarehouseId === warehouseId && productId !== undefined && extra === undefined
    ? { organizationId, productId, warehouseId }
    : undefined;
};

export const readReplenishmentPolicy = (
  reader: IStateReader,
  errors: IDomainErrors,
  key: ReplenishmentPolicyKeyValue,
): ReplenishmentPolicy | undefined => {
  const id = replenishmentPolicyRecordId(key);
  const record = reader.get('replenishmentPolicies', id);
  if (record === undefined) {
    return undefined;
  }
  const policy = fromBinary(ReplenishmentPolicySchema, record.bytes);
  if (replenishmentPolicyRecordId(policy) !== id || record.lookupKey !== key.organizationId || record.scopeId !== key.warehouseId
    || policy.settings === undefined || policy.version < 1n || policy.version > MAX_POLICY_VERSION) {
    throw errors.internal();
  }
  return policy;
};

export const writeReplenishmentPolicy = (transaction: IStateTransaction, policy: ReplenishmentPolicy): void => {
  transaction.put('replenishmentPolicies', {
    bytes: toBinary(ReplenishmentPolicySchema, policy),
    id: replenishmentPolicyRecordId(policy),
    lookupKey: policy.organizationId,
    scopeId: policy.warehouseId,
  });
};

export const publishReplenishmentPolicyChanged = (transaction: IStateTransaction, outbox: IEventOutbox, organizationId: string): void => {
  outbox.add(transaction, organizationChannel(organizationId), {
    case: 'replenishmentPolicyChanged',
    value: create(ReplenishmentPolicyChangedSchema, { organizationId }),
  });
};

export const readReplenishmentCounterparty = (
  reader: IStateReader,
  organizationId: string,
  counterpartyId: string | undefined,
  kind: ProfileKind.CARRIER | ProfileKind.SUPPLIER,
): Organization | undefined => {
  if (counterpartyId === undefined || counterpartyId === organizationId) {
    return undefined;
  }
  const counterparty = reader.get('organizations', counterpartyId);
  return counterparty !== undefined && isOrganizationVisibleToViewer(reader, organizationId, counterparty)
    && isProfileVerified(counterparty, kind)
    ? counterparty
    : undefined;
};
