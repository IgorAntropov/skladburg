import type {
  StoredObjectValue,
  StoredRecordValue,
} from '../ports/index';

export interface ExpiryPromotionRecordValue {
  batchId: string;
  dealId: string;
  destinationIds: string[];
  expiryDate: string;
  id: string;
  isApproved: boolean;
  listingId: string;
  orderToken: string;
  priceUnitQuantityBase: bigint;
  productId: string;
  proposalToken: string;
  quantityBase: bigint;
  supplierOrganizationId: string;
  unitPriceMinor: bigint;
  warehouseId: string;
}

export const parseExpiryPromotionRecord = (stored: StoredRecordValue): ExpiryPromotionRecordValue => {
  if (stored instanceof Uint8Array) {
    throw new TypeError('Invalid expiry promotion record');
  }
  const {
    batchId, dealId, destinationIds, expiryDate, id, isApproved, listingId, orderToken, priceUnitQuantityBase,
    productId, proposalToken, quantityBase, supplierOrganizationId, unitPriceMinor, warehouseId,
  } = stored;
  if (typeof batchId !== 'string' || typeof dealId !== 'string' || !Array.isArray(destinationIds)
    || !destinationIds.every(destinationId => typeof destinationId === 'string') || typeof expiryDate !== 'string'
    || typeof id !== 'string' || typeof isApproved !== 'boolean' || typeof listingId !== 'string' || typeof orderToken !== 'string'
    || typeof priceUnitQuantityBase !== 'bigint' || priceUnitQuantityBase <= 0n || typeof productId !== 'string'
    || typeof proposalToken !== 'string' || typeof quantityBase !== 'bigint' || quantityBase <= 0n
    || typeof supplierOrganizationId !== 'string' || typeof unitPriceMinor !== 'bigint' || unitPriceMinor <= 0n
    || typeof warehouseId !== 'string') {
    throw new TypeError('Invalid expiry promotion record');
  }
  return {
    batchId, dealId, destinationIds: [...destinationIds], expiryDate, id, isApproved, listingId, orderToken, priceUnitQuantityBase,
    productId, proposalToken, quantityBase, supplierOrganizationId, unitPriceMinor, warehouseId,
  };
};

export const serializeExpiryPromotionRecord = (record: ExpiryPromotionRecordValue): StoredObjectValue => ({
  ...record, destinationIds: [...record.destinationIds],
});

export const expiryPromotionBatchKey = (warehouseId: string, batchId: string): string => `${warehouseId}:${batchId}`;
