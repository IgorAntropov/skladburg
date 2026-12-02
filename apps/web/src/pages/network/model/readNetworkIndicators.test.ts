import { create } from '@bufbuild/protobuf';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import { TripSchema } from '@skladburg/contracts/logistics/v1/logistics';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  expect,
  it,
} from 'vitest';

import { readNetworkIndicators } from './readNetworkIndicators';

const ORGANIZATION_ID = 'current-organization';
const OTHER_ORGANIZATION_ID = 'other-organization';
const deals = [
  create(DealSchema, { customerOrganizationId: ORGANIZATION_ID, status: DealStatus.ARRIVED }),
  create(DealSchema, { customerOrganizationId: ORGANIZATION_ID, status: DealStatus.CLOSED }),
  create(DealSchema, { status: DealStatus.SUBMITTED, supplierOrganizationId: ORGANIZATION_ID }),
];
const trips = [
  create(TripSchema, { status: TripStatus.CONFIRMED, transportOrder: { carrierOrganizationId: ORGANIZATION_ID } }),
  create(TripSchema, { mapTrack: { carrierOrganizationId: ORGANIZATION_ID }, status: TripStatus.IN_TRANSIT }),
  create(TripSchema, { status: TripStatus.IN_TRANSIT, transportOrder: { carrierOrganizationId: OTHER_ORGANIZATION_ID } }),
];

it('counts only the open deals for the selected side of the current organization', () => {
  expect(readNetworkIndicators({ deals, organizationId: ORGANIZATION_ID, sides: [ProfileKind.CUSTOMER], trips })).toEqual([
    { count: 1, kind: 'customerAcceptance' },
    { count: 1, kind: 'customerOpen' },
  ]);
  expect(readNetworkIndicators({ deals, organizationId: ORGANIZATION_ID, sides: [ProfileKind.SUPPLIER], trips })).toEqual([
    { count: 1, kind: 'supplierConfirmation' },
    { count: 1, kind: 'supplierOpen' },
  ]);
});

it('combines multiple sides and excludes the trips of other carriers', () => {
  const sides = [ProfileKind.CUSTOMER, ProfileKind.SUPPLIER, ProfileKind.CARRIER];

  expect(readNetworkIndicators({ deals, organizationId: ORGANIZATION_ID, sides, trips })).toEqual([
    { count: 1, kind: 'customerAcceptance' },
    { count: 1, kind: 'supplierConfirmation' },
    { count: 1, kind: 'carrierInTransit' },
  ]);
  expect(readNetworkIndicators({ deals, organizationId: ORGANIZATION_ID, sides: [ProfileKind.CARRIER], trips })).toEqual([
    { count: 1, kind: 'carrierInTransit' },
    { count: 1, kind: 'carrierWithoutAssignment' },
  ]);
});

it('omits unavailable data and displays genuine zero counts for an empty authorized result', () => {
  const sides = [ProfileKind.CUSTOMER, ProfileKind.CARRIER];

  expect(readNetworkIndicators({ deals: undefined, organizationId: ORGANIZATION_ID, sides, trips: [] })).toEqual([
    { count: 0, kind: 'carrierInTransit' },
    { count: 0, kind: 'carrierWithoutAssignment' },
  ]);
});
