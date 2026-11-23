import type { ReplenishmentArrivalValue } from './replenishmentInbound';

interface ReplenishmentDemandInputValue {
  arrivals: readonly ReplenishmentArrivalValue[];
  availableQuantityBase: bigint;
  consumedQuantityBase: bigint;
  leadDays: number;
  observedDays: number;
  safetyStockDays: number;
  targetStockDays: number;
}

interface ReplenishmentDemandValue {
  hasShortageBeforeArrival: boolean;
  incomingQuantityBase: bigint;
  neededQuantityBase: bigint;
  positionQuantityBase: bigint;
  reorderPointQuantityBase: bigint;
  targetQuantityBase: bigint;
}

const divideUp = (quantity: bigint, divisor: bigint): bigint => (quantity + divisor - 1n) / divisor;

const isDayCount = (days: number): boolean => Number.isSafeInteger(days) && days >= 0;

export const calculateReplenishmentDemand = (input: ReplenishmentDemandInputValue): ReplenishmentDemandValue => {
  const { arrivals, availableQuantityBase, consumedQuantityBase, leadDays, observedDays, safetyStockDays, targetStockDays } = input;
  if (![observedDays, leadDays, safetyStockDays, targetStockDays].every(isDayCount)
    || observedDays === 0 || availableQuantityBase < 0n || consumedQuantityBase < 0n) {
    throw new RangeError('Invalid replenishment demand inputs');
  }

  const sampleDays = BigInt(observedDays);
  const horizon = BigInt(leadDays);
  const reorderPointQuantityBase = divideUp(consumedQuantityBase * (horizon + BigInt(safetyStockDays)), sampleDays);
  const targetQuantityBase = divideUp(consumedQuantityBase * BigInt(targetStockDays), sampleDays);

  const relevantArrivals = arrivals
    .filter(arrival => isDayCount(arrival.daysUntilArrival) && arrival.daysUntilArrival <= leadDays && arrival.quantityBase > 0n)
    .sort((current, next) => current.daysUntilArrival - next.daysUntilArrival);
  let incomingQuantityBase = 0n;
  let hasShortageBeforeArrival = false;
  for (const arrival of relevantArrivals) {
    const expectedConsumption = consumedQuantityBase * BigInt(arrival.daysUntilArrival);
    hasShortageBeforeArrival ||= (availableQuantityBase + incomingQuantityBase) * sampleDays < expectedConsumption;
    incomingQuantityBase += arrival.quantityBase;
  }

  const positionQuantityBase = availableQuantityBase + incomingQuantityBase;
  hasShortageBeforeArrival ||= positionQuantityBase * sampleDays < consumedQuantityBase * horizon;
  const neededQuantityBase = positionQuantityBase <= reorderPointQuantityBase && positionQuantityBase < targetQuantityBase
    ? targetQuantityBase - positionQuantityBase
    : 0n;

  return {
    hasShortageBeforeArrival,
    incomingQuantityBase,
    neededQuantityBase,
    positionQuantityBase,
    reorderPointQuantityBase,
    targetQuantityBase,
  };
};

export const roundReplenishmentQuantity = (neededQuantityBase: bigint, minOrderQuantity: bigint, orderStep: bigint): bigint => {
  if (neededQuantityBase <= 0n) {
    return 0n;
  }

  const requiredQuantity = neededQuantityBase >= minOrderQuantity ? neededQuantityBase : minOrderQuantity;
  return orderStep > 0n ? divideUp(requiredQuantity, orderStep) * orderStep : requiredQuantity;
};
