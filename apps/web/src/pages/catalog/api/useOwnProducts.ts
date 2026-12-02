import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { CatalogService } from '@skladburg/contracts/catalog/v1/catalog';
import {
  skipToken,
  useInfiniteQuery,
} from '@tanstack/react-query';

import {
  createOrganizationQueryMeta,
  useActingContext,
  useApiClient,
} from '@/shared/api';

interface OwnProductsPageValue {
  items: Product[];
  nextPageToken: string;
}

export const saveProductMethod = CatalogService.method.saveProduct;

export const useOwnProducts = (query: string): UseInfiniteQueryResult<InfiniteData<OwnProductsPageValue, string>> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();

  return useInfiniteQuery({
    getNextPageParam: (lastPage: OwnProductsPageValue): string | undefined => (
      lastPage.nextPageToken === '' ? undefined : lastPage.nextPageToken
    ),
    initialPageParam: '',
    meta: createOrganizationQueryMeta(organizationId, ['listingsChanged']),
    queryFn: organizationId === undefined
      ? skipToken
      : async ({ pageParam, signal }): Promise<OwnProductsPageValue> => {
        const response = await client.service(CatalogService).listProducts({
          page: { pageSize: 30, pageToken: pageParam },
          query,
        }, { signal });

        return { items: response.products, nextPageToken: response.page?.nextPageToken ?? '' };
      },
    queryKey: ['catalog-products', organizationId, userId, query],
  });
};
