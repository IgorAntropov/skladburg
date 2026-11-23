import { create } from '@bufbuild/protobuf';
import {
  NotificationImportance,
  NotificationKind,
  ReplenishmentProposalReadyParamsSchema,
} from '@skladburg/contracts/notification/v1/notification';
import { ReplenishmentProposalState } from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { IStateTransaction } from '../../state/index';
import type { WarehouseStockRecordValue } from '../../state/records';
import type { IModuleRuntime } from '../moduleRuntime';

import { resolveEffectivePermissions } from '../../access/index';
import { compareIds } from '../../state/index';
import { readLatestReplenishmentReceipt } from '../wms/replenishmentApprovalRecords';
import { projectReplenishmentProposal } from '../wms/replenishmentProposal';
import { canViewReplenishmentNotice } from './notificationRecords';

const MAX_POLICIES_PER_RUN = 8;

export const syncReplenishmentProposalNotifications = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  policies: readonly WarehouseStockRecordValue[],
): void => {
  const snapshotRuntime = { ...runtime, getWorldTimeMs: (): number => transaction.worldTimeMs, read: transaction };

  for (const { id, lookupKey: organizationId, scopeId: warehouseId } of policies) {
    const [policyOrganizationId, policyWarehouseId, productId, extra] = id.split('/');
    const episode = transaction.get('replenishmentNotificationEpisodes', id);
    const warehouse = transaction.get('warehouses', warehouseId);
    const product = productId === undefined ? undefined : transaction.get('products', productId);
    const isOwnPair = policyOrganizationId === organizationId && policyWarehouseId === warehouseId && extra === undefined
      && warehouse?.tenantId === organizationId && product?.tenantId === organizationId;
    if (!isOwnPair || projectReplenishmentProposal(snapshotRuntime, warehouse, product).state !== ReplenishmentProposalState.READY) {
      if (episode !== undefined) {
        transaction.delete('replenishmentNotificationEpisodes', id);
      }
      continue;
    }

    const pair = { organizationId, productId: product.id, warehouseId };
    const approvalDealId = readLatestReplenishmentReceipt(transaction, runtime.errors, pair)?.dealId ?? '';
    const notified = new Set(episode?.approvalDealId === approvalDealId ? episode.notifiedUserIds : []);
    const recipients = transaction.listBy('memberships', 'organizationId', organizationId).flatMap(membership =>
      !notified.has(membership.userId) && canViewReplenishmentNotice(resolveEffectivePermissions(transaction, membership), warehouseId)
        ? [membership.userId]
        : []).sort(compareIds);
    if (recipients.length === 0) {
      continue;
    }

    runtime.notifier.post(transaction, {
      importance: NotificationImportance.IMPORTANT,
      kind: NotificationKind.REPLENISHMENT_PROPOSAL_READY,
      links: [],
      organizationId,
      params: {
        case: 'replenishmentProposalReady',
        value: create(ReplenishmentProposalReadyParamsSchema, { productId: product.id, warehouseId }),
      },
      recipients,
    });
    recipients.forEach(userId => notified.add(userId));
    transaction.put('replenishmentNotificationEpisodes', { approvalDealId, id, notifiedUserIds: [...notified] });
  }
};

export const syncNextReplenishmentProposalBatch = async (
  runtime: IModuleRuntime, policies: readonly WarehouseStockRecordValue[], nextPolicyIndex: number,
): Promise<number> => {
  const from = nextPolicyIndex % policies.length;
  const size = Math.min(policies.length, MAX_POLICIES_PER_RUN);
  const to = from + size;
  const batch = [...policies.slice(from, to), ...policies.slice(0, Math.max(0, to - policies.length))];
  await runtime.command((transaction) => {
    syncReplenishmentProposalNotifications(runtime, transaction, batch);
  });
  return to % policies.length;
};
