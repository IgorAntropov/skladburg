import type { Client } from '@connectrpc/connect';
import type { Event } from '@skladburg/contracts/event/v1/event';
import type {
  ReplenishmentPolicySettings,
  SaveReplenishmentPolicyRequest,
} from '@skladburg/contracts/wms/v1/replenishment_policy';

import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  ConnectError,
  createClient,
} from '@connectrpc/connect';
import { ProductSchema } from '@skladburg/contracts/catalog/v1/catalog';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import { MoneySchema } from '@skladburg/contracts/common/v1/money';
import {
  OrganizationProfileSchema,
  OrganizationSchema,
  ProfileKind,
} from '@skladburg/contracts/organization/v1/organization';
import { OrganizationShowcaseService } from '@skladburg/contracts/organization/v1/showcase';
import {
  organizationChannel,
  SUPPORT_SESSION_HEADER,
} from '@skladburg/contracts/runtime';
import {
  SupportAccessSection,
  SupportAccessStatus,
} from '@skladburg/contracts/support/v1/support_access';
import {
  ReplenishmentAutoApprovalReason,
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicyService,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  expect,
  it,
} from 'vitest';

import type { ModuleHarnessValue } from '../testing/moduleHarness';

import { createEngine } from '../../engine/createEngine';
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
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { createTestSupportAccessSession } from '../../state/testRecords';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { rub } from '../deals/dealRules';
import {
  addTestMember,
  callAs,
  captureError,
  createModuleHarness,
  readErrorDetail,
} from '../testing/moduleHarness';

const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const PAIR = { productId, warehouseId };
const DIRECTOR = callAs(SeedUserId.ADMIN_1, tenantId);
const BUYER = callAs(SeedUserId.BUYER_1, tenantId);
const SETTINGS = { safetyStockDays: 1, targetStockDays: 6 };
const MAX_MINOR_AMOUNT = 9_223_372_036_854_775_807n;
const MAX_DAYS = 4_294_967_295;

const createPolicyHarness = async (): Promise<ModuleHarnessValue & { client: Client<typeof ReplenishmentPolicyService> }> => {
  const harness = createModuleHarness();
  await harness.runtime.command((transaction) => {
    transaction.put('products', create(ProductSchema, { id: productId, tenantId }));
  });
  return { ...harness, client: createClient(ReplenishmentPolicyService, harness.transport) };
};

const saveRequest = (expectedVersion: bigint, targetStockDays: number): Omit<SaveReplenishmentPolicyRequest, '$typeName' | 'settings'>
  & { settings: typeof SETTINGS } => ({
  ...PAIR,
  expectedVersion,
  idempotencyKey: nextUuid(),
  settings: { ...SETTINGS, targetStockDays },
});

it('leaves a saved limit manual, enables by policy CAS and requires renewed consent only after a real edit', async () => {
  const { client } = await createPolicyHarness();
  const settings = { ...SETTINGS, autoApprovalLimit: rub(5_796_000n) };
  const original = await client.saveReplenishmentPolicy({ ...saveRequest(0n, 6), settings }, DIRECTOR);
  expect(original.policy).toMatchObject({ autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF, version: 1n });
  const enable = { ...PAIR, expectedVersion: 1n, idempotencyKey: nextUuid(), isEnabled: true };
  const enabled = await client.setReplenishmentAutoApproval(enable, DIRECTOR);
  expect(enabled.policy).toMatchObject({ autoApprovalStatus: ReplenishmentAutoApprovalStatus.ENABLED, version: 2n });
  expect(await client.setReplenishmentAutoApproval(enable, DIRECTOR)).toEqual(enabled);
  const keepEnabled = { ...enable, expectedVersion: 2n, idempotencyKey: nextUuid() };
  expect(await client.setReplenishmentAutoApproval(keepEnabled, DIRECTOR)).toEqual(enabled);
  expect((await client.saveReplenishmentPolicy({ ...saveRequest(2n, 6), settings }, DIRECTOR)).policy).toEqual(enabled.policy);
  const stale = await captureError(client.saveReplenishmentPolicy({ ...saveRequest(1n, 7), settings }, DIRECTOR));
  expect(readErrorDetail(stale).code).toBe(ErrorCode.VERSION_CONFLICT);
  const changed = await client.saveReplenishmentPolicy({ ...saveRequest(2n, 7), settings: { ...settings, targetStockDays: 7 } }, DIRECTOR);
  expect(changed.policy).toMatchObject({ autoApprovalReason: ReplenishmentAutoApprovalReason.POLICY_CHANGED,
    autoApprovalStatus: ReplenishmentAutoApprovalStatus.REQUIRES_REAUTHORIZATION, version: 3n });
});

