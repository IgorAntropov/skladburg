import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type {
  Document,
  DocumentContent,
  DocumentParty,
  DocumentSignature,
  SpecificationContent,
  UpdContent,
} from '@skladburg/contracts/document/v1/document';

import { DocumentStatus } from '@skladburg/contracts/document/v1/document';

import type {
  PrintDetailValue,
  PrintDocumentGroupValue,
  PrintDocumentSectionValue,
  PrintPageValue,
} from '@/features/print-labels';
import type { I18nSnapshotValue } from '@/shared/i18n';

import type { DealDocumentTranslate } from './documentSection';

import {
  formatDocumentSignature,
  getDocumentPartyFacts,
  getDocumentTotalFacts,
  getSpecificationDeliveryFacts,
} from './documentFacts';
import {
  formatDocumentNumberAndDate,
  formatDocumentStatus,
} from './documentLabels';
import {
  formatDocumentLine,
  formatDocumentQuantity,
} from './documentLineFormat';

interface DealDocumentPrintValue {
  deal: Deal;
  document: Document;
  heading: string;
  localizer: I18nSnapshotValue;
  t: DealDocumentTranslate;
  terms: DocumentPrintTermsValue;
}

type DealPrintPageValue = Extract<PrintPageValue, { kind: 'deal-document' }>;

type DocumentPrintTermsValue = Extract<DocumentContent['terms'], { case: 'specification' | 'upd' }>;

interface OptionalPrintDetailValue {
  label: string;
  value: string | undefined;
}

const visibleFacts = (facts: readonly OptionalPrintDetailValue[]): PrintDetailValue[] => facts.flatMap(({ label, value }) => (
  value === undefined || value === '' ? [] : [{ label, value }]
));

const partyGroup = (
  party: DocumentParty,
  caption: string,
  localizer: I18nSnapshotValue,
  t: DealDocumentTranslate,
): PrintDocumentGroupValue => {
  const { requisites, signatory } = getDocumentPartyFacts(party, localizer, t);
  return {
    caption,
    facts: visibleFacts([...requisites, ...signatory].map(({ label, value }) => ({ label: t(label), value }))),
    heading: party.legalName || t('dealDocument.notSpecified'),
  };
};

const signatureGroup = (
  signature: DocumentSignature,
  localizer: I18nSnapshotValue,
  t: DealDocumentTranslate,
): PrintDocumentGroupValue => {
  const { hash, name, role, side, signedAt } = formatDocumentSignature(signature, localizer, t);
  return {
    caption: t('dealDocument.signature'),
    facts: visibleFacts([
      { label: t('dealDocument.printSide'), value: side },
      { label: t('dealDocument.printRole'), value: role },
      { label: t('dealDocument.printSignedAt'), value: signedAt },
      { label: t('dealDocument.hash'), value: hash },
    ]),
    heading: name,
  };
};

const specificationTable = (
  { lines }: SpecificationContent,
  locale: string,
  t: DealDocumentTranslate,
): DealPrintPageValue['table'] => {
  const number = new Intl.NumberFormat(locale);
  const notSpecified = t('dealDocument.notSpecified');
  return {
    columns: [t('dealDocument.printProduct'), t('dealDocument.lineQuantity'), t('dealDocument.printPrice'), t('dealDocument.lineAmount')],
    heading: t('dealDocument.positions'),
    rows: lines.map((line) => {
      const { amount, name, price, priceUnit, quantity } = formatDocumentLine(line, locale, number, t);
      return [name, quantity, price === undefined ? notSpecified : t('dealDocument.printPricePerUnit', { price, unit: priceUnit }),
        amount ?? notSpecified];
    }),
  };
};

const updTable = (deal: Deal, { lines }: UpdContent, locale: string, t: DealDocumentTranslate): DealPrintPageValue['table'] => {
  const number = new Intl.NumberFormat(locale);
  const products = new Map(deal.lines.map(line => [line.id, line.productSnapshot]));
  return {
    columns: [t('dealDocument.printProduct'), t('dealDocument.lineQuantity')],
    heading: t('dealDocument.positions'),
    rows: lines.map(({ dealLineId, productName, quantityBase }) => [
      productName, formatDocumentQuantity(quantityBase, products.get(dealLineId)?.baseUnit, number, t),
    ]),
  };
};

export const isDocumentPrintTerms = (terms: DocumentContent['terms'] | undefined): terms is DocumentPrintTermsValue => (
  terms?.case === 'specification' || terms?.case === 'upd'
);

export const dealDocumentPrintPage = ({ deal, document, heading, localizer, t, terms }: DealDocumentPrintValue): DealPrintPageValue => {
  const { content, date, displayNumber, signatures, status, type } = document;
  const { formatCalendarDate, locale } = localizer;
  const sections: PrintDocumentSectionValue[] = [];

  if (terms.case === 'specification') {
    const totals = visibleFacts(getDocumentTotalFacts(terms.value, locale).map(({ label, value }) => ({ label: t(label), value })));
    if (totals.length > 0) {
      sections.push({ groups: [{ facts: totals }], heading: t('dealDocument.printTotals') });
    }
    const delivery = visibleFacts(
      getSpecificationDeliveryFacts(terms.value, localizer, t).map(({ label, value }) => ({ label: t(label), value })),
    );
    sections.push({ groups: [{ facts: delivery }], heading: t('dealDocument.printDelivery') });
  }

  const parties: PrintDocumentGroupValue[] = [];
  if (content?.supplier !== undefined) {
    parties.push(partyGroup(content.supplier, t('dealDocument.supplier'), localizer, t));
  }
  if (content?.customer !== undefined) {
    parties.push(partyGroup(content.customer, t('dealDocument.customer'), localizer, t));
  }
  if (parties.length > 0) {
    sections.push({ groups: parties, heading: t('dealDocument.parties') });
  }
  if (status !== DocumentStatus.DRAFT && signatures.length > 0) {
    sections.push({ groups: signatures.map(signature => signatureGroup(signature, localizer, t)), heading: t('dealDocument.signatures') });
  }

  return {
    address: { kind: 'object', object: { id: deal.id, type: 'deal' } },
    heading,
    kind: 'deal-document',
    metadata: [formatDocumentNumberAndDate(displayNumber, date, formatCalendarDate, t), formatDocumentStatus(status, type, t),
      t('dealDocument.printDemo')],
    sections,
    table: terms.case === 'specification' ? specificationTable(terms.value, locale, t) : updTable(deal, terms.value, locale, t),
  };
};
