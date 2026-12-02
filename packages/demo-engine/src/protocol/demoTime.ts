export interface DemoTimeTargetValue {
  epoch: string;
  worldTimeMs: number;
}

export const MAX_DEMO_TIME_ADVANCE_MS = 24 * 60 * 60_000;

export const isDemoWorldTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
