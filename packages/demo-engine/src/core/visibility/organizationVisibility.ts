import {
  clone,
  create,
} from '@bufbuild/protobuf';
import {
  type Organization,
  type OrganizationLogo,
  OrganizationLogoSchema,
  type OrganizationProfile,
  OrganizationProfileSchema,
  OrganizationSchema,
  type ProfileKind,
} from '@skladburg/contracts/organization/v1/organization';

import type { IStateReader } from '../state/index';

import { effectiveVerificationLevel } from '../state/ratingRecords';

export const MIN_SHOWCASE_VERIFICATION_LEVEL = 1;

export const isOrganizationVerified = (organization: Organization): boolean =>
  organization.profiles.some(profile => profile.verificationLevel >= MIN_SHOWCASE_VERIFICATION_LEVEL);

export const isProfileVerified = (organization: Organization, kind: ProfileKind): boolean =>
  organization.profiles.some(profile => profile.kind === kind && profile.verificationLevel >= MIN_SHOWCASE_VERIFICATION_LEVEL);

export const cloneOrganizationLogo = (organization: Organization): OrganizationLogo | undefined =>
  organization.logo === undefined ? undefined : clone(OrganizationLogoSchema, organization.logo);

export const projectOrganizationProfiles = (read: IStateReader, organization: Organization): OrganizationProfile[] =>
  organization.profiles.map((profile) => {
    const projected = clone(OrganizationProfileSchema, profile);
    projected.verificationLevel = effectiveVerificationLevel(read, organization.id, profile.kind, profile.verificationLevel);
    return projected;
  });

export const projectOrganizationForShowcase = (read: IStateReader, organization: Organization): Organization =>
  create(OrganizationSchema, {
    id: organization.id,
    logo: cloneOrganizationLogo(organization),
    name: organization.name,
    profiles: projectOrganizationProfiles(read, organization),
    sphereIds: [...organization.sphereIds],
  });

export const isOrganizationVisibleToViewer = (
  read: IStateReader,
  viewerOrganizationId: string,
  target: Organization,
): boolean => {
  if (viewerOrganizationId === target.id) {
    return true;
  }

  const viewer = read.get('organizations', viewerOrganizationId);

  return viewer !== undefined && isOrganizationVerified(viewer) && isOrganizationVerified(target);
};

export const getVisibleOrganization = (
  read: IStateReader,
  viewerOrganizationId: string,
  targetOrganizationId: string,
): Organization | undefined => {
  const target = read.get('organizations', targetOrganizationId);

  if (target === undefined) {
    return undefined;
  }
  if (viewerOrganizationId === targetOrganizationId) {
    return { ...target, profiles: projectOrganizationProfiles(read, target) };
  }

  return isOrganizationVisibleToViewer(read, viewerOrganizationId, target) ? projectOrganizationForShowcase(read, target) : undefined;
};
