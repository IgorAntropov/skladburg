import { BaseUnit } from '@skladburg/contracts/catalog/v1/catalog';

import type { SectionTranslate } from '@/shared/i18n';

import type { warehouseStockForecastMessages } from '../i18n/warehouseStockForecastRu';
import type { WarehouseWorkTranslate } from '../i18n/workspaceSection';

export const formatWarehouseDecimal = (locale: string, amount: bigint, fractionDigits: number): string => {
  const scale = 10n ** BigInt(fractionDigits);
  const format = new Intl.NumberFormat(locale);
  const whole = format.format(amount / scale);
  const fraction = amount % scale;
  if (fraction === 0n) {
    return whole;
  }
  const decimal = format.formatToParts(0.1).find(part => part.type === 'decimal')?.value ?? '.';
  const fractionFormat = new Intl.NumberFormat(locale, { minimumIntegerDigits: fractionDigits, useGrouping: false });
  return whole + decimal + fractionFormat.format(fraction);
};

export const formatForecastQuantity = (
  baseUnit: BaseUnit,
  amount: bigint,
  locale: string,
  t: WarehouseWorkTranslate,
  text: SectionTranslate<typeof warehouseStockForecastMessages>,
): string => {
  switch (baseUnit) {
    case BaseUnit.GRAM:
      return text('warehouseStockForecast.kilogram', { quantity: formatWarehouseDecimal(locale, amount, 3) });
    case BaseUnit.MILLILITER:
      return text('warehouseStockForecast.liter', { quantity: formatWarehouseDecimal(locale, amount, 3) });
    case BaseUnit.PIECE:
      return t('warehouseWork.unitPiece', { quantity: new Intl.NumberFormat(locale).format(amount) });
    default:
      return t('warehouseWork.unitUnknown', { quantity: new Intl.NumberFormat(locale).format(amount) });
  }
};
