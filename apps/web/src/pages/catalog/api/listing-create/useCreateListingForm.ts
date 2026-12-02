import type {
  Listing,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type { FormRulesValue } from '@skladburg/contracts/forms';

import { CatalogService } from '@skladburg/contracts/catalog/v1/catalog';
import { SaveListingRequestFormRules } from '@skladburg/contracts/forms/catalog/v1/catalog';
import { useState } from 'react';

import type { CommandValue } from '@/shared/api';
import type { CommandFormValue } from '@/shared/lib/form';

import {
  createUuid,
  getFieldViolations,
  useApiClient,
} from '@/shared/api';
import { useCommandForm } from '@/shared/lib/form';

type CreateListingInputValue = CreateListingValues<string>;

type CreateListingOutputValue = CreateListingValues<bigint>;
interface CreateListingValues<TQuantity> {
  minOrderQuantity: TQuantity;
  orderStep: TQuantity;
  priceUnit: { baseQuantity: TQuantity; name: string };
  sphereIds: string[];
}

const MAX_INT64 = 9_223_372_036_854_775_807n;
const BASE_FIELDS = SaveListingRequestFormRules.fields;
const RULES = {
  fields: {
    ...BASE_FIELDS,
    'minOrderQuantity': { ...BASE_FIELDS.minOrderQuantity, lte: MAX_INT64 },
    'orderStep': { ...BASE_FIELDS.orderStep, lte: MAX_INT64 },
    'priceUnit.baseQuantity': { ...BASE_FIELDS['priceUnit.baseQuantity'], lte: MAX_INT64 },
  },
} satisfies FormRulesValue;

export const MAX_LISTING_SPHERES = BASE_FIELDS.sphereIds.maxItems;

export const isListingAlreadyPresent = ({ apiError }: CommandValue): boolean => (
  apiError !== undefined && getFieldViolations(apiError).some(({ ruleId }) => ruleId === 'catalog.listing_product_taken')
);

export const useCreateListingForm = (
  product: Product,
  unitLabel: string,
  onSaved: (listing: Listing) => void,
  translateViolation: (ruleId: string) => string | undefined,
): CommandFormValue<CreateListingInputValue> => {
  const client = useApiClient();
  const [listingId] = useState(createUuid);
  const [defaultValues] = useState<CreateListingInputValue>(() => ({
    minOrderQuantity: '1',
    orderStep: '1',
    priceUnit: { baseQuantity: '1', name: unitLabel },
    sphereIds: [],
  }));

  const execute = async (values: CreateListingOutputValue, idempotencyKey: string): Promise<Listing> => {
    const response = await client.service(CatalogService).saveListing({
      ...values,
      expectedVersion: 0n,
      idempotencyKey,
      listingId,
      priceUnit: { ...values.priceUnit, name: values.priceUnit.name.trim() },
      productId: product.id,
    });

    if (response.listing === undefined) {
      throw new Error('SaveListing response has no listing');
    }

    return response.listing;
  };

  return useCommandForm<CreateListingInputValue, Listing, CreateListingOutputValue>({
    defaultValues,
    execute,
    method: CatalogService.method.saveListing,
    onSuccess: onSaved,
    rules: RULES,
    translateViolation,
    validateValues: values => (values.priceUnit.name.trim() === '' ? [{ field: 'priceUnit.name', ruleId: 'required' }] : []),
    watchedFields: ['sphereIds'],
  });
};
