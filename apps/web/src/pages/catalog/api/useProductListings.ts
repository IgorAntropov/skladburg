import type { UseQueryResult } from '@tanstack/react-query';

import { CatalogService } from '@skladburg/contracts/catalog/v1/catalog';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import {
  collectPages,
  createOrganizationQueryMeta,
  useActingContext,
  useApiClient,
} from '@/shared/api';

type ProductListingIndexValue = ReadonlyMap<string, string>;

interface ProductListingValue {
  id: string;
  productId: string;
}

export const saveListingMethod = CatalogService.method.saveListing;

const indexByProduct = (listings: readonly ProductListingValue[]): ProductListingIndexValue =>
  new Map(listings.map(({ id, productId }) => [productId, id]));

export const useProductListings = (): UseQueryResult<ProductListingIndexValue> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();

  return useQuery({
    meta: createOrganizationQueryMeta(organizationId, ['listingsChanged']),
    queryFn: organizationId === undefined
      ? skipToken
      : ({ signal }): Promise<ProductListingValue[]> => collectPages(async (page) => {
          const response = await client.service(CatalogService).listOwnListings({ page }, { signal });
          const items = response.listings.flatMap(({ listing }) => (
            listing === undefined ? [] : [{ id: listing.id, productId: listing.productId }]
          ));

          return { items, nextPageToken: response.page?.nextPageToken ?? '' };
        }),
    queryKey: ['catalog-product-listings', organizationId, userId],
    select: indexByProduct,
  });
};
