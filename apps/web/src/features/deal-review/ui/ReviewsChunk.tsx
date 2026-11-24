import type {
  ReactElement,
  ReactNode,
} from 'react';

import { useEffect } from 'react';

import type { CachedModuleLoader } from '@/shared/lib/module-loader';

import { useI18n } from '@/shared/i18n';
import { useChunkLoader } from '@/shared/lib/module-loader';
import {
  ChunkLoadNotice,
  Skeleton,
  SkeletonGroup,
  useDelayedVisibility,
} from '@/shared/ui';

interface ReviewsChunkProps<TModule> {
  children: (reviewsModule: TModule) => ReactNode;
  fallbackActions?: ReactNode | undefined;
  loader: CachedModuleLoader<TModule>;
}

export function ReviewsChunk<TModule>({ children, fallbackActions, loader }: ReviewsChunkProps<TModule>): ReactElement {
  const { t } = useI18n();
  const { load, state } = useChunkLoader(loader);
  const isLoading = state.kind === 'idle' || state.kind === 'loading';
  const isSkeletonFilled = useDelayedVisibility(isLoading);

  useEffect(() => {
    load();
  }, [load]);

  if (state.kind === 'loaded') {
    return <>{children(state.module)}</>;
  }
  if (state.kind === 'failed') {
    return (
      <>
        <ChunkLoadNotice
          message={t('routing.chunkError.message')}
          onRetry={load}
          recovery={state.recovery}
          repeatedMessage={t('routing.chunkError.repeated')}
        />
        {fallbackActions}
      </>
    );
  }

  return (
    <>
      <SkeletonGroup isFilled={isSkeletonFilled} label={t('routing.section.loading')}>
        <Skeleton className="h-16" />
      </SkeletonGroup>
      {fallbackActions}
    </>
  );
}
