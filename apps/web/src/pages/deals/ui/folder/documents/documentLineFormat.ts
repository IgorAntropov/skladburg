import type { DealLine } from '@skladburg/contracts/deal/v1/deal';

import { BaseUnit } from '@skladburg/contracts/catalog/v1/catalog';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';

import { formatMoney } from '@/shared/lib/money';

import type { DealDocumentTranslate } from './documentSection';

export const DELIVERY_KEYS = {
  [DeliveryMethod.CUSTOMER]: 'dealDocument.deliveryCustomer',
  [DeliveryMethod.EXCHANGE]: 'dealDocument.deliveryExchange',
  [DeliveryMethod.SUPPLIER]: 'dealDocument.deliverySupplier',
  [DeliveryMethod.UNSPECIFIED]: 'dealDocument.notSpecified',
} as const;

const UNIT_KEYS = {
  [BaseUnit.GRAM]: 'dealDocument.unit.gram',
  [BaseUnit.MILLILITER]: 'dealDocument.unit.milliliter',
  [BaseUnit.PIECE]: 'dealDocument.unit.piece',
  [BaseUnit.UNSPECIFIED]: 'dealDocument.unit.unknown',
} as const;

interface FormattedLineValue {
  amount: string | undefined;
  name: string;
  price: string | undefined;
  priceLabel: string;
  priceUnit: string;
  quantity: string;
}

export const formatDocumentQuantity = (
  quantity: bigint,
  baseUnit: BaseUnit | undefined,
  number: Intl.NumberFormat,
  t: DealDocumentTranslate,
): string => t('dealDocument.lineQuantityValue', {
  quantity: number.format(quantity),
  unit: t(UNIT_KEYS[baseUnit ?? BaseUnit.UNSPECIFIED]),
});

export const formatDocumentLine = (
  line: DealLine,
  locale: string,
  number: Intl.NumberFormat,
  t: DealDocumentTranslate,
): FormattedLineValue => {
  const { amount, price, priceUnitCoefficient, productSnapshot, quantity } = line;
  const unit = t(UNIT_KEYS[productSnapshot?.baseUnit ?? BaseUnit.UNSPECIFIED]);
  return {
    amount: amount === undefined ? undefined : formatMoney(locale, amount),
    name: productSnapshot?.name ?? t('dealDocument.notSpecified'),
    price: price === undefined ? undefined : formatMoney(locale, price),
    priceLabel: t('dealDocument.linePrice', { quantity: number.format(priceUnitCoefficient), unit }),
    priceUnit: formatDocumentQuantity(priceUnitCoefficient, productSnapshot?.baseUnit, number, t),
    quantity: formatDocumentQuantity(quantity, productSnapshot?.baseUnit, number, t),
  };
};
