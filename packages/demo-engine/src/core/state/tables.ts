import type {
  DescMessage,
  MessageShape,
} from '@bufbuild/protobuf';
import type {
  Membership,
  Role,
  User,
} from '@skladburg/contracts/access/v1/access';
import type {
  Listing,
  ListingPrice,
  PriceList,
  Product,
  SalesTerms,
} from '@skladburg/contracts/catalog/v1/catalog';
import type {
  Deal,
  SupplyContract,
} from '@skladburg/contracts/deal/v1/deal';
import type {
  Document,
  DocumentNumberSequence,
} from '@skladburg/contracts/document/v1/document';
import type {
  CarrierLane,
  Driver,
  Vehicle,
} from '@skladburg/contracts/fleet/v1/fleet';
import type {
  TransportOffer,
  TransportRequestRecord,
} from '@skladburg/contracts/logistics/v1/logistics_records';
import type { TripRecord } from '@skladburg/contracts/logistics/v1/trip_records';
import type {
  City,
  MapNode,
  RouteLeg,
} from '@skladburg/contracts/network/v1/network';
import type {
  Organization,
  OrganizationSettings,
  Sphere,
  Warehouse,
} from '@skladburg/contracts/organization/v1/organization';
import type { OrganizationRequisites } from '@skladburg/contracts/organization/v1/requisites';
import type { SafeDealPaymentRecord } from '@skladburg/contracts/payment/v1/payment';
import type {
  SupportAccessSession,
  SupportAuditEntry,
} from '@skladburg/contracts/support/v1/support_access';
import type {
  SupportTicket,
  SupportTicketMessage,
} from '@skladburg/contracts/support/v1/support_ticket';
import type { YardQueuePolicy } from '@skladburg/contracts/wms/v1/yard_queue_policy';

import {
  clone,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import {
  MembershipSchema,
  RoleSchema,
  UserSchema,
} from '@skladburg/contracts/access/v1/access';
import {
  ListingPriceSchema,
  ListingSchema,
  PriceListSchema,
  ProductSchema,
  SalesTermsSchema,
} from '@skladburg/contracts/catalog/v1/catalog';
import {
  DealSchema,
  SupplyContractSchema,
} from '@skladburg/contracts/deal/v1/deal';
import {
  DocumentNumberSequenceSchema,
  DocumentSchema,
} from '@skladburg/contracts/document/v1/document';
import {
  CarrierLaneSchema,
  DriverSchema,
  VehicleSchema,
} from '@skladburg/contracts/fleet/v1/fleet';
import {
  TransportOfferSchema,
  TransportRequestRecordSchema,
} from '@skladburg/contracts/logistics/v1/logistics_records';
import { TripRecordSchema } from '@skladburg/contracts/logistics/v1/trip_records';
import {
  CitySchema,
  MapNodeSchema,
  RouteLegSchema,
} from '@skladburg/contracts/network/v1/network';
import {
  OrganizationSchema,
  OrganizationSettingsSchema,
  SphereSchema,
  WarehouseSchema,
} from '@skladburg/contracts/organization/v1/organization';
import { OrganizationRequisitesSchema } from '@skladburg/contracts/organization/v1/requisites';
import { SafeDealPaymentRecordSchema } from '@skladburg/contracts/payment/v1/payment';
import {
  SupportAccessSessionSchema,
  SupportAuditEntrySchema,
} from '@skladburg/contracts/support/v1/support_access';
import {
  SupportTicketMessageSchema,
  SupportTicketSchema,
} from '@skladburg/contracts/support/v1/support_ticket';
import { YardQueuePolicySchema } from '@skladburg/contracts/wms/v1/yard_queue_policy';

import type { DealReminderMarkValue } from '../modules/deals/dealReminderRecords';
import type { ProductLinkRecordValue } from '../modules/deals/productLinkRecords';
import type { ImportRecordValue } from '../modules/import/importRecords';
import type {
  EngineCollectionName,
  StoredObjectValue,
  StoredRecordValue,
} from '../ports/index';
import type { ExpiryPromotionRecordValue } from './expiryPromotionRecord';
import type {
  DemoPersonaValue,
  IdempotencyRecordValue,
  NotificationRecordValue,
  SupportBotQueueRecordValue,
  WarehouseInboundRecordValue,
  WarehouseStockRecordValue,
  WarehouseTopologyRecordValue,
} from './records';
import type {
  ReplenishmentApprovalReceiptValue,
  ReplenishmentAutoApprovalValue,
  ReplenishmentNotificationEpisodeValue,
} from './replenishmentRecords';
import type { WarehouseLayoutSessionRecordValue } from './warehouseLayoutSessionRecord';
import type { WarehouseSensorAlertRecordValue } from './warehouseSensorAlertRecord';

import {
  parseDealReminderMark,
  serializeDealReminderMark,
} from '../modules/deals/dealReminderRecords';
import {
  parseProductLink,
  serializeProductLink,
} from '../modules/deals/productLinkRecords';
import {
  parseImportRecord,
  serializeImportRecord,
} from '../modules/import/importRecords';
import {
  dealReviewPairKey,
  type DealReviewRecordValue,
  parseDealReviewRecord,
} from './dealReviewRecord';
import {
  expiryPromotionBatchKey,
  parseExpiryPromotionRecord,
  serializeExpiryPromotionRecord,
} from './expiryPromotionRecord';
import {
  parseProfileRatingRecord,
  parseRatingChangeRecord,
  type ProfileRatingRecordValue,
  type RatingChangeRecordValue,
} from './ratingRecords';
import {
  parseDemoPersona,
  parseIdempotencyRecord,
  parseNotificationRecord,
  parseSupportBotQueueRecord,
  parseWarehouseInboundRecord,
  parseWarehouseStockRecord,
  parseWarehouseTopologyRecord,
  serializeDemoPersona,
  serializeIdempotencyRecord,
  serializeNotificationRecord,
  serializeSupportBotQueueRecord,
  serializeWarehouseInboundRecord,
  serializeWarehouseStockRecord,
  serializeWarehouseTopologyRecord,
} from './records';
import {
  parseReplenishmentApprovalReceipt,
  parseReplenishmentAutoApproval,
  parseReplenishmentNotificationEpisode,
  serializeReplenishmentApprovalReceipt,
  serializeReplenishmentAutoApproval,
  serializeReplenishmentNotificationEpisode,
} from './replenishmentRecords';
import {
  parseWarehouseLayoutSessionRecord,
  serializeWarehouseLayoutSessionRecord,
} from './warehouseLayoutSessionRecord';
import {
  parseWarehouseSensorAlertRecord,
  serializeWarehouseSensorAlertRecord,
} from './warehouseSensorAlertRecord';

export const ListingPublication = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
} as const;

