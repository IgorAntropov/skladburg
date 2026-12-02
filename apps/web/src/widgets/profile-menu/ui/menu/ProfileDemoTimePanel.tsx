import type {
  KeyboardEvent,
  ReactElement,
} from 'react';

import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { IDemoControl } from '@/shared/api';

import { useCommandAccess } from '@/entities/session';
import {
  createWorldClockQueryOptions,
  readWorldClock,
  useApiClient,
  useCommand,
  useWorldClockMinute,
} from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  ActionButton,
  CommandErrorNotice,
  ErrorNotice,
  IconButton,
  Skeleton,
  SkeletonGroup,
} from '@/shared/ui';

import { createAdvanceDemoTime } from '../../api/createAdvanceDemoTime';
import { demoTimeCatalog } from '../../i18n/demoTimeRu';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const STEPS = [
  { id: '5-minutes', label: 'demoTime.step.fiveMinutes', ms: 5 * MINUTE_MS },
  { id: '1-hour', label: 'demoTime.step.oneHour', ms: HOUR_MS },
  { id: '12-hours', label: 'demoTime.step.twelveHours', ms: 12 * HOUR_MS },
  { id: '24-hours', label: 'demoTime.step.twentyFourHours', ms: 24 * HOUR_MS },
] as const;

type DemoTimeStepValue = typeof STEPS[number];

interface ProfileDemoTimePanelProps {
  onClose: () => void;
  timeControl: NonNullable<IDemoControl['time']>;
}

export const ProfileDemoTimePanel = ({ onClose, timeControl }: ProfileDemoTimePanelProps): ReactElement => {
  const { createSectionTranslator, formatDateTime, t, userTimeZone } = useI18n();
  const client = useApiClient();
  const access = useCommandAccess();
  const clock = useQuery({ ...createWorldClockQueryOptions(client), refetchOnMount: 'always' });
  const worldTimeMs = useWorldClockMinute(clock.data);
  const titleId = useId();
  const hintId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const inFlightStep = useRef<DemoTimeStepValue | undefined>(undefined);
  const [lastStep, setLastStep] = useState<DemoTimeStepValue | undefined>(undefined);
  const [isAdvanced, setIsAdvanced] = useState(false);

  const translate = createSectionTranslator(demoTimeCatalog);
  const currentTime = worldTimeMs === undefined
    ? undefined
    : formatDateTime(worldTimeMs, {
        format: { day: 'numeric', hour: '2-digit', minute: '2-digit', month: 'long' }, timeZone: userTimeZone,
      });
  const advanceTime = useMemo(() => createAdvanceDemoTime(timeControl, async () => {
    const reading = await readWorldClock(client);

    return reading.snapshot.worldTimeMs;
  }), [client, timeControl]);

  const command = useCommand({
    execute: async (key): Promise<void> => {
      const step = inFlightStep.current;
      if (step === undefined) {
        throw new Error('demo_time_step_missing');
      }

      try {
        await advanceTime(step.ms, key);
      }
      finally {
        inFlightStep.current = undefined;
      }
    },
    mutationKey: ['demo', 'advance-time'],
    onSuccess: () => {
      setIsAdvanced(true);
    },
  });

  const handleAdvance = (step: DemoTimeStepValue): void => {
    if (inFlightStep.current !== undefined) {
      return;
    }

    inFlightStep.current = step;
    setLastStep(step);
    setIsAdvanced(false);
    command.run();
  };

  const handleClockRetry = (): void => {
    void clock.refetch();
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  };

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <div
      aria-describedby={hintId}
      aria-labelledby={titleId}
      className="flex w-72 max-w-full flex-col gap-3"
      data-testid="demo-time-panel"
      onKeyDown={handlePanelKeyDown}
      role="group"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-medium" id={titleId}>{translate('demoTime.title')}</h2>
        <IconButton
          data-testid="demo-time-close"
          icon={<X aria-hidden className="size-4" />}
          label={translate('demoTime.close')}
          onClick={onClose}
          ref={closeRef}
          variant="ghost"
        />
      </div>
      {worldTimeMs === undefined
        ? clock.isError
          ? <ErrorNotice error={clock.error} onRetry={handleClockRetry} />
          : <SkeletonGroup isFilled label={t('clock.loading')}><Skeleton className="h-5 w-32" /></SkeletonGroup>
        : (
            <time className="font-medium tabular-nums" data-testid="demo-time-current" dateTime={new Date(worldTimeMs).toISOString()}>
              {currentTime}
            </time>
          )}
      <p className="text-sm text-on-panel-muted" id={hintId}>{translate('demoTime.hint')}</p>
      <div className="flex flex-wrap gap-2">
        {STEPS.map((step) => {
          const isLastStep = lastStep === step;

          return (
            <ActionButton
              access={access}
              command={{
                ...command,
                apiError: isLastStep ? command.apiError : undefined,
                isPending: isLastStep && command.isPending,
                run: () => {
                  handleAdvance(step);
                },
              }}
              data-testid={`demo-time-advance-${step.id}`}
              errorPlacement="external"
              isDisabled={worldTimeMs === undefined || (command.isPending && !isLastStep)}
              key={step.id}
              pendingLabel={translate('demoTime.pending')}
              variant="secondary"
            >
              {translate(step.label)}
            </ActionButton>
          );
        })}
      </div>
      <CommandErrorNotice command={command} />
      {isAdvanced && <p className="text-sm" role="status">{translate('demoTime.done')}</p>}
    </div>
  );
};
