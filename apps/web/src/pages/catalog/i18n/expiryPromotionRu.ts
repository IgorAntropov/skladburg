import type { CatalogShapeValue } from '@/shared/i18n';

export const expiryPromotionMessages = {
  'expiryPromotion.delivery': 'Доставка поставщиком',
  'expiryPromotion.eta': 'Дата доставки',
  'expiryPromotion.expiry': 'Годен до {date} включительно',
  'expiryPromotion.goodsTotal': 'За товар',
  'expiryPromotion.holdHint': 'Поставщик зарезервирует партию после подтверждения заявки.',
  'expiryPromotion.limit': 'Лимит на покупку товара — {amount}',
  'expiryPromotion.openDeal': 'Открыть сделку',
  'expiryPromotion.order': 'Подать заявку',
  'expiryPromotion.ordered': 'Заявка на партию уже подана',
  'expiryPromotion.price': 'Цена акции',
  'expiryPromotion.quantity': 'Объём партии',
  'expiryPromotion.termsChanged': 'Условия изменились. Проверьте обновлённое предложение.',
  'expiryPromotion.total': 'Всего с доставкой',
  'expiryPromotion.unavailable': 'Эта акция сейчас недоступна',
  'expiryPromotion.unitPrice': '{price}/{unit}',
} as const satisfies CatalogShapeValue;