export interface TableDefinition<TRecord, TIndex extends string> {
  clone: (record: TRecord) => TRecord;
  decode: (stored: StoredRecordValue) => TRecord;
  encode: (record: TRecord) => StoredRecordValue;
  getId: (record: TRecord) => string;
  indexKeys: Readonly<Record<TIndex, (record: TRecord) => string>>;
}

export type TableDefinitionsValue = {
  [TName in TableName]: TableDefinition<TableRecordsValue[TName], TableIndexesValue[TName]>;
};

export interface TableIndexesValue {
  carrierLanes: 'tenantId';
  cities: never;
  dealReminderMarks: never;
  dealReviews: 'pair' | 'targetOrganizationId';
  deals: 'customerOrganizationId' | 'supplierOrganizationId';
  documentNumbers: never;
  documents: 'dealId';
  drivers: 'tenantId';
  expiryPromotions: 'batch' | 'dealId';
  idempotency: never;
  importJobs: 'tenantId';
  listingPrices: 'tenantId';
  listings: 'publication' | 'tenantId';
  mapNodes: never;
  memberships: 'organizationId' | 'userId';
  notifications: 'sensorAlertId' | 'userId';
  organizationRequisites: never;
  organizations: never;
  organizationSettings: never;
  payments: never;
  personas: never;
  priceLists: 'tenantId';
  productLinks: 'customerOrganizationId';
  products: 'tenantId';
  profileRatings: never;
  ratingChanges: 'organizationId';
  replenishmentApprovalReceipts: 'pairKey';
  replenishmentAutoApprovals: never;
  replenishmentNotificationEpisodes: never;
  replenishmentPolicies: never;
  roles: 'tenantId';
  routeLegs: never;
  salesTerms: never;
  spheres: never;
  stockBalances: 'lookupKey' | 'scopeId';
  stockBatches: 'lookupKey' | 'productId';
  stockMovements: 'scopeId';
  supplyContracts: 'customerOrganizationId';
  supportAccessSessions: 'organizationId' | 'staffUserId';
  supportAuditEntries: 'organizationId';
  supportBotQueue: never;
  supportTicketMessages: 'ticketId';
  supportTickets: 'authorUserId';
  transportOffers: 'transportRequestId';
  transportRequests: 'dealId';
  trips: 'carrierOrganizationId' | 'dealId' | 'driverId' | 'vehicleId';
  users: never;
  vehicles: 'tenantId';
  warehouseEquipment: never;
  warehouseInbound: 'scopeId';
  warehouseLayoutSessions: never;
  warehouseOutbound: 'scopeId';
  warehouses: 'tenantId';
  warehouseSensorAlerts: never;
  warehouseTopologies: never;
  yardDispatchEntries: 'scopeId';
  yardQueuePolicies: never;
}

