import type { Linter } from 'eslint';

import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import perfectionist from 'eslint-plugin-perfectionist';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

import { localPlugin } from './scripts/eslint/local-plugin.ts';

const scriptFiles: string[] = ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'];
const plainScriptFiles: string[] = ['**/*.{js,jsx,mjs,cjs}'];
const engineCoreFiles: string[] = ['packages/demo-engine/src/core/**/*.ts'];
const engineBoundaryFiles: string[] = ['apps/web/src/**/*.{ts,tsx}'];
const engineBoundaryTestFiles: string[] = ['apps/web/src/**/*.test.{ts,tsx}'];
const engineBoundaryAllowedFiles: string[] = ['apps/web/src/shared/api/transport/demo/**'];
const engineBoundaryAllowedTestFiles: string[] = ['apps/web/src/shared/api/transport/demo/**/*.test.{ts,tsx}'];
const timeZoneExemptFiles: string[] = ['apps/web/src/shared/i18n/**/*.{ts,tsx}', 'apps/web/src/app/bootstrap/**/*.{ts,tsx}'];
const timeZoneExemptTestFiles: string[] = [
  'apps/web/src/shared/i18n/**/*.test.{ts,tsx}',
  'apps/web/src/app/bootstrap/**/*.test.{ts,tsx}',
];
const navigationOwnerFiles: string[] = ['apps/web/src/shared/routing/location/**/*.{ts,tsx}'];
const navigationOwnerTestFiles: string[] = ['apps/web/src/shared/routing/location/**/*.test.{ts,tsx}'];
const rawControlFiles: string[] = ['apps/web/src/**/*.tsx'];
const rawControlExemptFiles: string[] = ['apps/web/src/shared/ui/**', 'apps/web/src/**/*.test.tsx'];
const webTestFiles: string[] = ['apps/web/src/**/*.test.{ts,tsx}'];
const lazyAppFiles: string[] = ['apps/web/src/app/**/*.{ts,tsx}'];
const lazyMountAppFiles: string[] = ['apps/web/src/app/bootstrap/mountApp.tsx'];
const lazyWidgetFiles: string[] = ['apps/web/src/widgets/**/*.{ts,tsx}'];
const lazyProfileMenuFiles: string[] = ['apps/web/src/widgets/profile-menu/**/*.{ts,tsx}'];
const lazyNotificationCenterFiles: string[] = ['apps/web/src/widgets/notification-center/**/*.{ts,tsx}'];
const lazyNotificationCenterPanelChunkFiles: string[] = ['apps/web/src/widgets/notification-center/ui/panel/**/*.{ts,tsx}'];
const lazyNotificationCenterReporterChunkFiles: string[] = ['apps/web/src/widgets/notification-center/ui/reporter/**/*.{ts,tsx}'];
const lazyAssistantStartupFiles: string[] = [
  'apps/web/src/widgets/assistant/index.ts',
  'apps/web/src/widgets/assistant/ui/AssistantLauncher.tsx',
  'apps/web/src/widgets/assistant/ui/loadAssistantHost.ts',
];
const lazySupportChatStartupFiles: string[] = [
  'apps/web/src/widgets/support-chat/index.ts',
  'apps/web/src/widgets/support-chat/ui/SupportChatLauncher.tsx',
  'apps/web/src/widgets/support-chat/ui/loadSupportChat.ts',
];
const lazyNotificationCenterChunkFiles: string[] = [
  ...lazyNotificationCenterPanelChunkFiles,
  ...lazyNotificationCenterReporterChunkFiles,
];
const lazyProfileMenuOnlyChunkFiles: string[] = ['apps/web/src/widgets/profile-menu/ui/menu/**/*.{ts,tsx}'];
const lazyProfilePlateChunkFiles: string[] = ['apps/web/src/widgets/profile-menu/ui/my-profile/**/*.{ts,tsx}'];
const lazyProfileMenuChunkFiles: string[] = [...lazyProfileMenuOnlyChunkFiles, ...lazyProfilePlateChunkFiles];
const motionSegmentFiles: string[] = ['apps/web/src/shared/lib/motion/**/*.{ts,tsx}'];
const motionSegmentTestFiles: string[] = ['apps/web/src/shared/lib/motion/**/*.test.{ts,tsx}'];
const formSegmentFiles: string[] = ['apps/web/src/shared/lib/form/**/*.{ts,tsx}'];
const formSegmentTestFiles: string[] = ['apps/web/src/shared/lib/form/**/*.test.{ts,tsx}'];
const lazyProfileMenuChunkTestFiles: string[] = [
  'apps/web/src/widgets/profile-menu/ui/menu/**/*.test.{ts,tsx}',
  'apps/web/src/widgets/profile-menu/ui/my-profile/**/*.test.{ts,tsx}',
];
const lazyCreateWarehouseFormFiles: string[] = [
  'apps/web/src/features/create-warehouse/api/form/**/*.{ts,tsx}',
  'apps/web/src/features/create-warehouse/ui/form/**/*.{ts,tsx}',
];
const lazyCreateWarehouseFormTestFiles: string[] = [
  'apps/web/src/features/create-warehouse/api/form/**/*.test.{ts,tsx}',
  'apps/web/src/features/create-warehouse/ui/form/**/*.test.{ts,tsx}',
];
const lazyWarehouseReceiveFormFiles = [
  'apps/web/src/pages/warehouse/api/useReceiveUnitForm.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReceiveForm.tsx',
];
const lazyWarehouseInitializeFormFiles = [
  'apps/web/src/pages/warehouse/api/useInitializeWarehouseLayoutForm.ts',
  'apps/web/src/pages/warehouse/ui/layout/WarehouseLayoutInitializeForm.tsx',
];
const lazyWarehouseReceivingLayoutFormFiles = [
  'apps/web/src/pages/warehouse/api/useConfigureWarehouseReceivingLayoutForm.ts',
  'apps/web/src/pages/warehouse/ui/layout/WarehouseReceivingLayoutDockFields.tsx',
  'apps/web/src/pages/warehouse/ui/layout/WarehouseReceivingLayoutForm.tsx',
];
const lazyWarehouseYardPolicyFiles = [
  'apps/web/src/pages/warehouse/api/useYardQueuePolicy.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseYardPolicyEditor.tsx',
];
const lazyWarehouseSupplyPolicyFiles = [
  'apps/web/src/pages/warehouse/api/useReplenishmentPolicy.ts',
  'apps/web/src/pages/warehouse/api/useReplenishmentPolicyPartners.ts',
  'apps/web/src/pages/warehouse/model/replenishmentPolicyForm.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentAutoApproval.tsx',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentPolicy.tsx',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentPolicyForm.tsx',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentPolicyValues.tsx',
];
const lazyWarehouseReplenishmentProposalFiles = [
  'apps/web/src/pages/warehouse/api/useApproveReplenishmentProposal.ts',
  'apps/web/src/pages/warehouse/api/useReplenishmentProposal.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentApproval.tsx',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseReplenishmentProposal.tsx',
];
const lazyWarehouseExpiryPromotionFiles = [
  'apps/web/src/pages/warehouse/api/useDecideExpiryPromotion.ts',
  'apps/web/src/pages/warehouse/api/useWarehouseExpiryPromotions.ts',
  'apps/web/src/pages/warehouse/i18n/expiryPromotionsRu.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseExpiryPromotionDecision.tsx',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseExpiryPromotions.tsx',
];
const lazyWarehouseYardDispatchFormFiles = [
  'apps/web/src/pages/warehouse/api/useYardDispatchForm.ts',
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseYardDispatchForm.tsx',
];
const lazyWarehouseYardDispatchFiles = [
  ...lazyWarehouseYardDispatchFormFiles,
  'apps/web/src/pages/warehouse/ui/workspace/WarehouseYardDispatch.tsx',
];
const warehousePageFiles = ['apps/web/src/pages/warehouse/**/*.{ts,tsx}'];
const lazyCreateWarehouseFeatureFiles: string[] = ['apps/web/src/features/create-warehouse/**/*.{ts,tsx}'];
const globalSearchFeatureFiles: string[] = ['apps/web/src/features/global-search/**/*.{ts,tsx}'];
const globalSearchPanelFiles: string[] = ['apps/web/src/features/global-search/ui/panel/**/*.{ts,tsx}'];
const globalSearchApiFiles: string[] = ['apps/web/src/features/global-search/api/**/*.{ts,tsx}'];
const maskSegmentFiles: string[] = ['apps/web/src/shared/lib/mask/**/*.{ts,tsx}'];
const maskSegmentTestFiles: string[] = ['apps/web/src/shared/lib/mask/**/*.test.{ts,tsx}'];
const lazyEditRequisitesFormFiles: string[] = [
  'apps/web/src/features/edit-requisites/api/**/*.{ts,tsx}',
  'apps/web/src/features/edit-requisites/config/**/*.{ts,tsx}',
  'apps/web/src/features/edit-requisites/ui/panel/**/*.{ts,tsx}',
];
const lazyEditRequisitesFormTestFiles: string[] = [
  'apps/web/src/features/edit-requisites/api/**/*.test.{ts,tsx}',
  'apps/web/src/features/edit-requisites/config/**/*.test.{ts,tsx}',
  'apps/web/src/features/edit-requisites/ui/panel/**/*.test.{ts,tsx}',
];
const lazyEditRequisitesFeatureFiles: string[] = ['apps/web/src/features/edit-requisites/**/*.{ts,tsx}'];
const lazyCatalogFormFiles: string[] = [
  'apps/web/src/pages/catalog/api/editor/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/api/listing-create/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/api/order/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/api/product-form/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/import/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/listing-create/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/listing-editor/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/order/OrderForm.tsx',
  'apps/web/src/pages/catalog/ui/product-form/**/*.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/sales-terms/**/*.{ts,tsx}',
];
const lazyCatalogFormTestFiles: string[] = [
  'apps/web/src/pages/catalog/api/editor/**/*.test.{ts,tsx}',
  'apps/web/src/pages/catalog/api/order/**/*.test.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/import/**/*.test.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/listing-editor/**/*.test.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/order/**/*.test.{ts,tsx}',
  'apps/web/src/pages/catalog/ui/sales-terms/**/*.test.{ts,tsx}',
];
const garagePageFiles: string[] = ['apps/web/src/pages/carrier-garage/**/*.{ts,tsx}'];
const garageEditorFiles: string[] = [
  'apps/web/src/pages/carrier-garage/api/commands/**/*.{ts,tsx}',
  'apps/web/src/pages/carrier-garage/records/**/*.{ts,tsx}',
  'apps/web/src/pages/carrier-garage/vehicle/**/*.{ts,tsx}',
  'apps/web/src/pages/carrier-garage/ui/GarageEditorSlot.tsx',
];
const lazyDealFormFiles: string[] = [
  'apps/web/src/pages/deals/api/commands/**/*.{ts,tsx}',
  'apps/web/src/pages/deals/ui/inspector/**/*.{ts,tsx}',
];
const lazyDealReviewFormFiles = [
  'apps/web/src/features/deal-review/api/form/usePublishDealReview.ts',
  'apps/web/src/features/deal-review/ui/DealReviewForm.tsx',
];
const transportFormHookFiles: string[] = ['apps/web/src/pages/transport-workspace/api/useTransportWorkspaceForms.ts'];
const transportMoneyFiles: string[] = [
  ...transportFormHookFiles,
  'apps/web/src/pages/transport-workspace/model/transportFormValues.ts',
  'apps/web/src/pages/transport-workspace/ui/TransportCargoDetails.tsx',
  'apps/web/src/pages/transport-workspace/ui/TransportRequestInspector.tsx',
  'apps/web/src/pages/transport-workspace/ui/TransportRequestOffers.tsx',
  'apps/web/src/pages/transport-workspace/ui/TransportTripInspector.tsx',
];
const lazySceneViewportFiles: string[] = ['apps/web/src/widgets/scene-viewport/**/*.{ts,tsx}'];
const lazySceneCameraControlsChunkFiles: string[] = ['apps/web/src/widgets/scene-viewport/ui/controls/**/*.{ts,tsx}'];
const lazyNetworkPageFiles: string[] = ['apps/web/src/pages/network/**/*.{ts,tsx}'];
const networkInspectorChunkFiles: string[] = ['apps/web/src/pages/network/ui/inspector/**/*.{ts,tsx}'];
const networkListChunkFiles: string[] = [
  'apps/web/src/pages/network/ui/sites/**/*.{ts,tsx}',
  'apps/web/src/pages/network/ui/mini-map/**/*.{ts,tsx}',
  'apps/web/src/pages/network/ui/companies/**/*.{ts,tsx}',
  'apps/web/src/pages/network/ui/directory/**/*.{ts,tsx}',
];
const lazyNetworkPageChunkFiles: string[] = [
  ...networkInspectorChunkFiles,
  ...networkListChunkFiles,
  'apps/web/src/pages/network/ui/organization-card/**/*.{ts,tsx}',
];
const networkDirectoryApiFiles: string[] = ['apps/web/src/pages/network/api/directory/**/*.{ts,tsx}'];
const catalogPageFiles: string[] = ['apps/web/src/pages/catalog/**/*.{ts,tsx}'];
const catalogPageApiFiles: string[] = ['apps/web/src/pages/catalog/api/**/*.{ts,tsx}'];
const listingEntityFiles: string[] = ['apps/web/src/entities/listing/**/*.{ts,tsx}'];
const listingEntityApiFiles: string[] = ['apps/web/src/entities/listing/api/**/*.{ts,tsx}'];
const changeAvatarApiFiles: string[] = ['apps/web/src/features/change-avatar/api/**/*.{ts,tsx}'];
const apiClientFiles: string[] = ['apps/web/src/shared/api/client/**/*.{ts,tsx}'];
const sceneSegmentFiles: string[] = ['apps/web/src/**/scene/**', 'apps/web/src/shared/3d/**'];
const lazyWidgetSceneFiles: string[] = ['apps/web/src/widgets/**/scene/**/*.{ts,tsx}'];

