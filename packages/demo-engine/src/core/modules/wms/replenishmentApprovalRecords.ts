import type { Deal } from '@skladburg/contracts/deal/v1/deal';

import {
  DealSource,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';

import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';
import type { ReplenishmentApprovalReceiptValue } from '../../state/replenishmentRecords';
import type { ReplenishmentPolicyKeyValue } from './replenishmentPolicyRecords';

import { replenishmentPolicyRecordId } from './replenishmentPolicyRecords';

export const replenishmentApprovalReceiptId = (pairKey: string, calculationToken: string): string => `${pairKey}/${calculationToken}`;

export const isReplenishmentDealActive = (deal: Deal): boolean =>
  deal.status !== DealStatus.CANCELLED && deal.status !== DealStatus.CLOSED && deal.status !== DealStatus.REJECTED;

export const readReplenishmentReceiptDeal = (
  read: IStateReader,
  errors: IDomainErrors,
  key: ReplenishmentPolicyKeyValue,
  receipt: ReplenishmentApprovalReceiptValue,
): Deal => {
  const deal = read.get('deals', receipt.dealId);
  if (receipt.pairKey !== replenishmentPolicyRecordId(key) || deal?.customerOrganizationId !== key.organizationId
    || deal.shipToWarehouseId !== key.warehouseId || deal.source !== DealSource.AUTO_ORDER || deal.submittedAt === undefined) {
    throw errors.internal();
  }
  return deal;
};

export const readLatestReplenishmentReceipt = (
  read: IStateReader,
  errors: IDomainErrors,
  key: ReplenishmentPolicyKeyValue,
): ReplenishmentApprovalReceiptValue | undefined => {
  const receipts = read.listBy('replenishmentApprovalReceipts', 'pairKey', replenishmentPolicyRecordId(key));
  const latest = receipts.reduce<ReplenishmentApprovalReceiptValue | undefined>(
    (prev, current) => prev === undefined || current.sequence > prev.sequence ? current : prev,
    undefined,
  );
  if (latest !== undefined) {
    readReplenishmentReceiptDeal(read, errors, key, latest);
  }
  return latest;
};
