import { createCachedModuleLoader } from '@/shared/lib/module-loader';

export const loadCreateProductForm = createCachedModuleLoader(() => import('./product-form/CreateProductForm'));
