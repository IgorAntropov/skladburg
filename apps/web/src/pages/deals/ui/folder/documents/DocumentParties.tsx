import type {
  DocumentContent,
  DocumentParty,
} from '@skladburg/contracts/document/v1/document';
import type { ReactElement } from 'react';

import { useI18n } from '@/shared/i18n';

import type { DealDocumentTranslate } from './documentSection';

import { DocumentFact } from './DocumentFact';
import { getDocumentPartyFacts } from './documentFacts';

interface DocumentPartyDetailsProps {
  label: string;
  party: DocumentParty;
  t: DealDocumentTranslate;
}

const DocumentPartyDetails = ({ label, party, t }: DocumentPartyDetailsProps): ReactElement => {
  const localizer = useI18n();
  const { requisites, signatory } = getDocumentPartyFacts(party, localizer, t);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div>
        <p className="text-sm text-on-panel-muted">{label}</p>
        <h5 className="font-semibold wrap-anywhere">{party.legalName || t('dealDocument.notSpecified')}</h5>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        {requisites.map(fact => <DocumentFact key={fact.label} label={t(fact.label)} value={fact.value} />)}
      </dl>
      {signatory.length > 0 && (
        <dl className="flex flex-col gap-1 border-t border-line pt-2 text-sm">
          {signatory.map(fact => <DocumentFact key={fact.label} label={t(fact.label)} value={fact.value} />)}
        </dl>
      )}
    </div>
  );
};

interface DocumentPartiesProps {
  content: DocumentContent;
  t: DealDocumentTranslate;
}

export const DocumentParties = ({ content, t }: DocumentPartiesProps): null | ReactElement => {
  const { customer, supplier } = content;

  if (customer === undefined && supplier === undefined) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3 border-t border-line pt-3">
      <h4 className="font-semibold">{t('dealDocument.parties')}</h4>
      {supplier !== undefined && <DocumentPartyDetails label={t('dealDocument.supplier')} party={supplier} t={t} />}
      {customer !== undefined && <DocumentPartyDetails label={t('dealDocument.customer')} party={customer} t={t} />}
    </section>
  );
};
