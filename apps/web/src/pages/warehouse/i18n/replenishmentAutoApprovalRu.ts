import type { CatalogShapeValue } from '@/shared/i18n';

export const replenishmentAutoApprovalMessages = {
  'autoApproval.accessRevoked': 'Полномочия на отправку заказов изменились.',
  'autoApproval.disable': 'Выключить автоподтверждение',
  'autoApproval.enable': 'Включить автоподтверждение',
  'autoApproval.enableAgain': 'Включить снова',
  'autoApproval.enabled': 'Включено',
  'autoApproval.limit': 'Предел на заказ с доставкой и сборами — {limit} включительно. Сверх этой суммы потребуется ручное подтверждение.',
  'autoApproval.noLimit': 'Чтобы включить автоматическую отправку, сохрани лимит выше нуля.',
  'autoApproval.off': 'Выключено. Заказы подтверждаются вручную.',
  'autoApproval.orderStopped': 'Предыдущий автоматический заказ отменён или отклонён.',
  'autoApproval.policyChanged': 'Настройки политики изменились.',
  'autoApproval.reauthorize': 'Требуется повторное включение. Пока заказы подтверждаются вручную.',
  'autoApproval.refresh': 'Обновить политику',
  'autoApproval.refreshFailed': 'Не удалось обновить статус. Показано последнее подтверждённое состояние.',
  'autoApproval.title': 'Автоматическое подтверждение',
} as const satisfies CatalogShapeValue;
