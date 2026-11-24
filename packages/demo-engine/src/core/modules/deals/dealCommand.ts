import type {
  DescMessage,
  DescMethodUnary,
  MessageShape,
} from '@bufbuild/protobuf';
import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { DealNotice } from '@skladburg/contracts/notification/v1/notification';

import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import {
  DealSource,
  DealStatus,
  DealTransitionSchema,
} from '@skladburg/contracts/deal/v1/deal';
import { DealChange } from '@skladburg/contracts/deal/v1/deal_events';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type { PermissionCallerValue } from '../../access/index';
import type { IStateTransaction } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';
import type { DealCommand } from './dealMachine';

import { publishExpiryPromotionsChanged } from '../wms/expiryPromotionEvents';
import {
  dealActorRoleName,
  readVisibleDeal,
  requireDealPartyProfiles,
} from './dealAccess';
import { publishDealEffects } from './dealEffects';
import { dealMachine } from './dealMachine';
import { projectDeal } from './dealProjection';

export interface DealCommandInputValue<TInput extends DescMessage, TOutput extends DescMessage> {
  authorize?: ((caller: PermissionCallerValue) => void) | undefined;
  command: DealCommand;
  handle: (transaction: IStateTransaction, caller: PermissionCallerValue, deal: Deal) => Deal;
  headers: Headers;
  method: DescMethodUnary<TInput, TOutput>;
  notice: DealNotice | undefined;
  reason?: string;
  request: MessageShape<TInput> & VersionedDealRequestValue;
  response: (deal: Deal, transaction: IStateTransaction) => MessageShape<TOutput>;
}

interface UserDealTransitionValue {
  change: DealChange;
  notice: DealNotice | undefined;
  reason: string;
  status: DealStatus;
}

interface VersionedDealRequestValue {
  dealId: string;
  expectedVersion: number;
  idempotencyKey: string;
}

export const writeUserDealTransition = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  caller: PermissionCallerValue,
  prev: Deal,
  next: Deal,
  transition: UserDealTransitionValue,
): void => {
  if (prev.version >= 2_147_483_647) {
    throw runtime.errors.unavailable();
  }
  const at = timestampFromMs(runtime.getWorldTimeMs());
  next.status = transition.status;
  next.version = prev.version + 1;
  next.updatedAt = at;
  next.transitions.push(create(DealTransitionSchema, {
    actorRoleName: dealActorRoleName(transaction, caller),
    actorSide: prev.customerOrganizationId === caller.organizationId ? ProfileKind.CUSTOMER : ProfileKind.SUPPLIER,
    at,
    from: prev.status,
    reason: transition.reason,
    to: transition.status,
  }));
  transaction.put('deals', next);
  publishDealEffects(runtime, transaction, next, transition.notice, transition.change, caller.organizationId);
  if (next.source === DealSource.PROMOTION && (next.status === DealStatus.CANCELLED || next.status === DealStatus.REJECTED)) {
    const [promotion] = transaction.listBy('expiryPromotions', 'dealId', next.id);
    if (promotion !== undefined) {
      publishExpiryPromotionsChanged(transaction, runtime.outbox, promotion);
    }
  }
};

export const runDealCommand = <TInput extends DescMessage, TOutput extends DescMessage>(
  runtime: IModuleRuntime,
  input: DealCommandInputValue<TInput, TOutput>,
): Promise<MessageShape<TOutput>> => runtime.command((transaction) => {
  const caller = runtime.guard.guardPermissionCall(transaction, input.method, input.request, input.headers);
  input.authorize?.(caller);
  return runtime.idempotency.run(transaction, {
    handler: () => {
      const deal = readVisibleDeal(transaction, runtime.errors, input.request.dealId, caller);
      const transition = dealMachine.requireTransition(runtime.errors, input.command, deal, input.request.expectedVersion);
      if (deal.source === DealSource.PROMOTION && (input.command === 'counterDeal' || input.command === 'publishTransportRequest')) {
        throw runtime.errors.invalidTransition(EntityKind.DEAL, DealStatus[deal.status], DealStatus[transition.status]);
      }
      const actorSide = deal.customerOrganizationId === caller.organizationId ? 'customer' : 'supplier';
      if (transition.side !== 'either' && transition.side !== actorSide) {
        throw runtime.errors.permissionDenied(transition.permission);
      }
      if (input.command !== 'cancelDeal' && input.command !== 'rejectDeal' && input.command !== 'rejectCounterOffer') {
        requireDealPartyProfiles(transaction, runtime.errors, deal.supplierOrganizationId, deal.customerOrganizationId);
      }
      const next = input.handle(transaction, caller, deal);
      writeUserDealTransition(runtime, transaction, caller, deal, next, {
        change: input.command === 'updateDealDraft' ? DealChange.LINES : DealChange.STATUS,
        notice: input.notice,
        reason: input.reason ?? '',
        status: transition.status,
      });
      return input.response(projectDeal(next, caller.organizationId), transaction);
    },
    idempotencyKey: input.request.idempotencyKey,
    method: input.method,
    request: input.request,
    scope: caller.organizationId,
  });
});
