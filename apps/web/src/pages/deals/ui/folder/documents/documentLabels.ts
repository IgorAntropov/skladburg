import type { CalendarDate } from '@skladburg/contracts/common/v1/date';

import {
  DocumentStatus,
  DocumentType,
} from '@skladburg/contracts/document/v1/document';

import type { DealDocumentTranslate } from './documentSection';

const DOCUMENT_STATUS_KEYS = {
  [DocumentStatus.ANNULLED]: 'dealDocument.status.annulled',
  [DocumentStatus.APPROVED]: 'dealDocument.status.approved',
  [DocumentStatus.DRAFT]: 'dealDocument.status.draft',
  [DocumentStatus.SIGNED]: 'dealDocument.status.signed',
  [DocumentStatus.UNSPECIFIED]: 'dealDocument.status.unknown',
} as const;

export const formatDocumentStatus = (status: DocumentStatus, type: DocumentType, t: DealDocumentTranslate): string => {
  if (type >= DocumentType.UPD) {
    if (status === DocumentStatus.APPROVED) {
      return t('dealDocument.status.issued');
    }
    if (status === DocumentStatus.SIGNED) {
      return t('dealDocument.status.warehouseSigned');
    }
  }
  return t(DOCUMENT_STATUS_KEYS[status]);
};

export const formatDocumentNumberAndDate = (
  number: string,
  date: CalendarDate | undefined,
  formatDate: (date: CalendarDate) => string,
  t: DealDocumentTranslate,
): string => {
  if (number === '' && date === undefined) {
    return t('dealDocument.notIssued');
  }

  return t('dealDocument.numberAndDate', {
    date: date === undefined ? t('dealDocument.notSpecified') : formatDate(date),
    number: number || t('dealDocument.notSpecified'),
  });
};
