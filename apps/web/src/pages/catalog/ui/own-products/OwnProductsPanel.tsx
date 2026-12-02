import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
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
import {
  AccessButton,
  Button,
  ChunkLoadNotice,
  Skeleton,
  TextField,
  WidgetStates,
} from '@/shared/ui';

import {
  saveProductMethod,
  useOwnProducts,
} from '../../api/useOwnProducts';
import { manualProductCatalog } from '../../i18n/manualProductRu';
import { useDebouncedText } from '../../lib/useDebouncedText';
import { useCatalogTexts } from '../../model/useCatalogTexts';
import { useEditLauncher } from '../../model/useEditLauncher';
import { CatalogResultList } from '../CatalogResultList';
import { loadCreateProductForm } from '../loadCreateProductForm';

interface OwnProductsPanelProps {
  onClose: () => void;
}

export const OwnProductsPanel = ({ onClose }: OwnProductsPanelProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const { t: catalogT } = useCatalogTexts();
  const access = useCommandAccess(saveProductMethod, { kind: 'organization' });
  const { appliedText, setText } = useDebouncedText(250);
  const query = useOwnProducts(appliedText);
  const {
    buttonRef,
    close,
    isLoading,
    loadRecovery,
    module,
    open,
    warmUp,
  } = useEditLauncher(loadCreateProductForm, 'catalog-create-product');
  const [lastSavedName, setLastSavedName] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const backRef = useRef<HTMLButtonElement>(null);

  const t = createSectionTranslator(manualProductCatalog);
  const CreateProductForm = module?.CreateProductForm;
  const products = query.data?.pages.flatMap(page => page.items);

  const handleSearch = (event: ChangeEvent<HTMLInputElement>): void => {
    setSearch(event.currentTarget.value);
    setText(event.currentTarget.value.trim());
    setLastSavedName(undefined);
  };

  const handleSaved = (product: Product): void => {
    setLastSavedName(product.name);
    setSearch(product.sku);
    setText(product.sku);
    close();
  };

  const handleRetry = (): void => {
    void query.refetch();
  };

  useEffect(() => {
    backRef.current?.focus();
  }, []);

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
                  onClick={open}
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
              {loadRecovery !== undefined && (
                <ChunkLoadNotice
                  message={t('manualProduct.openError')}
                  onRetry={open}
                  recovery={loadRecovery}
                  repeatedMessage={catalogT('catalog.chunkError.repeated')}
                />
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
                    {items.map(product => (
                      <li
                        className="rounded-control border border-line p-3 wrap-anywhere"
                        data-testid="catalog-product-row"
                        key={product.id}
                        tabIndex={-1}
                      >
                        <p className="font-semibold text-on-panel" translate="no">{product.name}</p>
                        <p className="text-sm text-on-panel-muted">{catalogT('catalog.own.sku', { sku: product.sku })}</p>
                        {product.gtin !== '' && (
                          <p className="text-sm text-on-panel-muted">{t('manualProduct.gtinValue', { gtin: product.gtin })}</p>
                        )}
                      </li>
                    ))}
                  </CatalogResultList>
                )}
              </WidgetStates>
            </>
          )
        : <CreateProductForm onCancel={close} onSaved={handleSaved} />}
    </section>
  );
};
