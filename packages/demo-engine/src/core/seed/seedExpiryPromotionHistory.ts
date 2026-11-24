import { create } from '@bufbuild/protobuf';
import {
  MembershipSchema,
  UserSchema,
} from '@skladburg/contracts/access/v1/access';

import type {
  EngineCollectionValue,
  EngineSnapshotValue,
} from '../ports/index';
import type {
  TableName,
  TableRecordsValue,
} from '../state/tables';
import type { HistoryRouteValue } from './seedDealHistory';

import {
  DemoPersonaGroup,
  DemoPersonaKind,
} from '../../protocol/constants';
import { TABLE_DEFINITIONS } from '../state/tables';
import { EXPIRY_PROMOTION_DEMO } from './expiryPromotionDemo';
import {
  SeedCityId,
  SeedOrganizationId,
  SeedRoleId,
  SeedUserId,
  SeedWarehouseId,
} from './seedIds';

const CUSTOMER_ORGANIZATION_ID = 'd4020001-0000-4000-8000-000000000000';
const CUSTOMER_USER_ID = 'd4020002-0000-4000-8000-000000000000';
const CUSTOMER_WAREHOUSE_ID = 'd4020003-0000-4000-8000-000000000000';
const DIRECTOR_ROLE_ID = 'd4020004-0000-4000-8000-000000000000';
const ACCOUNTANT_ROLE_ID = 'd4020005-0000-4000-8000-000000000000';
const CUSTOMER_NAME = 'Ягодная пристань';

export const EXPIRY_PROMOTION_HISTORY_ROUTE: HistoryRouteValue = {
  cityId: SeedCityId.KRASNODAR,
  customer: {
    organizationId: CUSTOMER_ORGANIZATION_ID,
    userId: CUSTOMER_USER_ID,
    warehouseId: CUSTOMER_WAREHOUSE_ID,
  },
  orders: [{ listingId: 'd1010002-0000-4000-8000-000000000000', quantity: 480_000n, submittedAtMs: Date.UTC(2026, 9, 5, 9) }],
  supplier: {
    organizationId: EXPIRY_PROMOTION_DEMO.tenantId,
    userId: SeedUserId.ADMIN_2,
    warehouseId: EXPIRY_PROMOTION_DEMO.warehouseId,
  },
};

const readSeedTemplate = <TName extends TableName>(
  snapshot: EngineSnapshotValue, table: TName, id: string,
): TableRecordsValue[TName] => {
  const record = snapshot.collections[table].get(id);
  if (record === undefined) {
    throw new Error(`Missing seed template in ${table}`);
  }
  return TABLE_DEFINITIONS[table].decode(record);
};

const addSeedRecords = <TName extends TableName>(
  snapshot: EngineSnapshotValue, table: TName, ...records: TableRecordsValue[TName][]
): EngineCollectionValue => {
  const definition = TABLE_DEFINITIONS[table];
  const collection = new Map(snapshot.collections[table]);
  for (const record of records) {
    collection.set(definition.getId(record), definition.encode(record));
  }
  return collection;
};

export const addSeedExpiryPromotionCustomer = (snapshot: EngineSnapshotValue): EngineSnapshotValue => {
  const party = EXPIRY_PROMOTION_HISTORY_ROUTE.customer;
  const { organizationId, userId, warehouseId } = party;
  const organization = readSeedTemplate(snapshot, 'organizations', SeedOrganizationId.CUSTOMER_1);
  const settings = readSeedTemplate(snapshot, 'organizationSettings', SeedOrganizationId.CUSTOMER_1);
  const requisites = readSeedTemplate(snapshot, 'organizationRequisites', SeedOrganizationId.CUSTOMER_1);
  const warehouse = readSeedTemplate(snapshot, 'warehouses', SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1);
  const signatory = requisites.signatories[0];
  if (signatory === undefined || requisites.bank === undefined) {
    throw new Error('Missing seed requisites for the expiry promotion customer');
  }
  const director = readSeedTemplate(snapshot, 'roles', SeedRoleId.DIRECTOR_CUSTOMER_1);
  const accountant = readSeedTemplate(snapshot, 'roles', SeedRoleId.ACCOUNTANT_CUSTOMER_1);

  return {
    ...snapshot,
    collections: {
      ...snapshot.collections,
      memberships: addSeedRecords(snapshot, 'memberships', create(MembershipSchema, {
        id: 'd4020006-0000-4000-8000-000000000000', organizationId, roleAssignments: [
          { roleId: DIRECTOR_ROLE_ID }, { roleId: ACCOUNTANT_ROLE_ID },
        ], userId,
      })),
      organizationRequisites: addSeedRecords(snapshot, 'organizationRequisites', {
        ...requisites,
        bank: { ...requisites.bank, settlementAccount: '40702810300000000991' },
        legalAddress: '000000, г. Краснодар, Мятный пр., д. 8',
        organizationId,
        signatories: [{ ...signatory, fullName: 'Луговая Вера Павловна', id: 'd4020007-0000-4000-8000-000000000000' }],
      }),
      organizations: addSeedRecords(snapshot, 'organizations', {
        ...organization, id: organizationId, inn: '0000001195', kpp: '000001097', legalName: `ООО «${CUSTOMER_NAME}»`,
        logo: undefined, name: CUSTOMER_NAME, ogrn: '1000000001198',
      }),
      organizationSettings: addSeedRecords(snapshot, 'organizationSettings', { ...settings, brandName: CUSTOMER_NAME, organizationId }),
      personas: addSeedRecords(snapshot, 'personas', {
        group: DemoPersonaGroup.FRESH, id: 'd4020008-0000-4000-8000-000000000000', kind: DemoPersonaKind.CUSTOMER, organizationId, userId,
      }),
      roles: addSeedRecords(snapshot, 'roles',
        { ...director, id: DIRECTOR_ROLE_ID, tenantId: organizationId },
        { ...accountant, id: ACCOUNTANT_ROLE_ID, tenantId: organizationId }),
      users: addSeedRecords(snapshot, 'users', create(UserSchema, { displayName: 'Вера Луговая', id: userId })),
      warehouses: addSeedRecords(snapshot, 'warehouses', {
        ...warehouse, address: 'Мятный пр., д. 8', id: warehouseId, isWmsEnabled: false, name: 'Склад 1',
        tenantId: organizationId,
      }),
    },
  };
};
