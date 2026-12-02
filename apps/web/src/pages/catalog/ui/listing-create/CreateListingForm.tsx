import type {
  Listing,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type {
  ChangeEvent,
  KeyboardEvent,
  ReactElement,
  SyntheticEvent,
} from 'react';

import {
  useEffect,
  useId,
  useRef,
} from 'react';

import { getBaseUnitLabelKey } from '@/entities/listing';
import {
  buildSphereTree,
  useSpheresQuery,
} from '@/entities/organization';
import { useCommandAccess } from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { useNavigationGuard } from '@/shared/routing';
import {
  ActionButton,
  Button,
  CommandErrorNotice,
  LeaveConfirm,
  SelectField,
  Skeleton,
  TextField,
  WidgetStates,
} from '@/shared/ui';

import {
  isListingAlreadyPresent,
  MAX_LISTING_SPHERES,
  useCreateListingForm,
} from '../../api/listing-create/useCreateListingForm';
import { manualListingFormCatalog } from '../../i18n/manualListingFormRu';
import { isLeavingCatalog } from '../../lib/isLeavingCatalog';
import { useCatalogTexts } from '../../model/useCatalogTexts';

interface CreateListingFormProps {
  onCancel: () => void;
  onConflict: () => Promise<unknown>;
  onSaved: (listing: Listing) => void;
  product: Product;
}

const UNIT_SELECTOR = '[data-testid="catalog-listing-unit-name"] input';
const SPHERE_SELECTOR = '[data-testid="catalog-listing-sphere-picker"] select';
const VIOLATION_MESSAGES: Readonly<Partial<Record<string, keyof typeof manualListingFormCatalog>>> = {
  'catalog.min_order_not_multiple_of_step': 'manualListing.validation.step',
  'catalog.quantity_above_limit': 'manualListing.validation.quantity',
  'catalog.sphere_exists': 'manualListing.validation.sphereExists',
  'int64.gt_lte': 'manualListing.validation.quantity',
  'repeated.min_items': 'manualListing.validation.sphereRequired',
};

export const CreateListingForm = ({ onCancel, onConflict, onSaved, product }: CreateListingFormProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const { listingT } = useCatalogTexts();
  const t = createSectionTranslator(manualListingFormCatalog);
  const labelKey = getBaseUnitLabelKey(product.baseUnit);
  const unitName = labelKey === undefined ? '' : listingT(labelKey);
  const form = useCreateListingForm(product, unitName, onSaved, (ruleId) => {
    const key = Object.hasOwn(VIOLATION_MESSAGES, ruleId) ? VIOLATION_MESSAGES[ruleId] : undefined;

    return key === undefined ? undefined : t(key);
  });
  const access = useCommandAccess(form.command.method, { kind: 'organization' });
  const spheresQuery = useSpheresQuery();
  const { cancelLeave, confirmLeave, isLeavePending, requestLeave } = useNavigationGuard(form.isDirty, isLeavingCatalog, {
    isContextChangeGuarded: true,
  });
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const { isPending } = form.command;
  const { getFieldProps } = form;
  const sphereIds = form.watchField('sphereIds');
  const options = spheresQuery.data === undefined ? undefined : buildSphereTree(spheresQuery.data);
  const isSphereLimitReached = sphereIds.length >= MAX_LISTING_SPHERES;
  const isDuplicate = isListingAlreadyPresent(form.command);
  const isSubmitDisabled = isDuplicate || isLeavePending || (options?.length ?? 0) === 0;

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    if (access.status !== 'allowed' || isSubmitDisabled) {
      event.preventDefault();

      return;
    }

    form.handleSubmit(event);
  };

  const handleSphereChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    const { value } = event.currentTarget;

    if (value !== '' && !isPending && !isSphereLimitReached && !sphereIds.includes(value)) {
      form.setFieldValue('sphereIds', [...sphereIds, value]);
    }
  };

  const handleCancel = (): void => {
    if (!isPending) {
      requestLeave(onCancel);
    }
  };

  const handleStay = (): void => {
    cancelLeave();
    cancelRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();

    if (isLeavePending) {
      handleStay();
    }
    else {
      handleCancel();
    }
  };

  const handleSpheresRetry = (): void => {
    void spheresQuery.refetch();
  };

  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>(UNIT_SELECTOR)?.focus();
  }, []);

  useEffect(() => {
    if (isDuplicate) {
      void onConflict();
    }
  }, [isDuplicate, onConflict]);

  return (
    <form
      aria-labelledby={titleId}
      autoComplete="off"
      className="@container flex max-w-2xl flex-col gap-4"
      data-testid="catalog-listing-create-form"
      noValidate
      onKeyDown={handleKeyDown}
      onSubmit={handleSubmit}
      ref={formRef}
    >
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-on-panel" id={titleId}>{t('manualListing.title')}</h2>
        <p className="text-sm wrap-anywhere text-on-panel-muted" translate="no">{product.name}</p>
      </header>
      {isLeavePending && (
        <LeaveConfirm
          data-testid="catalog-listing-leave-confirm"
          leaveLabel={t('manualListing.leave')}
          message={t('manualListing.leaveMessage')}
          onLeave={confirmLeave}
          onStay={handleStay}
          stayLabel={t('manualListing.stay')}
        />
      )}
      <div className="grid min-w-0 gap-x-4 gap-y-3 @sm:grid-cols-2">
        <div data-testid="catalog-listing-unit-name">
          <TextField {...getFieldProps('priceUnit.name')} label={t('manualListing.unitName')} />
        </div>
        <TextField
          {...getFieldProps('priceUnit.baseQuantity')}
          inputMode="numeric"
          isOptional={false}
          label={t('manualListing.unitBase', { unit: unitName })}
        />
        <div data-testid="catalog-listing-min-quantity">
          <TextField
            {...getFieldProps('minOrderQuantity')}
            inputMode="numeric"
            isOptional={false}
            label={t('manualListing.minOrder', { unit: unitName })}
          />
        </div>
        <div data-testid="catalog-listing-step">
          <TextField
            {...getFieldProps('orderStep')}
            inputMode="numeric"
            isOptional={false}
            label={t('manualListing.orderStep', { unit: unitName })}
          />
        </div>
      </div>
      <WidgetStates
        data={options}
        empty={<p>{t('manualListing.sphereEmpty')}</p>}
        error={spheresQuery.error}
        isEmpty={items => items.length === 0}
        isRetrying={spheresQuery.isFetching}
        loadingLabel={t('manualListing.sphereLoading')}
        onRetry={handleSpheresRetry}
        skeleton={<Skeleton className="h-14" />}
      >
        {items => (
          <div className="space-y-2" data-testid="catalog-listing-sphere-picker">
            <SelectField
              {...getFieldProps('sphereIds')}
              hint={isSphereLimitReached ? t('manualListing.sphereLimit') : undefined}
              isOptional={false}
              isReadOnly={isPending || isSphereLimitReached}
              label={t('manualListing.sphere')}
              onBlur={undefined}
              onChange={handleSphereChange}
              value=""
            >
              <option value="">{t('manualListing.sphereChoice')}</option>
              {items.filter(({ id }) => !sphereIds.includes(id)).map(({ depth, id, name }) => (
                <option key={id} value={id}>{`${'\u00a0\u00a0'.repeat(depth)}${name}`}</option>
              ))}
            </SelectField>
            <ul className="flex flex-wrap gap-2">
              {sphereIds.map((id) => {
                const name = items.find(option => option.id === id)?.name ?? id;

                const handleRemove = (): void => {
                  form.setFieldValue('sphereIds', sphereIds.filter(sphereId => sphereId !== id));
                  formRef.current?.querySelector<HTMLSelectElement>(SPHERE_SELECTOR)?.focus();
                };

                return (
                  <li key={id}>
                    <Button
                      aria-disabled={isPending}
                      data-testid="catalog-listing-sphere-remove"
                      onClick={handleRemove}
                      variant="secondary"
                    >
                      {t('manualListing.sphereRemove', { name })}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </WidgetStates>
      <div className="flex flex-wrap gap-3">
        <ActionButton
          access={access}
          command={form.command}
          data-testid="catalog-listing-create-submit"
          errorPlacement="external"
          isDisabled={isSubmitDisabled}
          type="submit"
          variant="primary"
        >
          {t('manualListing.save')}
        </ActionButton>
        <Button
          aria-disabled={isPending}
          data-testid="catalog-listing-create-cancel"
          onClick={handleCancel}
          ref={cancelRef}
          variant="secondary"
        >
          {t('manualListing.cancel')}
        </Button>
      </div>
      {isDuplicate
        ? <p className="text-sm text-on-panel" role="alert">{t('manualListing.validation.duplicate')}</p>
        : <CommandErrorNotice command={form.command} />}
    </form>
  );
};
