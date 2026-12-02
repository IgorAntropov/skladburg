import type { ReactElement } from 'react';

import type { ObjectRefValue } from '@/shared/routing';
import type { TabsItemValue } from '@/shared/ui';

import { Tabs } from '@/shared/ui';

import type { CatalogAccessValue } from '../lib/resolveCatalogAccess';

import { useCatalogTexts } from '../model/useCatalogTexts';
import { useEditLauncher } from '../model/useEditLauncher';
import { CatalogEmpty } from './CatalogEmpty';
import { EditLauncherButton } from './EditLauncherButton';
import { loadOwnProducts } from './loadOwnProducts';
import { OwnTabSlot } from './OwnTabSlot';
import { ShowcaseTab } from './showcase/ShowcaseTab';

interface CatalogTabsProps {
  access: CatalogAccessValue;
  focus: ObjectRefValue | undefined;
}

export const CatalogTabs = ({ access, focus }: CatalogTabsProps): ReactElement => {
  const { t } = useCatalogTexts();
  const launcher = useEditLauncher(loadOwnProducts, 'catalog-own-products');
  const OwnProductsPanel = access.isOwnAvailable ? launcher.module?.OwnProductsPanel : undefined;

  if (access.emptyReason !== undefined) {
    return <CatalogEmpty reason={access.emptyReason} />;
  }

  const items: readonly TabsItemValue[] = access.tabs.map(tabId => (tabId === 'showcase'
    ? {
        content: <ShowcaseTab focus={focus} isVerified={access.isShowcaseVerified} />,
        id: tabId,
        label: t('catalog.tabs.showcase'),
      }
    : {
        content: (
          <OwnTabSlot
            focus={focus}
            productsAction={OwnProductsPanel === undefined && (
              <EditLauncherButton
                data-testid="catalog-products-open"
                failureMessage={t('catalog.own.productsOpenError')}
                label={t('catalog.own.products')}
                launcher={launcher}
              />
            )}
          />
        ),
        id: tabId,
        label: t('catalog.tabs.own'),
      }));

  return (
    <>
      <div className="contents" hidden={OwnProductsPanel !== undefined}>
        <Tabs items={items} label={t('catalog.tabs.label')} />
      </div>
      {OwnProductsPanel !== undefined && <OwnProductsPanel onClose={launcher.close} />}
    </>
  );
};
