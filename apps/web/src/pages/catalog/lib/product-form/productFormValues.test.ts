import {
  BaseUnit,
  MarkingMode,
  VatRate,
} from '@skladburg/contracts/catalog/v1/catalog';
import {
  describe,
  expect,
  it,
} from 'vitest';

import type { ProductFormOutputValue } from './productFormValues';

import {
  buildSaveProductValues,
  collectProductFormIssues,
} from './productFormValues';

const VALUES: ProductFormOutputValue = {
  baseUnit: BaseUnit.PIECE,
  gtin: '00000000',
  isDiscountForbidden: false,
  markingMode: MarkingMode.NONE,
  minPriceRub: '',
  name: '  Ящик  ',
  packagings: [{ baseQuantity: 12n, grossWeightGrams: 500n, heightMillimeters: 100, lengthMillimeters: 400,
    name: '  Короб  ', volumeCubicCentimeters: 8000n, widthMillimeters: 200 }],
  shelfLifeDays: undefined,
  sku: '  BOX-012  ',
  storageTemperature: { maxCelsius: undefined, minCelsius: undefined },
  vatRate: VatRate.VAT_RATE_NONE,
};

describe('manual product fields', () => {
  it('keeps GTIN and exact minor units and omits the unset storage interval', () => {
    const saved = buildSaveProductValues({ ...VALUES, minPriceRub: '90071992547409,93' }, 'packaging-id');

    expect(saved).toMatchObject({
      gtin: '00000000',
      minPrice: { amountMinor: 9007199254740993n, currencyCode: 'RUB' },
      name: 'Ящик',
      packagings: [{ baseQuantity: 12n, id: 'packaging-id', name: 'Короб' }],
      sku: 'BOX-012',
      storageTemperature: undefined,
      vatRate: VatRate.VAT_RATE_NONE,
    });
  });

  it('keeps a complete storage interval that includes zero', () => {
    const saved = buildSaveProductValues({ ...VALUES, storageTemperature: { maxCelsius: 0, minCelsius: -18 } }, 'packaging-id');

    expect(saved.storageTemperature).toEqual({ maxCelsius: 0, minCelsius: -18 });
  });

  it('reports the missing and reversed temperature bounds on the corresponding field', () => {
    expect(collectProductFormIssues({ ...VALUES, storageTemperature: { maxCelsius: undefined, minCelsius: -18 } }))
      .toEqual([{ field: 'storageTemperature.maxCelsius', ruleId: 'required' }]);
    expect(collectProductFormIssues({ ...VALUES, storageTemperature: { maxCelsius: -20, minCelsius: -18 } }))
      .toEqual([{ field: 'storageTemperature.maxCelsius', ruleId: 'catalog.temperature_range_order' }]);
  });

  it.each(['-12', '12,345'])('rejects invalid ruble input %s without changing its value', (minPriceRub) => {
    expect(collectProductFormIssues({ ...VALUES, minPriceRub })).toEqual([{ field: 'minPriceRub', ruleId: 'catalog.price_decimal' }]);
  });
});
