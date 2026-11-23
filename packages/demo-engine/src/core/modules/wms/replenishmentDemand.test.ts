import {
  expect,
  it,
} from 'vitest';

import type { ReplenishmentArrivalValue } from './replenishmentInbound';

import {
  calculateReplenishmentDemand,
  roundReplenishmentQuantity,
} from './replenishmentDemand';

const forecast = {
  arrivals: [],
  availableQuantityBase: 240_000n,
  consumedQuantityBase: 3_360_000n,
  leadDays: 3,
  observedDays: 28,
  safetyStockDays: 1,
  targetStockDays: 6,
};

const shipment = (dealId: string, daysUntilArrival: number, quantityBase: bigint): ReplenishmentArrivalValue => ({
  arrivalAtMs: Date.UTC(2026, 9, 12 + daysUntilArrival, 6),
  daysUntilArrival,
  dealId,
  quantityBase,
});

it('calculates the forecast example and exposes the shortage before the proposed arrival', () => {
  expect(calculateReplenishmentDemand(forecast)).toEqual({
    hasShortageBeforeArrival: true,
    incomingQuantityBase: 0n,
    neededQuantityBase: 480_000n,
    positionQuantityBase: 240_000n,
    reorderPointQuantityBase: 480_000n,
    targetQuantityBase: 720_000n,
  });
});

it('includes shipments on the quote date in the position but checks earlier shortages in time order', () => {
  const early = shipment('early', 2, 120_000n);
  const onQuoteDate = shipment('same-day', 3, 120_000n);
  const afterQuoteDate = shipment('later', 4, 1_000_000n);
  expect(calculateReplenishmentDemand({
    ...forecast, arrivals: [afterQuoteDate, onQuoteDate, early],
  })).toEqual({
    hasShortageBeforeArrival: false,
    incomingQuantityBase: 240_000n,
    neededQuantityBase: 240_000n,
    positionQuantityBase: 480_000n,
    reorderPointQuantityBase: 480_000n,
    targetQuantityBase: 720_000n,
  });

  expect(calculateReplenishmentDemand({ ...forecast, arrivals: [onQuoteDate] })).toMatchObject({
    hasShortageBeforeArrival: true, incomingQuantityBase: 120_000n, neededQuantityBase: 360_000n,
  });
  expect(calculateReplenishmentDemand({ ...forecast, arrivals: [shipment('large', 3, 240_001n)] })).toMatchObject({
    hasShortageBeforeArrival: true, neededQuantityBase: 0n,
  });
});

it('rounds the exact rate only when calculating final quantities', () => {
  expect(calculateReplenishmentDemand({
    ...forecast, availableQuantityBase: 1n, consumedQuantityBase: 10n, observedDays: 7,
  })).toMatchObject({
    hasShortageBeforeArrival: true, neededQuantityBase: 8n, reorderPointQuantityBase: 6n, targetQuantityBase: 9n,
  });

  const large = 9_223_372_036_854_775_807n;
  expect(calculateReplenishmentDemand({
    ...forecast, availableQuantityBase: large, consumedQuantityBase: large, observedDays: 1,
  })).toMatchObject({
    neededQuantityBase: large * 5n, reorderPointQuantityBase: large * 4n, targetQuantityBase: large * 6n,
  });
});

it('rejects an unusable observation count and leaves zero consumption at zero demand', () => {
  expect(() => calculateReplenishmentDemand({ ...forecast, observedDays: 0 })).toThrow(RangeError);
  expect(calculateReplenishmentDemand({ ...forecast, availableQuantityBase: 0n, consumedQuantityBase: 0n })).toMatchObject({
    hasShortageBeforeArrival: false, neededQuantityBase: 0n, reorderPointQuantityBase: 0n, targetQuantityBase: 0n,
  });
});

it('finds the first allowed quantity above the minimum and need', () => {
  expect(roundReplenishmentQuantity(480_000n, 480_000n, 480_000n)).toBe(480_000n);
  expect(roundReplenishmentQuantity(1n, 35n, 10n)).toBe(40n);
  expect(roundReplenishmentQuantity(41n, 35n, 10n)).toBe(50n);
  expect(roundReplenishmentQuantity(1n, 35n, 0n)).toBe(35n);
  expect(roundReplenishmentQuantity(0n, 35n, 10n)).toBe(0n);
});
