import type { CatalogShapeValue } from '@/shared/i18n';

export const showcaseOrderMessages = {
  'catalog.showcaseOrder.label': 'Сортировка',
  'catalog.showcaseOrder.name': 'По названию',
  'catalog.showcaseOrder.rating': 'По рейтингу',
  'catalog.showcaseOrder.score': 'Рейтинг {score} из 100',
} as const satisfies CatalogShapeValue;
