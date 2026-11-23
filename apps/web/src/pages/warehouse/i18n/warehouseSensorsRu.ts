import type { CatalogShapeValue } from '@/shared/i18n';

export const warehouseSensorMessages = {
  'warehouseSensors.closed': 'Закрыта',
  'warehouseSensors.co2': 'CO₂',
  'warehouseSensors.co2Value': '{value} ppm',
  'warehouseSensors.device': 'Датчик {code}',
  'warehouseSensors.door': 'Дверь',
  'warehouseSensors.empty': 'На этом складе нет датчиков.',
  'warehouseSensors.history': 'История показаний',
  'warehouseSensors.historyOf': 'История показаний · {channel}',
  'warehouseSensors.humidity': 'Влажность',
  'warehouseSensors.noAlert': 'Активных тревог нет',
  'warehouseSensors.noReadings': 'Нет показаний',
  'warehouseSensors.open': 'Открыта',
  'warehouseSensors.openedAt': 'Начало тревоги в {time}',
  'warehouseSensors.resolvedAt': 'Восстановление в {time}',
  'warehouseSensors.temperature': 'Температура',
  'warehouseSensors.unknownChannel': 'Канал датчика',
  'warehouseSensors.zone': 'Зона {code}',
} as const satisfies CatalogShapeValue;
