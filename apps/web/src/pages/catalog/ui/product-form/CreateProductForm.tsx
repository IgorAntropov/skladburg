import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type {
  KeyboardEvent,
  ReactElement,
  SyntheticEvent,
} from 'react';

import {
  BaseUnit,
  MarkingMode,
  VatRate,
} from '@skladburg/contracts/catalog/v1/catalog';
import {
  useEffect,
  useId,
  useRef,
} from 'react';

import { useCommandAccess } from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import { useNavigationGuard } from '@/shared/routing';
import {
  ActionButton,
  Button,
  CommandErrorNotice,
  LeaveConfirm,
  SelectField,
  SwitchField,
  TextField,
} from '@/shared/ui';

import { useSaveProductForm } from '../../api/product-form/useSaveProductForm';
import { manualProductFormCatalog } from '../../i18n/manualProductFormRu';
import { isLeavingCatalog } from '../../lib/isLeavingCatalog';

interface CreateProductFormProps {
  onCancel: () => void;
  onSaved: (product: Product) => void;
}

const GRID_CLASS_NAME = 'grid min-w-0 gap-x-4 gap-y-3 @sm:grid-cols-2';
const LEGEND_CLASS_NAME = 'mb-3 text-sm font-semibold text-on-panel';
const NAME_SELECTOR = '[data-testid="catalog-product-name"] input';

const PACKAGING_FIELDS = [
  { field: 'baseQuantity', label: 'quantity' },
  { field: 'grossWeightGrams', label: 'weight' },
  { field: 'volumeCubicCentimeters', label: 'volume' },
  { field: 'lengthMillimeters', label: 'length' },
  { field: 'widthMillimeters', label: 'width' },
  { field: 'heightMillimeters', label: 'height' },
] as const;

const VIOLATION_MESSAGES: Readonly<Partial<Record<string, keyof typeof manualProductFormCatalog>>> = {
  'catalog.amount_above_limit': 'manualProduct.validation.priceLimit',
  'catalog.gtin_taken': 'manualProduct.validation.gtinTaken',
  'catalog.price_decimal': 'manualProduct.validation.priceFormat',
  'catalog.sku_taken': 'manualProduct.validation.skuTaken',
  'catalog.temperature_range_order': 'manualProduct.validation.temperatureOrder',
  'field_check.gtin': 'manualProduct.validation.gtin',
};

