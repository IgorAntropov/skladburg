import type {
  ReactElement,
  Ref,
  RefCallback,
} from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import {
  Building2,
  Clock,
  RotateCcw,
  Truck,
  UserRound,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import type { AppSectionValue } from '@/shared/routing';

import { useCan } from '@/entities/session';
import { useRequisitesView } from '@/features/edit-requisites';
import {
  InstallAppMenuItem,
  useIsInstallAppAvailable,
} from '@/features/install-app';
import {
  useIsDemoResetAvailable,
  useIsDemoResetPending,
} from '@/features/reset-demo';
import { GraphicsMenuRadioGroup } from '@/features/scene-settings';
import { PersonaMenuGroups } from '@/features/switch-persona';
import { ThemeMenuRadioGroup } from '@/features/switch-theme';
import {
  useActingContext,
  useDemoControl,
  useDemoScenario,
  WAREHOUSE_YARD_MORNING,
} from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { useViewportClass } from '@/shared/lib/viewport';
import {
  useNavigate,
  useRequestLeave,
} from '@/shared/routing';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui';

import { demoScenarioCatalog } from '../../i18n/demoScenarioRu';
import { demoTimeCatalog } from '../../i18n/demoTimeRu';
import { mergeRefs } from '../../lib/mergeRefs';
import { MORNING_YARD_PATH } from '../../lib/morningYardPath';
import { PROFILE_MENU_FOCUS_KEY } from '../../lib/profileMenuFocusKey';
import { ProfileButton } from '../ProfileButton';
import { ProfileDemoTimePanel } from './ProfileDemoTimePanel';
import { ProfileMenuHeader } from './ProfileMenuHeader';
import { ProfilePlateLayer } from './ProfilePlateLayer';
import { ProfileSections } from './ProfileSections';

export { ProfileInstallInstructionsLayer } from './ProfileInstallInstructionsLayer';
export { ProfileMyProfileLayer } from './ProfileMyProfileLayer';
export { ProfileResetConfirmLayer } from './ProfileResetConfirmLayer';

const MENU_ITEM_SELECTOR = '[role^="menuitem"]';

const MENU_ROOT_CLASS_NAME
  = 'flex max-h-[calc(var(--radix-dropdown-menu-content-available-height)-0.875rem)] flex-col overflow-y-auto overscroll-contain';

const MENU_FIXED_PART_CLASS_NAME = 'shrink-0';

const MENU_SCROLL_PART_CLASS_NAME = [
  'min-h-44 flex-auto overflow-y-auto overscroll-contain scroll-shadow-y',
  '[&_[role=menuitemradio]]:py-1',
].join(' ');

export interface ProfileMenuProps {
  buttonRef: Ref<HTMLButtonElement> | undefined;
  currentSection: AppSectionValue | undefined;
  isFirstItemFocused: boolean;
  isOpen: boolean;
  onInstallInstructionsRequest: () => void;
  onMyProfileRequest: () => void;
  onOpenChange: (isOpen: boolean) => void;
  onResetRequest: () => void;
  sections: readonly AppSectionValue[];
}

interface ProfileMenuItemsProps extends Omit<ProfileMenuProps, 'buttonRef' | 'isOpen' | 'onOpenChange'> {
  hasScenarioChangeFailed: boolean;
  onDemoTimeRequest: (() => void) | undefined;
  onScenarioChangeFailure: () => void;
}

const focusFirstMenuItem = (root: HTMLElement): void => {
  for (const item of root.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)) {
    item.focus();

    if (document.activeElement === item) {
      return;
    }
  }
};

