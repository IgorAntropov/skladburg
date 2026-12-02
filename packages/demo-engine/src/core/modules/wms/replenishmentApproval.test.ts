import type { Client } from '@connectrpc/connect';
import type { Money } from '@skladburg/contracts/common/v1/money';

import { create } from '@bufbuild/protobuf';
import { createClient } from '@connectrpc/connect';
import {
  MembershipSchema,
  RoleSchema,
  UserSchema,
} from '@skladburg/contracts/access/v1/access';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealService,
  DealSource,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import {
  DealNotice,
  NotificationService,
} from '@skladburg/contracts/notification/v1/notification';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { organizationChannel } from '@skladburg/contracts/runtime';
import {
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicyService,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  type ApproveReplenishmentProposalRequest,
  ReplenishmentApprovalMode,
  ReplenishmentProposalService,
  ReplenishmentProposalState,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import { deepStrictEqual } from 'node:assert/strict';
import {
  expect,
  it,
} from 'vitest';

import type {
  CreateEngineOptionsValue,
  IDemoEngine,
} from '../../engine/engineTypes';
import type { SpyStorageValue } from '../../engine/testing/engineHarness';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createEngine,
  createEngineWithTasks,
} from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
} from '../../engine/testing/engineHarness';
import {
  SeedOrganizationId,
  SeedUserId,
  SeedWarehouseId,
} from '../../seed/seedIds';
import { createSeedSnapshotWithTopology } from '../../seed/seedSnapshotWithTopology';
import { seedWarehouseStockForecast } from '../../seed/seedWarehouseStockForecast';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { rub } from '../deals/dealRules';
import {
  callAs,
  captureError,
  readErrorDetail,
} from '../testing/moduleHarness';

const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const PAIR = { productId, warehouseId };
const DIRECTOR = callAs(SeedUserId.ADMIN_1, tenantId);
const SUPPLIER_ORG = SeedOrganizationId.SUPPLIER_1;
const SUPPLIER = callAs(SeedUserId.ADMIN_2, SUPPLIER_ORG);
const BUYER = callAs(SeedUserId.BUYER_1, tenantId);
const FULL_PRICE = rub(5_796_000n);

interface ApprovalWorldValue {
  engine: IDemoEngine;
  options: CreateEngineOptionsValue;
  storage: SpyStorageValue;
}

const openApprovalWorld = async (openEngine: typeof createEngine = createEngine): Promise<ApprovalWorldValue> => {
  const storage = createSpyStorage();
  const options = { epoch: 'approval', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(), storage };
  const engine = await openEngine(options);
  return { engine, options, storage };
};

const proposals = (engine: IDemoEngine, tabId?: string): Client<typeof ReplenishmentProposalService> =>
  createClient(ReplenishmentProposalService, createEngineTransport(engine, true, tabId));

const requestFor = (
  calculationToken: string,
  expectedTotal: Money = FULL_PRICE,
): Omit<ApproveReplenishmentProposalRequest, '$typeName'> => ({
  ...PAIR, calculationToken, expectedTotal, idempotencyKey: nextUuid(),
});

const readToken = async (engine: IDemoEngine): Promise<string> => {
  const { proposal } = await proposals(engine).getReplenishmentProposal(PAIR, DIRECTOR);
  if (proposal?.state !== ReplenishmentProposalState.READY) {
    throw new Error('Expected a ready proposal');
  }
  return proposal.calculationToken;
};

