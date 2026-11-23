import type {
  StoredObjectValue,
  StoredRecordValue,
} from '../ports/index';

export interface ReplenishmentApprovalReceiptValue {
  dealId: string;
  goodsMinor: bigint;
  id: string;
  pairKey: string;
  sequence: number;
  totalMinor: bigint;
}

export interface ReplenishmentNotificationEpisodeValue {
  approvalDealId: string;
  id: string;
  notifiedUserIds: string[];
}

const readPlainRecord = (stored: StoredRecordValue): StoredObjectValue => {
  if (stored instanceof Uint8Array) {
    throw new TypeError('Invalid replenishment record');
  }
  return stored;
};

export const parseReplenishmentApprovalReceipt = (stored: StoredRecordValue): ReplenishmentApprovalReceiptValue => {
  const { dealId, goodsMinor, id, pairKey, sequence, totalMinor } = readPlainRecord(stored);
  if (typeof dealId !== 'string' || typeof id !== 'string' || typeof pairKey !== 'string' || typeof sequence !== 'number'
    || !Number.isSafeInteger(sequence) || sequence < 1 || typeof goodsMinor !== 'bigint' || goodsMinor < 0n
    || typeof totalMinor !== 'bigint' || totalMinor < goodsMinor || BigInt.asIntN(64, totalMinor) !== totalMinor) {
    throw new TypeError('Invalid replenishment record');
  }
  return { dealId, goodsMinor, id, pairKey, sequence, totalMinor };
};

export const serializeReplenishmentApprovalReceipt = (record: ReplenishmentApprovalReceiptValue): StoredObjectValue => ({ ...record });

export const parseReplenishmentNotificationEpisode = (stored: StoredRecordValue): ReplenishmentNotificationEpisodeValue => {
  const { approvalDealId, id, notifiedUserIds } = readPlainRecord(stored);
  if (typeof approvalDealId !== 'string' || typeof id !== 'string' || !Array.isArray(notifiedUserIds)
    || !notifiedUserIds.every(userId => typeof userId === 'string')) {
    throw new TypeError('Invalid replenishment record');
  }
  return { approvalDealId, id, notifiedUserIds: [...notifiedUserIds] };
};

export const serializeReplenishmentNotificationEpisode = (episode: ReplenishmentNotificationEpisodeValue): StoredObjectValue => ({
  ...episode, notifiedUserIds: [...episode.notifiedUserIds],
});
