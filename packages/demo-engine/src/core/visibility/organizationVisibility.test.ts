import { create } from '@bufbuild/protobuf';
import {
  OrganizationLogoSchema,
  OrganizationSchema,
  ProfileKind,
} from '@skladburg/contracts/organization/v1/organization';
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  createSeedSnapshot,
  SeedOrganizationId,
  SeedSphereId,
} from '../seed/index';
import { createEngineState } from '../state/index';
import {
  getVisibleOrganization,
  isOrganizationVerified,
  isProfileVerified,
  MIN_SHOWCASE_VERIFICATION_LEVEL,
  projectOrganizationForShowcase,
} from './organizationVisibility';

const { read } = createEngineState(createSeedSnapshot());
const UNKNOWN_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

describe('isOrganizationVerified', () => {
  it('is true when at least one profile has a verification level of 1 or more', () => {
    const organization = create(OrganizationSchema, {
      profiles: [{ kind: ProfileKind.SUPPLIER, verificationLevel: 0 }, { kind: ProfileKind.CARRIER, verificationLevel: 1 }],
    });

    expect(isOrganizationVerified(organization)).toBe(true);
  });

  it('is false when every profile is unverified or there are no profiles', () => {
    const unverified = create(OrganizationSchema, { profiles: [{ kind: ProfileKind.SUPPLIER, verificationLevel: 0 }] });

    expect(isOrganizationVerified(unverified)).toBe(false);
    expect(isOrganizationVerified(create(OrganizationSchema))).toBe(false);
  });
});

describe('isProfileVerified', () => {
  it('is true when the profile of the kind is exactly at the verification threshold', () => {
    const organization = create(OrganizationSchema, {
      profiles: [{ kind: ProfileKind.CUSTOMER, verificationLevel: MIN_SHOWCASE_VERIFICATION_LEVEL }],
    });

    expect(isProfileVerified(organization, ProfileKind.CUSTOMER)).toBe(true);
  });

  it('is false when the profile of the kind is below the threshold', () => {
    const organization = create(OrganizationSchema, {
      profiles: [{ kind: ProfileKind.CUSTOMER, verificationLevel: MIN_SHOWCASE_VERIFICATION_LEVEL - 1 }],
    });

    expect(isProfileVerified(organization, ProfileKind.CUSTOMER)).toBe(false);
  });

  it('is false when only a profile of another kind is verified', () => {
    const organization = create(OrganizationSchema, {
      profiles: [{ kind: ProfileKind.CUSTOMER, verificationLevel: 0 }, { kind: ProfileKind.CARRIER, verificationLevel: 1 }],
    });

    expect(isOrganizationVerified(organization)).toBe(true);
    expect(isProfileVerified(organization, ProfileKind.CUSTOMER)).toBe(false);
  });

  it('is false when the organization has no profile of the kind', () => {
    expect(isProfileVerified(create(OrganizationSchema), ProfileKind.CUSTOMER)).toBe(false);
  });
});

describe('projectOrganizationForShowcase', () => {
  it('keeps the id, the name, the profiles and the spheres and blanks the legal details', () => {
    const organization = read.get('organizations', SeedOrganizationId.SUPPLIER_4);

    expect(organization).toBeDefined();

    const projection = projectOrganizationForShowcase(read, create(OrganizationSchema, organization));

    expect(projection.id).toBe(SeedOrganizationId.SUPPLIER_4);
    expect(projection.name).toBe('Серый камень');
    expect(projection.profiles.map(profile => profile.kind)).toEqual([ProfileKind.SUPPLIER, ProfileKind.CARRIER]);
    expect(projection.sphereIds).toEqual([SeedSphereId.CEMENT_AND_CONCRETE]);
    expect([projection.legalName, projection.inn, projection.kpp, projection.ogrn]).toEqual(['', '', '', '']);
  });

  it('copies the logo without sharing the object with the source', () => {
    const organization = create(OrganizationSchema, {
      logo: create(OrganizationLogoSchema, { darkUrl: 'dark.svg', lightUrl: 'light.svg' }),
    });
    const projection = projectOrganizationForShowcase(read, organization);

    expect(projection.logo).toEqual(organization.logo);
    expect(projection.logo).not.toBe(organization.logo);
  });

  it('leaves the logo out when the organization has none', () => {
    expect(projectOrganizationForShowcase(read, create(OrganizationSchema)).logo).toBeUndefined();
  });
});

describe('getVisibleOrganization', () => {
  it('returns the full record of the own organization', () => {
    const organization = getVisibleOrganization(read, SeedOrganizationId.CUSTOMER_1, SeedOrganizationId.CUSTOMER_1);

    expect(organization?.inn).not.toBe('');
  });

  it('returns the own record even when the organization is not verified', () => {
    const organization = getVisibleOrganization(read, SeedOrganizationId.SUPPLIER_5, SeedOrganizationId.SUPPLIER_5);

    expect(organization?.legalName).not.toBe('');
  });

  it('returns the own logo together with the own full record, even when the organization is not verified', () => {
    const organization = getVisibleOrganization(read, SeedOrganizationId.SUPPLIER_5, SeedOrganizationId.SUPPLIER_5);

    expect(organization?.logo?.lightUrl).toBe('logos/supplier-5-light.svg');
    expect(organization?.logo?.darkUrl).toBe('logos/supplier-5-dark.svg');
  });

  it('returns the logo of another verified organization to a verified viewer', () => {
    const organization = getVisibleOrganization(read, SeedOrganizationId.CUSTOMER_1, SeedOrganizationId.SUPPLIER_2);

    expect(organization?.logo?.lightUrl).toBe('logos/supplier-2-light.svg');
    expect(organization?.logo?.darkUrl).toBe('logos/supplier-2-dark.svg');
  });

  it('returns the showcase projection of another verified organization to a verified viewer', () => {
    const organization = getVisibleOrganization(read, SeedOrganizationId.CUSTOMER_1, SeedOrganizationId.SUPPLIER_2);

    expect(organization?.id).toBe(SeedOrganizationId.SUPPLIER_2);
    expect(organization?.name).toBe('Белое поле');
    expect(organization?.inn).toBe('');
  });

  it('hides another organization that is not verified', () => {
    expect(getVisibleOrganization(read, SeedOrganizationId.CUSTOMER_1, SeedOrganizationId.SUPPLIER_5)).toBeUndefined();
  });

  it('hides every other organization from a viewer that is not verified', () => {
    expect(getVisibleOrganization(read, SeedOrganizationId.SUPPLIER_5, SeedOrganizationId.CUSTOMER_1)).toBeUndefined();
  });

  it('returns nothing for an organization that does not exist', () => {
    expect(getVisibleOrganization(read, SeedOrganizationId.CUSTOMER_1, UNKNOWN_ID)).toBeUndefined();
  });

  it('returns nothing when the viewing organization does not exist', () => {
    expect(getVisibleOrganization(read, UNKNOWN_ID, SeedOrganizationId.CUSTOMER_1)).toBeUndefined();
  });
});