const ProfileMenuItems = ({
  currentSection,
  hasScenarioChangeFailed,
  isFirstItemFocused,
  onDemoTimeRequest,
  onInstallInstructionsRequest,
  onMyProfileRequest,
  onResetRequest,
  onScenarioChangeFailure,
  sections,
}: ProfileMenuItemsProps): ReactElement => {
  const { createSectionTranslator, t } = useI18n();
  const demoControl = useDemoControl();
  const demoScenario = useDemoScenario();
  const { organizationId } = useActingContext();
  const canViewNetwork = useCan(PermissionCode.NETWORK_VIEW);
  const navigate = useNavigate();
  const requestLeave = useRequestLeave();
  const { open: openRequisites } = useRequisitesView();
  const viewportClass = useViewportClass();
  const isDemoResetAvailable = useIsDemoResetAvailable();
  const isInstallAppAvailable = useIsInstallAppAvailable();
  const rootRef = useRef<HTMLDivElement>(null);

  const isDemoActive = demoControl !== undefined;
  const isSectionsShown = viewportClass === 'phone' && sections.length > 0;
  const isScrollPartShown = isSectionsShown || isDemoActive;
  const isSectionsSeparatorShown = isSectionsShown && isDemoActive;
  const canChangeScenario = isDemoActive && demoScenario !== undefined;
  const isMorningYardActive = demoScenario?.current === WAREHOUSE_YARD_MORNING;
  const isServicePartShown = isInstallAppAvailable || isDemoResetAvailable || canChangeScenario || onDemoTimeRequest !== undefined;
  const scenarioText = createSectionTranslator(demoScenarioCatalog);
  const timeText = createSectionTranslator(demoTimeCatalog);

  const handleMyProfileSelect = (): void => {
    console.log('> ProfileMenu -> handleMyProfileSelect:', {});
    onMyProfileRequest();
  };

  const handleMyCompanySelect = (): void => {
    console.log('> ProfileMenu -> handleMyCompanySelect:', { organizationId });

    if (organizationId === undefined) {
      return;
    }

    navigate({ kind: 'object', object: { id: organizationId, type: 'organization' } });
    openRequisites();
  };

  const handleResetSelect = (): void => {
    console.log('> ProfileMenu -> handleResetSelect:', {});
    onResetRequest();
  };

  const handleScenarioSelect = (event: Event): void => {
    if (demoScenario === undefined) {
      return;
    }

    const nextScenario = isMorningYardActive ? undefined : WAREHOUSE_YARD_MORNING;
    const path = isMorningYardActive ? '/' : MORNING_YARD_PATH;
    requestLeave(() => {
      if (!demoScenario.change(nextScenario, path)) {
        event.preventDefault();
        onScenarioChangeFailure();
      }
    }, 'all');
  };

  useEffect(() => {
    if (isFirstItemFocused && rootRef.current !== null) {
      focusFirstMenuItem(rootRef.current);
    }
  }, [isFirstItemFocused]);

  return (
    <div className={MENU_ROOT_CLASS_NAME} ref={rootRef}>
      <div className={MENU_FIXED_PART_CLASS_NAME}>
        <ProfileMenuHeader />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleMyProfileSelect} testId="profile-menu-my-profile">
          <UserRound aria-hidden className="size-4 shrink-0 text-on-panel-muted" />
          {t('profile.myProfile.menuItem')}
        </DropdownMenuItem>
        {canViewNetwork && (
          <DropdownMenuItem onSelect={handleMyCompanySelect} testId="profile-menu-my-company">
            <Building2 aria-hidden className="size-4 shrink-0 text-on-panel-muted" />
            {t('profile.myCompany.menuItem')}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
      </div>
      {isScrollPartShown && (
        <>
          <div className={MENU_SCROLL_PART_CLASS_NAME}>
            {isSectionsShown && <ProfileSections currentSection={currentSection} sections={sections} />}
            {isSectionsSeparatorShown && <DropdownMenuSeparator />}
            {isDemoActive && <PersonaMenuGroups focusKey={PROFILE_MENU_FOCUS_KEY} />}
          </div>
          <DropdownMenuSeparator />
        </>
      )}
      <div className={MENU_FIXED_PART_CLASS_NAME}>
        <DropdownMenuLabel>{t('theme.label')}</DropdownMenuLabel>
        <ThemeMenuRadioGroup />
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('graphics.label')}</DropdownMenuLabel>
        <GraphicsMenuRadioGroup />
        {isServicePartShown && (
          <>
            <DropdownMenuSeparator />
            <InstallAppMenuItem onInstructionsRequest={onInstallInstructionsRequest} />
            {canChangeScenario && (
              <DropdownMenuItem
                onSelect={handleScenarioSelect}
                testId={isMorningYardActive ? 'profile-menu-yard-morning-exit' : 'profile-menu-yard-morning'}
              >
                <Truck aria-hidden className="size-4 shrink-0 text-on-panel-muted" />
                {scenarioText(isMorningYardActive ? 'demoScenario.exit' : 'demoScenario.morningYard')}
              </DropdownMenuItem>
            )}
            {hasScenarioChangeFailed && (
              <p className="px-3 py-1 text-sm" role="alert">{scenarioText('demoScenario.failed')}</p>
            )}
            {onDemoTimeRequest !== undefined && (
              <DropdownMenuItem onSelect={onDemoTimeRequest} testId="profile-menu-demo-time">
                <Clock aria-hidden className="size-4 shrink-0 text-on-panel-muted" />
                {timeText('demoTime.menuItem')}
              </DropdownMenuItem>
            )}
            {isDemoResetAvailable && (
              <DropdownMenuItem onSelect={handleResetSelect} testId="profile-menu-reset">
                <RotateCcw aria-hidden className="size-4 shrink-0 text-on-panel-muted" />
                {isMorningYardActive ? scenarioText('demoScenario.reset.menuItem') : t('demo.reset.menuItem')}
              </DropdownMenuItem>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const ProfileMenu = ({
  buttonRef,
  isOpen,
  onOpenChange,
  ...itemsProps
}: ProfileMenuProps): ReactElement => {
  const { t } = useI18n();
  const timeControl = useDemoControl()?.time;
  const isResetPending = useIsDemoResetPending();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [hasScenarioChangeFailed, setHasScenarioChangeFailed] = useState(false);
  const [isTimeRequested, setIsTimeRequested] = useState(false);
  const [isTimeShown, setIsTimeShown] = useState(false);

  const combinedButtonRef = useCallback<RefCallback<HTMLButtonElement>>(
    current => mergeRefs(buttonRef, triggerRef)(current),
    [buttonRef],
  );
  const isDemoTimeAvailable = timeControl?.getEpoch() !== undefined;

  const handleOpenChange = (nextIsOpen: boolean): void => {
    console.log('> ProfileMenu -> handleOpenChange:', { isResetPending, nextIsOpen });
    if (nextIsOpen && isResetPending) {
      return;
    }
    if (nextIsOpen) {
      setIsTimeShown(false);
    }
    onOpenChange(nextIsOpen);
  };

  const handleDemoTimeRequest = (): void => {
    setIsTimeRequested(true);
  };

  const handleDemoTimeDismiss = (): void => {
    setIsTimeShown(false);
  };

  const handleDemoTimeClose = (): void => {
    handleDemoTimeDismiss();
    triggerRef.current?.focus();
  };

  const handleScenarioChangeFailure = (): void => {
    setHasScenarioChangeFailed(true);
    onOpenChange(true);
  };

  useEffect(() => {
    if (isOpen || !isTimeRequested) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setIsTimeRequested(false);
      setIsTimeShown(true);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isOpen, isTimeRequested]);

  return (
    <>
      <DropdownMenu onOpenChange={handleOpenChange} open={isOpen}>
        <DropdownMenuTrigger>
          <ProfileButton busyReason={isResetPending ? 'resetting' : undefined} buttonRef={combinedButtonRef} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" label={t('profile.menu.label')} surface="glass" testId="profile-menu" width="profile">
          <ProfileMenuItems
            {...itemsProps}
            hasScenarioChangeFailed={hasScenarioChangeFailed}
            onDemoTimeRequest={isDemoTimeAvailable ? handleDemoTimeRequest : undefined}
            onScenarioChangeFailure={handleScenarioChangeFailure}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      {timeControl !== undefined && (
        <ProfilePlateLayer isShown={isTimeShown} onDismiss={handleDemoTimeDismiss} plateKey="demo-time">
          <ProfileDemoTimePanel onClose={handleDemoTimeClose} timeControl={timeControl} />
        </ProfilePlateLayer>
      )}
    </>
  );
};
