import type { ReactElement } from 'react';

import { loadOrganizationReviews } from '@/features/deal-review';
import { useI18n } from '@/shared/i18n';
import { Skeleton } from '@/shared/ui';

import { NetworkChunkSlot } from '../NetworkChunkSlot';
import { OrganizationRating } from '../organization-rating/OrganizationRating';

interface OrganizationReputationProps {
  organizationId: string;
}

export const OrganizationReputation = ({ organizationId }: OrganizationReputationProps): ReactElement => {
  const { t } = useI18n();

  return (
    <>
      <OrganizationRating organizationId={organizationId} />
      <NetworkChunkSlot
        loader={loadOrganizationReviews}
        loadingLabel={t('routing.section.loading')}
        skeleton={<Skeleton className="h-16" />}
      >
        {({ OrganizationReviews }) => <OrganizationReviews organizationId={organizationId} />}
      </NetworkChunkSlot>
    </>
  );
};
