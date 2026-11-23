import type { Client } from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import { createClient } from '@connectrpc/connect';
import {
  RoleAssignmentSchema,
  RoleSchema,
} from '@skladburg/contracts/access/v1/access';
import { DealService } from '@skladburg/contracts/deal/v1/deal';
import {
  NotificationKind,
  NotificationService,
} from '@skladburg/contracts/notification/v1/notification';
import {
  ReplenishmentAutoApprovalReason,
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicyService,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  ReplenishmentApprovalMode,
  ReplenishmentProposalService,
  ReplenishmentProposalState,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  expect,
  it,
} from 'vitest';

import type {
  CreateEngineOptionsValue,
  IDemoEngine,
} from '../../engine/engineTypes';
import type {
  FakeRealTimeValue,
  SpyStorageValue,
} from '../../engine/testing/engineHarness';
import type { IStateTransaction } from '../../state/index';

import { createEngine } from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
} from '../../engine/testing/engineHarness';
import {
  SeedMembershipId,
  SeedOrganizationId,
  SeedRoleId,
  SeedUserId,
} from '../../seed/seedIds';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { createEngineState } from '../../state/index';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { rub } from '../deals/dealRules';
import { callAs } from '../testing/moduleHarness';

const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const PAIR = { productId, warehouseId };
const DIRECTOR = callAs(SeedUserId.ADMIN_1, tenantId);
const SUPPLIER = callAs(SeedUserId.ADMIN_2, SeedOrganizationId.SUPPLIER_1);
const TOTAL = 5_796_000n;

interface ApprovalWorldValue {
  engine: IDemoEngine;
  options: CreateEngineOptionsValue;
  realTime: FakeRealTimeValue;
  storage: SpyStorageValue;
}

const openWorld = async (
  limitMinor: bigint = TOTAL,
  budgetMinor = 6_000_000n,
  storage: SpyStorageValue = createSpyStorage(),
): Promise<ApprovalWorldValue> => {
  const realTime = createFakeRealTime();
  const options = { epoch: 'auto-approval', isDemoWarehouseEnabled: true, realTime, storage };
  const engine = await createEngine(options);
  await createClient(ReplenishmentPolicyService, createEngineTransport(engine, true)).saveReplenishmentPolicy({
    ...PAIR,
    expectedVersion: 0n,
    idempotencyKey: nextUuid(),
    settings: { autoApprovalLimit: rub(limitMinor), orderBudget: rub(budgetMinor), safetyStockDays: 1, targetStockDays: 6 },
  }, DIRECTOR);
  return { engine, options, realTime, storage };
};

const tickMinute = async ({ engine, realTime }: ApprovalWorldValue): Promise<void> => {
  for (let step = 0; step < 4; step += 1) {
    realTime.advance(15_000);
    await engine.tick();
  }
};

const proposalClient = (engine: IDemoEngine): Client<typeof ReplenishmentProposalService> =>
  createClient(ReplenishmentProposalService, createEngineTransport(engine, true));

const policyClient = (engine: IDemoEngine): Client<typeof ReplenishmentPolicyService> =>
  createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));

const countManualNotices = async (engine: IDemoEngine): Promise<number> => {
  const notifications = createClient(NotificationService, createEngineTransport(engine, true));
  const { notifications: inbox } = await notifications.listNotifications({}, DIRECTOR);
  return inbox.filter(message => message.kind === NotificationKind.REPLENISHMENT_PROPOSAL_READY).length;
};

const enable = async (engine: IDemoEngine, expectedVersion = 1n): Promise<void> => {
  const request = { ...PAIR, expectedVersion, idempotencyKey: nextUuid(), isEnabled: true };
  await policyClient(engine).setReplenishmentAutoApproval(request, DIRECTOR);
};

const updateWorld = async (world: ApprovalWorldValue, change: (transaction: IStateTransaction) => void): Promise<ApprovalWorldValue> => {
  const stored = await world.storage.load();
  if (stored === undefined) {
    throw new Error('Expected saved demo state');
  }
  const state = createEngineState(stored);
  state.transact(stored.meta.worldTimeMs, change, () => stored.meta).apply();
  await world.storage.replaceAll(state.toSnapshot(stored.meta));
  return { ...world, engine: await createEngine(world.options) };
};

const manuallyApprove = async (engine: IDemoEngine): Promise<string> => {
  const client = proposalClient(engine);
  const { proposal } = await client.getReplenishmentProposal(PAIR, DIRECTOR);
  const manual = await client.approveReplenishmentProposal({ ...PAIR, calculationToken: proposal?.calculationToken ?? '',
    expectedTotal: rub(TOTAL), idempotencyKey: nextUuid() }, DIRECTOR);
  return manual.dealId;
};

