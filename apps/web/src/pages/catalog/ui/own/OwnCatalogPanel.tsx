import type {
  ReactElement,
  ReactNode,
} from 'react';

import type { ObjectRefValue } from '@/shared/routing';

import { OwnListingsSection } from './OwnListingsSection';
import { SalesTermsCard } from './SalesTermsCard';

interface OwnCatalogPanelProps {
  focus: ObjectRefValue | undefined;
  productsAction: ReactNode;
}

export const OwnCatalogPanel = ({ focus, productsAction }: OwnCatalogPanelProps): ReactElement => (
  <div className="flex flex-col gap-4">
    <SalesTermsCard />
    <OwnListingsSection focus={focus} productsAction={productsAction} />
  </div>
);
