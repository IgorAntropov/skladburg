import type { StoredRecordValue } from '../ports/index';

export interface DealReviewRecordValue {
  authorOrganizationId: string;
  dealId: string;
  id: string;
  publishedAtMs: number;
  reviewBytes: Uint8Array;
  targetOrganizationId: string;
}

export const parseDealReviewRecord = (stored: StoredRecordValue): DealReviewRecordValue => {
  if (stored instanceof Uint8Array) {
    throw new TypeError('Invalid deal review record');
  }
  const { authorOrganizationId, dealId, id, publishedAtMs, reviewBytes, targetOrganizationId } = stored;
  if (typeof authorOrganizationId !== 'string' || typeof dealId !== 'string' || typeof id !== 'string'
    || typeof publishedAtMs !== 'number' || !Number.isFinite(publishedAtMs) || !(reviewBytes instanceof Uint8Array)
    || typeof targetOrganizationId !== 'string') {
    throw new TypeError('Invalid deal review record');
  }
  return { authorOrganizationId, dealId, id, publishedAtMs, reviewBytes, targetOrganizationId };
};

export const dealReviewPairKey = (dealId: string, authorOrganizationId: string, targetOrganizationId: string): string =>
  `${dealId}:${authorOrganizationId}:${targetOrganizationId}`;
