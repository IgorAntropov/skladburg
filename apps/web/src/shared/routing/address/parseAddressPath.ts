import type {
  AppAddressValue,
  AppSectionValue,
  ObjectTypeValue,
} from './addressTypes';

import {
  APP_SECTIONS,
  OBJECT_ROUTES,
  OBJECT_TYPES,
} from './addressTypes';

const OBJECT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const UUID_PATTERN = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu;

const findSection = (segment: string): AppSectionValue | undefined => {
  return APP_SECTIONS.find(section => section === segment);
};

const findObjectType = (segment: string): ObjectTypeValue | undefined => {
  return OBJECT_TYPES.find(type => OBJECT_ROUTES[type].segment === segment);
};

export const parseAddressPath = (path: string): AppAddressValue | undefined => {
  if (path === '/') {
    return { kind: 'home' };
  }

  if (!path.startsWith('/')) {
    return undefined;
  }

  const trimmedPath = path.endsWith('/') ? path.slice(0, -1) : path;
  const segments = trimmedPath.slice(1).split('/');
  const [firstSegment = '', secondSegment, thirdSegment, fourthSegment] = segments;

  if (segments.length === 1) {
    const section = findSection(firstSegment);

    return section === undefined ? undefined : { kind: 'section', section };
  }

  if (segments.length === 4 && firstSegment === 'warehouses' && thirdSegment === 'replenishment'
    && secondSegment !== undefined && fourthSegment !== undefined && UUID_PATTERN.test(secondSegment) && UUID_PATTERN.test(fourthSegment)) {
    return { kind: 'object', object: { id: secondSegment, replenishmentProductId: fourthSegment, type: 'warehouse' } };
  }

  if (segments.length !== 2 || secondSegment === undefined || !OBJECT_ID_PATTERN.test(secondSegment)) {
    return undefined;
  }

  const type = findObjectType(firstSegment);

  return type === undefined ? undefined : { kind: 'object', object: { id: secondSegment, type } };
};
