import type { IDemoControl } from '@/shared/api';

type DemoTimeControlValue = NonNullable<IDemoControl['time']>;
interface DemoTimeIntentValue {
  key: string;
  stepMs: number;
  target: DemoTimeTargetValue;
}

type DemoTimeTargetValue = Parameters<DemoTimeControlValue['advance']>[0];

export const createAdvanceDemoTime = (
  control: DemoTimeControlValue,
  readWorldTime: () => Promise<number>,
): ((stepMs: number, key: string) => Promise<void>) => {
  let intent: DemoTimeIntentValue | undefined;

  return async (stepMs, key): Promise<void> => {
    if (intent?.key !== key || intent.stepMs !== stepMs) {
      const epoch = control.getEpoch();
      if (epoch === undefined) {
        throw new Error('demo_time_unavailable');
      }

      intent = { key, stepMs, target: { epoch, worldTimeMs: await readWorldTime() + stepMs } };
    }

    const currentEpoch = control.getEpoch();
    if (currentEpoch !== undefined && currentEpoch !== intent.target.epoch) {
      intent = undefined;
      throw new Error('demo_time_world_changed');
    }

    await control.advance(intent.target);
    intent = undefined;
  };
};