it('requires a positive ceiling and shipping authority to enable, while a warehouse manager can disable', async () => {
  const harness = await createPolicyHarness();
  const { client } = harness;
  const managerId = await addTestMember(harness, { organizationId: tenantId, permissions: ['auto_order_manage', 'warehouse_view'],
    warehouseIds: [] });
  const manager = callAs(managerId, tenantId);
  const enableRequest = { ...PAIR, expectedVersion: 1n, idempotencyKey: nextUuid(), isEnabled: true };
  for (const [version, limit] of [[0n, undefined], [1n, rub(0n)]] as const) {
    await client.saveReplenishmentPolicy({ ...saveRequest(version, 6), settings: { ...SETTINGS, autoApprovalLimit: limit } }, DIRECTOR);
    const failure = await captureError(client.setReplenishmentAutoApproval({ ...enableRequest, expectedVersion: version + 1n }, DIRECTOR));
    expect(readErrorDetail(failure)).toMatchObject({ code: ErrorCode.VALIDATION_FAILED, params: { case: 'validationFailed', value: {
      violations: [{ fieldPath: 'is_enabled', ruleId: 'replenishment.auto_approval_requires_limit' }],
    } } });
  }
  await client.saveReplenishmentPolicy({ ...saveRequest(2n, 6), settings: { ...SETTINGS, autoApprovalLimit: rub(1n) } }, DIRECTOR);
  const enabled = { ...enableRequest, expectedVersion: 3n };
  const denied = await captureError(client.setReplenishmentAutoApproval(enabled, manager));
  expect(readErrorDetail(denied)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { case: 'permissionDenied', value: { permission: 'auto_order_approve' } } });
  await client.setReplenishmentAutoApproval(enabled, DIRECTOR);
  const disableRequest = { ...enabled, expectedVersion: 4n, idempotencyKey: nextUuid(), isEnabled: false };
  const disabled = await client.setReplenishmentAutoApproval(disableRequest, manager);
  expect(disabled.policy).toMatchObject({ autoApprovalStatus: ReplenishmentAutoApprovalStatus.OFF, version: 5n });
  expect(harness.runtime.read.list('replenishmentAutoApprovals')).toEqual([]);
});

it('creates one policy, returns the original idempotent result and publishes only the organization', async () => {
  const { client, commits, events } = await createPolicyHarness();
  expect((await client.getReplenishmentPolicy(PAIR, BUYER)).policy).toBeUndefined();
  const first = saveRequest(0n, 6);
  const initial = await client.saveReplenishmentPolicy(first, DIRECTOR);
  expect(initial.policy).toMatchObject({ ...PAIR, organizationId: tenantId, settings: SETTINGS, version: 1n });
  expect(Object.keys(commits.at(-1)?.puts ?? {}).sort()).toEqual(['idempotency', 'replenishmentPolicies']);
  expect(commits.at(-1)?.deletes).toEqual({});
  expect((await client.getReplenishmentPolicy({ ...PAIR, warehouseId: SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2 }, DIRECTOR))
    .policy).toBeUndefined();

  const second = await client.saveReplenishmentPolicy(saveRequest(1n, 7), DIRECTOR);
  expect(second.policy?.version).toBe(2n);
  expect(await client.saveReplenishmentPolicy(first, DIRECTOR)).toEqual(initial);
  expect(await client.saveReplenishmentPolicy(saveRequest(2n, 7), DIRECTOR)).toEqual(second);
  const reused = await captureError(client.saveReplenishmentPolicy({ ...first, expectedVersion: 2n }, DIRECTOR));
  expect(readErrorDetail(reused).code).toBe(ErrorCode.IDEMPOTENCY_KEY_REUSED);
  expect((await client.getReplenishmentPolicy(PAIR, BUYER)).policy).toEqual(second.policy);
  expect(events.map(({ channel, payload }) => ({ channel, payload }))).toEqual(Array.from({ length: 2 }, () => ({
    channel: organizationChannel(tenantId),
    payload: { case: 'replenishmentPolicyChanged', value: { $typeName: 'wms.v1.ReplenishmentPolicyChanged', organizationId: tenantId } },
  })));
});