interface BoundaryRestrictionValue {
  importPattern: string;
  message: string;
  selectorPattern: string;
}

const engineRestriction: BoundaryRestrictionValue = {
  importPattern: '^@skladburg/demo-engine(/|$)',
  message: 'The demo engine is reachable only through shared/api/transport/demo; take engine types from there',
  selectorPattern: '^@skladburg.demo-engine($|[^-a-z0-9_])',
};

const engineRestrictionForTests: BoundaryRestrictionValue = {
  ...engineRestriction,
  importPattern: '^@skladburg/demo-engine(?!/testing$)(/|$)',
  selectorPattern: '^@skladburg.demo-engine($|[^-a-z0-9_](?!testing$))',
};

const registryRestriction: BoundaryRestrictionValue = {
  importPattern: '^@skladburg/contracts/registry$',
  message: 'The contract registry is for the engine only; importing it here pulls the contract image into the initial bundle',
  selectorPattern: '^@skladburg.contracts.registry$',
};

const motionPackageRestriction: BoundaryRestrictionValue = {
  importPattern: '^motion(/|$)',
  message: 'The animation library is imported only inside shared/lib/motion; take MotionScope, m and AnimatePresence from it '
    + 'in the lazy chunk of the profile menu',
  selectorPattern: '^motion($|[^-a-z0-9_])',
};

