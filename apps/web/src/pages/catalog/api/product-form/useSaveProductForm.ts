import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { FormRulesValue } from '@skladburg/contracts/forms';

import { CatalogService } from '@skladburg/contracts/catalog/v1/catalog';
import { runFieldCheck } from '@skladburg/contracts/forms';
import {
  PackagingFormRules,
  SaveProductRequestFormRules,
} from '@skladburg/contracts/forms/catalog/v1/catalog';
import { useState } from 'react';

import type { CommandFormValue } from '@/shared/lib/form';

import {
  createUuid,
  useApiClient,
} from '@/shared/api';
import { useCommandForm } from '@/shared/lib/form';

import type {
  ProductFormInputValue,
  ProductFormOutputValue,
} from '../../lib/product-form/productFormValues';

import {
  buildSaveProductValues,
  collectProductFormIssues,
  DEFAULT_PRODUCT_VALUES,
  MAX_PRODUCT_INTEGER,
} from '../../lib/product-form/productFormValues';

const MAX_INT32 = 2_147_483_647;
const { 'minPrice.amountMinor': minimumAmountRules, ...productFields } = SaveProductRequestFormRules.fields;

const PACKAGING_FIELDS = Object.fromEntries(Object.entries(PackagingFormRules.fields).map(([field, rules]) => [
  `packagings.0.${field}`,
  {
    ...rules,
    ...(rules.kind === 'integer' ? { lte: rules.type === 'int32' ? MAX_INT32 : MAX_PRODUCT_INTEGER } : {}),
    isRequired: true,
    protoName: `packagings[0].${rules.protoName}`,
  },
]));

const RULES = {
  fields: {
    ...productFields,
    ...PACKAGING_FIELDS,
    minPriceRub: { kind: 'string', protoName: minimumAmountRules.protoName },
  },
} satisfies FormRulesValue;

export const useSaveProductForm = (
  onSaved: (product: Product) => void,
  translateViolation: (ruleId: string) => string | undefined,
): CommandFormValue<ProductFormInputValue> => {
  const client = useApiClient();
  const [ids] = useState(() => ({ packagingId: createUuid(), productId: createUuid() }));

  const execute = async (values: ProductFormOutputValue, idempotencyKey: string): Promise<Product> => {
    const response = await client.service(CatalogService).saveProduct({
      ...buildSaveProductValues(values, ids.packagingId),
      expectedVersion: 0n,
      idempotencyKey,
      productId: ids.productId,
    });

    if (response.product === undefined) {
      throw new Error('SaveProduct response has no product');
    }

    return response.product;
  };

  return useCommandForm<ProductFormInputValue, Product, ProductFormOutputValue>({
    defaultValues: DEFAULT_PRODUCT_VALUES,
    execute,
    method: CatalogService.method.saveProduct,
    onSuccess: onSaved,
    rules: RULES,
    runCheck: runFieldCheck,
    translateViolation,
    validateValues: collectProductFormIssues,
  });
};
