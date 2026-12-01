import type { AppAddressValue } from '@/shared/routing';

export interface PrintDetailValue {
  label: string;
  value: string;
}

export interface PrintDocumentGroupValue {
  caption?: string | undefined;
  facts: readonly PrintDetailValue[];
  heading?: string | undefined;
}

export interface PrintDocumentSectionValue {
  groups: readonly PrintDocumentGroupValue[];
  heading: string;
}

export type PrintPageValue = {
  address?: AppAddressValue | undefined;
  heading: string;
} & (
  | { code: string; details: readonly (PrintDetailValue | string)[]; kind: 'unit' }
  | { code: string; details: readonly string[]; kind: 'cell' | 'item' }
  | { details: readonly string[]; kind: 'document' }
  | {
    kind: 'deal-document';
    metadata: readonly string[];
    sections: readonly PrintDocumentSectionValue[];
    table: { columns: readonly string[]; heading: string; rows: readonly (readonly string[])[] };
  }
);
