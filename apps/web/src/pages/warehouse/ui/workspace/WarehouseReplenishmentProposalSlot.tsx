import type { ReactElement } from 'react';

import {
  useEffect,
  useId,
  useState,
} from 'react';

import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import {
  AccessButton,
  Button,
  ChunkLoadNotice,
  Skeleton,
  SkeletonGroup,
  useFocusHandoff,
} from '@/shared/ui';

import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useCanViewReplenishmentProposal } from '../../api/useCanViewReplenishmentProposal';
import { replenishmentProposalMessages } from '../../i18n/replenishmentProposalRu';

interface WarehouseReplenishmentProposalSlotProps {
  isInitiallyOpen: boolean;
  productId: string;
  productName: string;
  t: WarehouseWorkTranslate;
  warehouseId: string;
}

const loadProposal = createCachedModuleLoader(() => import('./WarehouseReplenishmentProposal'));

export const WarehouseReplenishmentProposalSlot = ({
  isInitiallyOpen, productId, productName, t: warehouseText, warehouseId,
}: WarehouseReplenishmentProposalSlotProps): null | ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const t = createSectionTranslator(replenishmentProposalMessages);
  const canRead = useCanViewReplenishmentProposal(warehouseId);
  const { load, state } = useChunkLoader(loadProposal);
  const { ref: buttonRef, requestFocus } = useFocusHandoff<HTMLButtonElement>('warehouse-replenishment-proposal');
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const panelId = useId();

  const handleOpen = (): void => {
    setIsOpen(true);
    load();
  };

  const handleClose = (): void => {
    setIsOpen(false);
    requestFocus();
  };

  useEffect(() => {
    if (canRead && isInitiallyOpen) {
      load();
    }
  }, [canRead, isInitiallyOpen, load]);

  if (!canRead) {
    return null;
  }

  return (
    <div className="min-w-0">
      {!isOpen && (
        <AccessButton
          access={{ status: 'allowed' }}
          aria-controls={panelId}
          data-testid="warehouse-replenishment-proposal-open"
          onClick={handleOpen}
          ref={buttonRef}
          variant="secondary"
        >
          {t('proposal.title')}
        </AccessButton>
      )}
      <div hidden={!isOpen} id={panelId}>
        {isOpen && state.kind === 'loaded' && (
          <state.module.WarehouseReplenishmentProposal
            onClose={handleClose}
            productId={productId}
            productName={productName}
            t={warehouseText}
            warehouseId={warehouseId}
          />
        )}
        {isOpen && state.kind === 'failed' && (
          <div className="flex flex-col items-start gap-2">
            <ChunkLoadNotice
              message={baseText('routing.chunkError.message')}
              onRetry={load}
              recovery={state.recovery}
              repeatedMessage={baseText('routing.chunkError.repeated')}
            />
            <Button onClick={handleClose} variant="secondary">{t('proposal.close')}</Button>
          </div>
        )}
        {isOpen && (state.kind === 'loading' || state.kind === 'idle') && (
          <SkeletonGroup isFilled label={baseText('routing.section.loading')}><Skeleton className="h-32 w-full" /></SkeletonGroup>
        )}
      </div>
    </div>
  );
};
