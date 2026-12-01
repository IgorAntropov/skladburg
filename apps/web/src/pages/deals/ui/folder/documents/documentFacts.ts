import type {
  DocumentParty,
  DocumentSignature,
  SpecificationContent,
} from '@skladburg/contracts/document/v1/document';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  SignatoryBasis,
  VatMode,
} from '@skladburg/contracts/organization/v1/requisites';

import type { I18nSnapshotValue } from '@/shared/i18n';

import { formatMoney } from '@/shared/lib/money';

import type { catalog } from './documentRu';
import type { DealDocumentTranslate } from './documentSection';

import { DELIVERY_KEYS } from './documentLineFormat';

const VAT_KEYS = {
  [VatMode.GENERAL]: 'dealDocument.vatGeneral',
  [VatMode.SIMPLIFIED_WITH_VAT]: 'dealDocument.vatSimplified',
  [VatMode.UNSPECIFIED]: 'dealDocument.notSpecified',
  [VatMode.WITHOUT_VAT]: 'dealDocument.vatWithout',
} as const;

const SIGNATORY_BASIS_KEYS = {
  [SignatoryBasis.CHARTER]: 'dealDocument.charter',
  [SignatoryBasis.POWER_OF_ATTORNEY]: 'dealDocument.powerOfAttorney',
  [SignatoryBasis.UNSPECIFIED]: 'dealDocument.notSpecified',
} as const;

type DateLocalizerValue = Pick<I18nSnapshotValue, 'formatCalendarDate'>;

type DocumentCatalogValue = typeof catalog;

type DocumentFactLabelValue = {
  [Key in keyof DocumentCatalogValue]: DocumentCatalogValue[Key] extends `${string}{${string}` ? never : Key;
}[keyof DocumentCatalogValue];

interface DocumentFactValue {
  label: DocumentFactLabelValue;
  value: string | undefined;
}

interface DocumentPartyFactsValue {
  requisites: DocumentFactValue[];
  signatory: DocumentFactValue[];
}

interface FormattedSignatureValue {
  hash: string;
  name: string;
  role: string;
  side: string;
  signedAt: string | undefined;
}

export const getDocumentPartyFacts = (
  party: DocumentParty,
  { formatCalendarDate }: DateLocalizerValue,
  t: DealDocumentTranslate,
): DocumentPartyFactsValue => {
  const { bank, signatory } = party;
  const date = signatory?.powerOfAttorneyDate;
  return {
    requisites: [
      { label: 'dealDocument.inn', value: party.inn },
      { label: 'dealDocument.kpp', value: party.kpp },
      { label: 'dealDocument.ogrn', value: party.ogrn },
      { label: 'dealDocument.address', value: party.legalAddress },
      { label: 'dealDocument.vatMode', value: t(VAT_KEYS[party.vatMode]) },
      { label: 'dealDocument.bank', value: bank?.bankName },
      { label: 'dealDocument.bik', value: bank?.bik },
      { label: 'dealDocument.settlementAccount', value: bank?.settlementAccount },
      { label: 'dealDocument.correspondentAccount', value: bank?.correspondentAccount },
    ],
    signatory: signatory === undefined
      ? []
      : [
          { label: 'dealDocument.signatory', value: signatory.fullName },
          { label: 'dealDocument.signatoryPosition', value: signatory.position },
          { label: 'dealDocument.signatoryBasis', value: t(SIGNATORY_BASIS_KEYS[signatory.basis]) },
          { label: 'dealDocument.powerOfAttorneyNumber', value: signatory.powerOfAttorneyNumber },
          { label: 'dealDocument.powerOfAttorneyDate', value: date === undefined ? undefined : formatCalendarDate(date) },
        ],
  };
};

export const getSpecificationDeliveryFacts = (
  specification: SpecificationContent,
  { formatCalendarDate }: DateLocalizerValue,
  t: DealDocumentTranslate,
): DocumentFactValue[] => {
  const { deliveryMethod, desiredDate, shipFromWarehouseId, shipToWarehouseId } = specification;
  return [
    { label: 'dealDocument.delivery', value: t(DELIVERY_KEYS[deliveryMethod]) },
    { label: 'dealDocument.desiredDate', value: desiredDate === undefined ? undefined : formatCalendarDate(desiredDate) },
    { label: 'dealDocument.shipFrom', value: shipFromWarehouseId },
    { label: 'dealDocument.shipTo', value: shipToWarehouseId },
  ];
};

type DocumentTotalsValue = Pick<SpecificationContent, 'deliveryTotal' | 'goodsTotal'>;

export const getDocumentTotalFacts = (
  { deliveryTotal, goodsTotal }: DocumentTotalsValue,
  locale: string,
): DocumentFactValue[] => [
  { label: 'dealDocument.goodsTotal', value: goodsTotal === undefined ? undefined : formatMoney(locale, goodsTotal) },
  { label: 'dealDocument.deliveryTotal', value: deliveryTotal === undefined ? undefined : formatMoney(locale, deliveryTotal) },
];

export const formatDocumentSignature = (
  signature: DocumentSignature,
  { formatDateTime, userTimeZone }: Pick<I18nSnapshotValue, 'formatDateTime' | 'userTimeZone'>,
  t: DealDocumentTranslate,
): FormattedSignatureValue => ({
  hash: signature.contentSha256,
  name: signature.signerDisplayName || t('dealDocument.notSpecified'),
  role: signature.signerRoleName,
  side: signature.side === ProfileKind.SUPPLIER ? t('dealDocument.supplier') : t('dealDocument.customer'),
  signedAt: signature.signedAt === undefined
    ? undefined
    : formatDateTime(timestampMs(signature.signedAt), {
        format: { dateStyle: 'short', timeStyle: 'short' },
        timeZone: userTimeZone,
      }),
});
