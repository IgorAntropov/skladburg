import type { WarehouseTopology } from '@skladburg/contracts/wms/v1/topology';

import type {
  WarehouseBoxValue,
  WarehouseFloorValue,
  WarehouseLayoutValue,
} from './warehouseLayout';

import {
  readWarehouseFloor,
  WAREHOUSE_MM_PER_METER,
  WAREHOUSE_RACK_HEADROOM,
  WAREHOUSE_RACK_MIN_HEIGHT,
} from './warehouseRackGeometry';

export interface WarehouseSensorLayoutValue {
  alert: WarehouseBoxValue[];
  markers: { hasActiveAlert: boolean; position: WarehouseBoxValue['position']; zoneId: string }[];
  normal: WarehouseBoxValue[];
}

const LEGACY_RACK_AISLE_DEPTH = 1.15;
const LEGACY_RACK_SIDE_MARGIN = 0.24;

const heatTile = ({ depth, width, x, z }: WarehouseFloorValue): WarehouseBoxValue => ({
  position: [x + width / 2, 0.054, z + depth / 2],
  size: [width, 0.004, depth],
});

export const buildWarehouseSensorLayout = (
  topology: WarehouseTopology, sensorZones: ReadonlyMap<string, boolean>,
): WarehouseSensorLayoutValue => {
  const result: WarehouseSensorLayoutValue = { alert: [], markers: [], normal: [] };
  for (const zone of topology.storageZones) {
    const hasActiveAlert = sensorZones.get(zone.id);
    if (hasActiveAlert === undefined) {
      continue;
    }
    const boxes = hasActiveAlert ? result.alert : result.normal;
    const bounds = readWarehouseFloor(zone.bounds);
    let anchor = bounds;
    let height = WAREHOUSE_RACK_MIN_HEIGHT;
    if (bounds !== undefined) {
      boxes.push(heatTile(bounds));
    }
    for (const { racks } of zone.rows) {
      for (const rack of racks) {
        const footprint = readWarehouseFloor(rack.footprint);
        if (footprint === undefined) {
          continue;
        }
        for (const { elevationMm } of rack.tiers) {
          height = Math.max(height, elevationMm / WAREHOUSE_MM_PER_METER + WAREHOUSE_RACK_HEADROOM);
        }
        if (bounds === undefined) {
          const tile = {
            depth: footprint.depth + LEGACY_RACK_AISLE_DEPTH,
            width: footprint.width + 2 * LEGACY_RACK_SIDE_MARGIN,
            x: footprint.x - LEGACY_RACK_SIDE_MARGIN,
            z: footprint.z,
          };
          boxes.push(heatTile(tile));
          if (anchor === undefined || tile.z + tile.depth > anchor.z + anchor.depth) {
            anchor = tile;
          }
        }
      }
    }
    if (anchor !== undefined) {
      const x = anchor.x + anchor.width / 2;
      const z = anchor.z + anchor.depth - Math.min(0.34, anchor.depth / 2);
      result.markers.push({ hasActiveAlert, position: [x, height + 0.62, z], zoneId: zone.id });
    }
  }
  return result;
};

export const addWarehouseSensorTiles = (
  floor: WarehouseLayoutValue['floor'], sensors: WarehouseSensorLayoutValue, normal: string, alert: string,
): WarehouseLayoutValue['floor'] => {
  if (sensors.normal.length === 0 && sensors.alert.length === 0) {
    return floor;
  }
  return new Map(floor).set('sideRim', [
    ...floor.get('sideRim') ?? [],
    ...sensors.normal.map(tile => ({ ...tile, color: normal })),
    ...sensors.alert.map(tile => ({ ...tile, color: alert })),
  ]);
};
