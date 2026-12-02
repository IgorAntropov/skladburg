import type { ReturnToDefaultPersonaOnDemoResetOptionsValue } from './returnToDefaultPersonaOnDemoReset';

import { selectInitialPersona } from '../runtime/selectInitialPersona';
import { replaceActingContext } from './replaceActingContext';

type ResetPersonaOptionsValue = ReturnToDefaultPersonaOnDemoResetOptionsValue & {
  demoControl: NonNullable<ReturnToDefaultPersonaOnDemoResetOptionsValue['demoControl']>;
};

export const restoreDefaultDemoPersona = async (
  { actingContext, defaultOrganizationId, demoControl, errorJournal, queryClient }: ResetPersonaOptionsValue,
  epoch: string,
  isOutdated: () => boolean,
): Promise<void> => {
  const personas = await demoControl.listPersonas();

  if (isOutdated()) {
    return;
  }

  const defaultPersona = selectInitialPersona(personas, {
    defaultOrganizationId,
    preferredContext: undefined,
    preferredPersonaId: undefined,
  });

  if (defaultPersona === undefined) {
    console.warn('> returnToDefaultPersonaOnDemoReset -> selectInitialPersona:', { defaultOrganizationId, epoch });

    return;
  }

  const current = actingContext.get();
  const isDefaultPersona = defaultPersona.organizationId === current.organizationId
    && defaultPersona.userId === current.userId;

  if (isDefaultPersona) {
    return;
  }

  const context = { organizationId: defaultPersona.organizationId, userId: defaultPersona.userId };

  console.log('> returnToDefaultPersonaOnDemoReset -> replaceActingContext:', { epoch, from: current, to: context });

  await replaceActingContext({
    actingContext,
    context,
    errorJournal,
    queryClient,
  });
};