it('starts with a manual quote, preserves edited policy on restart and restores the default on reset', async () => {
  const { engine, options } = await openApprovalWorld();
  const client = (current: IDemoEngine): Client<typeof ReplenishmentPolicyService> =>
    createClient(ReplenishmentPolicyService, createEngineTransport(current, true));
  const initialPolicy = {
    autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF,
    settings: { orderBudget: FULL_PRICE, safetyStockDays: 1, targetStockDays: 6 },
    version: 1n,
  };
  expect((await client(engine).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(initialPolicy);
  await expect(readToken(engine)).resolves.not.toBe('');
  await client(engine).saveReplenishmentPolicy({ ...PAIR, expectedVersion: 1n, idempotencyKey: nextUuid(),
    settings: { orderBudget: rub(5_795_999n), safetyStockDays: 1, targetStockDays: 6 } }, DIRECTOR);
  const reopened = await createEngine(options);
  const { proposal } = await proposals(reopened).getReplenishmentProposal(PAIR, DIRECTOR);
  expect(proposal?.state).toBe(ReplenishmentProposalState.BUDGET_EXCEEDED);
  await reopened.reset('approval-reset');
  expect((await client(reopened).getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toMatchObject(initialPolicy);
  await expect(readToken(reopened)).resolves.not.toBe('');
});

it('submits once across tabs and reopens the same normal deal using the accepted token', async () => {
  const { engine, options, storage } = await openApprovalWorld();
  const token = await readToken(engine);
  const announced: string[] = [];
  engine.subscribe(organizationChannel(SUPPLIER_ORG), new Headers(SUPPLIER.headers), (events) => {
    announced.push(...events.flatMap(event => event.payload.case === 'dealChanged' ? [event.payload.value.dealId] : []));
  });
  const first = requestFor(token);
  const second = requestFor(token);
  const before = await storage.load();
  const [accepted, duplicate] = await Promise.all([
    proposals(engine, 'first').approveReplenishmentProposal(first, DIRECTOR),
    proposals(engine, 'second').approveReplenishmentProposal(second, BUYER),
  ]);
  expect(accepted.dealId).toMatch(/^[a-f0-9-]{36}$/u);
  expect(duplicate.dealId).toBe(accepted.dealId);
  expect((await storage.load())?.collections.deals.size).toBe((before?.collections.deals.size ?? 0) + 1);
  expect(announced).toEqual([accepted.dealId]);

  const reopened = await createEngine(options);
  expect((await proposals(reopened).approveReplenishmentProposal(requestFor(token), DIRECTOR)).dealId).toBe(accepted.dealId);
  const pending = (await proposals(reopened).getReplenishmentProposal(PAIR, BUYER)).proposal;
  expect(pending).toMatchObject({ activeDealId: accepted.dealId, calculationToken: '', state: ReplenishmentProposalState.ORDER_PENDING });
  const supplierTransport = createEngineTransport(reopened, true);
  const deals = createClient(DealService, supplierTransport);
  const { deal } = await deals.getDeal({ dealId: accepted.dealId }, SUPPLIER);
  expect(deal).toMatchObject({
    deliveryTotal: rub(1_524_000n), desiredDate: { day: 15, month: 10, year: 2026 }, goodsTotal: rub(4_272_000n),
    shipFromWarehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_2, source: DealSource.AUTO_ORDER, status: DealStatus.SUBMITTED,
    transitions: [{ actorSide: ProfileKind.CUSTOMER, from: DealStatus.DRAFT, to: DealStatus.SUBMITTED }], version: 2,
  });
  expect(deal?.deadlines?.confirmationDueAt).toBeDefined();
  const notifications = createClient(NotificationService, supplierTransport);
  const { notifications: inbox } = await notifications.listNotifications({}, SUPPLIER);
  expect(inbox.filter(message => message.params.case === 'dealUpdate' && message.params.value.dealId === accepted.dealId
    && message.params.value.notice === DealNotice.RECEIVED)).toHaveLength(1);

  const confirm = { dealId: accepted.dealId, expectedVersion: 2, goodsTotal: deal?.goodsTotal, idempotencyKey: nextUuid() };
  const wrongOrigin = { ...confirm, shipFromWarehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1 };
  const wrong = await captureError(deals.confirmDeal(wrongOrigin, SUPPLIER));
  expect(readErrorDetail(wrong).code).toBe(ErrorCode.VALIDATION_FAILED);
  const confirmed = await deals.confirmDeal({ ...confirm, shipFromWarehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_2 }, SUPPLIER);
  expect(confirmed.deal?.status).toBe(DealStatus.AGREED);
});

it('rejects changed terms or totals and starts a new calculation only after the earlier deal is terminal', async () => {
  const { engine, storage } = await openApprovalWorld();
  const client = proposals(engine);
  const obsolete = await readToken(engine);
  const policies = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
  await policies.saveReplenishmentPolicy({ ...PAIR, expectedVersion: 1n, idempotencyKey: nextUuid(),
    settings: { orderBudget: rub(5_796_001n), safetyStockDays: 1, targetStockDays: 6 } }, DIRECTOR);
  const current = await readToken(engine);
  const before = await storage.load();
  for (const request of [requestFor(obsolete), requestFor(current, rub(5_795_999n))]) {
    const failure = await captureError(client.approveReplenishmentProposal(request, DIRECTOR));
    expect(readErrorDetail(failure)).toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      params: { case: 'validationFailed', value: { violations: [
        { fieldPath: 'calculation_token', ruleId: 'replenishment.terms_changed' },
      ] } },
    });
  }
  expect(await storage.load()).toEqual(before);

  const { dealId } = await client.approveReplenishmentProposal(requestFor(current), DIRECTOR);
  const denied = await captureError(client.approveReplenishmentProposal(requestFor(obsolete), DIRECTOR));
  expect(readErrorDetail(denied).code).toBe(ErrorCode.VALIDATION_FAILED);
  const deals = createClient(DealService, createEngineTransport(engine, true));
  await deals.cancelDeal({ dealId, expectedVersion: 2, idempotencyKey: nextUuid(), reason: 'Потребность уточняется' }, DIRECTOR);
  const after = await readToken(engine);
  expect(after).not.toBe(current);
  expect((await client.approveReplenishmentProposal(requestFor(current), DIRECTOR)).dealId).toBe(dealId);
  expect((await client.approveReplenishmentProposal(requestFor(after), DIRECTOR)).dealId).not.toBe(dealId);
});

it('enforces both amount limits again before replay and hides the pending deal ID without deal view', async () => {
  let runtime: IModuleRuntime | undefined;
  const { engine, storage } = await openApprovalWorld(options => createEngineWithTasks(options, (current) => {
    runtime = current;
    return [];
  }, async seed => seedWarehouseStockForecast(await createSeedSnapshotWithTopology(seed))));
  if (runtime === undefined) {
    throw new Error('Missing module runtime');
  }
  const { command } = runtime;
  const client = proposals(engine);
  const request = requestFor(await readToken(engine));
  const [userId, membershipId, baseRoleId, autoRoleId, dealRoleId] = [nextUuid(), nextUuid(), nextUuid(), nextUuid(), nextUuid()] as const;
  const caller = callAs(userId, tenantId);
  const editGrants = (autoLimit: bigint, goodsLimit: bigint, permissions: string[]): Promise<void> => command((state) => {
    state.put('users', create(UserSchema, { displayName: 'Тестовый закупщик', id: userId }));
    state.put('roles', create(RoleSchema, { id: baseRoleId, permissions, tenantId }));
    state.put('roles', create(RoleSchema, { id: autoRoleId, permissions: ['auto_order_approve'], tenantId }));
    state.put('roles', create(RoleSchema, { id: dealRoleId, permissions: ['deal_approve'], tenantId }));
    state.put('memberships', create(MembershipSchema, {
      id: membershipId,
      organizationId: tenantId,
      roleAssignments: [{ roleId: baseRoleId }, { amountLimit: rub(autoLimit), roleId: autoRoleId },
        { amountLimit: rub(goodsLimit), roleId: dealRoleId }],
      userId,
    }));
  });
  const base = ['auto_order_view', 'deal_create', 'deal_view', 'inventory_view', 'marketplace_view', 'warehouse_view'];
  const total = FULL_PRICE.amountMinor;
  const goods = 4_272_000n;
  for (const [autoLimit, goodsLimit, permission, requested] of [
    [total - 1n, goods, 'auto_order_approve', total],
    [total, goods - 1n, 'deal_approve', goods],
  ] as const) {
    await editGrants(autoLimit, goodsLimit, base);
    const before = await storage.load();
    const error = await captureError(client.approveReplenishmentProposal(request, caller));
    expect(readErrorDetail(error)).toMatchObject({
      code: ErrorCode.LIMIT_EXCEEDED,
      params: { case: 'limitExceeded', value: { permission, requested: rub(requested) } },
    });
    deepStrictEqual(await storage.load(), before);
  }
  await editGrants(total, goods, base);
  const approved = await client.approveReplenishmentProposal(request, caller);
  await editGrants(total, goods - 1n, base);
  const blockedReplay = await captureError(client.approveReplenishmentProposal(request, caller));
  expect(readErrorDetail(blockedReplay)).toMatchObject({
    code: ErrorCode.LIMIT_EXCEEDED, params: { case: 'limitExceeded', value: { permission: 'deal_approve' } },
  });
  await editGrants(total, goods, base.filter(permission => permission !== 'deal_view'));
  const read = (await client.getReplenishmentProposal(PAIR, caller)).proposal;
  expect(read?.state).toBe(ReplenishmentProposalState.ORDER_PENDING);
  expect(read?.activeDealId).toBeUndefined();
  expect(read?.approvalMode).toBe(ReplenishmentApprovalMode.UNSPECIFIED);
  const denied = await captureError(client.approveReplenishmentProposal(request, caller));
  expect(readErrorDetail(denied)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { case: 'permissionDenied', value: { permission: 'deal_view' } } });
  expect((await client.getReplenishmentProposal(PAIR, DIRECTOR)).proposal?.activeDealId).toBe(approved.dealId);
});

it('keeps the deal, receipt, effects and retry atomic when writing them fails', async () => {
  const { engine, storage } = await openApprovalWorld();
  const request = requestFor(await readToken(engine));
  const announced: string[] = [];
  engine.subscribe(organizationChannel(SUPPLIER_ORG), new Headers(SUPPLIER.headers), (events) => {
    announced.push(...events.flatMap(event => event.payload.case === 'dealChanged' ? [event.payload.value.dealId] : []));
  });
  const before = await storage.load();
  storage.failNextCommit();
  const denied = await captureError(proposals(engine).approveReplenishmentProposal(request, DIRECTOR));
  expect(readErrorDetail(denied).code).toBe(ErrorCode.UNAVAILABLE);
  expect(await storage.load()).toEqual(before);
  expect(announced).toEqual([]);
  expect(await readToken(engine)).toBe(request.calculationToken);
  const { dealId } = await proposals(engine).approveReplenishmentProposal(request, DIRECTOR);
  expect(announced).toEqual([dealId]);
  expect((await storage.load())?.collections.replenishmentApprovalReceipts.size).toBe(1);
});
