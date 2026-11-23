import type { CatalogShapeValue } from '@/shared/i18n';

export const warehouseStockForecastMessages = {
  'warehouseStockForecast.available': 'Доступный остаток',
  'warehouseStockForecast.consumed': 'Расход за период',
  'warehouseStockForecast.coverage': 'Запас, дни',
  'warehouseStockForecast.daily': 'Прогноз на день',
  'warehouseStockForecast.demoHistory': 'Демоистория расхода',
  'warehouseStockForecast.empty': 'Для этого склада прогноз пока не настроен.',
  'warehouseStockForecast.factors': 'Средний расход × {weekday} (день недели) × {season} (сезон).',
  'warehouseStockForecast.incomplete': 'Для прогноза нужны данные за все 28 дней.',
  'warehouseStockForecast.kilogram': '{quantity} кг',
  'warehouseStockForecast.liter': '{quantity} л',
  'warehouseStockForecast.period': 'Период: {from} – {to}',
  'warehouseStockForecast.recordedDays': 'Данные за {observed} из 28 дней.',
  'warehouseStockForecast.wmsUnavailable': 'На складе не подключён складской учёт.',
  'warehouseStockForecast.zero': 'Расхода за период нет. Запас в днях не рассчитывается.',
} as const satisfies CatalogShapeValue;
