import {
  expect,
  it,
  vi,
} from 'vitest';

import { createAdvanceDemoTime } from './createAdvanceDemoTime';

const STEP_MS = 5 * 60_000;
const START_MS = 1_791_785_600_000;

it('reads fresh world time after capturing the current epoch', async () => {
  const getEpoch = vi.fn<() => string | undefined>().mockReturnValue('before-reset');
  const readWorldTime = vi.fn(() => {
    getEpoch.mockReturnValue('after-reset');

    return Promise.resolve(START_MS);
  });
  const advance = vi.fn<Parameters<typeof createAdvanceDemoTime>[0]['advance']>().mockResolvedValue();
  const advanceDemoTime = createAdvanceDemoTime({ advance, getEpoch }, readWorldTime);

  await expect(advanceDemoTime(STEP_MS, 'one')).rejects.toThrow('demo_time_world_changed');

  expect(advance).not.toHaveBeenCalled();
});

it('discards a retry when the demo has reset and prepares a fresh target for the next action', async () => {
  const getEpoch = vi.fn<() => string | undefined>().mockReturnValue('before-reset');
  const readWorldTime = vi.fn(() => Promise.resolve(START_MS));
  const advance = vi.fn<Parameters<typeof createAdvanceDemoTime>[0]['advance']>()
    .mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockResolvedValue();
  const advanceDemoTime = createAdvanceDemoTime({ advance, getEpoch }, readWorldTime);

  await expect(advanceDemoTime(STEP_MS, 'one')).rejects.toThrow('Connection interrupted');
  getEpoch.mockReturnValue('after-reset');
  await expect(advanceDemoTime(STEP_MS, 'one')).rejects.toThrow('demo_time_world_changed');
  await advanceDemoTime(STEP_MS, 'two');

  expect(readWorldTime).toHaveBeenCalledTimes(2);
  expect(advance.mock.calls).toEqual([
    [{ epoch: 'before-reset', worldTimeMs: START_MS + STEP_MS }],
    [{ epoch: 'after-reset', worldTimeMs: START_MS + STEP_MS }],
  ]);
});

it('retries the same absolute target after an uncertain failure and reads again for a new action', async () => {
  const readWorldTime = vi.fn<() => Promise<number>>().mockResolvedValueOnce(START_MS).mockResolvedValue(START_MS + STEP_MS);
  const advance = vi.fn<Parameters<typeof createAdvanceDemoTime>[0]['advance']>()
    .mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockResolvedValue();
  const advanceDemoTime = createAdvanceDemoTime({ advance, getEpoch: () => 'epoch' }, readWorldTime);

  await expect(advanceDemoTime(STEP_MS, 'one')).rejects.toThrow('Connection interrupted');
  await advanceDemoTime(STEP_MS, 'one');
  await advanceDemoTime(STEP_MS, 'two');

  expect(readWorldTime).toHaveBeenCalledTimes(2);
  expect(advance.mock.calls).toEqual([
    [{ epoch: 'epoch', worldTimeMs: START_MS + STEP_MS }],
    [{ epoch: 'epoch', worldTimeMs: START_MS + STEP_MS }],
    [{ epoch: 'epoch', worldTimeMs: START_MS + 2 * STEP_MS }],
  ]);
});

it('does not prepare a target for a leader that does not support advancing time', async () => {
  const readWorldTime = vi.fn(() => Promise.resolve(START_MS));
  const advance = vi.fn(() => Promise.resolve());
  const advanceDemoTime = createAdvanceDemoTime({ advance, getEpoch: () => undefined }, readWorldTime);

  await expect(advanceDemoTime(STEP_MS, 'one')).rejects.toThrow('demo_time_unavailable');

  expect(readWorldTime).not.toHaveBeenCalled();
  expect(advance).not.toHaveBeenCalled();
});
