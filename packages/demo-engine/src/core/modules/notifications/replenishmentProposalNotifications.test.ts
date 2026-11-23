import type { Client } from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import { createClient } from '@connectrpc/connect';
import { RoleSchema } from '@skladburg/contracts/access/v1/access';
import { ProductSchema } from '@skladburg/contracts/catalog/v1/catalog';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealService,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import {
  DigestItemKind,
  NotificationImportance,
  NotificationKind,
  NotificationService,
  ReplenishmentProposalReadyParamsSchema,
} from '@skladburg/contracts/notification/v1/notification';
import { ReplenishmentPolicyService } from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  ReplenishmentProposalService,
  ReplenishmentProposalState,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  expect,
  it,
} from 'vitest';

import { createEngine } from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
} from '../../engine/testing/engineHarness';
import {
  SeedUserId,
  SeedWarehouseId,
} from '../../seed/seedIds';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { rub } from '../deals/dealRules';
import {
  addTestMember,
  callAs,
  captureError,
  createModuleHarness,
  readErrorDetail,
} from '../testing/moduleHarness';
import { withoutNotifications } from './testing/notificationFixtures';

const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const PAIR = { productId, warehouseId };
const DIRECTOR = callAs(SeedUserId.ADMIN_1, tenantId);
const BUYER = callAs(SeedUserId.BUYER_1, tenantId);

it('posts once per buyer per ready episode, across reads, ticks, changed calculation tokens and restart', async () => {
  const realTime = createFakeRealTime();
  const storage = createSpyStorage();
  const options = { epoch: 'replenishment-notices', isDemoWarehouseEnabled: true, realTime, storage };
  let engine = await createEngine(options);

  const notifications = (): Client<typeof NotificationService> =>
    createClient(NotificationService, createEngineTransport(engine, true));
  const listFor = async (caller: typeof DIRECTOR): Promise<string[]> =>
    (await notifications().listNotifications({}, caller)).notifications
      .filter(notification => notification.kind === NotificationKind.REPLENISHMENT_PROPOSAL_READY)
      .map(notification => notification.id);
  const savePolicy = async (expectedVersion: bigint, orderBudgetMinor: bigint): Promise<void> => {
    const policy = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
    await policy.saveReplenishmentPolicy({
      ...PAIR, expectedVersion, idempotencyKey: nextUuid(),
      settings: { orderBudget: rub(orderBudgetMinor), safetyStockDays: 1, targetStockDays: 6 },
    }, DIRECTOR);
  };
  const tick = async (): Promise<void> => {
    for (let step = 0; step < 4; step += 1) {
      realTime.advance(15_000);
      await engine.tick();
    }
  };

  await savePolicy(0n, 5_796_000n);
  const proposal = (): Client<typeof ReplenishmentProposalService> =>
    createClient(ReplenishmentProposalService, createEngineTransport(engine, true));
  await proposal().getReplenishmentProposal(PAIR, BUYER);
  await proposal().getReplenishmentProposal(PAIR, DIRECTOR);
  expect(await listFor(BUYER)).toEqual([]);

  await tick();
  const [first] = await listFor(BUYER);
  expect(first).toBeDefined();
  if (first === undefined) {
    throw new Error('Expected the first proposal notification');
  }
  expect(await listFor(DIRECTOR)).toHaveLength(1);
  const { notifications: rows } = await notifications().listNotifications({}, BUYER);
  expect(rows.find(notification => notification.id === first)).toMatchObject({
    links: [], params: { case: 'replenishmentProposalReady', value: create(ReplenishmentProposalReadyParamsSchema, PAIR) },
  });

  await notifications().markNotificationsRead({ idempotencyKey: nextUuid(), notificationIds: [first] }, BUYER);
  await savePolicy(1n, 6_000_000n);
  await tick();
  engine = await createEngine(options);
  await tick();
  expect(await listFor(BUYER)).toEqual([first]);
  expect(await listFor(DIRECTOR)).toHaveLength(1);

  await savePolicy(2n, 5_795_999n);
  const blocked = await proposal().getReplenishmentProposal(PAIR, BUYER);
  expect(blocked.proposal?.state).toBe(ReplenishmentProposalState.BUDGET_EXCEEDED);
  await tick();
  expect((await storage.load())?.collections.replenishmentNotificationEpisodes.size).toBe(0);
  expect(await listFor(BUYER)).toEqual([first]);
  await savePolicy(3n, 5_796_000n);
  const ready = await proposal().getReplenishmentProposal(PAIR, BUYER);
  expect(ready.proposal?.state).toBe(ReplenishmentProposalState.READY);
  await tick();
  const next = await listFor(BUYER);
  expect(next).toHaveLength(2);
  expect(next[1]).toBe(first);
  expect(await listFor(DIRECTOR)).toHaveLength(2);

  const expectedTotal = ready.proposal?.offer?.quote?.total;
  if (ready.proposal === undefined || expectedTotal === undefined) {
    throw new Error('Expected a ready quote');
  }
  const { dealId } = await proposal().approveReplenishmentProposal({
    ...PAIR, calculationToken: ready.proposal.calculationToken, expectedTotal, idempotencyKey: nextUuid(),
  }, DIRECTOR);
  const pending = await proposal().getReplenishmentProposal(PAIR, BUYER);
  expect(pending.proposal?.state).toBe(ReplenishmentProposalState.ORDER_PENDING);
  const dealClient = createClient(DealService, createEngineTransport(engine, true));
  const cancelled = await dealClient.cancelDeal({
    dealId, expectedVersion: 2, idempotencyKey: nextUuid(), reason: 'Отмена заказа',
  }, DIRECTOR);
  expect(cancelled.deal?.status).toBe(DealStatus.CANCELLED);

  await tick();
  expect(await listFor(BUYER)).toHaveLength(3);
  await tick();
  expect(await listFor(BUYER)).toHaveLength(3);
});

