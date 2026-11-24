import type { SectionTranslate } from '@/shared/i18n';

import { createCatalogSection } from '@/shared/i18n';

import type { catalog } from './catalogs/ru';

export type ReviewTranslate = SectionTranslate<typeof catalog>;

export const reviewSection = createCatalogSection<typeof catalog>({
  loaders: { ru: () => import('./catalogs/ru').then(loaded => loaded.catalog) },
  prefix: 'review',
});
