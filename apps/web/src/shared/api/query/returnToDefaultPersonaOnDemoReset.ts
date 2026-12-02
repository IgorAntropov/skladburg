import type { QueryClient } from '@tanstack/react-query';

import type { IActingContextStore } from '../context/actingContextTypes';
import type { IErrorJournal } from '../errors/errorJournal';
import type { IDemoControl } from '../transport/demo';

export interface ReturnToDefaultPersonaOnDemoResetOptionsValue {
  actingContext: IActingContextStore;
  defaultOrganizationId: string;
  demoControl: IDemoControl | undefined;
  errorJournal: IErrorJournal;
  queryClient: QueryClient;
}

const stopNothing = (): void => undefined;

export const returnToDefaultPersonaOnDemoReset = (
  options: ReturnToDefaultPersonaOnDemoResetOptionsValue,
): () => void => {
  const { demoControl } = options;

  if (demoControl === undefined) {
    return stopNothing;
  }

  let isStopped = false;
  let latestResetNumber = 0;
  let running: Promise<void> = Promise.resolve();

  const returnToDefaultPersona = async (resetNumber: number, epoch: string): Promise<void> => {
    const isOutdated = (): boolean => isStopped || resetNumber !== latestResetNumber;

    if (isOutdated()) {
      return;
    }

    try {
      const { restoreDefaultDemoPersona } = await import('./restoreDefaultDemoPersona');
      if (!isOutdated()) {
        await restoreDefaultDemoPersona({ ...options, demoControl }, epoch, isOutdated);
      }
    }
    catch (error) {
      console.error('> returnToDefaultPersonaOnDemoReset -> returnToDefaultPersona:', { epoch, error });
    }
  };

  const unsubscribeFromReset = demoControl.onReset((epoch) => {
    latestResetNumber += 1;

    const resetNumber = latestResetNumber;

    running = running.then(() => returnToDefaultPersona(resetNumber, epoch));
  });

  return () => {
    if (isStopped) {
      return;
    }

    isStopped = true;
    unsubscribeFromReset();
  };
};