export type TableName = EngineCollectionName;

export interface TableRecordsValue {
  carrierLanes: CarrierLane;
  cities: City;
  dealReminderMarks: DealReminderMarkValue;
  dealReviews: DealReviewRecordValue;
  deals: Deal;
  documentNumbers: DocumentNumberSequence;
  documents: Document;
  drivers: Driver;
  expiryPromotions: ExpiryPromotionRecordValue;
  idempotency: IdempotencyRecordValue;
  importJobs: ImportRecordValue;
  listingPrices: ListingPrice;
  listings: Listing;
  mapNodes: MapNode;
  memberships: Membership;
  notifications: NotificationRecordValue;
  organizationRequisites: OrganizationRequisites;
  organizations: Organization;
  organizationSettings: OrganizationSettings;
  payments: SafeDealPaymentRecord;
  personas: DemoPersonaValue;
  priceLists: PriceList;
  productLinks: ProductLinkRecordValue;
  products: Product;
  profileRatings: ProfileRatingRecordValue;
  ratingChanges: RatingChangeRecordValue;
  replenishmentApprovalReceipts: ReplenishmentApprovalReceiptValue;
  replenishmentAutoApprovals: ReplenishmentAutoApprovalValue;
  replenishmentNotificationEpisodes: ReplenishmentNotificationEpisodeValue;
  replenishmentPolicies: WarehouseStockRecordValue;
  roles: Role;
  routeLegs: RouteLeg;
  salesTerms: SalesTerms;
  spheres: Sphere;
  stockBalances: WarehouseStockRecordValue;
  stockBatches: WarehouseStockRecordValue;
  stockMovements: WarehouseStockRecordValue;
  supplyContracts: SupplyContract;
  supportAccessSessions: SupportAccessSession;
  supportAuditEntries: SupportAuditEntry;
  supportBotQueue: SupportBotQueueRecordValue;
  supportTicketMessages: SupportTicketMessage;
  supportTickets: SupportTicket;
  transportOffers: TransportOffer;
  transportRequests: TransportRequestRecord;
  trips: TripRecord;
  users: User;
  vehicles: Vehicle;
  warehouseEquipment: WarehouseStockRecordValue;
  warehouseInbound: WarehouseInboundRecordValue;
  warehouseLayoutSessions: WarehouseLayoutSessionRecordValue;
  warehouseOutbound: WarehouseStockRecordValue;
  warehouses: Warehouse;
  warehouseSensorAlerts: WarehouseSensorAlertRecordValue;
  warehouseTopologies: WarehouseTopologyRecordValue;
  yardDispatchEntries: WarehouseStockRecordValue;
  yardQueuePolicies: YardQueuePolicy;
}

const defineMessageTable = <TDesc extends DescMessage, TIndex extends string>(
  schema: TDesc,
  getId: (record: MessageShape<TDesc>) => string,
  indexKeys: Readonly<Record<TIndex, (record: MessageShape<TDesc>) => string>>,
): TableDefinition<MessageShape<TDesc>, TIndex> => ({
  clone: record => clone(schema, record),
  decode: (stored) => {
    if (!(stored instanceof Uint8Array)) {
      throw new TypeError(`Stored ${schema.typeName} must be binary`);
    }

    return fromBinary(schema, stored);
  },
  encode: record => toBinary(schema, record),
  getId,
  indexKeys,
});

const defineRecordTable = <TRecord extends { id: string }>(
  parse: (stored: StoredRecordValue) => TRecord,
  serialize: (record: TRecord) => StoredObjectValue,
): TableDefinition<TRecord, never> => ({
  clone: record => parse(serialize(record)),
  decode: parse,
  encode: serialize,
  getId: record => record.id,
  indexKeys: {},
});