const motionSegmentRestriction: BoundaryRestrictionValue = {
  importPattern: '^@/shared/lib/motion(/|$)',
  message: 'shared/lib/motion pulls the animation library into the bundle; use it only in the lazy chunk of the profile menu '
    + '(widgets/profile-menu/ui/menu) so that the initial bundle stays free of it',
  selectorPattern: '^@.shared.lib.motion($|[^-a-z0-9_])',
};

const motionRestrictions: BoundaryRestrictionValue[] = [motionPackageRestriction, motionSegmentRestriction];

const formPackageRestriction: BoundaryRestrictionValue = {
  importPattern: '^react-hook-form(/|$)',
  message: 'The form library is imported only inside shared/lib/form; take useCommandForm from it in a lazy chunk',
  selectorPattern: '^react-hook-form($|[^-a-z0-9_])',
};

const formSegmentRestriction: BoundaryRestrictionValue = {
  importPattern: '^@/shared/lib/form(/|$)',
  message: 'shared/lib/form pulls the form library into the bundle; use it only in a lazy chunk so that the initial bundle '
    + 'stays free of it',
  selectorPattern: '^@.shared.lib.form($|[^-a-z0-9_])',
};

const formRestrictions: BoundaryRestrictionValue[] = [formPackageRestriction, formSegmentRestriction];

const maskPackageRestriction: BoundaryRestrictionValue = {
  importPattern: '^maska(/|$)',
  message: 'The mask library is imported only inside shared/lib/mask; take createDigitMask from it in a lazy chunk',
  selectorPattern: '^maska($|[^-a-z0-9_])',
};

const maskRestrictions: BoundaryRestrictionValue[] = [maskPackageRestriction];

const libraryRestrictions: BoundaryRestrictionValue[] = [...motionRestrictions, ...formRestrictions, ...maskRestrictions];

const apiTestingEntryRestriction: BoundaryRestrictionValue = {
  importPattern: '^@/shared/api/index\\.testing$',
  message: 'The testing entry of shared/api is for tests only',
  selectorPattern: '^@.shared.api.index.testing$',
};

const routingTestingEntryRestriction: BoundaryRestrictionValue = {
  importPattern: '^@/shared/routing/index\\.testing$',
  message: 'The testing entry of shared/routing is for tests only',
  selectorPattern: '^@.shared.routing.index.testing$',
};

interface LazyModuleRestrictionValue {
  moduleLabel: string;
  regex: string;
}

interface SceneImportRestrictionValue {
  importNamePattern?: string | undefined;
  message: string;
  regex: string;
}

const sceneEngineImportRestrictions: SceneImportRestrictionValue[] = [
  {
    message: 'three is imported by value only inside a scene segment or shared/3d; use import type or move the code into scene',
    regex: '^three(/|$)',
  },
  {
    message: '@react-three/* is imported by value only inside a scene segment or shared/3d; use import type or move the code into scene',
    regex: '^@react-three(/|$)',
  },
  {
    message: 'shared/3d is imported by value only inside a scene segment or shared/3d; use import type or move the code into scene',
    regex: '^@/shared/3d(/|$)',
  },
];

const sceneModuleImportRestriction: SceneImportRestrictionValue = {
  message: 'A scene segment is loaded lazily through import(); a static value import pulls three into the bundle; use import type',
  regex: '(^|/)scene(/|$)',
};

const sceneBoundaryImportRestrictions: SceneImportRestrictionValue[] = [
  ...sceneEngineImportRestrictions,
  sceneModuleImportRestriction,
];

const serviceDescriptorImportRestriction: SceneImportRestrictionValue = {
  message: 'Service descriptors are imported by the api segment of the consuming slice; a descriptor imported here lands '
    + 'in the startup chunk; use import type',
  regex: '^@skladburg/contracts/(?!runtime$|registry$|forms(/|$))',
};

const showcaseDescriptorImportRestriction: SceneImportRestrictionValue = {
  message: 'The organization showcase descriptor is imported only by pages/network/api/directory and features/global-search/api, '
    + 'which the lazy chunks of the network page and of the search panel load; a descriptor imported elsewhere lands in the '
    + 'startup chunk; use import type',
  regex: '^@skladburg/contracts/organization/v1/showcase$',
};

const profileDescriptorImportRestriction: SceneImportRestrictionValue = {
  message: 'The user profile descriptor is imported only by features/change-avatar/api, which the lazy chunk of the profile '
    + 'plate loads; a descriptor imported elsewhere lands in the startup chunk; use import type',
  regex: '^@skladburg/contracts/access/v1/profile$',
};

const listingEntityImportRestriction: SceneImportRestrictionValue = {
  message: 'The listing entity pulls the showcase client and its descriptors into the bundle; the lazy catalog page, the '
    + 'entity itself and the lazy chunk of the global search (ui/panel and api) import it by value, the rest of the '
    + 'application reaches it through those chunks; use import type or move the code into the catalog page or the search panel',
  regex: '^@/entities/listing(/|$)',
};

const catalogDescriptorImportRestriction: SceneImportRestrictionValue = {
  importNamePattern: '(Service|Schema)$',
  message: 'The catalog service and message descriptors are imported only by entities/listing/api and pages/catalog/api, which '
    + 'the lazy catalog page loads; a descriptor imported elsewhere lands in the startup chunk; use import type',
  regex: '^@skladburg/contracts/catalog/v1/',
};

const importDescriptorImportRestriction: SceneImportRestrictionValue = {
  importNamePattern: '(Service|Schema)$',
  message: 'The import service and message descriptors belong in the API of the lazy catalog import panel; use import type elsewhere',
  regex: '^@skladburg/contracts/import/v1/',
};

const moneySegmentImportRestriction: SceneImportRestrictionValue = {
  message: 'shared/lib/money formats and parses amounts for the lazy chunks of the catalog; the startup part of the application '
    + 'does not import it; use import type or move the code into a lazy chunk',
  regex: '^@/shared/lib/money(/|$)',
};

const sectionCatalogImportRestriction: SceneImportRestrictionValue = {
  message: 'A catalog section module is loaded lazily through import() by the section file next to it; a static value import '
    + 'pulls the section texts into the bundle; use import type or import()',
  regex: '(^|/)i18n/catalogs/|^\\./catalogs/',
};

const notificationEntityImportRestriction: SceneImportRestrictionValue = {
  message: 'The notification entity pulls the notification client and its descriptors into the bundle; the startup part of '
    + 'the notification center and of the assistant reaches it only through their lazy chunks; use import type or move the '
    + 'code into a chunk',
  regex: '^@/entities/notification(/|$)',
};

const quietModeFeatureImportRestriction: SceneImportRestrictionValue = {
  message: 'The quiet mode feature is shown by the lazy panel of the notification center and read by the lazy assistant host; '
    + 'the startup part of a widget reaches it only through those chunks; use import type or move the code into a chunk',
  regex: '^@/features/assistant-quiet-mode(/|$)',
};

const assistantSectionImportRestriction: SceneImportRestrictionValue = {
  message: 'The assistant texts are loaded lazily by the assistant host; the startup part of the assistant imports neither '
    + 'the section file nor its catalogs; use import type or move the code into the host chunk',
  regex: '(^|/)assistantSection$',
};