export const CreateProductForm = ({ onCancel, onSaved }: CreateProductFormProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const t = createSectionTranslator(manualProductFormCatalog);
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const form = useSaveProductForm(onSaved, (ruleId) => {
    const key = Object.hasOwn(VIOLATION_MESSAGES, ruleId) ? VIOLATION_MESSAGES[ruleId] : undefined;

    return key === undefined ? undefined : t(key);
  });
  const access = useCommandAccess(form.command.method, { kind: 'organization' });
  const { cancelLeave, confirmLeave, isLeavePending, requestLeave } = useNavigationGuard(form.isDirty, isLeavingCatalog, {
    isContextChangeGuarded: true,
  });
  const { isPending } = form.command;
  const { getFieldProps } = form;

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    if (access.status !== 'allowed' || isLeavePending) {
      event.preventDefault();

      return;
    }

    form.handleSubmit(event);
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

  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>(NAME_SELECTOR)?.focus();
  }, []);

  return (
    <form
      aria-labelledby={titleId}
      autoComplete="off"
      className="@container flex max-w-2xl flex-col gap-5"
      data-testid="catalog-product-form"
      noValidate
      onKeyDown={handleKeyDown}
      onSubmit={handleSubmit}
      ref={formRef}
    >
      <h2 className="text-base font-semibold text-on-panel" id={titleId}>{t('manualProduct.create')}</h2>
      {isLeavePending && (
        <LeaveConfirm
          data-testid="catalog-product-leave-confirm"
          leaveLabel={t('manualProduct.leave.confirm')}
          message={t('manualProduct.leave.message')}
          onLeave={confirmLeave}
          onStay={handleStay}
          stayLabel={t('manualProduct.leave.stay')}
        />
      )}
      <div className={GRID_CLASS_NAME}>
        <div className="@sm:col-span-2" data-testid="catalog-product-name">
          <TextField {...getFieldProps('name')} label={t('manualProduct.name')} />
        </div>
        <div data-testid="catalog-product-sku">
          <TextField {...getFieldProps('sku')} label={t('manualProduct.sku')} spellCheck={false} />
        </div>
        <TextField {...getFieldProps('gtin')} inputMode="numeric" label={t('manualProduct.gtin')} spellCheck={false} />
        <SelectField {...getFieldProps('baseUnit')} isOptional={false} label={t('manualProduct.baseUnit')}>
          <option value={BaseUnit.PIECE}>{t('manualProduct.unit.piece')}</option>
          <option value={BaseUnit.GRAM}>{t('manualProduct.unit.gram')}</option>
          <option value={BaseUnit.MILLILITER}>{t('manualProduct.unit.milliliter')}</option>
        </SelectField>
        <SelectField {...getFieldProps('markingMode')} isOptional={false} label={t('manualProduct.marking')}>
          <option value={MarkingMode.NONE}>{t('manualProduct.marking.none')}</option>
          <option value={MarkingMode.UNIT}>{t('manualProduct.marking.unit')}</option>
          <option value={MarkingMode.VOLUME}>{t('manualProduct.marking.volume')}</option>
        </SelectField>
        <SelectField {...getFieldProps('vatRate')} isOptional={false} label={t('manualProduct.vat')}>
          <option value={VatRate.VAT_RATE_NONE}>{t('manualProduct.vat.none')}</option>
          <option value={VatRate.VAT_RATE_10}>{t('manualProduct.vat.rate', { rate: 10 })}</option>
          <option value={VatRate.VAT_RATE_22}>{t('manualProduct.vat.rate', { rate: 22 })}</option>
        </SelectField>
      </div>
      <fieldset className="min-w-0 border-t border-line pt-3">
        <legend className={LEGEND_CLASS_NAME}>{t('manualProduct.packaging')}</legend>
        <div className={GRID_CLASS_NAME}>
          <div data-testid="catalog-product-packaging-name">
            <TextField {...getFieldProps('packagings.0.name')} label={t('manualProduct.packaging.name')} />
          </div>
          {PACKAGING_FIELDS.map(({ field, label }) => (
            <div data-testid={`catalog-product-packaging-${label}`} key={field}>
              <TextField
                {...getFieldProps(`packagings.0.${field}`)}
                hint={label === 'quantity' ? t('manualProduct.packaging.quantityHint') : undefined}
                inputMode="numeric"
                label={t(`manualProduct.packaging.${label}`)}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0 border-t border-line pt-3">
        <legend className={LEGEND_CLASS_NAME}>{t('manualProduct.storage')}</legend>
        <div className={GRID_CLASS_NAME}>
          <TextField
            {...getFieldProps('shelfLifeDays')}
            inputMode="numeric"
            label={t('manualProduct.shelfLife')}
          />
          <TextField
            {...getFieldProps('storageTemperature.minCelsius')}
            label={t('manualProduct.temperature.min')}
            spellCheck={false}
          />
          <TextField
            {...getFieldProps('storageTemperature.maxCelsius')}
            label={t('manualProduct.temperature.max')}
            spellCheck={false}
          />
        </div>
      </fieldset>
      <fieldset className="min-w-0 border-t border-line pt-3">
        <legend className={LEGEND_CLASS_NAME}>{t('manualProduct.priceRules')}</legend>
        <div className={GRID_CLASS_NAME}>
          <TextField
            {...getFieldProps('minPriceRub')}
            inputMode="decimal"
            label={t('manualProduct.minPrice')}
          />
          <SwitchField {...getFieldProps('isDiscountForbidden')} label={t('manualProduct.discountForbidden')} />
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <ActionButton
          access={access}
          command={form.command}
          data-testid="catalog-product-submit"
          errorPlacement="external"
          isDisabled={isLeavePending}
          type="submit"
          variant="primary"
        >
          {t('manualProduct.save')}
        </ActionButton>
        <Button aria-disabled={isPending} data-testid="catalog-product-cancel" onClick={handleCancel} ref={cancelRef} variant="secondary">
          {t('manualProduct.cancel')}
        </Button>
      </div>
      <CommandErrorNotice command={form.command} />
    </form>
  );
};
