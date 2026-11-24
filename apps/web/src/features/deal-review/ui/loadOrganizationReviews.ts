import { createCachedModuleLoader } from '@/shared/lib/module-loader';

export const loadOrganizationReviews = createCachedModuleLoader(() => import('./OrganizationReviews'));