const NOTIFICATION_TABLE: TableDefinition<NotificationRecordValue, 'sensorAlertId' | 'userId'> = {
  clone: record => parseNotificationRecord(serializeNotificationRecord(record)),
  decode: parseNotificationRecord,
  encode: serializeNotificationRecord,
  getId: record => record.notification.id,
  indexKeys: {
    sensorAlertId: ({ notification }) => notification.params.case === 'warehouseSensorAlert' ? notification.params.value.id : '',
    userId: record => record.userId,
  },
};

const stockRecordTable = defineRecordTable(parseWarehouseStockRecord, serializeWarehouseStockRecord);
const stockLookupKey = (record: WarehouseStockRecordValue): string => record.lookupKey;
const stockScopeId = (record: WarehouseStockRecordValue): string => record.scopeId;

export const TABLE_DEFINITIONS: TableDefinitionsValue = {
  carrierLanes: defineMessageTable(CarrierLaneSchema, lane => lane.id, { tenantId: lane => lane.tenantId }),
  cities: defineMessageTable(CitySchema, city => city.id, {}),
  dealReminderMarks: defineRecordTable(parseDealReminderMark, serializeDealReminderMark),
  dealReviews: {
    ...defineRecordTable(parseDealReviewRecord, record => ({ ...record })),
    indexKeys: {
      pair: record => dealReviewPairKey(record.dealId, record.authorOrganizationId, record.targetOrganizationId),
      targetOrganizationId: record => record.targetOrganizationId,
    },
  },
  deals: defineMessageTable(DealSchema,
    deal => deal.id,
    { customerOrganizationId: deal => deal.customerOrganizationId,
      supplierOrganizationId: deal => deal.supplierOrganizationId }),
  documentNumbers: defineMessageTable(DocumentNumberSequenceSchema, sequence => sequence.id, {}),
  documents: defineMessageTable(DocumentSchema, document => document.id, { dealId: document => document.dealId }),
  drivers: defineMessageTable(DriverSchema, driver => driver.id, { tenantId: driver => driver.tenantId }),
  expiryPromotions: {
    ...defineRecordTable(parseExpiryPromotionRecord, serializeExpiryPromotionRecord),
    indexKeys: { batch: record => expiryPromotionBatchKey(record.warehouseId, record.batchId), dealId: record => record.dealId },
  },
  idempotency: defineRecordTable(parseIdempotencyRecord, serializeIdempotencyRecord),
  importJobs: {
    ...defineRecordTable(parseImportRecord, serializeImportRecord),
    indexKeys: { tenantId: record => record.job.tenantId },
  },
  listingPrices: defineMessageTable(ListingPriceSchema, price => price.listingId, { tenantId: price => price.tenantId }),
  listings: defineMessageTable(ListingSchema, listing => listing.id, {
    publication: listing => (listing.isPublished ? ListingPublication.PUBLISHED : ListingPublication.DRAFT),
    tenantId: listing => listing.tenantId,
  }),
  mapNodes: defineMessageTable(MapNodeSchema, node => node.id, {}),
  memberships: defineMessageTable(MembershipSchema, membership => membership.id, {
    organizationId: membership => membership.organizationId,
    userId: membership => membership.userId,
  }),
  notifications: NOTIFICATION_TABLE,
  organizationRequisites: defineMessageTable(OrganizationRequisitesSchema, requisites => requisites.organizationId, {}),
  organizations: defineMessageTable(OrganizationSchema, organization => organization.id, {}),
  organizationSettings: defineMessageTable(OrganizationSettingsSchema, settings => settings.organizationId, {}),
  payments: defineMessageTable(SafeDealPaymentRecordSchema, record => record.id, {}),
  personas: defineRecordTable(parseDemoPersona, serializeDemoPersona),
  priceLists: defineMessageTable(PriceListSchema, priceList => priceList.id, { tenantId: priceList => priceList.tenantId }),
  productLinks: { ...defineRecordTable(parseProductLink,
    serializeProductLink),
  indexKeys: { customerOrganizationId: link => link.customerOrganizationId } },
  products: defineMessageTable(ProductSchema, product => product.id, { tenantId: product => product.tenantId }),
  profileRatings: defineRecordTable(parseProfileRatingRecord, record => ({ ...record })),
  ratingChanges: {
    ...defineRecordTable(parseRatingChangeRecord, record => ({ ...record })),
    indexKeys: { organizationId: record => record.organizationId },
  },
  replenishmentApprovalReceipts: {
    ...defineRecordTable(parseReplenishmentApprovalReceipt, serializeReplenishmentApprovalReceipt),
    indexKeys: { pairKey: receipt => receipt.pairKey },
  },
  replenishmentAutoApprovals: defineRecordTable(parseReplenishmentAutoApproval, serializeReplenishmentAutoApproval),
  replenishmentNotificationEpisodes: defineRecordTable(parseReplenishmentNotificationEpisode, serializeReplenishmentNotificationEpisode),
  replenishmentPolicies: stockRecordTable,
  roles: defineMessageTable(RoleSchema, role => role.id, { tenantId: role => role.tenantId }),
  routeLegs: defineMessageTable(RouteLegSchema, leg => leg.id, {}),
  salesTerms: defineMessageTable(SalesTermsSchema, terms => terms.organizationId, {}),
  spheres: defineMessageTable(SphereSchema, sphere => sphere.id, {}),
  stockBalances: { ...stockRecordTable, indexKeys: { lookupKey: stockLookupKey, scopeId: stockScopeId } },
  stockBatches: { ...stockRecordTable, indexKeys: { lookupKey: stockLookupKey, productId: stockScopeId } },
  stockMovements: { ...stockRecordTable, indexKeys: { scopeId: stockScopeId } },
  supplyContracts: defineMessageTable(SupplyContractSchema,
    contract => contract.id,
    { customerOrganizationId: contract => contract.customerOrganizationId }),
  supportAccessSessions: defineMessageTable(SupportAccessSessionSchema, session => session.id, {
    organizationId: session => session.organizationId,
    staffUserId: session => session.staffUserId,
  }),
  supportAuditEntries: defineMessageTable(SupportAuditEntrySchema, entry => entry.id, {
    organizationId: entry => entry.organizationId,
  }),
  supportBotQueue: defineRecordTable(parseSupportBotQueueRecord, serializeSupportBotQueueRecord),
  supportTicketMessages: defineMessageTable(SupportTicketMessageSchema, message => message.id, {
    ticketId: message => message.ticketId,
  }),
  supportTickets: defineMessageTable(SupportTicketSchema, ticket => ticket.id, {
    authorUserId: ticket => ticket.authorUserId,
  }),
  transportOffers: defineMessageTable(TransportOfferSchema, offer => offer.id, {
    transportRequestId: offer => offer.transportRequestId,
  }),
  transportRequests: defineMessageTable(TransportRequestRecordSchema, request => request.id, { dealId: request => request.dealId }),
  trips: defineMessageTable(TripRecordSchema, trip => trip.id, {
    carrierOrganizationId: trip => trip.transportOrder?.carrierOrganizationId ?? '',
    dealId: trip => trip.dealId,
    driverId: trip => trip.assignment?.driverId ?? '',
    vehicleId: trip => trip.assignment?.vehicleId ?? '',
  }),
  users: defineMessageTable(UserSchema, user => user.id, {}),
  vehicles: defineMessageTable(VehicleSchema, vehicle => vehicle.id, { tenantId: vehicle => vehicle.tenantId }),
  warehouseEquipment: stockRecordTable,
  warehouseInbound: {
    ...defineRecordTable(parseWarehouseInboundRecord, serializeWarehouseInboundRecord),
    indexKeys: { scopeId: stockScopeId },
  },
  warehouseLayoutSessions: defineRecordTable(parseWarehouseLayoutSessionRecord, serializeWarehouseLayoutSessionRecord),
  warehouseOutbound: { ...stockRecordTable, indexKeys: { scopeId: stockScopeId } },
  warehouses: defineMessageTable(WarehouseSchema, warehouse => warehouse.id, { tenantId: warehouse => warehouse.tenantId }),
  warehouseSensorAlerts: defineRecordTable(parseWarehouseSensorAlertRecord, serializeWarehouseSensorAlertRecord),
  warehouseTopologies: defineRecordTable(parseWarehouseTopologyRecord, serializeWarehouseTopologyRecord),
  yardDispatchEntries: { ...stockRecordTable, indexKeys: { scopeId: stockScopeId } },
  yardQueuePolicies: defineMessageTable(YardQueuePolicySchema, policy => policy.organizationId, {}),
};
