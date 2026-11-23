import { create } from '@bufbuild/protobuf';
import {
  GetWarehouseSensorsResponseSchema,
  WarehouseSensorChannelKind,
} from '@skladburg/contracts/wms/v1/warehouse_sensors';
import {
  expect,
  it,
} from 'vitest';

import { readWarehouseSensorZones } from './warehouseSensorZones';

it('combines temperature channels by zone and only marks an unresolved episode as active', () => {
  const kind = WarehouseSensorChannelKind.TEMPERATURE;
  const readings = [{ value: { case: 'deciCelsius', value: 95 } as const }];
  const resolved = { alert: { resolvedAt: { seconds: 1n } }, kind, readings };
  const response = create(GetWarehouseSensorsResponseSchema, { devices: [
    { channels: [{ alert: { id: 'open' }, kind, readings }], zoneId: 'one' },
    { channels: [resolved], zoneId: 'one' },
    { channels: [resolved], zoneId: 'two' },
    { channels: [{ kind, readings }], zoneId: 'three' },
    { channels: [{ kind }], zoneId: 'empty' },
    { channels: [{ kind: WarehouseSensorChannelKind.CO2 }], zoneId: 'air' },
  ] });
  expect(readWarehouseSensorZones(response)).toEqual([['one', true], ['two', false], ['three', false]]);
});
