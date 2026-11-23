import type { CatalogShapeValue } from '@/shared/i18n';

export const stockCoverageMessages = {
  'networkStockCoverage.label': 'Запас товара',
  'networkStockCoverage.map': '{site} · Запас на {days}',
} as const satisfies CatalogShapeValue;