it('keeps an old positive limit manual and automatically sends one order exactly at the enabled limit', async () => {
  const world = await openWorld();
  const { engine, options, storage } = world;
  expect((await policyClient(engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy?.autoApprovalStatus)
    .toBe(ReplenishmentAutoApprovalStatus.OFF);
  await tickMinute(world);
  expect((await proposalClient(engine).getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.state).toBe(ReplenishmentProposalState.READY);
  const noticesBefore = await countManualNotices(engine);
  expect(noticesBefore).toBe(1);
  const before = (await storage.load())?.collections.deals.size ?? 0;
  await enable(engine);
  await tickMinute(world);
  const pending = (await proposalClient(engine).getReplenishmentProposal(PAIR, DIRECTOR)).proposal;
  expect(pending).toMatchObject({ approvalMode: ReplenishmentApprovalMode.AUTOMATIC, state: ReplenishmentProposalState.ORDER_PENDING });
  const dealId = pending?.activeDealId ?? '';
  expect(dealId).not.toBe('');
  expect(await countManualNotices(engine)).toBe(noticesBefore);
  expect((await storage.load())?.collections.deals.size).toBe(before + 1);
  const restarted = await createEngine(options);
  await tickMinute({ ...world, engine: restarted });
  expect((await proposalClient(restarted).getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.activeDealId).toBe(dealId);
  const notifications = createClient(NotificationService, createEngineTransport(restarted, true));
  const { notifications: inbox } = await notifications.listNotifications({}, SUPPLIER);
  expect(inbox.filter(message => message.kind === NotificationKind.DEAL_UPDATE
    && message.params.case === 'dealUpdate' && message.params.value.dealId === dealId)).toHaveLength(1);
});

it('leaves the same quote manually approvable when the policy ceiling is one kopeck below it', async () => {
  const world = await openWorld(TOTAL - 1n);
  await enable(world.engine);
  await tickMinute(world);
  const client = proposalClient(world.engine);
  const ready = (await client.getReplenishmentProposal(PAIR, DIRECTOR)).proposal;
  expect(ready?.state).toBe(ReplenishmentProposalState.READY);
  expect(await countManualNotices(world.engine)).toBe(1);
  const manual = await client.approveReplenishmentProposal({
    ...PAIR, calculationToken: ready?.calculationToken ?? '', expectedTotal: rub(TOTAL), idempotencyKey: nextUuid(),
  }, DIRECTOR);
  const deals = createClient(DealService, createEngineTransport(world.engine, true));
  expect((await deals.getDeal({ dealId: manual.dealId }, DIRECTOR)).deal?.id).toBe(manual.dealId);
  expect((await client.getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.approvalMode).toBe(ReplenishmentApprovalMode.MANUAL);
});

it('marks missing authority immediately, latches it at the tick and requires renewed consent after rights return', async () => {
  let world = await openWorld();
  await enable(world.engine);
  const authorizeDirector = (canApprove: boolean): Promise<ApprovalWorldValue> => updateWorld(world, (state) => {
    const role = state.get('roles', SeedRoleId.DIRECTOR_CUSTOMER_1);
    if (role === undefined) {
      throw new Error('Expected the delegated director role');
    }
    const permissions = role.permissions.filter(permission => permission !== 'auto_order_approve');
    state.put('roles', { ...role, permissions: canApprove ? [...permissions, 'auto_order_approve'] : permissions });
  });
  world = await authorizeDirector(false);
  const revoked = { autoApprovalReason: ReplenishmentAutoApprovalReason.ACCESS_REVOKED,
    autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION, version: 2n };
  const beforeRead = await world.storage.load();
  expect((await policyClient(world.engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(revoked);
  expect(await world.storage.load()).toEqual(beforeRead);
  await tickMinute(world);
  world = await authorizeDirector(true);
  await tickMinute(world);
  expect((await policyClient(world.engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(revoked);
  expect((await world.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(0);
  await enable(world.engine, 2n);
  await tickMinute(world);
  expect((await world.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(1);
});

it.each(['cancel', 'reject'] as const)('keeps a stopped automatic order latched after a later manual order (%s)', async (action) => {
  const world = await openWorld();
  await enable(world.engine);
  await tickMinute(world);
  const { proposal } = await proposalClient(world.engine).getReplenishmentProposal(PAIR, DIRECTOR);
  const deals = createClient(DealService, createEngineTransport(world.engine, true));
  const request = { dealId: proposal?.activeDealId ?? '', expectedVersion: 2, idempotencyKey: nextUuid(), reason: 'Срок изменился' };
  if (action === 'cancel') {
    await deals.cancelDeal(request, DIRECTOR);
  }
  else {
    await deals.rejectDeal(request, SUPPLIER);
  }
  const stopped = { autoApprovalReason: ReplenishmentAutoApprovalReason.ORDER_STOPPED,
    autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION };
  expect((await policyClient(world.engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(stopped);
  const laterDealId = await manuallyApprove(world.engine);
  await tickMinute(world);
  expect((await policyClient(world.engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(stopped);
  expect((await proposalClient(world.engine).getReplenishmentProposal(PAIR, DIRECTOR)).proposal)
    .toMatchObject({ activeDealId: laterDealId, approvalMode: ReplenishmentApprovalMode.MANUAL });
  expect((await world.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(2);
});

it.each([
  { autoMinor: TOTAL - 1n, goodsMinor: 4_272_000n, isAllowed: false },
  { autoMinor: TOTAL, goodsMinor: 4_271_999n, isAllowed: false },
  { autoMinor: TOTAL, goodsMinor: 4_272_000n, isAllowed: true },
])('uses the current total and goods limits ($autoMinor, $goodsMinor)', async ({ autoMinor, goodsMinor, isAllowed }) => {
  let world = await openWorld();
  const autoRoleId = nextUuid();
  const goodsRoleId = nextUuid();
  world = await updateWorld(world, (state) => {
    const director = state.get('roles', SeedRoleId.DIRECTOR_CUSTOMER_1);
    const membership = state.get('memberships', SeedMembershipId.ADMIN_1);
    if (director === undefined || membership === undefined) {
      throw new Error('Expected the delegated director');
    }
    const permissions = director.permissions.filter(permission => permission !== 'auto_order_approve' && permission !== 'deal_approve');
    state.put('roles', { ...director, permissions });
    state.put('roles', create(RoleSchema, { id: autoRoleId, permissions: ['auto_order_approve'], tenantId }));
    state.put('roles', create(RoleSchema, { id: goodsRoleId, permissions: ['deal_approve'], tenantId }));
    const roleAssignments = [
      ...membership.roleAssignments,
      create(RoleAssignmentSchema, { amountLimit: rub(autoMinor), roleId: autoRoleId }),
      create(RoleAssignmentSchema, { amountLimit: rub(goodsMinor), roleId: goodsRoleId }),
    ];
    state.put('memberships', { ...membership, roleAssignments });
  });
  await enable(world.engine);
  await tickMinute(world);
  expect((await world.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(isAllowed ? 1 : 0);
  const { proposal } = await proposalClient(world.engine).getReplenishmentProposal(PAIR, DIRECTOR);
  expect(proposal?.state).toBe(isAllowed ? ReplenishmentProposalState.ORDER_PENDING : ReplenishmentProposalState.READY);
  expect((await policyClient(world.engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy?.autoApprovalStatus)
    .toBe(ReplenishmentAutoApprovalStatus.ENABLED);
});

it('keeps budget-blocked and incomplete delivery quotes out of automatic sending', async () => {
  const budget = await openWorld(TOTAL - 1n, TOTAL - 1n);
  await enable(budget.engine);
  await tickMinute(budget);
  expect((await proposalClient(budget.engine).getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.state)
    .toBe(ReplenishmentProposalState.BUDGET_EXCEEDED);
  expect((await budget.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(0);
  const quote = await updateWorld(await openWorld(), (state) => {
    const terms = state.get('salesTerms', SeedOrganizationId.SUPPLIER_1);
    if (terms === undefined) {
      throw new Error('Expected the seeded delivery terms');
    }
    state.put('salesTerms', { ...terms, ownDelivery: undefined });
  });
  await enable(quote.engine);
  await tickMinute(quote);
  expect((await proposalClient(quote.engine).getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.state)
    .toBe(ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED);
  expect((await quote.storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(0);
});

it('rolls back a failed automatic commit and unifies the manual action racing the retry', async () => {
  const spy = createSpyStorage();
  let isFailureArmed = true;
  const storage: SpyStorageValue = {
    ...spy,
    commit: async (changes) => {
      if (isFailureArmed && changes.puts.replenishmentApprovalReceipts !== undefined) {
        isFailureArmed = false;
        throw new Error('Rejected one automatic submission');
      }
      await spy.commit(changes);
    },
  };
  const world = await openWorld(TOTAL, 6_000_000n, storage);
  const { engine, realTime } = world;
  await enable(engine);
  const before = (await storage.load())?.collections;
  await tickMinute(world);
  expect(isFailureArmed).toBe(false);
  const failed = (await storage.load())?.collections;
  expect(failed?.deals).toEqual(before?.deals);
  expect(failed?.supplyContracts).toEqual(before?.supplyContracts);
  expect(failed?.replenishmentApprovalReceipts).toEqual(before?.replenishmentApprovalReceipts);
  expect(failed?.notifications).toEqual(before?.notifications);
  const client = proposalClient(engine);
  const { proposal } = await client.getReplenishmentProposal(PAIR, DIRECTOR);
  expect(proposal?.state).toBe(ReplenishmentProposalState.READY);
  for (let step = 0; step < 3; step += 1) {
    realTime.advance(15_000);
    await engine.tick();
  }
  realTime.advance(15_000);
  const [, manual] = await Promise.all([engine.tick(), client.approveReplenishmentProposal({ ...PAIR,
    calculationToken: proposal?.calculationToken ?? '', expectedTotal: rub(TOTAL), idempotencyKey: nextUuid() }, DIRECTOR)]);
  expect((await storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(1);
  expect((await client.getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.activeDealId).toBe(manual.dealId);
});
