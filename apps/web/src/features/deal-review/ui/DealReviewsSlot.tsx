import type { ReactElement } from 'react';

import { useActingContext } from '@/shared/api';
import { createCachedModuleLoader } from '@/shared/lib/module-loader';

import { ReviewsChunk } from './ReviewsChunk';

const loadDealReviews = createCachedModuleLoader(() => import('./DealReviews'));

interface DealReviewsSlotProps {
  dealId: string;
}

export const DealReviewsSlot = ({ dealId }: DealReviewsSlotProps): null | ReactElement => {
  const { organizationId, userId } = useActingContext();
  if (organizationId === undefined || userId === undefined) {
    return null;
  }

  return (
    <ReviewsChunk loader={loadDealReviews}>
      {({ DealReviews }) => <DealReviews dealId={dealId} key={`${organizationId}:${userId}:${dealId}`} />}
    </ReviewsChunk>
  );
};
