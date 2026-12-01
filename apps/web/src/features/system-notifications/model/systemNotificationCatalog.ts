import type { CatalogShapeValue } from '@/shared/i18n';

export const systemNotificationCatalog = {
  'notificationSound.disable': 'Выключить звук уведомлений',
  'notificationSound.enable': 'Включить звук уведомлений',
  'notificationSound.hint': 'Короткий сигнал о новом уведомлении для текущего профиля.',
  'notificationSound.label': 'Звук уведомлений',
  'notificationSound.unsupported': 'В этом браузере звук уведомлений недоступен.',
  'systemNotification.body': 'Новое уведомление',
  'systemNotification.denied': 'Уведомления запрещены. Разрешите их в настройках сайта или устройства.',
  'systemNotification.disable': 'Выключить',
  'systemNotification.enable': 'Включить',
  'systemNotification.error': 'Не удалось сохранить настройку. Попробуйте ещё раз.',
  'systemNotification.hint': 'Для текущего профиля, пока демо открыто.',
  'systemNotification.label': 'Системные уведомления',
  'systemNotification.unsupported': 'В этом браузере уведомления недоступны. На iPhone откройте Тридок с экрана «Домой».',
} as const satisfies CatalogShapeValue;
