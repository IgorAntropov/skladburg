import type {
  CatalogShapeValue,
  SectionTranslate,
} from '@/shared/i18n';

export const offerRankingMessages = {
  'transportRanking.equalTerms': 'Рекомендуем. У подходящих ставок совпали цена и рейтинг.',
  'transportRanking.lastTrip': 'Рекомендуем. Этот перевозчик выполнил последний рейс с этим товаром по маршруту.',
  'transportRanking.lowestPrice': 'Рекомендуем. Самая низкая цена среди подходящих ставок.',
  'transportRanking.onlyCompatible': 'Рекомендуем. Единственная подходящая ставка.',
  'transportRanking.rating': 'Рекомендуем по рейтингу среди ставок с одинаковой ценой.',
  'transportRanking.score': 'Рейтинг {score} из 100',
} as const satisfies CatalogShapeValue;

export type OfferRankingTranslate = SectionTranslate<typeof offerRankingMessages>;
