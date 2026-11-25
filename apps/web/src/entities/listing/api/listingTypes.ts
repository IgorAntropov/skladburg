import type { OwnListing } from '@skladburg/contracts/catalog/v1/catalog';
import type { ShowcaseListing } from '@skladburg/contracts/catalog/v1/showcase';

import type { PageValue } from '@/shared/api';

export type OwnListingsPageValue = PageValue<OwnListing>;

export interface ShowcaseListParamsValue {
  query: string;
  rankByRating?: boolean | undefined;
  sphereId: string;
  toWarehouseId: string;
}

export type ShowcasePageValue = PageValue<ShowcaseListing>;