const supportTicketEntityImportRestriction: SceneImportRestrictionValue = {
  message: 'The support ticket entity pulls the ticket client and its descriptors into the bundle; the startup part of the '
    + 'support chat reaches it only through its lazy chunk; use import type or move the code into the chunk',
  regex: '^@/entities/support-ticket(/|$)',
};

const callSupportFeatureImportRestriction: SceneImportRestrictionValue = {
  message: 'The call support feature collects the context of a ticket and is used by the lazy chunk of the support chat; '
    + 'the startup part of the widget reaches it only through that chunk; use import type or move the code into the chunk',
  regex: '^@/features/call-support(/|$)',
};

const supportSectionImportRestriction: SceneImportRestrictionValue = {
  message: 'The support texts are loaded lazily by the support chat; the startup part of the widget imports neither '
    + 'the section file nor its catalogs; use import type or move the code into the chat chunk',
  regex: '(^|/)supportSection$',
};

const maskSegmentImportRestriction: SceneImportRestrictionValue = {
  message: 'shared/lib/mask pulls the mask library into the bundle; create a mask only in a lazy chunk of a form and pass it '
    + 'to the field as a prop; use import type',
  regex: '^@/shared/lib/mask(/|$)',
};

const globalSearchPanelUiImportRestriction: SceneImportRestrictionValue = {
  importNamePattern: '^(AccessButton|ActionButton|TextField|Tooltip|TooltipGroup)$',
  message: 'The lazy chunk of the global search panel stays free of the tooltip, the action buttons and the form fields: they '
    + 'split the shared chunks that the lazy forms already budget; use a plain Button or text, or ask for a budget decision',
  regex: '^@/shared/ui$',
};

const sectionCatalogImportRestrictions: SceneImportRestrictionValue[] = [sectionCatalogImportRestriction];

const catalogApiImportRestrictions: SceneImportRestrictionValue[] = [
  ...sceneBoundaryImportRestrictions,
  ...sectionCatalogImportRestrictions,
  showcaseDescriptorImportRestriction,
  profileDescriptorImportRestriction,
];

const catalogChunkImportRestrictions: SceneImportRestrictionValue[] = [
  ...catalogApiImportRestrictions,
  catalogDescriptorImportRestriction,
  importDescriptorImportRestriction,
];

const chunkBoundaryImportRestrictions: SceneImportRestrictionValue[] = [
  ...catalogChunkImportRestrictions,
  listingEntityImportRestriction,
];

const sourceBoundaryImportRestrictions: SceneImportRestrictionValue[] = [
  ...chunkBoundaryImportRestrictions,
  maskSegmentImportRestriction,
  moneySegmentImportRestriction,
];

const globalSearchApiImportRestrictions: SceneImportRestrictionValue[] = sourceBoundaryImportRestrictions.filter(
  restriction => restriction !== listingEntityImportRestriction && restriction !== showcaseDescriptorImportRestriction,
);

const globalSearchPanelImportRestrictions: SceneImportRestrictionValue[] = [
  ...sourceBoundaryImportRestrictions.filter(restriction => restriction !== listingEntityImportRestriction),
  globalSearchPanelUiImportRestriction,
];

const lazyModuleMessageSuffix = 'is loaded lazily through import(); a static value import pulls it into the initial bundle; '
  + 'use import type';

const personaSwitcherLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'features/switch-persona',
  regex: '^@/features/switch-persona(/|$)',
};

const themeSwitcherLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'features/switch-theme',
  regex: '^@/features/switch-theme(/|$)',
};

const demoResetLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'features/reset-demo',
  regex: '^@/features/reset-demo(/|$)',
};

const sectionPagesLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'pages/*',
  regex: '^@/pages(/|$)',
};

const profileMenuChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the profile menu chunk',
  regex: '(^|/)menu(/|$)',
};

const notificationCenterPanelChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the notification center panel chunk',
  regex: '(^|/)panel(/|$)',
};

const notificationCenterReporterChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the notification center reporter chunk',
  regex: '(^|/)reporter(/|$)',
};

const assistantHostChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the assistant host chunk',
  regex: '(^|/)host(/|$)',
};

const supportChatChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the support chat chunk',
  regex: '(^|/)chat(/|$)',
};

const globalSearchPanelChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the global search panel chunk',
  regex: '(^|/)panel(/|$)',
};

const globalSearchApiChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the global search data chunk',
  regex: '^\\.{1,2}/(.*/)?api(/|$)',
};

const changeAvatarLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'features/change-avatar',
  regex: '^@/features/change-avatar(/|$)',
};

const profileMyProfileChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the profile plate chunk',
  regex: '(^|/)my-profile(/|$)',
};

const editRequisitesPanelChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the requisites panel chunk',
  regex: '(^|/)panel(/|$)',
};

const createWarehouseFormChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the create-warehouse form chunk',
  regex: '(^|/)form(/|$)',
};

const warehouseReceiveFormChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse receipt form chunk',
  regex: '(^|/)(WarehouseReceiveForm|useReceiveUnitForm)(\\.[^/]+)?$',
};

const warehouseInitializeFormChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse layout initialization form chunk',
  regex: '(^|/)(WarehouseLayoutInitializeForm|useInitializeWarehouseLayoutForm)(\\.[^/]+)?$',
};
const warehouseReceivingLayoutFormChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse receiving layout form chunk',
  regex: '(^|/)(WarehouseReceivingLayout(?:DockFields|Form)|useConfigureWarehouseReceivingLayoutForm)(\\.[^/]+)?$',
};
const warehouseYardPolicyChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse yard policy chunk',
  regex: '(^|/)(WarehouseYardPolicyEditor|useYardQueuePolicy)(\\.[^/]+)?$',
};
const warehouseSupplyPolicyChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse supply policy chunk',
  regex: '(^|/)(WarehouseReplenishment(?:AutoApproval|Policy(?:Form|Values)?)|'
    + 'replenishmentAutoApprovalRu|replenishmentPolicyForm|useReplenishmentPolicy(?:Partners)?)(\\.[^/]+)?$',
};
const warehouseReplenishmentProposalChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse replenishment proposal chunk',
  regex: '(^|/)(WarehouseReplenishment(?:Approval|Proposal)|use(?:Approve)?ReplenishmentProposal)(\\.[^/]+)?$',
};
const warehouseExpiryPromotionChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse expiry promotion chunk',
  regex: '(^|/)(WarehouseExpiryPromotion(?:s|Decision)|'
    + 'use(?:WarehouseExpiryPromotions|DecideExpiryPromotion)|expiryPromotionsRu)(\\.[^/]+)?$',
};
const warehouseYardDispatchChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the warehouse yard dispatch chunk',
  regex: '(^|/)(WarehouseYardDispatch(?:Form)?|useYardDispatchForm)(\\.[^/]+)?$',
};

const sceneCameraControlsChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the scene camera controls chunk',
  regex: '(^|/)controls(/|$)',
};

const garageEditorLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the garage editor chunk',
  regex: '(^|/)(api/commands/|GarageEditorSlot|records/|vehicle/VehicleEditor)',
};

const reviewSectionsLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the deal and organization review sections',
  regex: '(^|/)(DealReviews|OrganizationReviews)(\\.[^/]+)?$',
};

const dealReviewFormLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the deal review form chunk',
  regex: '(^|/)(DealReviewForm|usePublishDealReview)(\\.[^/]+)?$',
};

const organizationRatingLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the organization rating chunk',
  regex: '(^|/)(OrganizationReputation|OrganizationRatingHistory|useOrganizationRatingHistory)(\\.[^/]+)?$',
};

const networkInspectorChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network inspector chunk',
  regex: '(^|/)inspector(/|$)',
};

const networkSitesChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network sites list chunk',
  regex: '(^|/)sites(/|$)',
};

const networkMiniMapChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network mini-map chunk',
  regex: '(^|/)mini-map(/|$)',
};

const networkCompaniesChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network companies chunk',
  regex: '(^|/)companies(/|$)',
};

const networkDirectoryChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network directory data and table chunk',
  regex: '(^|/)directory(/|$)',
};

const networkOrganizationCardChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the network organization card chunk',
  regex: '(^|/)organization-card(/|$)',
};

const catalogOwnChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the own catalog tab chunk',
  regex: '(^|/)own(/|$)',
};

const catalogListingEditorChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the listing editor chunk',
  regex: '(^|/)listing-editor(/|$)',
};

const catalogSalesTermsChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the sales terms form chunk',
  regex: '(^|/)sales-terms(/|$)',
};

const catalogImportChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the catalog import panel chunk',
  regex: '^(?:[.]{1,2}/import(?:/|$)|.*(?:api|ui)/import(?:/|$))',
};

const catalogProductsChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the catalog products panel chunk',
  regex: '(^|/)own-products(/|$)',
};

const catalogProductFormChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the catalog product form chunk',
  regex: '(^|/)product-form(/|$)',
};

const catalogListingCreateChunkLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the catalog listing creation chunk',
  regex: '(^|/)listing-create(/|$)',
};

const orderLauncherLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the order launcher chunk',
  regex: '(^|/)orderLauncherEntry$',
};

const orderFormLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the order form chunk',
  regex: '(^|/)orderFormEntry$',
};

const dealInspectorLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the deal inspector chunk',
  regex: '(^|/)dealInspectorEntry$',
};

const counterFormLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the counter offer form chunk',
  regex: '(^|/)counterFormEntry$',
};

const listingInspectorLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the catalog listing inspector chunk',
  regex: '(^|/)ListingInspector$',
};

const catalogLazyRestrictions: LazyModuleRestrictionValue[] = [
  listingInspectorLazyRestriction,
  orderFormLazyRestriction,
  orderLauncherLazyRestriction,
  catalogOwnChunkLazyRestriction,
  catalogImportChunkLazyRestriction,
  catalogProductsChunkLazyRestriction,
  catalogProductFormChunkLazyRestriction,
  catalogListingCreateChunkLazyRestriction,
  catalogListingEditorChunkLazyRestriction,
  catalogSalesTermsChunkLazyRestriction,
];

const mountAppLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the application mount module',
  regex: '(^|/)mountApp$',
};

const appRootLazyRestriction: LazyModuleRestrictionValue = {
  moduleLabel: 'the App component',
  regex: '(^|/)App$',
};

const appLazyRestrictions: LazyModuleRestrictionValue[] = [
  personaSwitcherLazyRestriction,
  themeSwitcherLazyRestriction,
  demoResetLazyRestriction,
  changeAvatarLazyRestriction,
  sectionPagesLazyRestriction,
];
const profileMenuLazyRestrictions: LazyModuleRestrictionValue[] = [
  ...appLazyRestrictions,
  profileMenuChunkLazyRestriction,
  profileMyProfileChunkLazyRestriction,
];
const notificationCenterLazyRestrictions: LazyModuleRestrictionValue[] = [
  ...appLazyRestrictions,
  notificationCenterPanelChunkLazyRestriction,
  notificationCenterReporterChunkLazyRestriction,
];
const assistantLazyRestrictions: LazyModuleRestrictionValue[] = [
  ...appLazyRestrictions,
  assistantHostChunkLazyRestriction,
];
const supportChatLazyRestrictions: LazyModuleRestrictionValue[] = [
  ...appLazyRestrictions,
  supportChatChunkLazyRestriction,
];
const startLazyRestrictions: LazyModuleRestrictionValue[] = [
  ...appLazyRestrictions,
  mountAppLazyRestriction,
  appRootLazyRestriction,
];

interface SyntaxRestrictionValue {
  message: string;
  selector: string;
}

const createBoundaryRules = (
  restrictions: readonly BoundaryRestrictionValue[],
  extraSyntaxRestrictions: readonly SyntaxRestrictionValue[] = [],
): Linter.RulesRecord => ({
  'no-restricted-imports': [
    'error',
    { patterns: restrictions.map(({ importPattern, message }) => ({ message, regex: importPattern })) },
  ],
  'no-restricted-syntax': [
    'error',
    ...restrictions.flatMap(({ message, selectorPattern }) => [
      { message, selector: `ImportExpression[source.value=/${selectorPattern}/]` },
      { message, selector: `TSImportType[argument.literal.value=/${selectorPattern}/]` },
    ]),
    ...extraSyntaxRestrictions,
  ],
});

const createLazyModuleRules = (
  restrictions: readonly LazyModuleRestrictionValue[],
  extraRestrictions: readonly SceneImportRestrictionValue[] = [],
): Linter.RulesRecord => ({
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      patterns: [
        ...restrictions.map(({ moduleLabel, regex }) => ({
          allowTypeImports: true,
          message: `${moduleLabel} ${lazyModuleMessageSuffix}`,
          regex,
        })),
        ...extraRestrictions.map(({ importNamePattern, message, regex }) => ({
          allowTypeImports: true,
          message,
          regex,
          ...importNamePattern === undefined ? {} : { importNamePattern },
        })),
      ],
    },
  ],
});

const createTimeZoneRestrictions = (hint: string): SyntaxRestrictionValue[] => [
  {
    message: `Local date getters and setters depend on the device time zone; ${hint}`,
    selector: 'MemberExpression[property.name=/^(get|set)(FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds|Year)$/]',
  },
  {
    message: `getTimezoneOffset reads the device time zone; ${hint}`,
    selector: 'MemberExpression[property.name=\'getTimezoneOffset\']',
  },
  {
    message: `Local date formatting depends on the device time zone; ${hint}`,
    selector: 'MemberExpression[property.name=/^(toLocaleString|toLocaleDateString|toLocaleTimeString|toDateString|toTimeString)$/]',
  },
  {
    message: `new Date with date components builds a local time; ${hint}`,
    selector: 'NewExpression[callee.name=\'Date\'][arguments.length>=2]',
  },
  {
    message: `new Date with a string depends on the device time zone; ${hint}`,
    selector: 'NewExpression[callee.name=\'Date\'][arguments.0.value=type(string)]',
  },
  {
    message: `new Date with a template string depends on the device time zone; ${hint}`,
    selector: 'NewExpression[callee.name=\'Date\'][arguments.0.type=\'TemplateLiteral\']',
  },
  {
    message: `Date.parse depends on the device time zone; ${hint}`,
    selector: 'MemberExpression[object.name=\'Date\'][property.name=\'parse\']',
  },
  {
    message: `Intl.DateTimeFormat needs an explicit timeZone in an options literal; ${hint}`,
    selector: [
      ':matches(NewExpression, CallExpression)',
      '[callee.object.name=\'Intl\']',
      '[callee.property.name=\'DateTimeFormat\']',
      ':not(:has(> ObjectExpression:has(> Property[key.name=\'timeZone\'])))',
    ].join(''),
  },
  {
    message: `Temporal.Now reads the device time zone; ${hint}`,
    selector: 'MemberExpression[object.name=\'Temporal\'][property.name=\'Now\']',
  },
];

