import type { IModuleRuntime } from '../modules/index';
import type { SchedulerCommandTaskValue } from './scheduler';

export const createDeferredReplenishmentProposalTask = (runtime: IModuleRuntime): SchedulerCommandTaskValue => {
  let nextPolicyIndex = 0;

  return {
    id: 'replenishment-proposal-notifications',
    intervalMs: 60_000,
    isCoalesced: true,
    runCommands: async (): Promise<void> => {
      const policies = runtime.read.list('replenishmentPolicies');
      if (policies.length === 0) {
        nextPolicyIndex = 0;
        return;
      }

      const { syncNextReplenishmentProposalBatch } = await import('../modules/notifications/replenishmentProposalNotifications');
      nextPolicyIndex = await syncNextReplenishmentProposalBatch(runtime, policies, nextPolicyIndex);
    },
  };
};
