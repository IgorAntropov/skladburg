import type { SectionTranslate } from '@/shared/i18n';

import { createCatalogSection } from '@/shared/i18n';

import type { catalog } from './catalogs/ru';

export type RatingTranslate = SectionTranslate<typeof catalog>;

export const ratingSection = createCatalogSection<typeof catalog>({
  loaders: { ru: () => import('./catalogs/ru').then(loaded => loaded.catalog) },
  prefix: 'organizationRating',
});