const createGlobalMatcher = (name: string, holders: string, path = 'object'): string =>
  `:matches([${path}.name='${name}'], [${path}.property.name='${name}'][${path}.object.name=/^(${holders})$/])`;

const createMemberNameMatcher = (members: string, path = 'property'): string =>
  `:matches([computed=false][${path}.name=/^(${members})$/], [computed=true][${path}.value=/^(${members})$/])`;

const createNavigationRestrictions = (): SyntaxRestrictionValue[] => {
  const locationHolders = 'window|globalThis|self|document|top|parent';
  const historyHolders = 'window|globalThis|self|top|parent';
  const locationMembers = 'hash|assign|replace|reload';
  const locationWrittenMembers = 'href|search|pathname';
  const historyMembers = 'pushState|replaceState|back|forward|go';

  return [
    {
      message: 'location.hash belongs to shared/routing; read the address with useAddress and change it with useNavigate or '
        + 'AddressLink, use @/shared/routing',
      selector: `MemberExpression${createMemberNameMatcher('hash')}${createGlobalMatcher('location', locationHolders)}`,
    },
    {
      message: 'Page navigation goes through shared/routing; do not call location.assign, location.replace or location.reload, '
        + 'use @/shared/routing (useNavigate, AddressLink, useReloadPage)',
      selector: `MemberExpression${createMemberNameMatcher('assign|replace|reload')}${createGlobalMatcher('location', locationHolders)}`,
    },
    {
      message: 'history.pushState, history.replaceState, history.back, history.forward and history.go belong to shared/routing; '
        + 'use @/shared/routing (useNavigate, AddressLink)',
      selector: `MemberExpression${createMemberNameMatcher(historyMembers)}${createGlobalMatcher('history', historyHolders)}`,
    },
    {
      message: 'Taking hash, assign, replace or reload out of location bypasses shared/routing, use @/shared/routing',
      selector: `VariableDeclarator${createGlobalMatcher('location', locationHolders, 'init')} > ObjectPattern > `
        + `Property[key.name=/^(${locationMembers})$/]`,
    },
    {
      message: 'Taking pushState, replaceState, back, forward or go out of history bypasses shared/routing, use @/shared/routing',
      selector: `VariableDeclarator${createGlobalMatcher('history', historyHolders, 'init')} > ObjectPattern > `
        + `Property[key.name=/^(${historyMembers})$/]`,
    },
    {
      message: 'Assigning to location navigates the page; use @/shared/routing (useNavigate, AddressLink)',
      selector: `AssignmentExpression${createGlobalMatcher('location', locationHolders, 'left')}`,
    },
    {
      message: 'Assigning to location.href, location.search or location.pathname navigates the page; use @/shared/routing '
        + '(useNavigate, AddressLink)',
      selector: `AssignmentExpression > MemberExpression.left${createMemberNameMatcher(locationWrittenMembers)}`
        + createGlobalMatcher('location', locationHolders),
    },
  ];
};

const navigationRestrictions: SyntaxRestrictionValue[] = createNavigationRestrictions();

const engineCoreTimeZoneRestrictions: SyntaxRestrictionValue[] = createTimeZoneRestrictions(
  'use getUTC*, Date.UTC, the functions of core/calendar or an explicit timeZone',
);
const webTimeZoneRestrictions: SyntaxRestrictionValue[] = createTimeZoneRestrictions(
  'format through shared/i18n, use getUTC* or Date.UTC, or pass an explicit timeZone',
);
const webSyntaxRestrictions: SyntaxRestrictionValue[] = [...webTimeZoneRestrictions, ...navigationRestrictions];

const sideEffectImportRestrictions: SyntaxRestrictionValue[] = [
  {
    message: 'Side-effect imports are dropped from the production build by sideEffects in apps/web/package.json; '
      + 'export a function and call it from the entry point',
    selector: 'ImportDeclaration[specifiers.length=0][importKind!=\'type\']:not([source.value=/\\.css$/])',
  },
];

const webSourceSyntaxRestrictions: SyntaxRestrictionValue[] = [...webSyntaxRestrictions, ...sideEffectImportRestrictions];
const timeZoneExemptSourceSyntaxRestrictions: SyntaxRestrictionValue[] = [...navigationRestrictions, ...sideEffectImportRestrictions];
const navigationOwnerSourceSyntaxRestrictions: SyntaxRestrictionValue[] = [...webTimeZoneRestrictions, ...sideEffectImportRestrictions];

const engineCoreRestrictedGlobals: string[] = [
  'addEventListener',
  'BroadcastChannel',
  'caches',
  'cancelAnimationFrame',
  'cancelIdleCallback',
  'clearImmediate',
  'clearInterval',
  'clearTimeout',
  'close',
  'crypto',
  'document',
  'fetch',
  'globalThis',
  'importScripts',
  'indexedDB',
  'localStorage',
  'location',
  'MessageChannel',
  'navigator',
  'onmessage',
  'performance',
  'postMessage',
  'process',
  'removeEventListener',
  'requestAnimationFrame',
  'requestIdleCallback',
  'self',
  'sessionStorage',
  'setImmediate',
  'setInterval',
  'setTimeout',
  'WebSocket',
  'window',
  'Worker',
  'XMLHttpRequest',
];

