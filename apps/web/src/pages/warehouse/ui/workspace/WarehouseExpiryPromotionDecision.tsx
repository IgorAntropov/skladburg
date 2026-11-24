import type { WarehouseExpiryPromotionRisk } from '@skladburg/contracts/wms/v1/expiry_promotion';
import type { ReactElement } from 'react';

import { ExpiryPromotionDecision } from '@skladburg/contracts/wms/v1/expiry_promotion';

import { useCommandAccess } from '@/entities/session';
import { useI18n } from '@/shared/i18n';
import {
  ActionButton,
  CommandErrorNotice,
} from '@/shared/ui';

import { useDecideExpiryPromotion } from '../../api/useDecideExpiryPromotion';
import { expiryPromotionsMessages } from '../../i18n/expiryPromotionsRu';

interface WarehouseExpiryPromotionDecisionProps {
  isRefreshing: boolean;
  item: WarehouseExpiryPromotionRisk;
  onDecided: () => void;
  onTermsChanged: () => void;
  warehouseId: string;
}

export const WarehouseExpiryPromotionDecision = ({
  isRefreshing, item, onDecided, onTermsChanged, warehouseId,
}: WarehouseExpiryPromotionDecisionProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const t = createSectionTranslator(expiryPromotionsMessages);
  const request = {
    batchId: item.batchId, expectedVersion: item.decisionVersion, proposalToken: item.offer?.proposalToken ?? '', warehouseId,
  };
  const approve = useDecideExpiryPromotion({ ...request, decision: ExpiryPromotionDecision.APPROVED }, onDecided, onTermsChanged);
  const reject = useDecideExpiryPromotion({ ...request, decision: ExpiryPromotionDecision.REJECTED }, onDecided, onTermsChanged);
  const access = useCommandAccess(approve.method, { kind: 'organization' });
  const isDisabled = isRefreshing || approve.isPending || reject.isPending;

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-sm text-on-panel-muted">{t('expiryPromotions.approvalHint')}</p>
      <div className="flex flex-wrap gap-2">
        <ActionButton
          access={access}
          command={approve}
          data-testid="warehouse-expiry-promotion-approve"
          errorPlacement="external"
          isDisabled={isDisabled}
        >
          {t('expiryPromotions.approve')}
        </ActionButton>
        <ActionButton
          access={access}
          command={reject}
          data-testid="warehouse-expiry-promotion-reject"
          errorPlacement="external"
          isDisabled={isDisabled}
          variant="secondary"
        >
          {t('expiryPromotions.reject')}
        </ActionButton>
      </div>
      <CommandErrorNotice command={approve} />
      <CommandErrorNotice command={reject} />
    </div>
  );
};
