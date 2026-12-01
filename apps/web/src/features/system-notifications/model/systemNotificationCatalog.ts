import type { CatalogShapeValue } from '@/shared/i18n';

export const systemNotificationCatalog = {
  'systemNotification.body': 'Новое уведомление',
  'systemNotification.denied': 'Уведомления запрещены. Разрешите их в настройках сайта или устройства.',
  'systemNotification.disable': 'Выключить',
  'systemNotification.enable': 'Включить',
  'systemNotification.error': 'Не удалось сохранить настройку. Попробуйте ещё раз.',
  'systemNotification.hint': 'Для текущего профиля, пока демо открыто.',
  'systemNotification.label': 'Системные уведомления',
  'systemNotification.unsupported': 'В этом браузере уведомления недоступны. На iPhone откройте Тридок с экрана «Домой».',
} as const satisfies CatalogShapeValue;
