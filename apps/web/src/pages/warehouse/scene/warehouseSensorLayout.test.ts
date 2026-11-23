import { create } from '@bufbuild/protobuf';
import { WarehouseTopologySchema } from '@skladburg/contracts/wms/v1/topology';
import {
  expect,
  it,
} from 'vitest';

import type { WarehouseRackFootprintValue } from '../model/warehouseRackGrid';

import { getWarehouseLayout } from './warehouseLayout';
import {
  addWarehouseSensorTiles,
  buildWarehouseSensorLayout,
} from './warehouseSensorLayout';

const rack = (xMm: number, zMm: number): { footprint: WarehouseRackFootprintValue } =>
  ({ footprint: { depthMm: 1_000, origin: { xMm, zMm }, widthMm: 1_200 } });
const topology = create(WarehouseTopologySchema, {
  receivingArea: { footprint: { depthMm: 4_000, origin: { xMm: 1_000, zMm: 3_000 }, widthMm: 6_000 }, id: 'receiving' },
  storageZones: [
    {
      bounds: { depthMm: 4_000, origin: { xMm: 1_000, zMm: 3_000 }, widthMm: 6_000 },
      id: 'bounded',
      rows: [{ racks: [rack(3_500, 4_000)] }],
    },
    { id: 'legacy', rows: [{ racks: [rack(8_000, 4_000), { ...rack(8_000, 9_000), tiers: [{ elevationMm: 2_000 }] }, {}] }] },
    { id: 'unplaced' },
  ],
});

it('keeps the heat map above the receiving slab and its markings when the areas overlap', () => {
  const normal = buildWarehouseSensorLayout(topology, new Map([['bounded', false]]));
  const active = buildWarehouseSensorLayout(topology, new Map([['bounded', true]]));

  expect(normal.alert).toEqual([]);
  expect(active.normal).toEqual([]);
  expect(normal.normal).toHaveLength(1);
  expect(active.alert).toHaveLength(1);
  expect(active.alert[0]).toEqual(normal.normal[0]);
  const [tile] = active.alert;
  const floor = getWarehouseLayout(topology).floor;
  const slab = floor.get('plaza')?.find(({ size }) => size[0] === 6 && size[2] === 4);
  const stripe = floor.get('sand')?.at(-1);
  if (slab === undefined || stripe === undefined || tile === undefined) {
    throw new Error('Expected overlapping sensor and receiving floor geometry');
  }
  expect(tile.size).toEqual([6, 0.004, 4]);
  expect(tile.position[0]).toBe(4);
  expect(tile.position[2]).toBe(5);
  const bottom = tile.position[1] - tile.size[1] / 2;
  expect(bottom).toBeGreaterThan(slab.position[1] + slab.size[1] / 2);
  expect(bottom).toBeGreaterThan(stripe.position[1] + stripe.size[1] / 2);
  expect(active.markers).toMatchObject([{ hasActiveAlert: true, zoneId: 'bounded' }]);
  expect(normal.markers).toEqual(active.markers.map(marker => ({ ...marker, hasActiveAlert: false })));
});

it('marks individual legacy racks and their aisle edges with one warning above the tallest tier', () => {
  const { alert, markers } = buildWarehouseSensorLayout(topology, new Map([['legacy', true]]));
  expect(alert).toHaveLength(2);
  expect(alert[0]?.position[2]).toBeCloseTo(5.075);
  expect(alert[1]?.position[2]).toBeCloseTo(10.075);
  expect(alert[0]?.size[2]).toBeGreaterThan(2);
  expect(markers).toHaveLength(1);
  expect(markers[0]?.position[1]).toBeGreaterThan(2.75);
  expect(markers[0]?.position[2]).toBeGreaterThan(10);
});

it('reuses a single existing aisle marking batch for normal and active sensors without modifying the original floor', () => {
  const { floor } = getWarehouseLayout(topology);
  const aisle = floor.get('sideRim') ?? [];
  expect(aisle.length).toBeGreaterThan(0);
  const sensors = buildWarehouseSensorLayout(topology, new Map([['bounded', true], ['legacy', false]]));
  const result = addWarehouseSensorTiles(floor, sensors, 'blue', 'red');
  expect([...result.keys()]).toEqual([...floor.keys()]);
  expect(result.get('sideRim')?.slice(0, aisle.length)).toEqual(aisle);
  expect(result.get('sideRim')?.slice(aisle.length).map(tile => tile.color)).toEqual(['blue', 'blue', 'red']);
  expect(floor.get('sideRim')).toBe(aisle);
  expect(result.get('warehouseWall')).toBe(floor.get('warehouseWall'));
  const hidden = buildWarehouseSensorLayout(topology, new Map());
  expect(addWarehouseSensorTiles(floor, hidden, 'blue', 'red')).toBe(floor);
});

it('omits both the tile and the symbol without an authorized matching zone and usable geometry', () => {
  expect(buildWarehouseSensorLayout(topology, new Map())).toEqual({ alert: [], markers: [], normal: [] });
  const missing = new Map([['unknown', true], ['unplaced', false]]);
  expect(buildWarehouseSensorLayout(topology, missing)).toEqual({ alert: [], markers: [], normal: [] });
});