export default defineConfig(
  {
    ignores: [
      '**/dist/',
      '**/coverage/',
      '**/.turbo/',
      '**/playwright-report/',
      '**/test-results/',
      'packages/contracts/src/gen/',
    ],
  },
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
  },
  {
    files: scriptFiles,
    plugins: {
      local: localPlugin,
    },
    rules: {
      'local/no-comments': 'error',
      'local/specifier-newline': 'error',
    },
  },
  {
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      stylistic.configs.customize({
        braceStyle: 'stroustrup',
        commaDangle: 'always-multiline',
        indent: 2,
        quotes: 'single',
        semi: true,
      }),
      perfectionist.configs['recommended-natural'],
    ],
    files: scriptFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@stylistic/eol-last': ['error', 'always'],
      '@stylistic/max-len': ['error', { code: 140 }],
      '@stylistic/member-delimiter-style': 'error',
      '@stylistic/no-multi-spaces': 'error',
      '@stylistic/no-multiple-empty-lines': ['error', { max: 1 }],
      '@stylistic/object-curly-newline': [
        'error',
        {
          ExportDeclaration: { minProperties: 2, multiline: true },
          ImportDeclaration: { minProperties: 2, multiline: true },
          ObjectExpression: { consistent: true },
          ObjectPattern: { consistent: true },
          TSEnumBody: { consistent: true },
          TSInterfaceBody: { consistent: true },
          TSTypeLiteral: { consistent: true },
        },
      ],
      '@stylistic/type-annotation-spacing': 'error',
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        { allowExpressions: true, allowTypedFunctionExpressions: true },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'curly': ['error', 'all'],
      'no-param-reassign': ['error', { props: false }],
      'perfectionist/sort-imports': [
        'error',
        { internalPattern: ['^@/.+'] },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.tsx'],
    rules: {
      'local/no-ui-strings': 'error',
    },
  },
  {
    files: rawControlFiles,
    ignores: rawControlExemptFiles,
    rules: {
      'local/no-raw-controls': 'error',
    },
  },
  {
    extends: [reactHooks.configs.flat.recommended],
    files: ['apps/web/**/*.{ts,tsx}'],
  },
  {
    files: engineCoreFiles,
    rules: {
      'no-restricted-globals': [
        'error',
        ...engineCoreRestrictedGlobals.map(name => ({
          message: `The engine core must not touch ${name} directly; take it through a port`,
          name,
        })),
      ],
      'no-restricted-properties': [
        'error',
        { message: 'Read the time through IClock', object: 'Date', property: 'now' },
        { message: 'Draw numbers through IRandom', object: 'Math', property: 'random' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          message: 'Read the time through IClock; new Date() needs an explicit argument',
          selector: 'NewExpression[callee.name=\'Date\'][arguments.length=0]',
        },
        {
          message: 'Read the time through IClock; Date() returns the current time',
          selector: 'CallExpression[callee.name=\'Date\']',
        },
        ...engineCoreTimeZoneRestrictions,
      ],
    },
  },
  {
    files: engineBoundaryFiles,
    rules: createBoundaryRules(
      [engineRestriction, registryRestriction, apiTestingEntryRestriction, routingTestingEntryRestriction, ...libraryRestrictions],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: engineBoundaryTestFiles,
    rules: createBoundaryRules([engineRestrictionForTests, registryRestriction, ...libraryRestrictions], webSyntaxRestrictions),
  },
  {
    files: engineBoundaryAllowedFiles,
    rules: createBoundaryRules(
      [registryRestriction, apiTestingEntryRestriction, routingTestingEntryRestriction, ...libraryRestrictions],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: engineBoundaryAllowedTestFiles,
    rules: createBoundaryRules([registryRestriction, ...libraryRestrictions], webSyntaxRestrictions),
  },
  {
    files: timeZoneExemptFiles,
    rules: createBoundaryRules(
      [engineRestriction, registryRestriction, apiTestingEntryRestriction, routingTestingEntryRestriction, ...libraryRestrictions],
      timeZoneExemptSourceSyntaxRestrictions,
    ),
  },
  {
    files: timeZoneExemptTestFiles,
    rules: createBoundaryRules([engineRestrictionForTests, registryRestriction, ...libraryRestrictions], navigationRestrictions),
  },
  {
    files: navigationOwnerFiles,
    rules: createBoundaryRules(
      [engineRestriction, registryRestriction, apiTestingEntryRestriction, routingTestingEntryRestriction, ...libraryRestrictions],
      navigationOwnerSourceSyntaxRestrictions,
    ),
  },
  {
    files: navigationOwnerTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...libraryRestrictions],
      webTimeZoneRestrictions,
    ),
  },
  {
    files: motionSegmentFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...formRestrictions,
        ...maskRestrictions,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: motionSegmentTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...formRestrictions, ...maskRestrictions],
      webSyntaxRestrictions,
    ),
  },
  {
    files: formSegmentFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        ...maskRestrictions,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: formSegmentTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...motionRestrictions, ...maskRestrictions],
      webSyntaxRestrictions,
    ),
  },
  {
    files: maskSegmentFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        ...formRestrictions,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: maskSegmentTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...motionRestrictions, ...formRestrictions],
      webSyntaxRestrictions,
    ),
  },
  {
    files: lazyProfileMenuChunkFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        motionPackageRestriction,
        ...formRestrictions,
        ...maskRestrictions,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: lazyProfileMenuChunkTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, motionPackageRestriction, ...formRestrictions, ...maskRestrictions],
      webSyntaxRestrictions,
    ),
  },
  {
    files: lazyCreateWarehouseFormFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        formPackageRestriction,
        ...maskRestrictions,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: lazyCreateWarehouseFormTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...motionRestrictions, formPackageRestriction, ...maskRestrictions],
      webSyntaxRestrictions,
    ),
  },
  {
    files: lazyEditRequisitesFormFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        formPackageRestriction,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: lazyEditRequisitesFormTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...motionRestrictions, formPackageRestriction],
      webSyntaxRestrictions,
    ),
  },
  {
    files: lazyCatalogFormFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        formPackageRestriction,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: lazyCatalogFormTestFiles,
    rules: createBoundaryRules(
      [engineRestrictionForTests, registryRestriction, ...motionRestrictions, formPackageRestriction],
      webSyntaxRestrictions,
    ),
  },
  {
    files: garageEditorFiles,
    ignores: webTestFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        formPackageRestriction,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: [
      ...lazyDealFormFiles,
      ...lazyDealReviewFormFiles,
      ...transportFormHookFiles,
      ...lazyWarehouseReceiveFormFiles,
      ...lazyWarehouseInitializeFormFiles,
      ...lazyWarehouseReceivingLayoutFormFiles,
      ...lazyWarehouseYardPolicyFiles,
      ...lazyWarehouseSupplyPolicyFiles,
      ...lazyWarehouseYardDispatchFormFiles,
    ],
    ignores: webTestFiles,
    rules: createBoundaryRules(
      [
        engineRestriction,
        registryRestriction,
        apiTestingEntryRestriction,
        routingTestingEntryRestriction,
        ...motionRestrictions,
        formPackageRestriction,
      ],
      webSourceSyntaxRestrictions,
    ),
  },
  {
    files: engineBoundaryFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], sourceBoundaryImportRestrictions),
  },
  {
    files: engineBoundaryTestFiles,
    ignores: sceneSegmentFiles,
    rules: createLazyModuleRules([], [...sceneEngineImportRestrictions, ...sectionCatalogImportRestrictions]),
  },
  {
    files: apiClientFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules([], [...sourceBoundaryImportRestrictions, serviceDescriptorImportRestriction]),
  },
  {
    files: lazyAppFiles,
    ignores: [...webTestFiles, ...lazyMountAppFiles],
    rules: createLazyModuleRules(startLazyRestrictions, sourceBoundaryImportRestrictions),
  },
  {
    files: lazyMountAppFiles,
    rules: createLazyModuleRules(appLazyRestrictions, sourceBoundaryImportRestrictions),
  },
  {
    files: lazyWidgetFiles,
    ignores: [...webTestFiles, ...lazyProfileMenuChunkFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(appLazyRestrictions, sourceBoundaryImportRestrictions),
  },
  {
    files: lazyProfileMenuFiles,
    ignores: [...webTestFiles, ...lazyProfileMenuChunkFiles],
    rules: createLazyModuleRules(profileMenuLazyRestrictions, sourceBoundaryImportRestrictions),
  },
  {
    files: lazyNotificationCenterFiles,
    ignores: [...webTestFiles, ...lazyNotificationCenterChunkFiles],
    rules: createLazyModuleRules(
      notificationCenterLazyRestrictions,
      [...sourceBoundaryImportRestrictions, notificationEntityImportRestriction, quietModeFeatureImportRestriction],
    ),
  },
  {
    files: lazyAssistantStartupFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      assistantLazyRestrictions,
      [
        ...sourceBoundaryImportRestrictions,
        serviceDescriptorImportRestriction,
        notificationEntityImportRestriction,
        quietModeFeatureImportRestriction,
        assistantSectionImportRestriction,
      ],
    ),
  },
  {
    files: lazySupportChatStartupFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      supportChatLazyRestrictions,
      [
        ...sourceBoundaryImportRestrictions,
        serviceDescriptorImportRestriction,
        supportTicketEntityImportRestriction,
        callSupportFeatureImportRestriction,
        supportSectionImportRestriction,
      ],
    ),
  },
  {
    files: lazyProfileMenuOnlyChunkFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [profileMyProfileChunkLazyRestriction, changeAvatarLazyRestriction],
      sectionCatalogImportRestrictions,
    ),
  },
  {
    files: lazyCreateWarehouseFeatureFiles,
    ignores: [...webTestFiles, ...lazyCreateWarehouseFormFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([createWarehouseFormChunkLazyRestriction], sourceBoundaryImportRestrictions),
  },
  {
    files: warehousePageFiles,
    ignores: [
      ...webTestFiles,
      ...lazyWarehouseReceiveFormFiles,
      ...lazyWarehouseInitializeFormFiles,
      ...lazyWarehouseReceivingLayoutFormFiles,
      ...lazyWarehouseYardPolicyFiles,
      ...lazyWarehouseSupplyPolicyFiles,
      ...lazyWarehouseYardDispatchFiles,
      ...lazyWarehouseReplenishmentProposalFiles,
      ...lazyWarehouseExpiryPromotionFiles,
    ],
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: lazyWarehouseInitializeFormFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: lazyWarehouseReceiveFormFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: lazyWarehouseReceivingLayoutFormFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: lazyWarehouseYardPolicyFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: lazyWarehouseSupplyPolicyFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions.filter(restriction => restriction !== moneySegmentImportRestriction),
    ),
  },
  {
    files: lazyWarehouseReplenishmentProposalFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions.filter(restriction => restriction !== moneySegmentImportRestriction),
    ),
  },
  {
    files: lazyWarehouseExpiryPromotionFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseYardDispatchChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions.filter(restriction => restriction !== moneySegmentImportRestriction),
    ),
  },
  {
    files: lazyWarehouseYardDispatchFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(
      [
        warehouseReceiveFormChunkLazyRestriction,
        warehouseInitializeFormChunkLazyRestriction,
        warehouseReceivingLayoutFormChunkLazyRestriction,
        warehouseYardPolicyChunkLazyRestriction,
        warehouseSupplyPolicyChunkLazyRestriction,
        warehouseReplenishmentProposalChunkLazyRestriction,
        warehouseExpiryPromotionChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: globalSearchFeatureFiles,
    ignores: [...webTestFiles, ...globalSearchPanelFiles, ...globalSearchApiFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [globalSearchPanelChunkLazyRestriction, globalSearchApiChunkLazyRestriction],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: globalSearchPanelFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], globalSearchPanelImportRestrictions),
  },
  {
    files: globalSearchApiFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], globalSearchApiImportRestrictions),
  },
  {
    files: lazyEditRequisitesFeatureFiles,
    ignores: [...webTestFiles, ...lazyEditRequisitesFormFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([editRequisitesPanelChunkLazyRestriction], sourceBoundaryImportRestrictions),
  },
  {
    files: lazyEditRequisitesFormFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], chunkBoundaryImportRestrictions),
  },
  {
    files: lazyNetworkPageFiles,
    ignores: [...webTestFiles, ...lazyNetworkPageChunkFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [
        networkInspectorChunkLazyRestriction,
        networkSitesChunkLazyRestriction,
        networkMiniMapChunkLazyRestriction,
        networkCompaniesChunkLazyRestriction,
        networkDirectoryChunkLazyRestriction,
        networkOrganizationCardChunkLazyRestriction,
      ],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: networkListChunkFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([networkOrganizationCardChunkLazyRestriction], sourceBoundaryImportRestrictions),
  },
  {
    files: networkInspectorChunkFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [networkOrganizationCardChunkLazyRestriction, networkDirectoryChunkLazyRestriction],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: networkDirectoryApiFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [networkInspectorChunkLazyRestriction, networkSitesChunkLazyRestriction, networkMiniMapChunkLazyRestriction],
      [...sceneBoundaryImportRestrictions, ...sectionCatalogImportRestrictions],
    ),
  },
  {
    files: [
      'apps/web/src/pages/network/ui/organization-card/OrganizationInspector.tsx',
      'apps/web/src/pages/network/ui/organization-rating/OrganizationRating.tsx',
    ],
    rules: createLazyModuleRules([organizationRatingLazyRestriction], sourceBoundaryImportRestrictions),
  },
  {
    files: garagePageFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles, ...garageEditorFiles],
    rules: createLazyModuleRules(
      [garageEditorLazyRestriction],
      [...chunkBoundaryImportRestrictions, maskSegmentImportRestriction],
    ),
  },
  {
    files: garageEditorFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], chunkBoundaryImportRestrictions),
  },
  {
    files: transportMoneyFiles,
    rules: createLazyModuleRules([], chunkBoundaryImportRestrictions),
  },
  {
    files: catalogPageFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(catalogLazyRestrictions, catalogChunkImportRestrictions),
  },
  {
    files: ['apps/web/src/pages/catalog/ui/import/**/*.{ts,tsx}'],
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      catalogLazyRestrictions.filter(restriction => restriction !== catalogImportChunkLazyRestriction),
      catalogChunkImportRestrictions,
    ),
  },
  {
    files: [
      'apps/web/src/pages/catalog/api/product-form/**/*.{ts,tsx}',
      'apps/web/src/pages/catalog/lib/product-form/**/*.{ts,tsx}',
      'apps/web/src/pages/catalog/ui/product-form/**/*.{ts,tsx}',
    ],
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      catalogLazyRestrictions.filter(restriction => restriction !== catalogProductFormChunkLazyRestriction),
      catalogChunkImportRestrictions,
    ),
  },
  {
    files: [
      'apps/web/src/pages/catalog/api/listing-create/**/*.{ts,tsx}',
      'apps/web/src/pages/catalog/ui/listing-create/**/*.{ts,tsx}',
    ],
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      catalogLazyRestrictions.filter(restriction => restriction !== catalogListingCreateChunkLazyRestriction),
      catalogChunkImportRestrictions,
    ),
  },
  {
    files: catalogPageApiFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], [...catalogApiImportRestrictions, importDescriptorImportRestriction]),
  },
  {
    files: ['apps/web/src/features/data-import/api/**/*.{ts,tsx}'],
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], catalogApiImportRestrictions),
  },
  {
    files: listingEntityFiles,
    ignores: [...webTestFiles, ...listingEntityApiFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], catalogChunkImportRestrictions),
  },
  {
    files: listingEntityApiFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([], catalogApiImportRestrictions),
  },
  {
    files: changeAvatarApiFiles,
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [],
      [...sceneBoundaryImportRestrictions, ...sectionCatalogImportRestrictions, showcaseDescriptorImportRestriction],
    ),
  },
  {
    files: ['apps/web/src/pages/deals/**/*.{ts,tsx}'],
    ignores: [...webTestFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules([dealInspectorLazyRestriction, counterFormLazyRestriction], catalogChunkImportRestrictions),
  },
  {
    files: ['apps/web/src/features/deal-review/**/*.{ts,tsx}'],
    ignores: [...webTestFiles, ...lazyDealReviewFormFiles],
    rules: createLazyModuleRules([reviewSectionsLazyRestriction, dealReviewFormLazyRestriction], sourceBoundaryImportRestrictions),
  },
  {
    files: lazySceneViewportFiles,
    ignores: [...webTestFiles, ...lazySceneCameraControlsChunkFiles, ...sceneSegmentFiles],
    rules: createLazyModuleRules(
      [...appLazyRestrictions, sceneCameraControlsChunkLazyRestriction],
      sourceBoundaryImportRestrictions,
    ),
  },
  {
    files: sceneSegmentFiles,
    rules: createLazyModuleRules([], sectionCatalogImportRestrictions),
  },
  {
    files: lazyWidgetSceneFiles,
    ignores: webTestFiles,
    rules: createLazyModuleRules(appLazyRestrictions, sectionCatalogImportRestrictions),
  },
  {
    extends: [tseslint.configs.disableTypeChecked],
    files: plainScriptFiles,
  },
);
