import type {
  DescMessage,
  DescMethodUnary,
  MessageShape,
} from '@bufbuild/protobuf';
import type {
  CallOptions,
  Client,
  Transport,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import {
  ConnectError,
  createClient,
  createRouterTransport,
} from '@connectrpc/connect';
import {
  AccessService,
  MembershipSchema,
  RoleSchema,
  UserSchema,
} from '@skladburg/contracts/access/v1/access';
import { UserProfileService } from '@skladburg/contracts/access/v1/profile';
import { CatalogService } from '@skladburg/contracts/catalog/v1/catalog';
import { ShowcaseService } from '@skladburg/contracts/catalog/v1/showcase';
import { ClockService } from '@skladburg/contracts/clock/v1/clock';
import {
  ErrorCode,
  type ErrorDetail,
  ErrorDetailSchema,
} from '@skladburg/contracts/common/v1/error';
import { DealService } from '@skladburg/contracts/deal/v1/deal';
import { DocumentService } from '@skladburg/contracts/document/v1/document';
import { FleetService } from '@skladburg/contracts/fleet/v1/fleet';
import { ImportService } from '@skladburg/contracts/import/v1/import';
import { LogisticsService } from '@skladburg/contracts/logistics/v1/logistics';
import { TripDocumentsService } from '@skladburg/contracts/logistics/v1/trip_documents';
import { NetworkService } from '@skladburg/contracts/network/v1/network';
import { NotificationService } from '@skladburg/contracts/notification/v1/notification';
import { OrganizationService } from '@skladburg/contracts/organization/v1/organization';
import { OrganizationRequisitesService } from '@skladburg/contracts/organization/v1/requisites';
import { OrganizationShowcaseService } from '@skladburg/contracts/organization/v1/showcase';
import { PaymentService } from '@skladburg/contracts/payment/v1/payment';
import { getContractRegistry } from '@skladburg/contracts/registry';
import { OrganizationRatingService } from '@skladburg/contracts/reputation/v1/organization_rating';
import { ReputationService } from '@skladburg/contracts/reputation/v1/reputation';
import { ACTING_ORGANIZATION_HEADER } from '@skladburg/contracts/runtime';
import { SupportAccessService } from '@skladburg/contracts/support/v1/support_access';
import { SupportTicketService } from '@skladburg/contracts/support/v1/support_ticket';
import { WarehouseExpiryPromotionService } from '@skladburg/contracts/wms/v1/expiry_promotion';
import { WarehouseLayoutSessionService } from '@skladburg/contracts/wms/v1/layout_session';
import { WarehousePickingService } from '@skladburg/contracts/wms/v1/picking';
import { WarehouseReceivingService } from '@skladburg/contracts/wms/v1/receiving';
import { WarehouseReceivingLayoutService } from '@skladburg/contracts/wms/v1/receiving_layout';
import { ReplenishmentPolicyService } from '@skladburg/contracts/wms/v1/replenishment_policy';
import { ReplenishmentProposalService } from '@skladburg/contracts/wms/v1/replenishment_proposal';
import { WarehouseStockService } from '@skladburg/contracts/wms/v1/stock';
import { WarehouseTopologyService } from '@skladburg/contracts/wms/v1/topology';
import { WarehouseEquipmentService } from '@skladburg/contracts/wms/v1/warehouse_equipment';
import { WarehouseSensorService } from '@skladburg/contracts/wms/v1/warehouse_sensors';
import { WarehouseStaffPresenceService } from '@skladburg/contracts/wms/v1/warehouse_staff_presence';
import { WarehouseStaffProfileService } from '@skladburg/contracts/wms/v1/warehouse_staff_profile';
import { WarehouseStockForecastService } from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import { YardQueuePolicyService } from '@skladburg/contracts/wms/v1/yard_queue_policy';

import type { TestRuntimeValue } from './testRuntime';

import { DEMO_USER_HEADER } from '../../protocol';
import { createRequestValidator } from '../../validation/index';
import {
  createCatalogService,
  createCatalogShowcaseService,
} from '../catalog/index';
import { createClockService } from '../clock/index';
import { createDealService } from '../deals/index';
import { createDocumentService } from '../documents/index';
import { createFleetService } from '../fleet/index';
import {
  createAccessService,
  createOrganizationRequisitesService,
  createOrganizationShowcaseService,
  createUserProfileService,
} from '../identity/index';
import { createImportService } from '../import/importService';
import { createLogisticsService } from '../logistics/index';
import { createTripDocumentsService } from '../logistics/tripDocumentsService';
import { createNetworkService } from '../network/index';
import { createNotificationService } from '../notifications/notificationService';
import { createOrganizationService } from '../organizationService';
import { createDeferredPaymentService } from '../payments/loadPayments';
import {
  createSupportAccessService,
  createSupportTicketService,
} from '../platform/index';
import { createOrganizationRatingService } from '../reputation/ratingReads';
import { createReputationService } from '../reputation/reputationService';
import { createWarehouseExpiryPromotionService } from '../wms/expiryPromotionService';
import { createReplenishmentPolicyService } from '../wms/replenishmentPolicyService';
import { createReplenishmentProposalService } from '../wms/replenishmentProposalService';
import { createWarehouseEquipmentService } from '../wms/warehouseEquipmentService';
import { createWarehouseLayoutSessionHandlers } from '../wms/warehouseLayoutSessionHandlers';
import { createWarehousePickingService } from '../wms/warehousePickingService';
import { createWarehouseReceivingLayoutService } from '../wms/warehouseReceivingLayoutService';
import { createWarehouseReceivingService } from '../wms/warehouseReceivingService';
import { createWarehouseSensorService } from '../wms/warehouseSensorService';
import { createWarehouseStaffPresenceService } from '../wms/warehouseStaffPresenceService';
import { createWarehouseStaffProfileService } from '../wms/warehouseStaffProfileService';
import { createWarehouseStockForecastService } from '../wms/warehouseStockForecastService';
import { createWarehouseStockService } from '../wms/warehouseStockService';
import { createWarehouseTopologyService } from '../wms/warehouseTopologyService';
import { createYardQueuePolicyService } from '../wms/yardQueuePolicyService';
import { createTestRuntime } from './testRuntime';

export interface ModuleHarnessValue extends TestRuntimeValue {
  access: Client<typeof AccessService>;
  catalog: Client<typeof CatalogService>;
  catalogShowcase: Client<typeof ShowcaseService>;
  deal: Client<typeof DealService>;
  notification: Client<typeof NotificationService>;
  organization: Client<typeof OrganizationService>;
  organizationRequisites: Client<typeof OrganizationRequisitesService>;
  supportAccess: Client<typeof SupportAccessService>;
  supportTicket: Client<typeof SupportTicketService>;
  transport: Transport;
}

export const callAs = (userId: string | undefined, organizationId?: string): CallOptions => {
  const headers = new Headers();

  if (userId !== undefined) {
    headers.set(DEMO_USER_HEADER, userId);
  }

  if (organizationId !== undefined) {
    headers.set(ACTING_ORGANIZATION_HEADER, organizationId);
  }

  return { headers };
};

export const captureError = async (call: Promise<unknown>): Promise<ConnectError> => {
  try {
    await call;
  }
  catch (error) {
    return ConnectError.from(error);
  }

  throw new Error('The call was expected to fail');
};

export const readErrorDetail = (error: ConnectError): ErrorDetail => {
  const [detail] = error.findDetails(ErrorDetailSchema);

  return detail ?? create(ErrorDetailSchema, { code: ErrorCode.UNSPECIFIED });
};

export interface CallOutcomeValue {
  code: ErrorCode | undefined;
  permission: string | undefined;
}

export const callForOutcome = async (
  transport: Transport,
  method: DescMethodUnary,
  options: CallOptions,
  request: MessageShape<DescMessage> = create(method.input),
): Promise<CallOutcomeValue> => {
  try {
    await transport.unary(method, undefined, undefined, options.headers, request);
  }
  catch (error) {
    const detail = readErrorDetail(ConnectError.from(error));

    return {
      code: detail.code,
      permission: detail.params.case === 'permissionDenied' ? detail.params.value.permission : undefined,
    };
  }

  return { code: undefined, permission: undefined };
};

export const createModuleHarness = (): ModuleHarnessValue => {
  const testRuntime = createTestRuntime();
  const transport = createRouterTransport(({ service }) => {
    service(AccessService, createAccessService(testRuntime.runtime));
    service(OrganizationRatingService, createOrganizationRatingService(testRuntime.runtime));
    service(ReputationService, createReputationService(testRuntime.runtime));
    service(CatalogService, createCatalogService(testRuntime.runtime));
    service(ShowcaseService, createCatalogShowcaseService(testRuntime.runtime));
    service(DealService, createDealService(testRuntime.runtime));
    service(DocumentService, createDocumentService(testRuntime.runtime));
    service(FleetService, createFleetService(testRuntime.runtime));
    service(ClockService, createClockService(testRuntime.runtime, () => testRuntime.clock.getSnapshot()));
    const validator = createRequestValidator(testRuntime.runtime.errors, getContractRegistry());
    service(ImportService, createImportService(testRuntime.runtime, validator));
    service(LogisticsService, createLogisticsService(testRuntime.runtime));
    service(TripDocumentsService, createTripDocumentsService(testRuntime.runtime));
    service(NetworkService, createNetworkService(testRuntime.runtime));
    service(NotificationService, createNotificationService(testRuntime.runtime));
    service(OrganizationRequisitesService, createOrganizationRequisitesService(testRuntime.runtime));
    service(OrganizationService, createOrganizationService(testRuntime.runtime));
    service(OrganizationShowcaseService, createOrganizationShowcaseService(testRuntime.runtime));
    service(PaymentService, createDeferredPaymentService(testRuntime.runtime));
    service(ReplenishmentPolicyService, createReplenishmentPolicyService(testRuntime.runtime));
    service(ReplenishmentProposalService, createReplenishmentProposalService(testRuntime.runtime));
    service(SupportAccessService, createSupportAccessService(testRuntime.runtime));
    service(SupportTicketService, createSupportTicketService(testRuntime.runtime));
    service(UserProfileService, createUserProfileService(testRuntime.runtime));
    service(WarehouseLayoutSessionService, createWarehouseLayoutSessionHandlers(testRuntime.runtime));
    service(WarehouseReceivingLayoutService, createWarehouseReceivingLayoutService(testRuntime.runtime));
    service(WarehouseStaffProfileService, createWarehouseStaffProfileService(testRuntime.runtime));
    service(WarehouseEquipmentService, createWarehouseEquipmentService(testRuntime.runtime));
    service(WarehouseExpiryPromotionService, createWarehouseExpiryPromotionService(testRuntime.runtime));
    service(WarehouseSensorService, createWarehouseSensorService(testRuntime.runtime));
    service(WarehouseStaffPresenceService, createWarehouseStaffPresenceService(testRuntime.runtime));
    service(WarehousePickingService, createWarehousePickingService(testRuntime.runtime));
    service(WarehouseReceivingService, createWarehouseReceivingService(testRuntime.runtime));
    service(WarehouseStockForecastService, createWarehouseStockForecastService(testRuntime.runtime));
    service(WarehouseStockService, createWarehouseStockService(testRuntime.runtime));
    service(WarehouseTopologyService, createWarehouseTopologyService(testRuntime.runtime));
    service(YardQueuePolicyService, createYardQueuePolicyService(testRuntime.runtime));
  });

  return {
    ...testRuntime,
    access: createClient(AccessService, transport),
    catalog: createClient(CatalogService, transport),
    catalogShowcase: createClient(ShowcaseService, transport),
    deal: createClient(DealService, transport),
    notification: createClient(NotificationService, transport),
    organization: createClient(OrganizationService, transport),
    organizationRequisites: createClient(OrganizationRequisitesService, transport),
    supportAccess: createClient(SupportAccessService, transport),
    supportTicket: createClient(SupportTicketService, transport),
    transport,
  };
};

export interface TestMemberOptionsValue {
  organizationId: string;
  permissions: readonly string[];
  warehouseIds: readonly string[];
}

export const addTestMember = async (harness: TestRuntimeValue, options: TestMemberOptionsValue): Promise<string> => {
  const { random, runtime } = harness;
  const userId = random.uuid();
  const roleId = random.uuid();

  await runtime.command((transaction) => {
    transaction.put('users', create(UserSchema, { displayName: 'Тестовый пользователь', id: userId }));
    transaction.put('roles', create(RoleSchema, {
      id: roleId,
      name: 'Тестовая роль',
      permissions: [...options.permissions],
      tenantId: options.organizationId,
    }));
    transaction.put('memberships', create(MembershipSchema, {
      id: random.uuid(),
      organizationId: options.organizationId,
      roleAssignments: [{ roleId, warehouseIds: [...options.warehouseIds] }],
      userId,
    }));
  });

  return userId;
};
