import type {
  Listing,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type {
  ChangeEvent,
  ReactElement,
} from 'react';

import {
  useEffect,
  useRef,
  useState,
} from 'react';

import { useCommandAccess } from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { useNavigate } from '@/shared/routing';
import {
  AccessButton,
  Button,
  ChunkLoadNotice,
  ErrorNotice,
  Skeleton,
  TextField,
  useAnnounce,
  WidgetStates,
} from '@/shared/ui';

import {
  saveProductMethod,
  useOwnProducts,
} from '../../api/useOwnProducts';
import {
  saveListingMethod,
  useProductListings,
} from '../../api/useProductListings';
import { manualListingActionsCatalog } from '../../i18n/manualListingRu';
import { manualProductCatalog } from '../../i18n/manualProductRu';
import { useDebouncedText } from '../../lib/useDebouncedText';
import { useCatalogTexts } from '../../model/useCatalogTexts';
import { useEditLauncher } from '../../model/useEditLauncher';
import { CatalogResultList } from '../CatalogResultList';
import { loadCreateListingForm } from '../loadCreateListingForm';
import { loadCreateProductForm } from '../loadCreateProductForm';
import { OwnProductRow } from './OwnProductRow';

interface OwnProductsPanelProps {
  onClose: () => void;
}

export const OwnProductsPanel = ({ onClose }: OwnProductsPanelProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const { t: catalogT } = useCatalogTexts();
  const access = useCommandAccess(saveProductMethod, { kind: 'organization' });
  const listingAccess = useCommandAccess(saveListingMethod, { kind: 'organization' });
  const navigate = useNavigate();
  const announce = useAnnounce();
  const { appliedText, applyText, setText } = useDebouncedText(250);
  const query = useOwnProducts(appliedText);
  const listingQuery = useProductListings();
  const {
    buttonRef,
    close,
    isLoading,
    loadRecovery,
    module,
    open,
    warmUp,
  } = useEditLauncher(loadCreateProductForm, 'catalog-create-product');
  const {
    buttonRef: listingButtonRef,
    close: closeListing,
    isLoading: isListingLoading,
    loadRecovery: listingLoadRecovery,
    module: listingModule,
    open: openListing,
    warmUp: warmUpListing,
  } = useEditLauncher(loadCreateListingForm, 'catalog-create-listing');
  const [lastSavedName, setLastSavedName] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | undefined>();
  const backRef = useRef<HTMLButtonElement>(null);

  const t = createSectionTranslator(manualProductCatalog);
  const listingT = createSectionTranslator(manualListingActionsCatalog);
  const CreateProductForm = module?.CreateProductForm;
  const CreateListingForm = listingModule?.CreateListingForm;
  const products = query.data?.pages.flatMap(page => page.items);
  const canOpenProduct = access.status === 'allowed' && !isListingLoading;
  const canOpenListing = listingAccess.status === 'allowed' && !isLoading && search.trim() === appliedText;

  const handleSearch = (event: ChangeEvent<HTMLInputElement>): void => {
    setSearch(event.currentTarget.value);
    setText(event.currentTarget.value.trim());
    setLastSavedName(undefined);
  };

  const handleSaved = (product: Product): void => {
    setLastSavedName(product.name);
    setSearch(product.sku);
    applyText(product.sku);
    close();
  };

  const handleRetry = (): void => {
    void query.refetch();
  };

  const handleListingsRetry = (): void => {
    void listingQuery.refetch();
  };

  const handleOpenProduct = (): void => {
    if (canOpenProduct) {
      open();
    }
  };

  const handleRetryListing = (): void => {
    if (canOpenListing) {
      openListing();
    }
  };

  const handleCreateListing = (product: Product): void => {
    if (canOpenListing && !isListingLoading) {
      setSelectedProduct(product);
      openListing();
    }
  };

  const handleListingSaved = (listing: Listing): void => {
    announce(listingT('manualListing.saved'));
    onClose();
    navigate({ kind: 'object', object: { id: listing.id, type: 'listing' } }, { isFocusRequested: true });
  };

  useEffect(() => {
    backRef.current?.focus();
  }, []);

  if (CreateListingForm !== undefined && selectedProduct !== undefined) {
    return (
      <section aria-label={t('manualProduct.title')} className="min-h-0 overflow-y-auto p-3" data-testid="catalog-products-panel">
        <CreateListingForm
          onCancel={closeListing}
          onConflict={listingQuery.refetch}
          onSaved={handleListingSaved}
          product={selectedProduct}
        />
      </section>
    );
  }

  return (
    <section aria-label={t('manualProduct.title')} className="min-h-0 space-y-4 overflow-y-auto p-3" data-testid="catalog-products-panel">
      {CreateProductForm === undefined
        ? (
            <>
              <Button data-testid="catalog-products-back" onClick={onClose} ref={backRef} variant="secondary">
                {t('manualProduct.back')}
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-on-panel">{t('manualProduct.title')}</h2>
                <AccessButton
                  access={access}
                  data-testid="catalog-products-create"
                  isDisabled={isListingLoading}
                  onClick={handleOpenProduct}
                  onFocus={warmUp}
                  onPointerEnter={warmUp}
                  pending={isLoading}
                  pendingLabel={catalogT('catalog.own.opening')}
                  ref={buttonRef}
                  variant="primary"
                >
                  {t('manualProduct.create')}
                </AccessButton>
              </div>
              {loadRecovery !== undefined && canOpenProduct && (
                <ChunkLoadNotice
                  message={t('manualProduct.openError')}
                  onRetry={handleOpenProduct}
                  recovery={loadRecovery}
                  repeatedMessage={catalogT('catalog.chunkError.repeated')}
                />
              )}
              {listingLoadRecovery !== undefined && canOpenListing && (
                <ChunkLoadNotice
                  message={listingT('manualListing.openError')}
                  onRetry={handleRetryListing}
                  recovery={listingLoadRecovery}
                  repeatedMessage={catalogT('catalog.chunkError.repeated')}
                />
              )}
              {listingQuery.error !== null && (
                <ErrorNotice error={listingQuery.error} isRetrying={listingQuery.isFetching} onRetry={handleListingsRetry} />
              )}
              {lastSavedName !== undefined && (
                <p className="text-sm font-medium wrap-anywhere text-on-panel" role="status">
                  {t('manualProduct.saved', { name: lastSavedName })}
                </p>
              )}
              <div data-testid="catalog-products-search">
                <TextField
                  autoComplete="off"
                  defaultValue={search}
                  enterKeyHint="search"
                  inputMode="search"
                  label={t('manualProduct.search')}
                  messageLines={0}
                  name="catalog-product-search"
                  onChange={handleSearch}
                  spellCheck={false}
                />
              </div>
              <WidgetStates
                data={products}
                empty={<p>{appliedText === '' ? t('manualProduct.empty') : catalogT('catalog.empty.filtered.text')}</p>}
                error={query.error}
                isEmpty={items => items.length === 0}
                isRetrying={query.isFetching}
                loadingLabel={catalogT('catalog.own.loading')}
                onRetry={handleRetry}
                skeleton={<Skeleton className="h-28" />}
              >
                {items => (
                  <CatalogResultList count={items.length} isBusy={query.isRefetching} query={query} testId="catalog-products">
                    {items.map((product) => {
                      const isSelected = selectedProduct?.id === product.id;

                      return (
                        <OwnProductRow
                          access={listingQuery.data === undefined ? undefined : listingAccess}
                          actionRef={isSelected ? listingButtonRef : undefined}
                          isCreateDisabled={!canOpenListing || (isListingLoading && !isSelected)}
                          isLoading={isListingLoading && isSelected}
                          key={product.id}
                          listingId={listingQuery.data?.get(product.id)}
                          onCreate={handleCreateListing}
                          onWarmUp={warmUpListing}
                          product={product}
                        />
                      );
                    })}
                  </CatalogResultList>
                )}
              </WidgetStates>
            </>
          )
        : <CreateProductForm onCancel={close} onSaved={handleSaved} />}
    </section>
  );
};
