import type { GetWarehouseSensorsResponse } from '@skladburg/contracts/wms/v1/warehouse_sensors';

import { WarehouseSensorChannelKind } from '@skladburg/contracts/wms/v1/warehouse_sensors';

export const readWarehouseSensorZones = ({ devices }: GetWarehouseSensorsResponse): [string, boolean][] => {
  const zones = new Map<string, boolean>();
  for (const device of devices) {
    for (const { alert, kind, readings } of device.channels) {
      if (kind === WarehouseSensorChannelKind.TEMPERATURE && (alert !== undefined || readings.at(-1)?.value.case === 'deciCelsius')) {
        const hasActiveAlert = alert !== undefined && alert.resolvedAt === undefined;
        zones.set(device.zoneId, hasActiveAlert || zones.get(device.zoneId) === true);
      }
    }
  }
  return [...zones];
};
