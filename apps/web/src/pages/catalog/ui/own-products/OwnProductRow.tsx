import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type {
  ReactElement,
  RefCallback,
} from 'react';

import type { CommandAccessValue } from '@/shared/api';

import { useI18n } from '@/shared/i18n';
import { AddressLink } from '@/shared/routing';
import {
  AccessButton,
  buttonClassName,
} from '@/shared/ui';

import { manualListingActionsCatalog } from '../../i18n/manualListingRu';
import { manualProductCatalog } from '../../i18n/manualProductRu';
import { useCatalogTexts } from '../../model/useCatalogTexts';

interface OwnProductRowProps {
  access: CommandAccessValue | undefined;
  actionRef: RefCallback<HTMLElement> | undefined;
  isCreateDisabled: boolean;
  isLoading: boolean;
  listingId: string | undefined;
  onCreate: (product: Product) => void;
  onWarmUp: () => void;
  product: Product;
}

const LINK_CLASS_NAME = buttonClassName({ variant: 'secondary' });

export const OwnProductRow = ({
  access,
  actionRef,
  isCreateDisabled,
  isLoading,
  listingId,
  onCreate,
  onWarmUp,
  product,
}: OwnProductRowProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const { t: catalogT } = useCatalogTexts();
  const t = createSectionTranslator(manualListingActionsCatalog);
  const productT = createSectionTranslator(manualProductCatalog);

  const handleCreate = (): void => {
    onCreate(product);
  };

  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line p-3"
      data-testid="catalog-product-row"
      tabIndex={-1}
    >
      <div className="min-w-0 wrap-anywhere">
        <p className="font-semibold text-on-panel" translate="no">{product.name}</p>
        <p className="text-sm text-on-panel-muted">{catalogT('catalog.own.sku', { sku: product.sku })}</p>
        {product.gtin !== '' && (
          <p className="text-sm text-on-panel-muted">{productT('manualProduct.gtinValue', { gtin: product.gtin })}</p>
        )}
      </div>
      {listingId !== undefined && (
        <AddressLink
          aria-label={t('manualListing.openFor', { name: product.name })}
          className={LINK_CLASS_NAME}
          data-testid="catalog-product-open-listing"
          isFocusRequested
          ref={actionRef}
          to={{ kind: 'object', object: { id: listingId, type: 'listing' } }}
        >
          {t('manualListing.open')}
        </AddressLink>
      )}
      {listingId === undefined && access !== undefined && (
        <AccessButton
          access={access}
          aria-label={t('manualListing.createFor', { name: product.name })}
          data-testid="catalog-listing-create"
          isDisabled={isCreateDisabled}
          onClick={handleCreate}
          onFocus={onWarmUp}
          onPointerEnter={onWarmUp}
          pending={isLoading}
          pendingLabel={catalogT('catalog.own.opening')}
          ref={actionRef}
          variant="secondary"
        >
          {t('manualListing.create')}
        </AccessButton>
      )}
    </li>
  );
};