it('filters list, count and mark-as-read through both organization grants, scoped grants and pair ownership', async () => {
  const harness = await withoutNotifications(createModuleHarness());
  const organizationGrants = ['auto_order_view', 'marketplace_view'];
  const viewer = await addTestMember(harness, { organizationId: tenantId, permissions: organizationGrants, warehouseIds: [] });
  const [membership] = harness.state.read.listBy('memberships', 'userId', viewer);
  const [organizationAssignment] = membership?.roleAssignments ?? [];
  if (membership === undefined || organizationAssignment === undefined) {
    throw new Error('Expected test membership and organization grant');
  }
  const warehouseRoleId = harness.random.uuid();
  const withWarehouseScope = (warehouseIds: string[]): Promise<void> => harness.runtime.command((transaction) => {
    transaction.put('memberships', { ...membership, roleAssignments: [
      ...membership.roleAssignments, { $typeName: 'access.v1.RoleAssignment', roleId: warehouseRoleId, warehouseIds },
    ] });
  });
  await harness.runtime.command((transaction) => {
    transaction.put('products', create(ProductSchema, { id: productId, tenantId }));
    transaction.put('roles', create(RoleSchema, {
      id: warehouseRoleId, permissions: ['inventory_view', 'warehouse_view'], tenantId,
    }));
  });
  await withWarehouseScope([warehouseId]);
  const [id] = await harness.runtime.command(transaction => harness.runtime.notifier.post(transaction, {
    importance: NotificationImportance.IMPORTANT, kind: NotificationKind.REPLENISHMENT_PROPOSAL_READY, links: [], organizationId: tenantId,
    params: { case: 'replenishmentProposalReady', value: create(ReplenishmentProposalReadyParamsSchema, PAIR) }, recipients: [viewer],
  }));
  if (id === undefined) {
    throw new Error('Expected test notification');
  }
  const caller = callAs(viewer, tenantId);
  expect(await harness.notification.listNotifications({}, caller)).toMatchObject({ notifications: [{ id }], unreadCount: 1 });

  await withWarehouseScope([SeedWarehouseId.CUSTOMER_1_WAREHOUSE_3]);
  expect(await harness.notification.listNotifications({}, caller)).toMatchObject({ notifications: [], unreadCount: 0 });
  const digest = await harness.notification.getDigest({}, caller);
  expect(digest.items.some(item => item.kind === DigestItemKind.UNREAD_NOTIFICATIONS)).toBe(false);
  const request = { idempotencyKey: nextUuid(), notificationIds: [id] };
  const denied = await captureError(harness.notification.markNotificationsRead(request, caller));
  expect(readErrorDetail(denied).code).toBe(ErrorCode.NOT_FOUND);

  await withWarehouseScope([warehouseId]);
  const setOrganizationPermissions = (permissions: string[]): Promise<void> => harness.runtime.command((transaction) => {
    transaction.put('roles', create(RoleSchema, { id: organizationAssignment.roleId, permissions, tenantId }));
  });
  for (const permission of organizationGrants) {
    await setOrganizationPermissions([permission]);
    expect(await harness.notification.listNotifications({}, caller)).toMatchObject({ notifications: [], unreadCount: 0 });
  }
  await setOrganizationPermissions(organizationGrants);
  await harness.runtime.command((transaction) => {
    transaction.delete('products', productId);
  });
  expect(await harness.notification.listNotifications({}, caller)).toMatchObject({ notifications: [], unreadCount: 0 });
});