it('serializes simultaneous creates and edits against the expected version', async () => {
  const storage = createSpyStorage();
  const options = { epoch: 'replenishment', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(), storage };
  await createEngine(options);
  const snapshot = await storage.load();
  if (snapshot === undefined) {
    throw new Error('Expected the seeded world');
  }
  await storage.replaceAll({ ...snapshot, collections: { ...snapshot.collections, replenishmentPolicies: new Map() } });
  const engine = await createEngine(options);
  const client = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
  expect((await client.getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toBeUndefined();
  const events: Event[] = [];
  const subscription = engine.subscribe(organizationChannel(tenantId), new Headers(DIRECTOR.headers), (batch) => {
    events.push(...batch);
  });
  expect(subscription.kind).toBe('subscribed');
  for (const version of [0n, 1n]) {
    const outcomes = await Promise.allSettled([
      client.saveReplenishmentPolicy(saveRequest(version, 6 + Number(version)), DIRECTOR),
      client.saveReplenishmentPolicy(saveRequest(version, 9 + Number(version)), DIRECTOR),
    ]);
    const successes = outcomes.filter(outcome => outcome.status === 'fulfilled');
    const conflicts = outcomes.filter(outcome => outcome.status === 'rejected');
    expect(successes.map(outcome => outcome.value.policy?.version)).toEqual([version + 1n]);
    expect(conflicts.map(outcome => readErrorDetail(ConnectError.from(outcome.reason)))).toMatchObject([{
      code: ErrorCode.VERSION_CONFLICT,
      params: { case: 'versionConflict', value: { currentVersion: Number(version + 1n) } },
    }]);
  }
  expect(events).toHaveLength(2);
});

it('serializes toggles against settings edits with the same policy version', async () => {
  const engine = await createEngine({ epoch: 'auto-consent-race', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(),
    storage: createSpyStorage() });
  const client = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
  const settings = { ...SETTINGS, autoApprovalLimit: rub(5_796_000n) };
  await client.saveReplenishmentPolicy({ ...saveRequest(1n, 6), settings }, DIRECTOR);
  await client.setReplenishmentAutoApproval({ ...PAIR, expectedVersion: 2n, idempotencyKey: nextUuid(), isEnabled: true }, DIRECTOR);
  const outcomes = await Promise.allSettled([
    client.setReplenishmentAutoApproval({ ...PAIR, expectedVersion: 3n, idempotencyKey: nextUuid(), isEnabled: false }, DIRECTOR),
    client.saveReplenishmentPolicy({ ...saveRequest(3n, 7), settings: { ...settings, targetStockDays: 7 } }, DIRECTOR),
  ]);
  const successes = outcomes.filter(outcome => outcome.status === 'fulfilled');
  const conflicts = outcomes.filter(outcome => outcome.status === 'rejected');
  expect(successes.map(outcome => outcome.value.policy?.version)).toEqual([4n]);
  expect(conflicts.map(outcome => readErrorDetail(ConnectError.from(outcome.reason)).code)).toEqual([ErrorCode.VERSION_CONFLICT]);
  expect((await client.getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toEqual(successes[0]?.value.policy);
});

it('checks organization-wide permissions and current warehouse access before returning any replay', async () => {
  const harness = await createPolicyHarness();
  const { client, runtime } = harness;
  const request = saveRequest(0n, 6);
  const memberId = await addTestMember(harness, {
    organizationId: tenantId, permissions: ['auto_order_manage', 'auto_order_view'], warehouseIds: [],
  });
  const scopedId = await addTestMember(harness, {
    organizationId: tenantId, permissions: ['warehouse_view'], warehouseIds: [warehouseId],
  });
  const scoped = runtime.read.listBy('memberships', 'userId', scopedId)[0];
  const member = runtime.read.listBy('memberships', 'userId', memberId)[0];
  if (scoped === undefined || member === undefined) {
    throw new Error('Expected policy test memberships');
  }
  const caller = callAs(memberId, tenantId);
  const noWarehouseGrant = await captureError(client.getReplenishmentPolicy(PAIR, caller));
  expect(readErrorDetail(noWarehouseGrant)).toMatchObject({
    code: ErrorCode.PERMISSION_DENIED, params: { case: 'permissionDenied', value: { permission: 'warehouse_view', warehouseId } },
  });
  const otherWarehouseId = SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2;
  await runtime.command((transaction) => {
    transaction.put('memberships', { ...member, roleAssignments: [...member.roleAssignments, ...scoped.roleAssignments] });
  });
  await expect(client.saveReplenishmentPolicy(request, caller)).resolves.toMatchObject({ policy: { version: 1n } });
  const other = await captureError(client.getReplenishmentPolicy({ ...PAIR, warehouseId: otherWarehouseId }, caller));
  expect(readErrorDetail(other).code).toBe(ErrorCode.PERMISSION_DENIED);
  const readOnly = await captureError(client.saveReplenishmentPolicy(request, BUYER));
  expect(readErrorDetail(readOnly)).toMatchObject({
    code: ErrorCode.PERMISSION_DENIED, params: { case: 'permissionDenied', value: { permission: 'auto_order_manage' } },
  });

  await runtime.command((transaction) => {
    transaction.put('memberships', member);
  });
  const revokedScope = await captureError(client.saveReplenishmentPolicy(request, caller));
  expect(readErrorDetail(revokedScope).code).toBe(ErrorCode.PERMISSION_DENIED);
  await runtime.command((transaction) => {
    transaction.delete('memberships', member.id);
  });
  const revokedMembership = await captureError(client.saveReplenishmentPolicy(request, caller));
  expect(readErrorDetail(revokedMembership).code).toBe(ErrorCode.MEMBERSHIP_REQUIRED);
});

it('keeps missing and foreign entities indistinguishable and closes a support session', async () => {
  const { client, runtime } = await createPolicyHarness();
  for (const [pair, entity] of [
    [{ ...PAIR, productId: WAREHOUSE_STOCK_FORECAST_DEMO.supplierProductId }, EntityKind.PRODUCT],
    [{ ...PAIR, productId: nextUuid() }, EntityKind.PRODUCT],
    [{ ...PAIR, warehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1 }, EntityKind.WAREHOUSE],
    [{ ...PAIR, warehouseId: nextUuid() }, EntityKind.WAREHOUSE],
  ] as const) {
    const deniedRead = await captureError(client.getReplenishmentPolicy(pair, DIRECTOR));
    const deniedWrite = await captureError(client.saveReplenishmentPolicy({ ...saveRequest(0n, 6), ...pair }, DIRECTOR));
    for (const denied of [deniedRead, deniedWrite]) {
      expect(readErrorDetail(denied)).toMatchObject({ code: ErrorCode.NOT_FOUND, params: { case: 'notFound', value: { entity } } });
    }
  }

  const staffUserId = SeedUserId.OPERATOR_SUPER_ADMIN_1;
  const session = createTestSupportAccessSession(nextUuid(), tenantId, staffUserId, SupportAccessStatus.ACTIVE, {
    expiresAt: timestampFromMs(runtime.getWorldTimeMs() + 60_000), section: SupportAccessSection.DEALS,
  });
  await runtime.command((transaction) => {
    transaction.put('supportAccessSessions', session);
  });
  const headers = new Headers(callAs(staffUserId, tenantId).headers);
  headers.set(SUPPORT_SESSION_HEADER, session.id);
  for (const denied of [
    await captureError(client.getReplenishmentPolicy(PAIR, { headers })),
    await captureError(client.saveReplenishmentPolicy(saveRequest(0n, 6), { headers })),
  ]) {
    expect(readErrorDetail(denied).code).toBe(ErrorCode.PERMISSION_DENIED);
  }
});

it('rejects the acting organization as a preferred supplier even with a verified supplier profile', async () => {
  const { client, runtime } = await createPolicyHarness();
  await runtime.command((transaction) => {
    const organization = transaction.get('organizations', tenantId);
    if (organization === undefined) {
      throw new Error('Expected the acting organization');
    }
    const supplierProfile = create(OrganizationProfileSchema, { kind: ProfileKind.SUPPLIER, verificationLevel: 2 });
    transaction.put('organizations', { ...organization, profiles: [...organization.profiles, supplierProfile] });
  });
  const request = saveRequest(0n, 6);
  const rejected = await captureError(client.saveReplenishmentPolicy({
    ...request, settings: { ...request.settings, preferredSupplierOrganizationId: tenantId },
  }, DIRECTOR));
  expect(readErrorDetail(rejected)).toMatchObject({
    code: ErrorCode.VALIDATION_FAILED,
    params: {
      case: 'validationFailed', value: { violations: [{
        fieldPath: 'settings.preferred_supplier_organization_id', ruleId: 'replenishment.counterparty_unavailable',
      }] },
    },
  });
  expect((await client.getReplenishmentPolicy(PAIR, DIRECTOR)).policy).toBeUndefined();
});

it('requires verified profiles in the directory and validates day and minor-unit bounds', async () => {
  const { client, runtime, transport } = await createPolicyHarness();
  const supplier = SeedOrganizationId.SUPPLIER_1;
  const carrier = SeedOrganizationId.CARRIER_1;
  const directory = createClient(OrganizationShowcaseService, transport);
  const visible = await directory.listOrganizationShowcases({ minVerificationLevel: 1, profileKind: ProfileKind.SUPPLIER }, DIRECTOR);
  expect(visible.organizations.map(organization => organization.id)).toContain(supplier);
  const wrongProfile = nextUuid();
  await runtime.command((transaction) => {
    transaction.put('organizations', create(OrganizationSchema, {
      id: wrongProfile,
      profiles: [{ kind: ProfileKind.CARRIER, verificationLevel: 2 }, { kind: ProfileKind.SUPPLIER, verificationLevel: 0 }],
    }));
  });
  const budget = create(MoneySchema, { amountMinor: MAX_MINOR_AMOUNT, currencyCode: 'RUB' });
  const valid = {
    autoApprovalLimit: budget, orderBudget: budget, preferredCarrierOrganizationId: carrier, preferredSupplierOrganizationId: supplier,
    safetyStockDays: MAX_DAYS - 1, targetStockDays: MAX_DAYS,
  };
  const invalidSettings: readonly (readonly [Partial<ReplenishmentPolicySettings>, string])[] = [
    [{ safetyStockDays: undefined }, 'settings.safety_stock_days'],
    [{ targetStockDays: 0 }, 'settings.target_stock_days'],
    [{ safetyStockDays: MAX_DAYS }, 'settings.safety_stock_days'],
    [{ preferredSupplierOrganizationId: wrongProfile }, 'settings.preferred_supplier_organization_id'],
    [{ preferredSupplierOrganizationId: nextUuid() }, 'settings.preferred_supplier_organization_id'],
    [{ preferredCarrierOrganizationId: supplier }, 'settings.preferred_carrier_organization_id'],
    [{ autoApprovalLimit: create(MoneySchema, { amountMinor: -1n, currencyCode: 'RUB' }) }, 'settings.auto_approval_limit.amount_minor'],
    [{ orderBudget: create(MoneySchema, { amountMinor: MAX_MINOR_AMOUNT, currencyCode: 'USD' }) }, 'settings.order_budget.currency_code'],
    [
      { orderBudget: create(MoneySchema, { amountMinor: MAX_MINOR_AMOUNT - 1n, currencyCode: 'RUB' }) },
      'settings.auto_approval_limit.amount_minor',
    ],
  ];
  for (const [settings, fieldPath] of invalidSettings) {
    const request = { ...saveRequest(0n, 6), settings: { ...valid, ...settings } };
    const rejected = await captureError(client.saveReplenishmentPolicy(request, DIRECTOR));
    expect(readErrorDetail(rejected)).toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      params: { case: 'validationFailed', value: { violations: [{ fieldPath }] } },
    });
  }
  const saved = await client.saveReplenishmentPolicy({ ...saveRequest(0n, 6), settings: valid }, DIRECTOR);
  expect(saved.policy?.settings).toMatchObject(valid);
  const zeroBudget = create(MoneySchema, { amountMinor: 0n, currencyCode: 'RUB' });
  const reset = await client.saveReplenishmentPolicy({
    ...saveRequest(1n, 1), settings: { autoApprovalLimit: zeroBudget, orderBudget: zeroBudget, safetyStockDays: 0, targetStockDays: 1 },
  }, DIRECTOR);
  expect(reset.policy?.settings).toMatchObject({ autoApprovalLimit: zeroBudget, orderBudget: zeroBudget, safetyStockDays: 0 });
});
