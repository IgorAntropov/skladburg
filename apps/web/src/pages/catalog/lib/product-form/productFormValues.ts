import type { SaveProductRequest } from '@skladburg/contracts/catalog/v1/catalog';
import type { FormFieldIssueValue } from '@skladburg/contracts/forms';

import {
  BaseUnit,
  MarkingMode,
  VatRate,
} from '@skladburg/contracts/catalog/v1/catalog';

import {
  parseDecimalToMinor,
  RUB_CURRENCY_CODE,
} from '@/shared/lib/money';

export type ProductFormInputValue = ProductFieldsValue<string, string>;

export type ProductFormOutputValue = ProductFieldsValue<bigint | undefined, number | undefined>;

interface PackagingFieldsValue<TBig, TInt> {
  baseQuantity: TBig;
  grossWeightGrams: TBig;
  heightMillimeters: TInt;
  lengthMillimeters: TInt;
  name: string;
  volumeCubicCentimeters: TBig;
  widthMillimeters: TInt;
}
interface ProductFieldsValue<TBig, TInt> {
  baseUnit: BaseUnit;
  gtin: string;
  isDiscountForbidden: boolean;
  markingMode: MarkingMode;
  minPriceRub: string;
  name: string;
  packagings: [PackagingFieldsValue<TBig, TInt>];
  shelfLifeDays: TInt;
  sku: string;
  storageTemperature: { maxCelsius: TInt; minCelsius: TInt };
  vatRate: VatRate;
}

type SaveProductValues = Omit<SaveProductRequest, '$typeName' | 'expectedVersion' | 'idempotencyKey' | 'minPrice'
  | 'packagings' | 'productId' | 'storageTemperature'> & {
    minPrice: undefined | { amountMinor: bigint; currencyCode: string };
    packagings: (PackagingFieldsValue<bigint, number> & { id: string })[];
    storageTemperature: undefined | { maxCelsius: number; minCelsius: number };
  };

export const MAX_PRODUCT_INTEGER = 9_223_372_036_854_775_807n;
const RUBLE_TO_KOPECKS = 100n;

export const DEFAULT_PRODUCT_VALUES: ProductFormInputValue = {
  baseUnit: BaseUnit.PIECE,
  gtin: '',
  isDiscountForbidden: false,
  markingMode: MarkingMode.NONE,
  minPriceRub: '',
  name: '',
  packagings: [{ baseQuantity: '', grossWeightGrams: '', heightMillimeters: '', lengthMillimeters: '',
    name: '', volumeCubicCentimeters: '', widthMillimeters: '' }],
  shelfLifeDays: '',
  sku: '',
  storageTemperature: { maxCelsius: '', minCelsius: '' },
  vatRate: VatRate.VAT_RATE_NONE,
};

export const collectProductFormIssues = (values: ProductFormOutputValue): readonly FormFieldIssueValue[] => {
  const { maxCelsius, minCelsius } = values.storageTemperature;
  const [packaging] = values.packagings;
  const requiredTextFields = [
    { field: 'name', value: values.name },
    { field: 'sku', value: values.sku },
    { field: 'packagings.0.name', value: packaging.name },
  ];
  const issues = requiredTextFields.flatMap(({ field, value }) => (value.trim() === '' ? [{ field, ruleId: 'required' }] : []));
  const amountMinor = parseDecimalToMinor(values.minPriceRub, RUBLE_TO_KOPECKS);

  if (values.minPriceRub.trim() !== '' && amountMinor === undefined) {
    issues.push({ field: 'minPriceRub', ruleId: 'catalog.price_decimal' });
  }
  else if (amountMinor !== undefined && amountMinor > MAX_PRODUCT_INTEGER) {
    issues.push({ field: 'minPriceRub', ruleId: 'catalog.amount_above_limit' });
  }

  if (minCelsius === undefined && maxCelsius !== undefined) {
    issues.push({ field: 'storageTemperature.minCelsius', ruleId: 'required' });
  }
  else if (minCelsius !== undefined && maxCelsius === undefined) {
    issues.push({ field: 'storageTemperature.maxCelsius', ruleId: 'required' });
  }
  else if (minCelsius !== undefined && maxCelsius !== undefined && maxCelsius < minCelsius) {
    issues.push({ field: 'storageTemperature.maxCelsius', ruleId: 'catalog.temperature_range_order' });
  }

  return issues;
};

export const buildSaveProductValues = (values: ProductFormOutputValue, packagingId: string): SaveProductValues => {
  const { maxCelsius, minCelsius } = values.storageTemperature;
  const amountMinor = parseDecimalToMinor(values.minPriceRub, RUBLE_TO_KOPECKS);
  const [packaging] = values.packagings;

  return {
    baseUnit: values.baseUnit,
    gtin: values.gtin,
    isDiscountForbidden: values.isDiscountForbidden,
    markingMode: values.markingMode,
    minPrice: amountMinor === undefined ? undefined : { amountMinor, currencyCode: RUB_CURRENCY_CODE },
    name: values.name.trim(),
    packagings: [{
      baseQuantity: packaging.baseQuantity ?? 0n,
      grossWeightGrams: packaging.grossWeightGrams ?? 0n,
      heightMillimeters: packaging.heightMillimeters ?? 0,
      id: packagingId,
      lengthMillimeters: packaging.lengthMillimeters ?? 0,
      name: packaging.name.trim(),
      volumeCubicCentimeters: packaging.volumeCubicCentimeters ?? 0n,
      widthMillimeters: packaging.widthMillimeters ?? 0,
    }],
    shelfLifeDays: values.shelfLifeDays ?? 0,
    sku: values.sku.trim(),
    storageTemperature: maxCelsius === undefined || minCelsius === undefined ? undefined : { maxCelsius, minCelsius },
    vatRate: values.vatRate,
  };
};
