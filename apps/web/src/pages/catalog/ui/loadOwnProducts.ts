import { createCachedModuleLoader } from '@/shared/lib/module-loader';

export const loadOwnProducts = createCachedModuleLoader(() => import('./own-products/OwnProductsPanel'));
