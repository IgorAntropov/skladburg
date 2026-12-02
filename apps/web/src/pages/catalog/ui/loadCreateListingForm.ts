import { createCachedModuleLoader } from '@/shared/lib/module-loader';

export const loadCreateListingForm = createCachedModuleLoader(() => import('./listing-create/CreateListingForm'));
