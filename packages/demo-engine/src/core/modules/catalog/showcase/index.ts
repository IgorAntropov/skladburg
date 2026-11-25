import type { ServiceImpl } from '@connectrpc/connect';
import type { ShowcaseService } from '@skladburg/contracts/catalog/v1/showcase';

import type { IModuleRuntime } from '../../moduleRuntime';

export const createCatalogShowcaseService = (runtime: IModuleRuntime): ServiceImpl<typeof ShowcaseService> => {
  let service: ServiceImpl<typeof ShowcaseService> | undefined;
  const loadService = async (): Promise<ServiceImpl<typeof ShowcaseService>> => {
    if (service !== undefined) {
      return service;
    }
    const { createCatalogShowcaseService: createService } = await import('./showcaseService');
    service ??= createService(runtime);
    return service;
  };

  return {
    getShowcaseListing: async (request, context) => (await loadService()).getShowcaseListing(request, context),
    listShowcaseListings: async (request, context) => (await loadService()).listShowcaseListings(request, context),
  };
};
