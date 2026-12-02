import type { Linter } from 'eslint';

import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';
import {
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';

import baseConfig from '../../eslint.config.ts';

const projectDirectory = fileURLToPath(new URL('../..', import.meta.url));
const lintedFilePath = fileURLToPath(new URL('../../eslint.config.ts', import.meta.url));
const applicationFilePath = fileURLToPath(new URL('../../apps/web/src/app/App.tsx', import.meta.url));
const scriptFilePath = fileURLToPath(new URL('./no-ui-strings-rule.ts', import.meta.url));
const applicationScriptFilePath = fileURLToPath(new URL('../../apps/web/src/app/probe-logic.ts', import.meta.url));
const applicationIndexFilePath = fileURLToPath(new URL('../../apps/web/src/app/index.ts', import.meta.url));
const engineCoreFilePath = fileURLToPath(new URL('../../packages/demo-engine/src/core/protocol.ts', import.meta.url));
const engineCoreTestFilePath = fileURLToPath(new URL('../../packages/demo-engine/src/core/ports/clock.test.ts', import.meta.url));
const engineEntryFilePath = fileURLToPath(new URL('../../packages/demo-engine/src/index.ts', import.meta.url));
const pageFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe-logic.ts', import.meta.url));
const pageTestFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe-logic.test.ts', import.meta.url));
const pageComponentTestFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe-view.test.tsx', import.meta.url));
const apiClientFilePath = fileURLToPath(new URL('../../apps/web/src/shared/api/client/probe-client.ts', import.meta.url));
const apiClientTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/api/client/probe-client.test.ts', import.meta.url));
const entityApiFilePath = fileURLToPath(new URL('../../apps/web/src/entities/probe/api/probe-query.ts', import.meta.url));
const demoTransportFilePath = fileURLToPath(new URL('../../apps/web/src/shared/api/transport/demo/probe-transport.ts', import.meta.url));
const demoTransportTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/shared/api/transport/demo/probe-transport.test.ts', import.meta.url),
);
const i18nFilePath = fileURLToPath(new URL('../../apps/web/src/shared/i18n/translation/probe-format.ts', import.meta.url));
const i18nTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/i18n/translation/probe-format.test.ts', import.meta.url));
const bootstrapFilePath = fileURLToPath(new URL('../../apps/web/src/app/bootstrap/probe-start.ts', import.meta.url));
const bootstrapTestFilePath = fileURLToPath(new URL('../../apps/web/src/app/bootstrap/probe-start.test.ts', import.meta.url));
const applicationTestFilePath = fileURLToPath(new URL('../../apps/web/src/app/probe-logic.test.ts', import.meta.url));
const routingReactFilePath = fileURLToPath(new URL('../../apps/web/src/shared/routing/react/probe-hook.ts', import.meta.url));
const routingReactTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/routing/react/probe-hook.test.tsx', import.meta.url));
const routingAddressFilePath = fileURLToPath(new URL('../../apps/web/src/shared/routing/address/probe-address.ts', import.meta.url));
const routingLocationFilePath = fileURLToPath(new URL('../../apps/web/src/shared/routing/location/probe-location.ts', import.meta.url));
const routingLocationTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/shared/routing/location/probe-location.test.tsx', import.meta.url),
);
const routingLocationTestingFilePath = fileURLToPath(
  new URL('../../apps/web/src/shared/routing/location/testing/probe-memory.ts', import.meta.url),
);
const routingLocationTestingTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/shared/routing/location/testing/probe-memory.test.ts', import.meta.url),
);
const engineWorkerFilePath = fileURLToPath(new URL('../../packages/demo-engine/src/worker/probe-host.ts', import.meta.url));
const sharedUiFilePath = fileURLToPath(new URL('../../apps/web/src/shared/ui/probe/ProbeView.tsx', import.meta.url));
const sharedUiDeepFilePath = fileURLToPath(new URL('../../apps/web/src/shared/ui/probe/parts/ProbeParts.tsx', import.meta.url));
const pageViewFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe/ui/ProbeView.tsx', import.meta.url));
const featureViewFilePath = fileURLToPath(new URL('../../apps/web/src/features/probe/ui/ProbeView.tsx', import.meta.url));
const applicationViewFilePath = fileURLToPath(new URL('../../apps/web/src/app/probe/ProbeView.tsx', import.meta.url));
const pageViewTestFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe/ui/ProbeView.test.tsx', import.meta.url));
const sharedUiViewTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/ui/probe/ProbeView.test.tsx', import.meta.url));
const sharedLibFilePath = fileURLToPath(new URL('../../apps/web/src/shared/lib/probe-effect.ts', import.meta.url));
const widgetFilePath = fileURLToPath(new URL('../../apps/web/src/widgets/probe/ui/probe-logic.ts', import.meta.url));
const widgetTestFilePath = fileURLToPath(new URL('../../apps/web/src/widgets/probe/ui/probe-logic.test.ts', import.meta.url));
const profileMenuFilePath = fileURLToPath(new URL('../../apps/web/src/widgets/profile-menu/ui/probe-launcher.ts', import.meta.url));
const profileMenuTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/profile-menu/ui/probe-launcher.test.ts', import.meta.url),
);
const profileMenuChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/profile-menu/ui/menu/ProfileMenu.tsx', import.meta.url),
);
const profileMenuChunkTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/profile-menu/ui/menu/ProfileMenu.test.tsx', import.meta.url),
);
const profilePlateChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/profile-menu/ui/my-profile/ProfileMyProfile.tsx', import.meta.url),
);
const profilePlateChunkTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/profile-menu/ui/my-profile/ProfileMyProfile.test.tsx', import.meta.url),
);
const notificationCenterFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/probe-launcher.ts', import.meta.url),
);
const notificationCenterTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/probe-launcher.test.ts', import.meta.url),
);
const notificationCenterPanelFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/panel/NotificationCenterPanel.tsx', import.meta.url),
);
const notificationCenterPanelTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/panel/NotificationCenterPanel.test.tsx', import.meta.url),
);
const notificationCenterReporterFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/reporter/UnreadCountReporterBody.tsx', import.meta.url),
);
const notificationCenterReporterTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/notification-center/ui/reporter/UnreadCountReporterBody.test.tsx', import.meta.url),
);
const assistantLauncherFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/assistant/ui/AssistantLauncher.tsx', import.meta.url),
);
const assistantLauncherTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/assistant/ui/AssistantLauncher.test.tsx', import.meta.url),
);
const assistantHostFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/assistant/ui/host/AssistantHost.tsx', import.meta.url),
);
const assistantHostTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/assistant/ui/host/AssistantHost.test.tsx', import.meta.url),
);
const assistantModelFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/assistant/model/useDigestReplica.ts', import.meta.url),
);
const motionSegmentFilePath = fileURLToPath(new URL('../../apps/web/src/shared/lib/motion/probe-scope.ts', import.meta.url));
const motionSegmentTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/lib/motion/probe-scope.test.tsx', import.meta.url));
const formSegmentFilePath = fileURLToPath(new URL('../../apps/web/src/shared/lib/form/probe-form.ts', import.meta.url));
const formSegmentTestFilePath = fileURLToPath(new URL('../../apps/web/src/shared/lib/form/probe-form.test.tsx', import.meta.url));
const createWarehouseFormViewFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/ui/form/CreateWarehouseForm.tsx', import.meta.url),
);
const createWarehouseFormViewTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/ui/form/CreateWarehouseForm.test.tsx', import.meta.url),
);
const createWarehouseFormHookFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/api/form/useCreateWarehouseForm.ts', import.meta.url),
);
const createWarehouseButtonFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/ui/CreateWarehouseButton.tsx', import.meta.url),
);
const createWarehouseApiFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/api/useWarehousePlacesQuery.ts', import.meta.url),
);
const createWarehouseLauncherFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/model/useCreateWarehouseLauncher.ts', import.meta.url),
);
const createWarehouseLauncherTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/create-warehouse/model/useCreateWarehouseLauncher.test.tsx', import.meta.url),
);
const sceneViewportFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/scene-viewport/lib/probe-loader.ts', import.meta.url),
);
const sceneViewportTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/scene-viewport/ui/SceneCameraControls.test.tsx', import.meta.url),
);
const sceneViewportSceneFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/scene-viewport/scene/probe-scene.ts', import.meta.url),
);
const sceneCameraControlsChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/scene-viewport/ui/controls/SceneCameraControlsPanel.tsx', import.meta.url),
);
const sceneCameraControlsChunkTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/widgets/scene-viewport/ui/controls/SceneCameraControlsPanel.test.tsx', import.meta.url),
);
const networkTabFilePath = fileURLToPath(new URL('../../apps/web/src/pages/network/ui/NetworkCompaniesTab.tsx', import.meta.url));
const networkTabTestFilePath = fileURLToPath(new URL('../../apps/web/src/pages/network/ui/NetworkCompaniesTab.test.tsx', import.meta.url));
const networkCompaniesChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/ui/companies/NetworkCompaniesPanel.tsx', import.meta.url),
);
const networkInspectorChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/ui/inspector/NetworkInspectorBody.tsx', import.meta.url),
);
const networkOrganizationCardChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/ui/organization-card/OrganizationInspector.tsx', import.meta.url),
);
const networkSitesChunkFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/ui/sites/NetworkSitesPanel.tsx', import.meta.url),
);
const networkDirectoryApiFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/api/directory/useOrganizationShowcasesQuery.ts', import.meta.url),
);
const networkDirectoryApiTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/pages/network/api/directory/useOrganizationShowcasesQuery.test.tsx', import.meta.url),
);
const changeAvatarApiFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/change-avatar/api/useSetMyAvatar.ts', import.meta.url),
);
const changeAvatarApiTestFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/change-avatar/api/useSetMyAvatar.test.tsx', import.meta.url),
);
const changeAvatarUiFilePath = fileURLToPath(
  new URL('../../apps/web/src/features/change-avatar/ui/ChangeAvatarActions.tsx', import.meta.url),
);
const scriptsProbeFilePath = fileURLToPath(new URL('./probe-tool.ts', import.meta.url));

const formattingRuleIds: ReadonlySet<string> = new Set([
  '@stylistic/object-curly-newline',
  'local/specifier-newline',
  'perfectionist/sort-exports',
  'perfectionist/sort-imports',
  'perfectionist/sort-named-exports',
  'perfectionist/sort-named-imports',
]);

interface LintOutcomeValue {
  formattingRuleIds: string[];
  output: string | undefined;
  ruleIds: string[];
}

describe('eslint.config.ts with the local rules', () => {
  let checkingEslint: ESLint | undefined;
  let fixingEslint: ESLint | undefined;
  let untypedEslint: ESLint | undefined;

  beforeAll(() => {
    checkingEslint = new ESLint({ cwd: projectDirectory });
    untypedEslint = new ESLint({ cwd: projectDirectory, overrideConfig: [tseslint.configs.disableTypeChecked] });
    fixingEslint = new ESLint({ cwd: projectDirectory, fix: true });
  });

  const lint = async (eslint: ESLint | undefined, code: string, filePath: string = lintedFilePath): Promise<LintOutcomeValue> => {
    if (eslint === undefined) {
      throw new Error('ESLint is not initialized');
    }

    const results = await eslint.lintText(code, { filePath });
    const messages = results.flatMap(result => result.messages);
    const fatalMessages = messages.filter(message => message.fatal === true);

    if (fatalMessages.length > 0) {
      throw new Error(`Probe failed to lint ${filePath}: ${fatalMessages.map(message => message.message).join('; ')}`);
    }

    const ruleIds = messages.flatMap(message => (message.ruleId === null ? [] : [message.ruleId]));

    return {
      formattingRuleIds: ruleIds.filter(ruleId => formattingRuleIds.has(ruleId)),
      output: results.find(result => result.output !== undefined)?.output,
      ruleIds,
    };
  };

  const readRuleSeverity = async (filePath: string, ruleId: string): Promise<unknown> => {
    if (checkingEslint === undefined) {
      throw new Error('ESLint is not initialized');
    }

    const config: unknown = await checkingEslint.calculateConfigForFile(filePath);
    const rules = typeof config === 'object' && config !== null && 'rules' in config ? config.rules : undefined;
    const ruleConfig: unknown = typeof rules === 'object' && rules !== null && ruleId in rules ? Reflect.get(rules, ruleId) : undefined;

    return Array.isArray(ruleConfig) ? ruleConfig[0] : ruleConfig;
  };

  const fixTwice = async (code: string): Promise<{ firstPass: LintOutcomeValue; secondPass: LintOutcomeValue; text: string }> => {
    const firstPass = await lint(fixingEslint, code);
    const text = firstPass.output ?? code;
    const secondPass = await lint(fixingEslint, text);

    return { firstPass, secondPass, text };
  };

  describe('fixing import and export layout', () => {
    it.each([
      [
        'a regular import',
        'import { extname, basename } from \'node:path\';\n',
        'import {\n  basename,\n  extname,\n} from \'node:path\';\n',
      ],
      [
        'an already sorted import',
        'import { basename, extname } from \'node:path\';\n',
        'import {\n  basename,\n  extname,\n} from \'node:path\';\n',
      ],
      [
        'a type import',
        'import type { Stats, Dirent } from \'node:fs\';\n',
        'import type {\n  Dirent,\n  Stats,\n} from \'node:fs\';\n',
      ],
      [
        'a default import with named imports',
        'import path, { extname, basename } from \'node:path\';\n',
        'import path, {\n  basename,\n  extname,\n} from \'node:path\';\n',
      ],
      [
        'a re-export with two names',
        'export { extname, basename } from \'node:path\';\n',
        'export {\n  basename,\n  extname,\n} from \'node:path\';\n',
      ],
      [
        'a local export with two names',
        'const second = 2;\nconst first = 1;\nexport { second, first };\n',
        'const second = 2;\nconst first = 1;\nexport {\n  first,\n  second,\n};\n',
      ],
      [
        'three names',
        'import { join, extname, basename } from \'node:path\';\n',
        'import {\n  basename,\n  extname,\n  join,\n} from \'node:path\';\n',
      ],
      [
        'a multiline import with one name',
        'import {\n  basename,\n} from \'node:path\';\n',
        'import { basename } from \'node:path\';\n',
      ],
      [
        'a multiline import with two names on one line inside the braces',
        'import {\n  extname, basename,\n} from \'node:path\';\n',
        'import {\n  basename,\n  extname,\n} from \'node:path\';\n',
      ],
    ])('converges for %s in one fix run and leaves nothing for the second one', async (_name, code, expected) => {
      const { firstPass, secondPass, text } = await fixTwice(code);

      expect(text).toBe(expected);
      expect(firstPass.formattingRuleIds).toEqual([]);
      expect(secondPass.output).toBeUndefined();
      expect(secondPass.formattingRuleIds).toEqual([]);
    });

    it('reports the unformatted import before the fix', async () => {
      const outcome = await lint(checkingEslint, 'import { extname, basename } from \'node:path\';\n');

      expect(outcome.ruleIds).toContain('local/specifier-newline');
      expect(outcome.ruleIds).toContain('@stylistic/object-curly-newline');
      expect(outcome.ruleIds).toContain('perfectionist/sort-named-imports');
    });

    it('reports a multiline import with one name before the fix', async () => {
      const outcome = await lint(checkingEslint, 'import {\n  basename,\n} from \'node:path\';\n');

      expect(outcome.ruleIds).toContain('@stylistic/object-curly-newline');
    });

    it.each([
      ['a single name in one line', 'import { basename } from \'node:path\';\n'],
      ['two names, one per line, with a trailing comma', 'import {\n  basename,\n  extname,\n} from \'node:path\';\n'],
      ['a default import', 'import path from \'node:path\';\n'],
      ['a namespace import', 'import * as path from \'node:path\';\n'],
      ['an empty export', 'export {};\n'],
      ['an export of everything', 'export * from \'node:path\';\n'],
      ['an export with one name', 'export { basename } from \'node:path\';\n'],
    ])('does not change %s', async (_name, code) => {
      const outcome = await lint(fixingEslint, code);

      expect(outcome.output).toBeUndefined();
      expect(outcome.formattingRuleIds).toEqual([]);
    });

    it('does not break object literals, object patterns and interfaces', async () => {
      const code = [
        'export const options = { alpha: 1, beta: 2 };',
        'export const { alpha, beta } = options;',
        'export interface Pair { alpha: number; beta: number }',
        '',
      ].join('\n');

      const outcome = await lint(fixingEslint, code);

      expect(outcome.output).toBeUndefined();
      expect(outcome.formattingRuleIds).toEqual([]);
    });

    it('keeps a block comment between names and reports it', async () => {
      const code = 'import { extname, /* x */ basename } from \'node:path\';\n';

      const { secondPass, text } = await fixTwice(code);

      expect(text).toContain('/* x */');
      expect(secondPass.ruleIds).toContain('local/no-comments');
    });

    it('keeps a line comment between names and reports it', async () => {
      const code = 'import { extname, // x\n  basename } from \'node:path\';\n';

      const { secondPass, text } = await fixTwice(code);

      expect(text).toContain('// x');
      expect(secondPass.ruleIds).toContain('local/no-comments');
    });

    it('does not remove a comment while converging the layout of a neighbouring import', async () => {
      const code = 'import { extname, basename } from \'node:path\'; // x\n';

      const { text } = await fixTwice(code);

      expect(text).toContain('// x');
    });
  });

  describe('forbidden comments and directives', () => {
    it.each([
      ['a line comment', '// x\nexport const value = 1;\n'],
      ['a block comment', '/* x */\nexport const value = 1;\n'],
      ['a documentation comment', '/**\n * x\n */\nexport const value = 1;\n'],
      ['a disable directive for a block', '/* eslint-disable */\nexport const value = 1;\n'],
      ['a disable directive for the next line', '// eslint-disable-next-line no-console\nexport const value = 1;\n'],
      ['a disable directive for one rule', '/* eslint-disable local/no-comments */\nexport const value = 1;\n'],
      ['a type error suppression', '// @ts-expect-error\nexport const value: number = \'x\';\n'],
      ['a type error ignore directive', '// @ts-ignore\nexport const value: number = \'x\';\n'],
      ['a triple-slash reference', '/// <reference types="node" />\nexport const value = 1;\n'],
    ])('reports %s', async (_name, code) => {
      const outcome = await lint(checkingEslint, code);

      expect(outcome.ruleIds).toContain('local/no-comments');
    });

    it('does not let a disable directive hide the comment report', async () => {
      const outcome = await lint(checkingEslint, '/* eslint-disable local/no-comments */\nexport const value = 1;\n');

      expect(outcome.ruleIds.filter(ruleId => ruleId === 'local/no-comments')).toHaveLength(1);
    });

    it('does not report comment markers inside strings', async () => {
      const outcome = await lint(checkingEslint, 'export const text = \'// x\';\n');

      expect(outcome.ruleIds).not.toContain('local/no-comments');
    });
  });

  describe('ignored files', () => {
    it.each([
      ['a build output directory', 'apps/web/dist/main.ts'],
      ['a root build output directory', 'dist/main.ts'],
      ['a coverage directory', 'coverage/report.ts'],
      ['a turbo cache directory', '.turbo/cache.ts'],
    ])('returns no results for a file in %s when ignored files are not warned about', async (_name, relativePath) => {
      const eslint = new ESLint({ cwd: projectDirectory });

      const results = await eslint.lintText('// x\n', {
        filePath: fileURLToPath(new URL(`../../${relativePath}`, import.meta.url)),
        warnIgnored: false,
      });

      expect(results).toEqual([]);
    });
  });

  describe('other rules from the configuration', () => {
    it.each([
      ['any', 'export const value: any = 1;\n', '@typescript-eslint/no-explicit-any'],
      [
        'a non-null assertion',
        'const map = new Map<string, number>();\nexport const value = map.get(\'a\')!;\n',
        '@typescript-eslint/no-non-null-assertion',
      ],
      ['a missing return type', 'export function run() {\n  return 1;\n}\n', '@typescript-eslint/explicit-function-return-type'],
      ['a block without braces', 'export const run = (value: boolean): void => {\n  if (value) console.info(value);\n};\n', 'curly'],
    ])('reports %s', async (_name, code, expectedRuleId) => {
      const outcome = await lint(checkingEslint, code);

      expect(outcome.ruleIds).toContain(expectedRuleId);
    });
  });

  describe('interface strings', () => {
    const viewWithText = 'export const View = (): ReactElement => <main>Склад</main>;\n';
    const viewWithAttribute = 'export const View = (): ReactElement => <input placeholder="Поиск" />;\n';

    it.each([
      ['text in JSX', viewWithText],
      ['a user-facing attribute', viewWithAttribute],
    ])('reports %s in a TSX file of the application', async (_name, code) => {
      const outcome = await lint(checkingEslint, code, applicationFilePath);

      expect(outcome.ruleIds).toContain('local/no-ui-strings');
    });

    it.each([
      ['a TSX file of the application', applicationFilePath, true],
      ['a script file', scriptFilePath, false],
      ['a TS file of the application', applicationScriptFilePath, false],
    ])('enables the rule by scope for %s', async (_name, filePath, isEnabled) => {
      const severity = await readRuleSeverity(filePath, 'local/no-ui-strings');
      const isActive = severity === 1 || severity === 2 || severity === 'warn' || severity === 'error';

      expect(isActive).toBe(isEnabled);
    });

    it('does not report a catalog call in a TSX file of the application', async () => {
      const code = 'export const View = (): ReactElement => <main>{t(\'field.placeholder\')}</main>;\n';

      const outcome = await lint(checkingEslint, code, applicationFilePath);

      expect(outcome.ruleIds).not.toContain('local/no-ui-strings');
    });
  });

  describe('determinism of the engine core', () => {
    const engineCoreRuleIds: readonly string[] = ['no-restricted-globals', 'no-restricted-properties', 'no-restricted-syntax'];

    const forbiddenUsages: readonly (readonly [string, string, string])[] = [
      ['Date.now', 'export const read = (): number => Date.now();\n', 'no-restricted-properties'],
      ['Math.random', 'export const read = (): number => Math.random();\n', 'no-restricted-properties'],
      ['new Date() without arguments', 'export const read = (): Date => new Date();\n', 'no-restricted-syntax'],
      ['Date() called as a function', 'export const read = (): string => Date();\n', 'no-restricted-syntax'],
      ['setTimeout', 'export const run = (): void => {\n  setTimeout(() => 1, 10);\n};\n', 'no-restricted-globals'],
      ['setInterval', 'export const run = (): void => {\n  setInterval(() => 1, 10);\n};\n', 'no-restricted-globals'],
      ['clearTimeout', 'export const run = (id: number): void => {\n  clearTimeout(id);\n};\n', 'no-restricted-globals'],
      ['clearInterval', 'export const run = (id: number): void => {\n  clearInterval(id);\n};\n', 'no-restricted-globals'],
      ['setImmediate', 'export const run = (): void => {\n  setImmediate(() => 1);\n};\n', 'no-restricted-globals'],
      ['clearImmediate', 'export const run = (id: unknown): void => {\n  clearImmediate(id);\n};\n', 'no-restricted-globals'],
      ['requestAnimationFrame', 'export const run = (): void => {\n  requestAnimationFrame(() => 1);\n};\n', 'no-restricted-globals'],
      ['cancelAnimationFrame', 'export const run = (id: number): void => {\n  cancelAnimationFrame(id);\n};\n', 'no-restricted-globals'],
      ['requestIdleCallback', 'export const run = (): void => {\n  requestIdleCallback(() => 1);\n};\n', 'no-restricted-globals'],
      ['cancelIdleCallback', 'export const run = (id: number): void => {\n  cancelIdleCallback(id);\n};\n', 'no-restricted-globals'],
      ['performance', 'export const read = (): number => performance.now();\n', 'no-restricted-globals'],
      ['crypto', 'export const read = (): string => crypto.randomUUID();\n', 'no-restricted-globals'],
      ['indexedDB', 'export const open = (): unknown => indexedDB;\n', 'no-restricted-globals'],
      ['navigator', 'export const read = (): unknown => navigator;\n', 'no-restricted-globals'],
      ['self', 'export const read = (): unknown => self;\n', 'no-restricted-globals'],
      ['window', 'export const read = (): unknown => window;\n', 'no-restricted-globals'],
      ['document', 'export const read = (): unknown => document;\n', 'no-restricted-globals'],
      ['globalThis', 'export const read = (): unknown => globalThis;\n', 'no-restricted-globals'],
      ['fetch', 'export const read = (): unknown => fetch(\'https://example.test\');\n', 'no-restricted-globals'],
      ['postMessage', 'export const run = (): void => {\n  postMessage(\'x\', []);\n};\n', 'no-restricted-globals'],
      ['addEventListener', 'export const run = (): void => {\n  addEventListener(\'m\', () => 1);\n};\n', 'no-restricted-globals'],
      ['removeEventListener', 'export const run = (): void => {\n  removeEventListener(\'m\', () => 1);\n};\n', 'no-restricted-globals'],
      ['close', 'export const run = (): void => {\n  close();\n};\n', 'no-restricted-globals'],
      ['importScripts', 'export const read = (): unknown => importScripts;\n', 'no-restricted-globals'],
      ['onmessage', 'export const read = (): unknown => onmessage;\n', 'no-restricted-globals'],
      ['location', 'export const read = (): unknown => location.href;\n', 'no-restricted-globals'],
      ['BroadcastChannel', 'export const open = (): unknown => new BroadcastChannel(\'x\');\n', 'no-restricted-globals'],
      ['MessageChannel', 'export const open = (): unknown => new MessageChannel();\n', 'no-restricted-globals'],
      ['WebSocket', 'export const open = (): unknown => new WebSocket(\'wss://example.test\');\n', 'no-restricted-globals'],
      ['Worker', 'export const open = (): unknown => new Worker(\'x\');\n', 'no-restricted-globals'],
      ['XMLHttpRequest', 'export const open = (): unknown => new XMLHttpRequest();\n', 'no-restricted-globals'],
      ['caches', 'export const read = (): unknown => caches;\n', 'no-restricted-globals'],
      ['localStorage', 'export const read = (): unknown => localStorage;\n', 'no-restricted-globals'],
      ['sessionStorage', 'export const read = (): unknown => sessionStorage;\n', 'no-restricted-globals'],
      ['process', 'export const read = (): unknown => process.env;\n', 'no-restricted-globals'],
    ];

    it.each(forbiddenUsages)('reports %s in a source file of the core', async (_name, code, expectedRuleId) => {
      const outcome = await lint(checkingEslint, code, engineCoreFilePath);

      expect(outcome.ruleIds).toContain(expectedRuleId);
    });

    it.each(forbiddenUsages)('reports %s in a test file of the core', async (_name, code, expectedRuleId) => {
      const outcome = await lint(checkingEslint, code, engineCoreTestFilePath);

      expect(outcome.ruleIds).toContain(expectedRuleId);
    });

    it.each(forbiddenUsages)('does not report %s in a file outside of the core', async (_name, code) => {
      const engineEntryOutcome = await lint(checkingEslint, code, engineEntryFilePath);
      const applicationOutcome = await lint(checkingEslint, code, applicationIndexFilePath);

      expect(engineEntryOutcome.ruleIds.filter(ruleId => engineCoreRuleIds.includes(ruleId))).toEqual([]);
      expect(applicationOutcome.ruleIds.filter(ruleId => engineCoreRuleIds.includes(ruleId))).toEqual([]);
    });

    it.each([
      ['new Date with an explicit timestamp', 'export const read = (timestamp: number): Date => new Date(timestamp);\n'],
      ['new Date with zero', 'export const read = (): Date => new Date(0);\n'],
      ['a property named now on another object', 'export const read = (clock: { now: () => number }): number => clock.now();\n'],
      ['a property named random on another object', 'export const read = (source: { random: number }): number => source.random;\n'],
      ['a local variable named performance', 'export const read = (performance: number): number => performance + 1;\n'],
      ['queueMicrotask', 'export const run = (): void => {\n  queueMicrotask(() => 1);\n};\n'],
      ['a local variable named self', 'export const read = (self: number): number => self + 1;\n'],
      ['structuredClone', 'export const copy = (value: object): object => structuredClone(value);\n'],
      ['console', 'export const run = (): void => {\n  console.log(1);\n};\n'],
      ['Headers', 'export const read = (): unknown => new Headers();\n'],
      ['Request', 'export const read = (): unknown => new Request(\'https://example.test\');\n'],
      ['Response', 'export const read = (): unknown => new Response(null);\n'],
      ['URL', 'export const read = (): unknown => new URL(\'https://example.test\');\n'],
      ['TextDecoder', 'export const read = (): unknown => new TextDecoder();\n'],
      ['TextEncoder', 'export const read = (): unknown => new TextEncoder();\n'],
    ])('does not report %s in a file of the core', async (_name, code) => {
      const outcome = await lint(checkingEslint, code, engineCoreFilePath);

      expect(outcome.ruleIds.filter(ruleId => engineCoreRuleIds.includes(ruleId))).toEqual([]);
    });
  });

  const toValueImport = (specifier: string): string => `import { probe } from '${specifier}';\nexport const value = probe;\n`;
  const toTypeImport = (specifier: string): string => `import type { Probe } from '${specifier}';\nexport type Value = Probe;\n`;
  const toDynamicImport = (specifier: string): string => `export const load = (): Promise<unknown> => import('${specifier}');\n`;
  const toReExport = (specifier: string): string => `export { probe } from '${specifier}';\n`;
  const toTypeQuery = (specifier: string): string => `export type Value = import('${specifier}').Probe;\n`;

  const importForms: readonly (readonly [string, (specifier: string) => string])[] = [
    ['a value import', toValueImport],
    ['a type import', toTypeImport],
    ['a dynamic import', toDynamicImport],
    ['a re-export', toReExport],
    ['an import type query', toTypeQuery],
  ];

  const isRestricted = (ruleIds: readonly string[]): boolean =>
    ruleIds.includes('no-restricted-imports') || ruleIds.includes('no-restricted-syntax');

  describe('boundary of the demo engine in the web application', () => {
    const engineEntries: readonly (readonly [string, string])[] = [
      ['the package entry', '@skladburg/demo-engine'],
      ['the client entry', '@skladburg/demo-engine/client'],
      ['the worker entry', '@skladburg/demo-engine/worker?worker'],
      ['the testing entry', '@skladburg/demo-engine/testing'],
      ['a nested path', '@skladburg/demo-engine/client/types'],
    ];

    describe.each(importForms)('with %s', (_formName, toCode) => {
      it.each(engineEntries)('reports %s in a page', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), pageFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each(engineEntries)('reports %s in the client of the api layer', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), apiClientFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each(engineEntries)('allows %s in the demo transport', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), demoTransportFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(engineEntries)('allows %s in a test of the demo transport', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), demoTransportTestFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });
    });

    it.each([
      ['a test of a page', pageTestFilePath],
      ['a component test of a page', pageComponentTestFilePath],
      ['a test of the api client', apiClientTestFilePath],
    ])('allows the testing entry in %s', async (_name, filePath) => {
      const outcome = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/testing'), filePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a test of a page', pageTestFilePath],
      ['a component test of a page', pageComponentTestFilePath],
      ['a test of the api client', apiClientTestFilePath],
    ])('reports the other entries of the engine in %s', async (_name, filePath) => {
      const forbiddenSpecifiers = [
        '@skladburg/demo-engine',
        '@skladburg/demo-engine/client',
        '@skladburg/demo-engine/worker?worker',
        '@skladburg/demo-engine/testing/engine',
      ];

      for (const specifier of forbiddenSpecifiers) {
        const outcome = await lint(untypedEslint, toValueImport(specifier), filePath);

        expect(isRestricted(outcome.ruleIds), specifier).toBe(true);
      }
    });

    it.each([
      ['a relative module', './demo-engine'],
      ['another workspace package', '@skladburg/contracts'],
      ['a package with a similar name', '@skladburg/demo-engine-tools'],
    ])('does not report %s in a page', async (_name, specifier) => {
      const outcome = await lint(untypedEslint, toValueImport(specifier), pageFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it('does not apply to the engine package itself', async () => {
      const outcome = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), engineEntryFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a static import', toValueImport],
      ['a dynamic import', toDynamicImport],
    ])('explains where to take the engine from for %s', async (_name, toCode) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(toCode('@skladburg/demo-engine/client'), { filePath: pageFilePath });
      const message = result?.messages.find(item => item.ruleId === 'no-restricted-imports' || item.ruleId === 'no-restricted-syntax');

      expect(message?.message).toContain('shared/api/transport/demo');
    });
  });

  describe('boundary of the animation library in the web application', () => {
    const packageEntries: readonly (readonly [string, string])[] = [
      ['the package entry', 'motion'],
      ['the react entry', 'motion/react'],
      ['the lazy entry', 'motion/react-m'],
      ['the mini entry', 'motion/mini'],
    ];
    const segmentEntries: readonly (readonly [string, string])[] = [
      ['the public entry of the segment', '@/shared/lib/motion'],
      ['a nested path of the segment', '@/shared/lib/motion/MotionScope'],
    ];
    const restrictedPlaces: readonly (readonly [string, string])[] = [
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['app', applicationScriptFilePath],
      ['a test in app', applicationTestFilePath],
      ['a feature view', featureViewFilePath],
      ['a widget', widgetFilePath],
      ['a test of a widget', widgetTestFilePath],
      ['widgets/profile-menu outside of the chunk', profileMenuFilePath],
      ['a test of widgets/profile-menu outside of the chunk', profileMenuTestFilePath],
      ['shared/ui', sharedUiFilePath],
      ['shared/lib outside of the segment', sharedLibFilePath],
      ['the segment of the form library', formSegmentFilePath],
      ['a test of the segment of the form library', formSegmentTestFilePath],
      ['the client of the api layer', apiClientFilePath],
      ['the demo transport', demoTransportFilePath],
      ['shared/i18n', i18nFilePath],
      ['app/bootstrap', bootstrapFilePath],
      ['the location of shared/routing', routingLocationFilePath],
    ];

    describe.each(importForms)('with %s', (_formName, toCode) => {
      describe.each(restrictedPlaces)('in %s', (_placeName, filePath) => {
        it.each(packageEntries)('reports %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });

        it.each(segmentEntries)('reports %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });
      });

      it.each(packageEntries)('allows %s in the segment', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), motionSegmentFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(packageEntries)('allows %s in a test of the segment', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), motionSegmentTestFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(segmentEntries)('allows %s in the lazy chunk of the profile menu', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), profileMenuChunkFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(segmentEntries)('allows %s in a test of the lazy chunk of the profile menu', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), profileMenuChunkTestFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(packageEntries)('reports %s in the lazy chunk of the profile menu', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), profileMenuChunkFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each(packageEntries)('reports %s in a test of the lazy chunk of the profile menu', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), profileMenuChunkTestFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });
    });

    it.each([
      ['a package with a similar name', 'motion-dom'],
      ['a package that starts with the same letters', 'motions'],
      ['a sibling segment', '@/shared/lib/motion-tools'],
      ['another segment', '@/shared/lib/cn'],
      ['a relative module', './motion'],
    ])('does not report %s in a page', async (_name, specifier) => {
      const outcome = await lint(untypedEslint, toValueImport(specifier), pageFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a static import', toValueImport],
      ['a dynamic import', toDynamicImport],
    ])('explains where the animation library is allowed for %s', async (_name, toCode) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [packageResult] = await untypedEslint.lintText(toCode('motion/react'), { filePath: pageFilePath });
      const [segmentResult] = await untypedEslint.lintText(toCode('@/shared/lib/motion'), { filePath: pageFilePath });
      const readMessage = (messages: readonly Linter.LintMessage[] | undefined): string | undefined =>
        messages?.find(item => item.ruleId === 'no-restricted-imports' || item.ruleId === 'no-restricted-syntax')?.message;

      expect(readMessage(packageResult?.messages)).toContain('shared/lib/motion');
      expect(readMessage(segmentResult?.messages)).toContain('widgets/profile-menu/ui/menu');
    });

    it('keeps the engine boundary in the segment and in the lazy chunk', async () => {
      const code = toValueImport('@skladburg/demo-engine/client');

      for (const filePath of [motionSegmentFilePath, profileMenuChunkFilePath]) {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(isRestricted(outcome.ruleIds), filePath).toBe(true);
      }
    });

    it('keeps the testing entries closed in the segment and in the lazy chunk and open in their tests', async () => {
      const code = `${toValueImport('@/shared/api/index.testing')}${toValueImport('@/shared/routing/index.testing')}`;

      for (const filePath of [motionSegmentFilePath, profileMenuChunkFilePath]) {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(outcome.ruleIds.filter(ruleId => ruleId === 'no-restricted-imports'), filePath).toHaveLength(2);
      }

      for (const filePath of [motionSegmentTestFilePath, profileMenuChunkTestFilePath]) {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(isRestricted(outcome.ruleIds), filePath).toBe(false);
      }
    });

    it('keeps the lazy module restrictions of the persona switcher feature in the widgets next to the animation library', async () => {
      const code = `${toValueImport('motion/react')}${toValueImport('@/features/switch-persona')}`;
      const outcome = await lint(untypedEslint, code, widgetFilePath);

      expect(outcome.ruleIds).toContain('no-restricted-imports');
      expect(outcome.ruleIds).toContain('@typescript-eslint/no-restricted-imports');
    });
  });

  describe('boundary of the form library in the web application', () => {
    const packageEntries: readonly (readonly [string, string])[] = [
      ['the package entry', 'react-hook-form'],
      ['a nested entry', 'react-hook-form/dist/types'],
    ];
    const segmentEntries: readonly (readonly [string, string])[] = [
      ['the public entry of the segment', '@/shared/lib/form'],
      ['a nested path of the segment', '@/shared/lib/form/useCommandForm'],
    ];
    const restrictedPlaces: readonly (readonly [string, string])[] = [
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['app', applicationScriptFilePath],
      ['a test in app', applicationTestFilePath],
      ['a feature view', featureViewFilePath],
      ['a widget', widgetFilePath],
      ['a test of a widget', widgetTestFilePath],
      ['widgets/profile-menu outside of the chunk', profileMenuFilePath],
      ['the lazy chunk of the profile menu', profileMenuChunkFilePath],
      ['a test of the lazy chunk of the profile menu', profileMenuChunkTestFilePath],
      ['the button of the create-warehouse feature outside of the chunk', createWarehouseButtonFilePath],
      ['the api of the create-warehouse feature outside of the chunk', createWarehouseApiFilePath],
      ['shared/ui', sharedUiFilePath],
      ['shared/lib outside of the segment', sharedLibFilePath],
      ['the segment of the animation library', motionSegmentFilePath],
      ['a test of the segment of the animation library', motionSegmentTestFilePath],
      ['the client of the api layer', apiClientFilePath],
      ['the demo transport', demoTransportFilePath],
      ['shared/i18n', i18nFilePath],
      ['app/bootstrap', bootstrapFilePath],
      ['the location of shared/routing', routingLocationFilePath],
    ];

    describe.each(importForms)('with %s', (_formName, toCode) => {
      describe.each(restrictedPlaces)('in %s', (_placeName, filePath) => {
        it.each(packageEntries)('reports %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });

        it.each(segmentEntries)('reports %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });
      });

      it.each(packageEntries)('allows %s in the segment', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), formSegmentFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(packageEntries)('allows %s in a test of the segment', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), formSegmentTestFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      it.each(segmentEntries)('allows %s in the segment itself', async (_name, specifier) => {
        const outcome = await lint(untypedEslint, toCode(specifier), formSegmentFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });

      describe.each([
        ['the view of the lazy chunk of create-warehouse', createWarehouseFormViewFilePath],
        ['the hook of the lazy chunk of create-warehouse', createWarehouseFormHookFilePath],
        ['a test of the lazy chunk of create-warehouse', createWarehouseFormViewTestFilePath],
      ])('in %s', (_placeName, filePath) => {
        it.each(segmentEntries)('allows %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(false);
        });

        it.each(packageEntries)('reports %s', async (_name, specifier) => {
          const outcome = await lint(untypedEslint, toCode(specifier), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });

        it('reports the animation library', async () => {
          const outcome = await lint(untypedEslint, toCode('motion/react'), filePath);

          expect(isRestricted(outcome.ruleIds)).toBe(true);
        });
      });
    });

    it.each([
      ['a package with a similar name', 'react-hook-form-devtools'],
      ['a package that starts with the same letters', 'react-hook-forms'],
      ['a sibling segment', '@/shared/lib/form-tools'],
      ['another segment', '@/shared/lib/cn'],
      ['a relative module', './form'],
    ])('does not report %s in a page', async (_name, specifier) => {
      const outcome = await lint(untypedEslint, toValueImport(specifier), pageFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a static import', toValueImport],
      ['a dynamic import', toDynamicImport],
    ])('explains where the form library is allowed for %s', async (_name, toCode) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [packageResult] = await untypedEslint.lintText(toCode('react-hook-form'), { filePath: pageFilePath });
      const [segmentResult] = await untypedEslint.lintText(toCode('@/shared/lib/form'), { filePath: pageFilePath });
      const readMessage = (messages: readonly Linter.LintMessage[] | undefined): string | undefined =>
        messages?.find(item => item.ruleId === 'no-restricted-imports' || item.ruleId === 'no-restricted-syntax')?.message;

      expect(readMessage(packageResult?.messages)).toContain('shared/lib/form');
      expect(readMessage(segmentResult?.messages)).toContain('lazy chunk');
    });

    it('keeps the engine boundary in the segment', async () => {
      const outcome = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), formSegmentFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(true);
    });

    it('keeps the testing entries closed in the segment and open in its tests', async () => {
      const code = `${toValueImport('@/shared/api/index.testing')}${toValueImport('@/shared/routing/index.testing')}`;
      const sourceOutcome = await lint(untypedEslint, code, formSegmentFilePath);
      const testOutcome = await lint(untypedEslint, code, formSegmentTestFilePath);

      expect(sourceOutcome.ruleIds.filter(ruleId => ruleId === 'no-restricted-imports')).toHaveLength(2);
      expect(isRestricted(testOutcome.ruleIds)).toBe(false);
    });

    it('keeps the animation library closed outside of its segment inside the segment of the form library', async () => {
      const outcome = await lint(untypedEslint, toValueImport('motion/react'), formSegmentFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(true);
    });
  });

  describe('boundary of the contract registry in the web application', () => {
    const registrySpecifier = '@skladburg/contracts/registry';

    describe.each(importForms)('with %s', (_formName, toCode) => {
      it.each([
        ['a page', pageFilePath],
        ['a test of a page', pageTestFilePath],
        ['the client of the api layer', apiClientFilePath],
        ['a test of the api client', apiClientTestFilePath],
        ['the demo transport', demoTransportFilePath],
        ['a test of the demo transport', demoTransportTestFilePath],
        ['shared/i18n', i18nFilePath],
        ['a test in shared/i18n', i18nTestFilePath],
        ['app/bootstrap', bootstrapFilePath],
        ['a test in app/bootstrap', bootstrapTestFilePath],
        ['the location of shared/routing', routingLocationFilePath],
        ['a test of the location of shared/routing', routingLocationTestFilePath],
      ])('reports the registry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(registrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each([
        ['the core of the engine', engineCoreFilePath],
        ['a test in the core of the engine', engineCoreTestFilePath],
      ])('allows the registry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(registrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });
    });

    it.each([
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['the demo transport', demoTransportFilePath],
    ])('allows the runtime entry of the contracts in %s', async (_name, filePath) => {
      const outcome = await lint(untypedEslint, toValueImport('@skladburg/contracts/runtime'), filePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it('explains why the registry is closed to the web application', async () => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(toValueImport(registrySpecifier), { filePath: pageFilePath });
      const message = result?.messages.find(item => item.ruleId === 'no-restricted-imports');

      expect(message?.message).toContain('initial bundle');
    });
  });

  describe('boundary of the testing entry of shared/api in the web application', () => {
    const testingEntrySpecifier = '@/shared/api/index.testing';

    describe.each(importForms)('with %s', (_formName, toCode) => {
      it.each([
        ['a page', pageFilePath],
        ['the client of the api layer', apiClientFilePath],
        ['the demo transport', demoTransportFilePath],
      ])('reports the testing entry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(testingEntrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each([
        ['a test of a page', pageTestFilePath],
        ['a component test of a page', pageComponentTestFilePath],
        ['a test of the api client', apiClientTestFilePath],
        ['a test of the demo transport', demoTransportTestFilePath],
      ])('allows the testing entry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(testingEntrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });
    });

    it.each([
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['the client of the api layer', apiClientFilePath],
    ])('does not report the public entry of shared/api in %s', async (_name, filePath) => {
      const outcome = await lint(untypedEslint, toValueImport('@/shared/api'), filePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a sibling module', '@/shared/api/index.testing-tools'],
      ['a nested path', '@/shared/api/react/testing/createTestRuntime'],
      ['another slice', '@/shared/i18n/index.testing'],
    ])('does not report %s in a page', async (_name, specifier) => {
      const outcome = await lint(untypedEslint, toValueImport(specifier), pageFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a static import', toValueImport],
      ['a dynamic import', toDynamicImport],
      ['an import type query', toTypeQuery],
    ])('explains that the testing entry is for tests for %s', async (_name, toCode) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(toCode(testingEntrySpecifier), { filePath: pageFilePath });
      const message = result?.messages.find(item => item.ruleId === 'no-restricted-imports' || item.ruleId === 'no-restricted-syntax');

      expect(message?.message).toContain('for tests only');
    });

    it('keeps the engine boundary in a page next to the testing entry rule', async () => {
      const code = `${toValueImport(testingEntrySpecifier)}${toValueImport('@skladburg/demo-engine/client')}`;
      const outcome = await lint(untypedEslint, code, pageFilePath);

      expect(outcome.ruleIds.filter(ruleId => ruleId === 'no-restricted-imports')).toHaveLength(2);
    });

    it('keeps the engine testing entry allowed in tests and the other entries forbidden', async () => {
      const allowed = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/testing'), pageTestFilePath);
      const forbidden = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), pageTestFilePath);

      expect(isRestricted(allowed.ruleIds)).toBe(false);
      expect(isRestricted(forbidden.ruleIds)).toBe(true);
    });
  });

  describe('device time zone in the engine core and the web application', () => {
    const timeZoneUsages: readonly (readonly [string, string])[] = [
      ['getFullYear', 'export const read = (date: Date): number => date.getFullYear();\n'],
      ['getMonth', 'export const read = (date: Date): number => date.getMonth();\n'],
      ['getDate', 'export const read = (date: Date): number => date.getDate();\n'],
      ['getDay', 'export const read = (date: Date): number => date.getDay();\n'],
      ['getHours', 'export const read = (date: Date): number => date.getHours();\n'],
      ['getMinutes', 'export const read = (date: Date): number => date.getMinutes();\n'],
      ['getSeconds', 'export const read = (date: Date): number => date.getSeconds();\n'],
      ['getMilliseconds', 'export const read = (date: Date): number => date.getMilliseconds();\n'],
      ['getYear', 'export const read = (date: Date): number => date.getYear();\n'],
      ['getTimezoneOffset', 'export const read = (date: Date): number => date.getTimezoneOffset();\n'],
      ['setFullYear', 'export const write = (date: Date): number => date.setFullYear(2026);\n'],
      ['setMonth', 'export const write = (date: Date): number => date.setMonth(1);\n'],
      ['setDate', 'export const write = (date: Date): number => date.setDate(1);\n'],
      ['setHours', 'export const write = (date: Date): number => date.setHours(1);\n'],
      ['setMinutes', 'export const write = (date: Date): number => date.setMinutes(1);\n'],
      ['setSeconds', 'export const write = (date: Date): number => date.setSeconds(1);\n'],
      ['setMilliseconds', 'export const write = (date: Date): number => date.setMilliseconds(1);\n'],
      ['setYear', 'export const write = (date: Date): number => date.setYear(26);\n'],
      ['an optional call of getHours', 'export const read = (date: Date | undefined): number | undefined => date?.getHours();\n'],
      ['a reference to getHours', 'export const read = (): unknown => Date.prototype.getHours;\n'],
      ['toLocaleString', 'export const read = (date: Date): string => date.toLocaleString();\n'],
      ['toLocaleDateString', 'export const read = (date: Date): string => date.toLocaleDateString();\n'],
      ['toLocaleTimeString', 'export const read = (date: Date): string => date.toLocaleTimeString();\n'],
      ['toDateString', 'export const read = (date: Date): string => date.toDateString();\n'],
      ['toTimeString', 'export const read = (date: Date): string => date.toTimeString();\n'],
      ['new Date with two components', 'export const read = (): Date => new Date(2026, 0);\n'],
      ['new Date with three components', 'export const read = (): Date => new Date(2026, 0, 1);\n'],
      ['new Date with a string', 'export const read = (): Date => new Date(\'2026-01-01\');\n'],
      ['new Date with a template string', 'export const read = (day: string): Date => new Date(`2026-01-${day}`);\n'],
      ['Date.parse', 'export const read = (): number => Date.parse(\'2026-01-01\');\n'],
      ['a reference to Date.parse', 'export const read = (): unknown => [\'2026-01-01\'].map(Date.parse);\n'],
      ['new Intl.DateTimeFormat without options', 'export const read = (): unknown => new Intl.DateTimeFormat(\'ru\');\n'],
      ['Intl.DateTimeFormat called without options', 'export const read = (): unknown => Intl.DateTimeFormat(\'ru\');\n'],
      [
        'Intl.DateTimeFormat without a time zone',
        'export const read = (): unknown => new Intl.DateTimeFormat(\'ru\', { hour: \'numeric\' });\n',
      ],
      [
        'Intl.DateTimeFormat with options that are not a literal',
        'export const read = (options: object): unknown => new Intl.DateTimeFormat(\'ru\', options);\n',
      ],
      [
        'Intl.DateTimeFormat with a time zone in a nested call',
        'export const read = (): unknown => new Intl.DateTimeFormat(\'ru\', Object.freeze({ timeZone: \'UTC\' }));\n',
      ],
      ['Temporal.Now', 'export const read = (): unknown => Temporal.Now.instant();\n'],
    ];

    const allowedUsages: readonly (readonly [string, string])[] = [
      ['getUTCHours', 'export const read = (date: Date): number => date.getUTCHours();\n'],
      ['setUTCDate', 'export const write = (date: Date): number => date.setUTCDate(1);\n'],
      ['Date.UTC', 'export const read = (): number => Date.UTC(2026, 0, 1);\n'],
      ['toISOString of a date from a timestamp', 'export const read = (timestamp: number): string => new Date(timestamp).toISOString();\n'],
      ['new Date with zero', 'export const read = (): Date => new Date(0);\n'],
      [
        'Intl.DateTimeFormat with a time zone shorthand',
        'export const read = (timeZone: string): unknown => Intl.DateTimeFormat(\'en-US\', { timeZone });\n',
      ],
      [
        'new Intl.DateTimeFormat with a time zone value',
        'export const read = (): unknown => new Intl.DateTimeFormat(\'ru\', { hour: \'numeric\', timeZone: \'UTC\' });\n',
      ],
      ['new Intl.NumberFormat', 'export const read = (): unknown => new Intl.NumberFormat(\'ru\');\n'],
      ['Intl.NumberFormat called as a function', 'export const read = (): unknown => Intl.NumberFormat(\'ru\');\n'],
      ['the type Intl.DateTimeFormat', 'export type Formatter = Intl.DateTimeFormat;\n'],
    ];

    const readSyntaxRuleIds = (ruleIds: readonly string[]): string[] => ruleIds.filter(ruleId => ruleId === 'no-restricted-syntax');

    describe('in the engine core', () => {
      it.each(timeZoneUsages)('reports %s in a source file of the core', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, engineCoreFilePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).not.toEqual([]);
      });

      it.each(timeZoneUsages)('reports %s in a test file of the core', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, engineCoreTestFilePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).not.toEqual([]);
      });

      it.each(timeZoneUsages)('does not report %s outside of the core and the web application', async (_name, code) => {
        const workerOutcome = await lint(untypedEslint, code, engineWorkerFilePath);
        const engineEntryOutcome = await lint(untypedEslint, code, engineEntryFilePath);
        const scriptOutcome = await lint(untypedEslint, code, scriptsProbeFilePath);

        expect(readSyntaxRuleIds(workerOutcome.ruleIds)).toEqual([]);
        expect(readSyntaxRuleIds(engineEntryOutcome.ruleIds)).toEqual([]);
        expect(readSyntaxRuleIds(scriptOutcome.ruleIds)).toEqual([]);
      });

      it.each(allowedUsages)('allows %s in a file of the core', async (_name, code) => {
        const sourceOutcome = await lint(untypedEslint, code, engineCoreFilePath);
        const testOutcome = await lint(untypedEslint, code, engineCoreTestFilePath);

        expect(readSyntaxRuleIds(sourceOutcome.ruleIds)).toEqual([]);
        expect(readSyntaxRuleIds(testOutcome.ruleIds)).toEqual([]);
      });

      it('keeps the older restrictions of the core next to the time zone ones', async () => {
        const code = 'export const read = (date: Date): number => Date.now() + Math.random() + date.getHours() + new Date().getTime();\n';
        const outcome = await lint(untypedEslint, code, engineCoreFilePath);

        expect(outcome.ruleIds.filter(ruleId => ruleId === 'no-restricted-properties')).toHaveLength(2);
        expect(readSyntaxRuleIds(outcome.ruleIds)).toHaveLength(2);
      });

      it('suggests the replacement in the message', async () => {
        if (untypedEslint === undefined) {
          throw new Error('ESLint is not initialized');
        }

        const [result] = await untypedEslint.lintText(timeZoneUsages[0]?.[1] ?? '', { filePath: engineCoreFilePath });
        const message = result?.messages.find(lintMessage => lintMessage.ruleId === 'no-restricted-syntax');

        expect(message?.message).toContain('getUTC*');
        expect(message?.message).toContain('core/calendar');
      });
    });

    describe('in the web application', () => {
      it.each(timeZoneUsages)('reports %s in a page', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, pageFilePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).not.toEqual([]);
      });

      it.each(timeZoneUsages)('reports %s in a test of a page', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, pageTestFilePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).not.toEqual([]);
      });

      it.each(timeZoneUsages)('reports %s in the client of the api layer, the demo transport and its test', async (_name, code) => {
        const clientOutcome = await lint(untypedEslint, code, apiClientFilePath);
        const transportOutcome = await lint(untypedEslint, code, demoTransportFilePath);
        const transportTestOutcome = await lint(untypedEslint, code, demoTransportTestFilePath);

        expect(readSyntaxRuleIds(clientOutcome.ruleIds)).not.toEqual([]);
        expect(readSyntaxRuleIds(transportOutcome.ruleIds)).not.toEqual([]);
        expect(readSyntaxRuleIds(transportTestOutcome.ruleIds)).not.toEqual([]);
      });

      it.each(timeZoneUsages)('does not report %s in shared/i18n and app/bootstrap', async (_name, code) => {
        for (const filePath of [i18nFilePath, i18nTestFilePath, bootstrapFilePath, bootstrapTestFilePath]) {
          const outcome = await lint(untypedEslint, code, filePath);

          expect(readSyntaxRuleIds(outcome.ruleIds), filePath).toEqual([]);
        }
      });

      it.each(allowedUsages)('allows %s in a page and in its test', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, pageFilePath);
        const testOutcome = await lint(untypedEslint, code, pageTestFilePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).toEqual([]);
        expect(readSyntaxRuleIds(testOutcome.ruleIds)).toEqual([]);
      });

      it('suggests formatting through shared/i18n in the message', async () => {
        if (untypedEslint === undefined) {
          throw new Error('ESLint is not initialized');
        }

        const [result] = await untypedEslint.lintText(timeZoneUsages[0]?.[1] ?? '', { filePath: pageFilePath });
        const message = result?.messages.find(lintMessage => lintMessage.ruleId === 'no-restricted-syntax');

        expect(message?.message).toContain('shared/i18n');
      });
    });

    describe('next to the boundary of the demo engine', () => {
      const engineImport = toValueImport('@skladburg/demo-engine/client');
      const engineDynamicImport = toDynamicImport('@skladburg/demo-engine/client');
      const timeZoneCode = 'export const read = (date: Date): number => date.getHours();\n';

      it.each([
        ['a page', pageFilePath],
        ['the client of the api layer', apiClientFilePath],
      ])('reports both the engine import and the time zone in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${engineDynamicImport}${timeZoneCode}`, filePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).toHaveLength(2);
      });

      it.each([
        ['a test of a page', pageTestFilePath],
        ['a test of the api client', apiClientTestFilePath],
      ])('reports both the engine dynamic import and the time zone in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${engineDynamicImport}${timeZoneCode}`, filePath);

        expect(readSyntaxRuleIds(outcome.ruleIds)).toHaveLength(2);
      });

      it('reports the engine import and the time zone in a page', async () => {
        const outcome = await lint(untypedEslint, `${engineImport}${timeZoneCode}`, pageFilePath);

        expect(outcome.ruleIds).toContain('no-restricted-imports');
        expect(readSyntaxRuleIds(outcome.ruleIds)).toHaveLength(1);
      });

      it.each([
        ['shared/i18n', i18nFilePath],
        ['app/bootstrap', bootstrapFilePath],
      ])('keeps the engine boundary and drops the time zone in %s', async (_name, filePath) => {
        const staticOutcome = await lint(untypedEslint, `${engineImport}${timeZoneCode}`, filePath);
        const dynamicOutcome = await lint(untypedEslint, `${engineDynamicImport}${timeZoneCode}`, filePath);

        expect(staticOutcome.ruleIds).toContain('no-restricted-imports');
        expect(readSyntaxRuleIds(staticOutcome.ruleIds)).toEqual([]);
        expect(readSyntaxRuleIds(dynamicOutcome.ruleIds)).toHaveLength(1);
      });

      it.each([
        ['a test in shared/i18n', i18nTestFilePath],
        ['a test in app/bootstrap', bootstrapTestFilePath],
      ])('keeps the testing entry allowed and the other entries forbidden in %s', async (_name, filePath) => {
        const allowed = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/testing'), filePath);
        const forbidden = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), filePath);

        expect(isRestricted(allowed.ruleIds)).toBe(false);
        expect(isRestricted(forbidden.ruleIds)).toBe(true);
      });

      it.each([
        ['the demo transport', demoTransportFilePath],
        ['a test of the demo transport', demoTransportTestFilePath],
      ])('keeps the engine allowed and reports the time zone in %s', async (_name, filePath) => {
        const engineOutcome = await lint(untypedEslint, engineDynamicImport, filePath);
        const timeZoneOutcome = await lint(untypedEslint, timeZoneCode, filePath);

        expect(isRestricted(engineOutcome.ruleIds)).toBe(false);
        expect(readSyntaxRuleIds(timeZoneOutcome.ruleIds)).toHaveLength(1);
      });
    });
  });

  describe('navigation only through shared/routing in the web application', () => {
    const navigationUsages: readonly (readonly [string, string])[] = [
      ['reading location.hash', 'export const read = (): string => location.hash;\n'],
      ['reading window.location.hash', 'export const read = (): string => window.location.hash;\n'],
      ['reading globalThis.location.hash', 'export const read = (): string => globalThis.location.hash;\n'],
      ['reading document.location.hash', 'export const read = (): string => document.location.hash;\n'],
      ['reading self.location.hash', 'export const read = (): string => self.location.hash;\n'],
      ['reading hash through an optional chain', 'export const read = (): string | undefined => window.location?.hash;\n'],
      ['reading hash by a string key', 'export const read = (): string => window.location[\'hash\'];\n'],
      ['writing location.hash', 'export const write = (): void => {\n  location.hash = \'#/deals\';\n};\n'],
      ['writing window.location.hash', 'export const write = (): void => {\n  window.location.hash = \'#/deals\';\n};\n'],
      ['location.assign', 'export const go = (): void => {\n  location.assign(\'/\');\n};\n'],
      ['window.location.assign', 'export const go = (): void => {\n  window.location.assign(\'/\');\n};\n'],
      ['location.replace', 'export const go = (): void => {\n  location.replace(\'/\');\n};\n'],
      ['document.location.replace', 'export const go = (): void => {\n  document.location.replace(\'/\');\n};\n'],
      ['location.reload', 'export const go = (): void => {\n  location.reload();\n};\n'],
      ['window.location.reload', 'export const go = (): void => {\n  window.location.reload();\n};\n'],
      ['globalThis.location.reload', 'export const go = (): void => {\n  globalThis.location.reload();\n};\n'],
      ['a reference to location.assign', 'export const read = (): unknown => window.location.assign;\n'],
      ['history.pushState', 'export const go = (): void => {\n  history.pushState(null, \'\', \'#/deals\');\n};\n'],
      ['window.history.pushState', 'export const go = (): void => {\n  window.history.pushState(null, \'\', \'#/deals\');\n};\n'],
      ['history.replaceState', 'export const go = (): void => {\n  history.replaceState(null, \'\', \'#/deals\');\n};\n'],
      ['window.history.replaceState', 'export const go = (): void => {\n  window.history.replaceState(null, \'\', \'#/deals\');\n};\n'],
      [
        'globalThis.history.replaceState',
        'export const go = (): void => {\n  globalThis.history.replaceState(null, \'\', \'#/deals\');\n};\n',
      ],
      [
        'an optional call of history.pushState',
        'export const go = (): void => {\n  window.history?.pushState(null, \'\', \'#/deals\');\n};\n',
      ],
      ['history.back', 'export const go = (): void => {\n  history.back();\n};\n'],
      ['window.history.back', 'export const go = (): void => {\n  window.history.back();\n};\n'],
      ['history.forward', 'export const go = (): void => {\n  history.forward();\n};\n'],
      ['window.history.forward', 'export const go = (): void => {\n  window.history.forward();\n};\n'],
      ['history.go', 'export const go = (): void => {\n  history.go(-1);\n};\n'],
      ['globalThis.history.go', 'export const go = (): void => {\n  globalThis.history.go(-2);\n};\n'],
      ['an optional call of history.back', 'export const go = (): void => {\n  window.history?.back();\n};\n'],
      ['an optional call of history.go', 'export const go = (): void => {\n  window.history?.go(1);\n};\n'],
      ['a reference to history.back', 'export const read = (): unknown => window.history.back;\n'],
      ['history.back by a string key', 'export const go = (): void => {\n  window.history[\'back\']();\n};\n'],
      ['taking hash out of location', 'export const { hash } = location;\n'],
      ['taking hash out of window.location', 'export const { hash } = window.location;\n'],
      ['taking reload out of document.location', 'export const { reload } = document.location;\n'],
      ['taking pushState out of history', 'export const { pushState } = history;\n'],
      ['taking replaceState out of window.history', 'export const { replaceState } = window.history;\n'],
      ['taking back out of history', 'export const { back } = history;\n'],
      ['taking forward out of window.history', 'export const { forward } = window.history;\n'],
      ['taking go out of window.history', 'export const { go } = window.history;\n'],
      ['assigning location.href', 'export const go = (): void => {\n  location.href = \'/\';\n};\n'],
      ['assigning window.location.search', 'export const go = (): void => {\n  window.location.search = \'?a=1\';\n};\n'],
      ['assigning window.location.pathname', 'export const go = (): void => {\n  window.location.pathname = \'/a\';\n};\n'],
      ['assigning window.location', 'export const go = (): void => {\n  window.location = \'/\';\n};\n'],
      ['assigning location', 'export const go = (): void => {\n  location = \'/\';\n};\n'],
    ];

    const allowedNavigationUsages: readonly (readonly [string, string])[] = [
      ['reading location.origin', 'export const read = (): string => location.origin;\n'],
      ['reading window.location.pathname', 'export const read = (): string => window.location.pathname;\n'],
      ['reading location.href', 'export const read = (): string => location.href;\n'],
      ['reading location.search', 'export const read = (): string => document.location.search;\n'],
      ['taking origin out of window.location', 'export const { origin } = window.location;\n'],
      ['reading history.length', 'export const read = (): number => history.length;\n'],
      ['reading window.history.state', 'export const read = (): unknown => window.history.state;\n'],
      ['taking length out of history', 'export const { length } = window.history;\n'],
      ['hash of a URL object', 'export const read = (url: URL): string => url.hash;\n'],
      ['hash of a location member of another object', 'export const read = (props: { location: URL }): string => props.location.hash;\n'],
      ['reload of another object', 'export const go = (source: { reload: () => void }): void => {\n  source.reload();\n};\n'],
      ['replace of a string', 'export const read = (text: string): string => text.replace(\'a\', \'b\');\n'],
      ['back of another object', 'export const go = (source: { back: () => void }): void => {\n  source.back();\n};\n'],
      ['go of another object', 'export const go = (source: { go: (step: number) => void }): void => {\n  source.go(1);\n};\n'],
      ['back of a memory location', 'export const go = (location: { back: () => void }): void => {\n  location.back();\n};\n'],
      ['pushState of another object', 'export const go = (source: { pushState: () => void }): void => {\n  source.pushState();\n};\n'],
      ['assign of Object', 'export const read = (): object => Object.assign({}, {});\n'],
      [
        'hash taken out of a plain object',
        'export const read = (value: { hash: string }): string => {\n  const { hash } = value;\n  return hash;\n};\n',
      ],
      [
        'assigning another property of a variable named like a member',
        'export const go = (value: { href: string }): void => {\n  value.href = \'/\';\n};\n',
      ],
    ];

    const readNavigationRuleIds = (ruleIds: readonly string[]): string[] => ruleIds.filter(ruleId => ruleId === 'no-restricted-syntax');

    const restrictedPlaces: readonly (readonly [string, string])[] = [
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['a component test of a page', pageComponentTestFilePath],
      ['app', applicationScriptFilePath],
      ['a test in app', applicationTestFilePath],
      ['app/bootstrap', bootstrapFilePath],
      ['a test in app/bootstrap', bootstrapTestFilePath],
      ['shared/i18n', i18nFilePath],
      ['a test in shared/i18n', i18nTestFilePath],
      ['the client of the api layer', apiClientFilePath],
      ['the demo transport', demoTransportFilePath],
      ['a test of the demo transport', demoTransportTestFilePath],
      ['shared/routing/react', routingReactFilePath],
      ['a test in shared/routing/react', routingReactTestFilePath],
      ['shared/routing/address', routingAddressFilePath],
    ];

    const ownerPlaces: readonly (readonly [string, string])[] = [
      ['shared/routing/location', routingLocationFilePath],
      ['a test in shared/routing/location', routingLocationTestFilePath],
      ['shared/routing/location/testing', routingLocationTestingFilePath],
      ['a test in shared/routing/location/testing', routingLocationTestingTestFilePath],
    ];

    describe.each(restrictedPlaces)('in %s', (_placeName, filePath) => {
      it.each(navigationUsages)('reports %s', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(1);
      });

      it.each(allowedNavigationUsages)('allows %s', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toEqual([]);
      });
    });

    describe.each(ownerPlaces)('in %s', (_placeName, filePath) => {
      it.each(navigationUsages)('allows %s', async (_name, code) => {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toEqual([]);
      });
    });

    it('does not apply to files outside of the web application', async () => {
      const outcome = await lint(untypedEslint, 'export const read = (): string => window.location.hash;\n', scriptFilePath);

      expect(readNavigationRuleIds(outcome.ruleIds)).toEqual([]);
    });

    it('reports every navigation call of one file separately', async () => {
      const code = [
        'export const go = (): void => {',
        '  window.location.hash = \'#/a\';',
        '  window.history.pushState(null, \'\', \'#/b\');',
        '  location.reload();',
        '};',
        '',
      ].join('\n');
      const outcome = await lint(untypedEslint, code, pageFilePath);

      expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(3);
    });

    it.each([
      ['a page', pageFilePath],
      ['app/bootstrap', bootstrapFilePath],
      ['shared/i18n', i18nFilePath],
      ['shared/routing/react', routingReactFilePath],
    ])('points to shared/routing in the messages in %s', async (_name, filePath) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      for (const [usageName, code] of navigationUsages) {
        const [result] = await untypedEslint.lintText(code, { filePath });
        const message = result?.messages.find(item => item.ruleId === 'no-restricted-syntax');

        expect(message?.message, usageName).toContain('@/shared/routing');
      }
    });

    describe('next to the time zone restrictions and the engine boundary', () => {
      const timeZoneCode = 'export const read = (date: Date): number => date.getHours();\n';
      const navigationCode = 'export const go = (): void => {\n  window.location.reload();\n};\n';

      it.each([
        ['a page', pageFilePath],
        ['a test of a page', pageTestFilePath],
        ['the demo transport', demoTransportFilePath],
        ['a test of the demo transport', demoTransportTestFilePath],
        ['shared/routing/react', routingReactFilePath],
      ])('reports both the time zone and the navigation in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${timeZoneCode}${navigationCode}`, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(2);
      });

      it.each([
        ['shared/i18n', i18nFilePath],
        ['a test in shared/i18n', i18nTestFilePath],
        ['app/bootstrap', bootstrapFilePath],
        ['a test in app/bootstrap', bootstrapTestFilePath],
      ])('reports the navigation and drops the time zone in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${timeZoneCode}${navigationCode}`, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(1);
      });

      it.each(ownerPlaces)('reports the time zone and allows the navigation in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${timeZoneCode}${navigationCode}`, filePath);

        expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(1);
      });

      it.each([
        ['shared/routing/location', routingLocationFilePath],
        ['shared/routing/location/testing', routingLocationTestingFilePath],
      ])('keeps the engine boundary in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), filePath);

        expect(outcome.ruleIds).toContain('no-restricted-imports');
      });

      it.each([
        ['a test in shared/routing/location', routingLocationTestFilePath],
        ['a test in shared/routing/location/testing', routingLocationTestingTestFilePath],
      ])('keeps the engine testing entry allowed and the other entries forbidden in %s', async (_name, filePath) => {
        const allowed = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/testing'), filePath);
        const forbidden = await lint(untypedEslint, toValueImport('@skladburg/demo-engine/client'), filePath);

        expect(isRestricted(allowed.ruleIds)).toBe(false);
        expect(isRestricted(forbidden.ruleIds)).toBe(true);
      });

      it('keeps the engine boundary and the testing entry of shared/api next to the navigation in a page', async () => {
        const code = `${toValueImport('@skladburg/demo-engine/client')}${toValueImport('@/shared/api/index.testing')}${navigationCode}`;
        const outcome = await lint(untypedEslint, code, pageFilePath);

        expect(outcome.ruleIds.filter(ruleId => ruleId === 'no-restricted-imports')).toHaveLength(2);
        expect(readNavigationRuleIds(outcome.ruleIds)).toHaveLength(1);
      });
    });
  });

  describe('boundary of the testing entry of shared/routing in the web application', () => {
    const testingEntrySpecifier = '@/shared/routing/index.testing';

    describe.each(importForms)('with %s', (_formName, toCode) => {
      it.each([
        ['a page', pageFilePath],
        ['app', applicationScriptFilePath],
        ['app/bootstrap', bootstrapFilePath],
        ['shared/i18n', i18nFilePath],
        ['the client of the api layer', apiClientFilePath],
        ['the demo transport', demoTransportFilePath],
        ['shared/routing/react', routingReactFilePath],
        ['shared/routing/location', routingLocationFilePath],
        ['shared/routing/location/testing', routingLocationTestingFilePath],
      ])('reports the testing entry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(testingEntrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });

      it.each([
        ['a test of a page', pageTestFilePath],
        ['a component test of a page', pageComponentTestFilePath],
        ['a test in app', applicationTestFilePath],
        ['a test in app/bootstrap', bootstrapTestFilePath],
        ['a test in shared/i18n', i18nTestFilePath],
        ['a test of the api client', apiClientTestFilePath],
        ['a test of the demo transport', demoTransportTestFilePath],
        ['a test in shared/routing/react', routingReactTestFilePath],
        ['a test in shared/routing/location', routingLocationTestFilePath],
        ['a test in shared/routing/location/testing', routingLocationTestingTestFilePath],
      ])('allows the testing entry in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, toCode(testingEntrySpecifier), filePath);

        expect(isRestricted(outcome.ruleIds)).toBe(false);
      });
    });

    it.each([
      ['a page', pageFilePath],
      ['a test of a page', pageTestFilePath],
      ['app/bootstrap', bootstrapFilePath],
      ['shared/routing/react', routingReactFilePath],
    ])('does not report the public entry of shared/routing in %s', async (_name, filePath) => {
      const outcome = await lint(untypedEslint, toValueImport('@/shared/routing'), filePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a sibling module', '@/shared/routing/index.testing-tools'],
      ['a nested path', '@/shared/routing/location/testing/createMemoryLocation'],
      ['the testing entry of another slice', '@/shared/i18n/index.testing'],
      ['a relative path', './index.testing'],
    ])('does not report %s in a page', async (_name, specifier) => {
      const outcome = await lint(untypedEslint, toValueImport(specifier), pageFilePath);

      expect(isRestricted(outcome.ruleIds)).toBe(false);
    });

    it.each([
      ['a static import', toValueImport],
      ['a dynamic import', toDynamicImport],
      ['an import type query', toTypeQuery],
    ])('explains that the testing entry is for tests for %s', async (_name, toCode) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(toCode(testingEntrySpecifier), { filePath: pageFilePath });
      const message = result?.messages.find(item => item.ruleId === 'no-restricted-imports' || item.ruleId === 'no-restricted-syntax');

      expect(message?.message).toContain('shared/routing');
      expect(message?.message).toContain('for tests only');
    });
  });

  describe('raw form controls in the web application', () => {
    const rawControlRuleId = 'local/no-raw-controls';

    const isRawControlsBlock = (block: Linter.Config): boolean => block.rules !== undefined && rawControlRuleId in block.rules;

    const rawControlCodes: readonly (readonly [string, string])[] = [
      ['button', 'export const View = (): ReactElement => <button type="button" />;\n'],
      ['select', 'export const View = (): ReactElement => <select />;\n'],
      ['input', 'export const View = (): ReactElement => <input />;\n'],
      ['textarea', 'export const View = (): ReactElement => <textarea />;\n'],
    ];

    const primitiveCode = 'export const View = (): ReactElement => <Button />;\n';

    const readRawControlIds = (ruleIds: readonly string[]): string[] => ruleIds.filter(ruleId => ruleId === rawControlRuleId);

    it('declares the rule in exactly one block of the real configuration', () => {
      expect(baseConfig.filter(isRawControlsBlock)).toHaveLength(1);
    });

    it('enables the rule as an error in the real configuration', () => {
      const block = baseConfig.find(isRawControlsBlock);

      expect(block?.rules?.[rawControlRuleId]).toBe('error');
    });

    it('scopes the block to the TSX files of the web application and exempts shared/ui and component tests', () => {
      const block = baseConfig.find(isRawControlsBlock);

      expect(block?.files).toEqual(['apps/web/src/**/*.tsx']);
      expect(block?.ignores).toEqual(['apps/web/src/shared/ui/**', 'apps/web/src/**/*.test.tsx']);
    });

    describe.each(rawControlCodes)('with a raw %s', (_controlName, code) => {
      it.each([
        ['a page', pageViewFilePath],
        ['a feature', featureViewFilePath],
        ['app', applicationViewFilePath],
        ['a TSX file of the application', applicationFilePath],
      ])('reports it in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(readRawControlIds(outcome.ruleIds)).toHaveLength(1);
      });

      it.each([
        ['shared/ui', sharedUiFilePath],
        ['a nested folder of shared/ui', sharedUiDeepFilePath],
        ['a component test of a page', pageViewTestFilePath],
        ['a component test in shared/ui', sharedUiViewTestFilePath],
      ])('does not report it in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, code, filePath);

        expect(readRawControlIds(outcome.ruleIds)).toEqual([]);
      });
    });

    it('does not report a primitive from shared/ui in a page', async () => {
      const outcome = await lint(untypedEslint, primitiveCode, pageViewFilePath);

      expect(readRawControlIds(outcome.ruleIds)).toEqual([]);
    });

    it('points to shared/ui in the message', async () => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(rawControlCodes[0]?.[1] ?? '', { filePath: pageViewFilePath });
      const message = result?.messages.find(item => item.ruleId === rawControlRuleId);

      expect(message?.message).toContain('@/shared/ui');
    });
  });

  describe('side-effect imports in the web application', () => {
    const sideEffectImportCode = 'import \'./probe\';\n';
    const engineImportCode = 'import { probe } from \'@skladburg/demo-engine\';\n';
    const testingEntryImportCode = 'import { probe } from \'@/shared/api/index.testing\';\n';
    const dateGetterCode = 'export const readHours = (date: Date): number => date.getHours();\n';
    const locationAssignmentCode = 'export const go = (): void => { window.location.hash = \'#x\'; };\n';
    const sideEffectMessagePart = 'Side-effect imports are dropped from the production build';

    const readSideEffectMessages = async (code: string, filePath: string): Promise<string[]> => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(code, { filePath });

      return (result?.messages ?? []).flatMap(message => message.message.includes(sideEffectMessagePart) ? [message.message] : []);
    };

    it.each([
      ['a feature view', featureViewFilePath],
      ['a page view', pageViewFilePath],
      ['a shared/lib module', sharedLibFilePath],
      ['a page module', pageFilePath],
      ['an application module', applicationScriptFilePath],
      ['the demo transport', demoTransportFilePath],
      ['the i18n module', i18nFilePath],
      ['the bootstrap module', bootstrapFilePath],
      ['the routing location owner', routingLocationFilePath],
    ])('reports an import for the side effect in %s', async (_name, filePath) => {
      expect(await readSideEffectMessages(sideEffectImportCode, filePath)).toHaveLength(1);
    });

    it('explains how to replace the side-effect import', async () => {
      const [message] = await readSideEffectMessages(sideEffectImportCode, featureViewFilePath);

      expect(message).toContain('sideEffects in apps/web/package.json');
      expect(message).toContain('export a function and call it from the entry point');
    });

    it.each([
      ['a stylesheet import', 'import \'./styles/index.css\';\n'],
      ['a named import', 'import { probe } from \'./probe\';\n'],
      ['a default import', 'import probe from \'./probe\';\n'],
      ['a namespace import', 'import * as probe from \'./probe\';\n'],
      ['a type-only import without specifiers', 'import type {} from \'./probe\';\n'],
    ])('does not report %s', async (_name, code) => {
      expect(await readSideEffectMessages(code, featureViewFilePath)).toEqual([]);
    });

    it.each([
      ['a page component test', pageViewTestFilePath],
      ['a page logic test', pageTestFilePath],
      ['an application test', applicationTestFilePath],
      ['a demo transport test', demoTransportTestFilePath],
      ['an i18n test', i18nTestFilePath],
      ['a bootstrap test', bootstrapTestFilePath],
      ['a routing location test', routingLocationTestFilePath],
    ])('does not report an import for the side effect in %s', async (_name, filePath) => {
      expect(await readSideEffectMessages(sideEffectImportCode, filePath)).toEqual([]);
    });

    it.each([
      ['the demo engine import', engineImportCode, pageFilePath],
      ['a local date getter', dateGetterCode, pageFilePath],
      ['a location assignment', locationAssignmentCode, pageFilePath],
      ['the testing entry of shared/api', testingEntryImportCode, pageFilePath],
      ['a location assignment in the i18n module', locationAssignmentCode, i18nFilePath],
      ['a local date getter in the routing owner', dateGetterCode, routingLocationFilePath],
      ['a location assignment in the bootstrap module', locationAssignmentCode, bootstrapFilePath],
      ['the demo engine import in the routing owner', engineImportCode, routingLocationFilePath],
      ['a location assignment in the demo transport', locationAssignmentCode, demoTransportFilePath],
    ])('keeps reporting %s next to the side-effect import', async (_name, code, filePath) => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(`${sideEffectImportCode}${code}`, { filePath });
      const restrictedMessages = (result?.messages ?? []).filter(
        message => message.ruleId === 'no-restricted-imports' || message.ruleId === 'no-restricted-syntax',
      );

      expect(restrictedMessages.some(message => message.message.includes(sideEffectMessagePart))).toBe(true);
      expect(restrictedMessages.some(message => !message.message.includes(sideEffectMessagePart))).toBe(true);
    });
  });

  describe('lazy modules in the initial graph of the web application', () => {
    const lazyMessagePart = 'is loaded lazily through import(); a static value import pulls it into the initial bundle';
    const personaSwitcherSpecifier = '@/features/switch-persona';
    const lazyRuleId = '@typescript-eslint/no-restricted-imports';

    const lazyAppSpecifiers: readonly (readonly [string, string])[] = [
      ['the persona switcher feature', personaSwitcherSpecifier],
      ['a nested path of the persona switcher feature', '@/features/switch-persona/ui/PersonaMenuGroups'],
      ['the theme switcher feature', '@/features/switch-theme'],
      ['a nested path of the theme switcher feature', '@/features/switch-theme/ui/ThemeMenuRadioGroup'],
      ['the demo reset feature', '@/features/reset-demo'],
      ['a nested path of the demo reset feature', '@/features/reset-demo/ui/ResetDemoConfirm'],
      ['the catalog page', '@/pages/catalog'],
      ['a nested path of a page', '@/pages/warehouse/ui/WarehousePage'],
    ];

    const toNamedTypeImport = (specifier: string): string => `import { type Probe } from '${specifier}';\nexport type Value = Probe;\n`;

    const toTypeImport = (specifier: string): string => `import type { Probe } from '${specifier}';\nexport type Value = Probe;\n`;

    const readLazyMessages = async (code: string, filePath: string): Promise<string[]> => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(code, { filePath });

      return (result?.messages ?? []).flatMap(message => message.ruleId === lazyRuleId ? [message.message] : []);
    };

    describe.each([
      ['app', applicationScriptFilePath],
      ['a widget', widgetFilePath],
      ['widgets/profile-menu', profileMenuFilePath],
    ])('in %s', (_zoneName, filePath) => {
      it.each(lazyAppSpecifiers)('reports a value import of %s', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), filePath)).toHaveLength(1);
      });

      it.each(lazyAppSpecifiers)('reports a re-export of a value of %s', async (_name, specifier) => {
        expect(await readLazyMessages(`export { probe } from '${specifier}';\n`, filePath)).toHaveLength(1);
      });

      it.each(lazyAppSpecifiers)('allows import type of %s', async (_name, specifier) => {
        expect(await readLazyMessages(toTypeImport(specifier), filePath)).toEqual([]);
      });

      it.each(lazyAppSpecifiers)('allows an import with only inline types of %s', async (_name, specifier) => {
        expect(await readLazyMessages(toNamedTypeImport(specifier), filePath)).toEqual([]);
      });

      it.each(lazyAppSpecifiers)('allows import() of %s', async (_name, specifier) => {
        expect(await readLazyMessages(toDynamicImport(specifier), filePath)).toEqual([]);
      });

      it.each(lazyAppSpecifiers)('allows an import type query of %s', async (_name, specifier) => {
        expect(await readLazyMessages(toTypeQuery(specifier), filePath)).toEqual([]);
      });

      it('does not report a sibling slice of the persona switcher feature', async () => {
        expect(await readLazyMessages(toValueImport('@/features/switch-persona-tools'), filePath)).toEqual([]);
      });

      it('does not report a sibling slice of the theme switcher feature', async () => {
        expect(await readLazyMessages(toValueImport('@/features/switch-theme-tools'), filePath)).toEqual([]);
      });

      it('does not report a sibling slice of the demo reset feature', async () => {
        expect(await readLazyMessages(toValueImport('@/features/reset-demo-tools'), filePath)).toEqual([]);
      });

      it('does not report another feature', async () => {
        expect(await readLazyMessages(toValueImport('@/features/scan-barcode'), filePath)).toEqual([]);
      });

      it('explains why the module must not be imported statically', async () => {
        const [message] = await readLazyMessages(toValueImport(personaSwitcherSpecifier), filePath);

        expect(message).toContain('features/switch-persona');
        expect(message).toContain(lazyMessagePart);
        expect(message).toContain('use import type');
      });
    });

    it.each([
      ['a test in app', applicationTestFilePath],
      ['a test of a widget', widgetTestFilePath],
      ['a test in widgets/profile-menu', profileMenuTestFilePath],
    ])('allows value imports of lazy modules in %s', async (_name, filePath) => {
      for (const [, specifier] of lazyAppSpecifiers) {
        expect(await readLazyMessages(toValueImport(specifier), filePath), specifier).toEqual([]);
      }
    });

    it.each([
      ['a page', pageFilePath],
      ['a feature view', featureViewFilePath],
      ['shared/lib', sharedLibFilePath],
    ])('does not apply to %s', async (_name, filePath) => {
      for (const [, specifier] of lazyAppSpecifiers) {
        expect(await readLazyMessages(toValueImport(specifier), filePath), specifier).toEqual([]);
      }
    });

    describe('the lazy chunk of the profile menu', () => {
      it.each(lazyAppSpecifiers)('allows a value import of %s in the chunk', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), profileMenuChunkFilePath)).toEqual([]);
      });

      it.each(lazyAppSpecifiers)('allows a value import of %s in a test of the chunk', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), profileMenuChunkTestFilePath)).toEqual([]);
      });

      it.each([
        ['a sibling folder', './menu/ProfileMenu'],
        ['the folder itself', './menu'],
        ['a parent folder path', '../menu/ProfileMenu'],
        ['a nested path', './ui/menu/ProfileMenu'],
        ['an alias path', '@/widgets/profile-menu/ui/menu/ProfileMenu'],
      ])('reports a value import of %s in widgets/profile-menu', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), profileMenuFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('profile menu chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk in widgets/profile-menu', async () => {
        expect(await readLazyMessages('export { ProfileMenu } from \'./menu/ProfileMenu\';\n', profileMenuFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of ./menu/ProfileMenu in widgets/profile-menu', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('./menu/ProfileMenu'), profileMenuFilePath)).toEqual([]);
      });

      it('allows a value import of ./menu/ProfileMenu in a test of widgets/profile-menu', async () => {
        expect(await readLazyMessages(toValueImport('./menu/ProfileMenu'), profileMenuTestFilePath)).toEqual([]);
      });

      it('does not report the dropdown menu primitive in widgets/profile-menu', async () => {
        expect(await readLazyMessages(toValueImport('@/shared/ui/dropdown-menu'), profileMenuFilePath)).toEqual([]);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget outside profile-menu', widgetFilePath],
        ['a page', pageFilePath],
      ])('does not restrict ./menu/ProfileMenu in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./menu/ProfileMenu'), filePath)).toEqual([]);
      });
    });

    describe('the lazy chunk of the notification center panel', () => {
      const panelChunkSpecifiers: readonly (readonly [string, string])[] = [
        ['a sibling folder', './panel/NotificationCenterPanel'],
        ['the folder itself', './panel'],
        ['a nested path', './ui/panel/NotificationCenterPanel'],
        ['an alias path', '@/widgets/notification-center/ui/panel/NotificationCenterPanel'],
      ];

      it.each(panelChunkSpecifiers)('reports a value import of %s in widgets/notification-center', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), notificationCenterFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('notification center panel chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk in widgets/notification-center', async () => {
        const code = 'export { NotificationCenterPanel } from \'./panel/NotificationCenterPanel\';\n';

        expect(await readLazyMessages(code, notificationCenterFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of ./panel/NotificationCenterPanel in widgets/notification-center', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('./panel/NotificationCenterPanel'), notificationCenterFilePath)).toEqual([]);
      });

      it('allows a value import of the chunk in a test of widgets/notification-center', async () => {
        expect(
          await readLazyMessages(toValueImport('./panel/NotificationCenterPanel'), notificationCenterTestFilePath),
        ).toEqual([]);
      });

      it('allows a value import of a sibling file of the chunk inside the chunk and in its test', async () => {
        expect(await readLazyMessages(toValueImport('./NotificationRow'), notificationCenterPanelFilePath)).toEqual([]);
        expect(await readLazyMessages(toValueImport('./NotificationRow'), notificationCenterPanelTestFilePath)).toEqual([]);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget outside notification-center', widgetFilePath],
        ['a page', pageFilePath],
      ])('does not restrict ./panel/NotificationCenterPanel in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./panel/NotificationCenterPanel'), filePath)).toEqual([]);
      });

      it('keeps the lazy boundaries of other widgets in widgets/notification-center', async () => {
        const messages = await readLazyMessages(toValueImport(personaSwitcherSpecifier), notificationCenterFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('features/switch-persona');
      });
    });

    describe('the lazy chunk of the notification center reporter', () => {
      const reporterChunkSpecifiers: readonly (readonly [string, string])[] = [
        ['a sibling folder', './reporter/UnreadCountReporterBody'],
        ['the folder itself', './reporter'],
        ['a nested path', './ui/reporter/UnreadCountReporterBody'],
        ['an alias path', '@/widgets/notification-center/ui/reporter/UnreadCountReporterBody'],
      ];

      it.each(reporterChunkSpecifiers)('reports a value import of %s in widgets/notification-center', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), notificationCenterFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('notification center reporter chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk in widgets/notification-center', async () => {
        const code = 'export { UnreadCountReporterBody } from \'./reporter/UnreadCountReporterBody\';\n';

        expect(await readLazyMessages(code, notificationCenterFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of ./reporter/UnreadCountReporterBody in widgets/notification-center', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('./reporter/UnreadCountReporterBody'), notificationCenterFilePath)).toEqual([]);
      });

      it('allows a value import of the chunk in a test of widgets/notification-center', async () => {
        expect(
          await readLazyMessages(toValueImport('./reporter/UnreadCountReporterBody'), notificationCenterTestFilePath),
        ).toEqual([]);
      });

      it('allows a value import of a sibling file of the chunk inside the chunk and in its test', async () => {
        expect(await readLazyMessages(toValueImport('./Sibling'), notificationCenterReporterFilePath)).toEqual([]);
        expect(await readLazyMessages(toValueImport('./Sibling'), notificationCenterReporterTestFilePath)).toEqual([]);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget outside notification-center', widgetFilePath],
        ['a page', pageFilePath],
      ])('does not restrict ./reporter/UnreadCountReporterBody in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./reporter/UnreadCountReporterBody'), filePath)).toEqual([]);
      });
    });

    describe('the notification entity in the startup part of the notification center', () => {
      const entitySpecifiers: readonly (readonly [string, string])[] = [
        ['the public api', '@/entities/notification'],
        ['a nested path', '@/entities/notification/api/useUnreadNotificationCount'],
      ];

      it.each(entitySpecifiers)('reports a value import of %s', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), notificationCenterFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('notification entity');
        expect(messages[0]).toContain('use import type');
      });

      it('reports a re-export of the entity', async () => {
        const code = 'export { useUnreadNotificationCount } from \'@/entities/notification\';\n';

        expect(await readLazyMessages(code, notificationCenterFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the entity', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('@/entities/notification'), notificationCenterFilePath)).toEqual([]);
      });

      it.each([
        ['the panel chunk', notificationCenterPanelFilePath],
        ['the panel chunk test', notificationCenterPanelTestFilePath],
        ['the reporter chunk', notificationCenterReporterFilePath],
        ['the reporter chunk test', notificationCenterReporterTestFilePath],
        ['a test of the startup part', notificationCenterTestFilePath],
      ])('allows a value import of the entity in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('@/entities/notification'), filePath)).toEqual([]);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget outside notification-center', widgetFilePath],
        ['a page', pageFilePath],
      ])('does not restrict the entity in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('@/entities/notification'), filePath)).toEqual([]);
      });
    });

    describe('the quiet mode feature in the startup part of the notification center', () => {
      it.each([
        ['the public api', '@/features/assistant-quiet-mode'],
        ['a nested path', '@/features/assistant-quiet-mode/ui/QuietModeSwitch'],
      ])('reports a value import of %s', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), notificationCenterFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('quiet mode feature');
        expect(messages[0]).toContain('use import type');
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the feature', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('@/features/assistant-quiet-mode'), notificationCenterFilePath)).toEqual([]);
      });

      it.each([
        ['the panel chunk', notificationCenterPanelFilePath],
        ['the panel chunk test', notificationCenterPanelTestFilePath],
        ['a test of the startup part', notificationCenterTestFilePath],
      ])('allows a value import of the feature in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('@/features/assistant-quiet-mode'), filePath)).toEqual([]);
      });
    });

    describe('the lazy chunk of the assistant host', () => {
      const hostChunkSpecifiers: readonly (readonly [string, string])[] = [
        ['a sibling folder', './host/AssistantHost'],
        ['the folder itself', './host'],
        ['a nested path', './ui/host/AssistantHost'],
        ['an alias path', '@/widgets/assistant/ui/host/AssistantHost'],
      ];

      it.each(hostChunkSpecifiers)('reports a value import of %s in the assistant launcher', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), assistantLauncherFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('assistant host chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk in the assistant launcher', async () => {
        const code = 'export { AssistantHost } from \'./host/AssistantHost\';\n';

        expect(await readLazyMessages(code, assistantLauncherFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of ./host/AssistantHost in the assistant launcher', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('./host/AssistantHost'), assistantLauncherFilePath)).toEqual([]);
      });

      it('allows a value import of the chunk in a test of the assistant launcher', async () => {
        expect(await readLazyMessages(toValueImport('./host/AssistantHost'), assistantLauncherTestFilePath)).toEqual([]);
      });

      it('allows a value import of a sibling file inside the chunk and in its test', async () => {
        expect(await readLazyMessages(toValueImport('./ReplicaBubble'), assistantHostFilePath)).toEqual([]);
        expect(await readLazyMessages(toValueImport('./ReplicaBubble'), assistantHostTestFilePath)).toEqual([]);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget outside assistant', widgetFilePath],
        ['a page', pageFilePath],
      ])('does not restrict ./host/AssistantHost in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./host/AssistantHost'), filePath)).toEqual([]);
      });

      it('keeps the lazy boundaries of other widgets in the assistant launcher', async () => {
        const messages = await readLazyMessages(toValueImport(personaSwitcherSpecifier), assistantLauncherFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('features/switch-persona');
      });
    });

    describe('the data and texts in the startup part of the assistant', () => {
      const startupOnlySpecifiers: readonly (readonly [string, string, string])[] = [
        ['the notification entity', '@/entities/notification', 'notification entity'],
        ['a nested path of the notification entity', '@/entities/notification/api/useNotificationsQuery', 'notification entity'],
        ['the quiet mode feature', '@/features/assistant-quiet-mode', 'quiet mode feature'],
        ['the section file of the texts', '../i18n/assistantSection', 'assistant texts'],
        ['the notification contract', '@skladburg/contracts/notification/v1/notification', 'Service descriptors'],
      ];

      it.each(startupOnlySpecifiers)('reports a value import of %s', async (_name, specifier, messagePart) => {
        const messages = await readLazyMessages(toValueImport(specifier), assistantLauncherFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain(messagePart);
        expect(messages[0]).toContain('use import type');
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the entity and of the section file', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('@/entities/notification'), assistantLauncherFilePath)).toEqual([]);
        expect(await readLazyMessages(toCode('../i18n/assistantSection'), assistantLauncherFilePath)).toEqual([]);
      });

      it.each([
        ['the host chunk', assistantHostFilePath],
        ['the host chunk test', assistantHostTestFilePath],
        ['the model segment', assistantModelFilePath],
        ['a test of the launcher', assistantLauncherTestFilePath],
      ])('allows a value import of the entity, the feature and the texts in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('@/entities/notification'), filePath)).toEqual([]);
        expect(await readLazyMessages(toValueImport('@/features/assistant-quiet-mode'), filePath)).toEqual([]);
        expect(await readLazyMessages(toValueImport('../i18n/assistantSection'), filePath)).toEqual([]);
      });
    });

    it('keeps the catalog import panel behind its lazy loader', async () => {
      const file = fileURLToPath(new URL('../../apps/web/src/pages/catalog/ui/loadImportPanel.ts', import.meta.url));
      const specifier = './import/ImportPanel';

      expect(await readLazyMessages(toValueImport(specifier), file)).toEqual([expect.stringContaining('catalog import panel chunk')]);
      expect(await readLazyMessages(toDynamicImport(specifier), file)).toEqual([]);
      const own = fileURLToPath(new URL('../../apps/web/src/pages/catalog/ui/own/OwnCatalogPanel.tsx', import.meta.url));
      expect(await readLazyMessages(toValueImport('../import/ImportPanel'), own))
        .toEqual([expect.stringContaining('catalog import panel chunk')]);
    });

    it.each([
      ['loadOwnProducts.ts', './own-products/OwnProductsPanel', 'catalog products panel chunk'],
      ['loadCreateProductForm.ts', './product-form/CreateProductForm', 'catalog product form chunk'],
      ['loadCreateListingForm.ts', './listing-create/CreateListingForm', 'catalog listing creation chunk'],
    ])('keeps the entry imported by %s behind its lazy loader', async (fileName, specifier, message) => {
      const file = fileURLToPath(new URL(`../../apps/web/src/pages/catalog/ui/${fileName}`, import.meta.url));

      expect(await readLazyMessages(toValueImport(specifier), file)).toEqual([expect.stringContaining(message)]);
      expect(await readLazyMessages(toDynamicImport(specifier), file)).toEqual([]);
    });

    it('keeps the warehouse receipt form and its hook out of the task list chunk', async () => {
      const file = fileURLToPath(new URL('../../apps/web/src/pages/warehouse/ui/workspace/WarehouseReceiving.tsx', import.meta.url));
      for (const specifier of ['./WarehouseReceiveForm', '../../api/useReceiveUnitForm']) {
        const messages = await readLazyMessages(toValueImport(specifier), file);
        expect(messages).toEqual([expect.stringContaining('warehouse receipt form chunk')]);
        expect(await readLazyMessages(toTypeImport(specifier), file)).toEqual([]);
      }
      expect(await readLazyMessages(toDynamicImport('./WarehouseReceiveForm'), file)).toEqual([]);
    });

    it.each([
      ['DealReviewsSlot.tsx', './DealReviews'],
      ['loadOrganizationReviews.ts', './OrganizationReviews'],
      ['DealReviews.tsx', './DealReviewForm'],
      ['DealReviews.tsx', '../api/form/usePublishDealReview'],
    ])('keeps the review import %s → %s behind its lazy boundary', async (file, specifier) => {
      const path = fileURLToPath(new URL(`../../apps/web/src/features/deal-review/ui/${file}`, import.meta.url));
      expect(await readLazyMessages(toValueImport(specifier), path)).toEqual([expect.stringContaining('review')]);
      expect(await readLazyMessages(toTypeImport(specifier), path)).toEqual([]);
      expect(await readLazyMessages(toDynamicImport(specifier), path)).toEqual([]);
    });

    it.each([
      ['organization-card/OrganizationInspector.tsx', './OrganizationReputation'],
      ['organization-rating/OrganizationRating.tsx', './OrganizationRatingHistory'],
      ['organization-rating/OrganizationRating.tsx', '../../api/rating/useOrganizationRatingHistory'],
    ])('keeps the organization rating import %s → %s behind its lazy boundary', async (file, specifier) => {
      const path = fileURLToPath(new URL(`../../apps/web/src/pages/network/ui/${file}`, import.meta.url));
      expect(await readLazyMessages(toValueImport(specifier), path)).toEqual([expect.stringContaining('organization rating chunk')]);
      expect(await readLazyMessages(toTypeImport(specifier), path)).toEqual([]);
      expect(await readLazyMessages(toDynamicImport(specifier), path)).toEqual([]);
    });

    describe('the lazy chunk of create-warehouse', () => {
      it.each([
        ['the form view from the button', './form/CreateWarehouseFormBody', createWarehouseButtonFilePath],
        ['the form view by an alias', '@/features/create-warehouse/ui/form/CreateWarehouseForm', createWarehouseLauncherFilePath],
        ['the form hook from the launcher', '../api/form/useCreateWarehouseForm', createWarehouseLauncherFilePath],
        ['the form folder itself', './form', createWarehouseButtonFilePath],
        ['the form view from the api segment', '../ui/form/CreateWarehouseForm', createWarehouseApiFilePath],
      ])('reports a value import of %s', async (_name, specifier, filePath) => {
        const messages = await readLazyMessages(toValueImport(specifier), filePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('create-warehouse form chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk', async () => {
        const code = 'export { CreateWarehouseForm } from \'./form/CreateWarehouseForm\';\n';

        expect(await readLazyMessages(code, createWarehouseButtonFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the form view outside of the chunk', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('../ui/form/CreateWarehouseForm'), createWarehouseLauncherFilePath)).toEqual([]);
      });

      it.each([
        ['the form view', createWarehouseFormViewFilePath],
        ['the form hook', createWarehouseFormHookFilePath],
        ['a test of the form view', createWarehouseFormViewTestFilePath],
      ])('allows a value import of a part of the chunk in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./CreateWarehouseFormBody'), filePath)).toEqual([]);
      });

      it('allows a value import of the chunk in a test outside of the chunk', async () => {
        expect(await readLazyMessages(toValueImport('../ui/form/CreateWarehouseForm'), createWarehouseLauncherTestFilePath)).toEqual([]);
      });

      it('allows a value import of the loader that sits next to the chunk', async () => {
        expect(await readLazyMessages(toValueImport('../ui/loadCreateWarehouseForm'), createWarehouseLauncherFilePath)).toEqual([]);
      });

      it.each([
        ['a page', pageFilePath],
        ['a feature view', featureViewFilePath],
        ['a widget', widgetFilePath],
      ])('does not restrict a form folder in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./form/ProbeForm'), filePath)).toEqual([]);
      });
    });

    describe('the lazy chunk of the scene camera controls', () => {
      it.each([
        ['a sibling folder', './controls/SceneCameraControlsPanel'],
        ['a parent folder path', '../ui/controls/SceneCameraControlsPanel'],
        ['the folder itself', './controls'],
        ['an alias path', '@/widgets/scene-viewport/ui/controls/SceneCameraControlsPanel'],
      ])('reports a value import of %s in widgets/scene-viewport', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), sceneViewportFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('scene camera controls chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it('reports a re-export of a value of the chunk in widgets/scene-viewport', async () => {
        const code = 'export { SceneCameraControlsPanel } from \'../ui/controls/SceneCameraControlsPanel\';\n';

        expect(await readLazyMessages(code, sceneViewportFilePath)).toHaveLength(1);
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the panel in widgets/scene-viewport', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('../ui/controls/SceneCameraControlsPanel'), sceneViewportFilePath)).toEqual([]);
      });

      it.each([
        ['the panel', sceneCameraControlsChunkFilePath],
        ['a test of the panel', sceneCameraControlsChunkTestFilePath],
      ])('allows a value import of a part of the chunk in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./controls/SceneCameraControlsPart'), filePath)).toEqual([]);
      });

      it('allows a value import of the chunk in a test of widgets/scene-viewport', async () => {
        expect(await readLazyMessages(toValueImport('./controls/SceneCameraControlsPanel'), sceneViewportTestFilePath)).toEqual([]);
      });

      it.each([
        ['a package with a similar name', 'controls-kit'],
        ['an icon package', 'lucide-react'],
        ['a sibling module', './SceneCameraControls'],
        ['a shared module', '@/shared/ui'],
      ])('does not report %s in widgets/scene-viewport', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), sceneViewportFilePath)).toEqual([]);
      });

      it.each([
        ['a widget outside scene-viewport', widgetFilePath],
        ['widgets/profile-menu', profileMenuFilePath],
        ['a page', pageFilePath],
      ])('does not restrict a controls folder in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./controls/ProbeControls'), filePath)).toEqual([]);
      });

      it.each(lazyAppSpecifiers)('keeps the restriction of %s in widgets/scene-viewport', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), sceneViewportFilePath)).toHaveLength(1);
      });

      it.each([
        ['three', 'three'],
        ['a react-three package', '@react-three/fiber'],
        ['shared/3d', '@/shared/3d'],
        ['a scene segment', './scene/SceneRoot'],
      ])('keeps the scene boundary of %s in widgets/scene-viewport', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), sceneViewportFilePath)).toHaveLength(1);
      });

      it('keeps the restriction of the lazy modules in the scene segment of widgets/scene-viewport', async () => {
        expect(await readLazyMessages(toValueImport(personaSwitcherSpecifier), sceneViewportSceneFilePath)).toHaveLength(1);
      });

      it('allows value imports of the scene libraries in the scene segment of widgets/scene-viewport', async () => {
        expect(await readLazyMessages(toValueImport('three'), sceneViewportSceneFilePath)).toEqual([]);
      });
    });

    describe('the organization directory of the network page', () => {
      const showcaseSpecifier = '@skladburg/contracts/organization/v1/showcase';

      it.each([
        ['the tab of the page', networkTabFilePath],
        ['a widget', widgetFilePath],
        ['a page', pageFilePath],
        ['the lazy chunk of the companies', networkCompaniesChunkFilePath],
        ['the lazy chunk of the inspector', networkInspectorChunkFilePath],
        ['the lazy chunk of the organization card', networkOrganizationCardChunkFilePath],
      ])('reports a value import of the showcase descriptor in %s', async (_name, filePath) => {
        const messages = await readLazyMessages(toValueImport(showcaseSpecifier), filePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('pages/network/api/directory');
        expect(messages[0]).toContain('use import type');
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the showcase descriptor in the tab of the page', async (_name, toCode) => {
        expect(await readLazyMessages(toCode(showcaseSpecifier), networkTabFilePath)).toEqual([]);
      });

      it.each([
        ['the data folder of the directory', networkDirectoryApiFilePath],
        ['a test of the data folder', networkDirectoryApiTestFilePath],
        ['a test of the tab', networkTabTestFilePath],
      ])('allows a value import of the showcase descriptor in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport(showcaseSpecifier), filePath)).toEqual([]);
      });

      it.each([
        ['the data folder from the tab', '../api/directory/useOrganizationDirectory'],
        ['the data folder by an alias', '@/pages/network/api/directory/useOrganizationDirectory'],
        ['the table folder', './directory/OrganizationDirectoryTable'],
        ['the companies folder', './companies/NetworkCompaniesPanel'],
      ])('reports a value import of %s in the tab of the page', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), networkTabFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it.each([
        ['import type', toTypeImport],
        ['import()', toDynamicImport],
      ])('allows %s of the data folder in the tab of the page', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('../api/directory/useOrganizationDirectory'), networkTabFilePath)).toEqual([]);
      });

      it.each([
        ['the lazy chunk of the companies', networkCompaniesChunkFilePath],
        ['the lazy chunk of the organization card', networkOrganizationCardChunkFilePath],
        ['a test of the tab', networkTabTestFilePath],
      ])('allows a value import of the data folder in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('../../api/directory/useOrganizationDirectory'), filePath)).toEqual([]);
      });

      it('does not restrict a directory folder outside of the network page', async () => {
        expect(await readLazyMessages(toValueImport('./directory/ProbeDirectory'), widgetFilePath)).toEqual([]);
      });
    });

    describe('the lazy chunk of the profile plate', () => {
      const avatarFeatureSpecifiers: readonly (readonly [string, string])[] = [
        ['the avatar feature', '@/features/change-avatar'],
        ['a nested path of the avatar feature', '@/features/change-avatar/ui/ChangeAvatarActions'],
      ];
      const plateChunkSpecifiers: readonly (readonly [string, string])[] = [
        ['a sibling folder', './my-profile/ProfileMyProfile'],
        ['the folder itself', './my-profile'],
        ['an alias path', '@/widgets/profile-menu/ui/my-profile/ProfileMyProfile'],
      ];

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget', widgetFilePath],
        ['widgets/profile-menu', profileMenuFilePath],
        ['the lazy chunk of the profile menu', profileMenuChunkFilePath],
      ])('reports a value import of the avatar feature in %s', async (_name, filePath) => {
        for (const [, specifier] of avatarFeatureSpecifiers) {
          const messages = await readLazyMessages(toValueImport(specifier), filePath);

          expect(messages, specifier).toHaveLength(1);
          expect(messages[0], specifier).toContain('features/change-avatar');
          expect(messages[0], specifier).toContain(lazyMessagePart);
        }
      });

      it.each([
        ['import type', toTypeImport],
        ['import()', toDynamicImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the avatar feature in the lazy chunk of the profile menu', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('@/features/change-avatar'), profileMenuChunkFilePath)).toEqual([]);
      });

      it.each([
        ['the chunk of the profile plate', profilePlateChunkFilePath],
        ['a test of the chunk of the profile plate', profilePlateChunkTestFilePath],
        ['a test in widgets/profile-menu', profileMenuTestFilePath],
        ['a page', pageFilePath],
      ])('allows a value import of the avatar feature in %s', async (_name, filePath) => {
        for (const [, specifier] of avatarFeatureSpecifiers) {
          expect(await readLazyMessages(toValueImport(specifier), filePath), specifier).toEqual([]);
        }
      });

      it.each(plateChunkSpecifiers)('reports a value import of %s in widgets/profile-menu', async (_name, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), profileMenuFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('profile plate chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it.each(plateChunkSpecifiers)('reports a value import of %s in the lazy chunk of the profile menu', async (_name, specifier) => {
        expect(await readLazyMessages(toValueImport(specifier), profileMenuChunkFilePath)).toHaveLength(1);
      });

      it.each(plateChunkSpecifiers)('allows import() of %s in widgets/profile-menu', async (_name, specifier) => {
        expect(await readLazyMessages(toDynamicImport(specifier), profileMenuFilePath)).toEqual([]);
      });

      it('applies the boundaries of the lazy chunk to the chunk of the profile plate', async () => {
        const code = `${toValueImport('motion/react')}${toValueImport('@skladburg/demo-engine/client')}`;
        const outcome = await lint(untypedEslint, code, profilePlateChunkFilePath);

        expect(isRestricted(outcome.ruleIds)).toBe(true);
      });
    });

    describe('the profile descriptor of the avatar feature', () => {
      const profileSpecifier = '@skladburg/contracts/access/v1/profile';
      const showcaseSpecifier = '@skladburg/contracts/organization/v1/showcase';

      it.each([
        ['the ui folder of the feature', changeAvatarUiFilePath],
        ['a widget', widgetFilePath],
        ['a page', pageFilePath],
        ['the tab of the network page', networkTabFilePath],
      ])('reports a value import of the profile descriptor in %s', async (_name, filePath) => {
        const messages = await readLazyMessages(toValueImport(profileSpecifier), filePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('features/change-avatar/api');
        expect(messages[0]).toContain('use import type');
      });

      it.each([
        ['import type', toTypeImport],
        ['an import with only inline types', toNamedTypeImport],
        ['an import type query', toTypeQuery],
      ])('allows %s of the profile descriptor in the ui folder of the feature', async (_name, toCode) => {
        expect(await readLazyMessages(toCode(profileSpecifier), changeAvatarUiFilePath)).toEqual([]);
      });

      it.each([
        ['the api folder of the feature', changeAvatarApiFilePath],
        ['a test of the api folder', changeAvatarApiTestFilePath],
      ])('allows a value import of the profile descriptor in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport(profileSpecifier), filePath)).toEqual([]);
      });

      it('keeps the restriction of the showcase descriptor in the api folder of the feature', async () => {
        const messages = await readLazyMessages(toValueImport(showcaseSpecifier), changeAvatarApiFilePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('pages/network/api/directory');
      });
    });

    describe('the organization card chunk of the network page', () => {
      it.each([
        ['the tab of the page', networkTabFilePath, './organization-card/OrganizationInspector'],
        ['the lazy chunk of the inspector', networkInspectorChunkFilePath, '../organization-card/OrganizationInspector'],
        ['the lazy chunk of the companies', networkCompaniesChunkFilePath, '../organization-card/OrganizationInspector'],
        ['the lazy chunk of the sites', networkSitesChunkFilePath, '../organization-card/OrganizationInspector'],
        ['an alias in the lazy chunk of the inspector', networkInspectorChunkFilePath, '@/pages/network/ui/organization-card/Probe'],
      ])('reports a value import of the card from %s', async (_name, filePath, specifier) => {
        const messages = await readLazyMessages(toValueImport(specifier), filePath);

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('organization card chunk');
        expect(messages[0]).toContain(lazyMessagePart);
      });

      it.each([
        ['import type', toTypeImport],
        ['import()', toDynamicImport],
      ])('allows %s of the card in the lazy chunk of the inspector', async (_name, toCode) => {
        expect(await readLazyMessages(toCode('../organization-card/OrganizationInspector'), networkInspectorChunkFilePath)).toEqual([]);
      });

      it.each([
        ['the card itself', networkOrganizationCardChunkFilePath],
        ['a test of the tab', networkTabTestFilePath],
      ])('allows a value import of a part of the card in %s', async (_name, filePath) => {
        expect(await readLazyMessages(toValueImport('./OrganizationRequisites'), filePath)).toEqual([]);
      });

      it('allows the card to take the shared parts of the inspector', async () => {
        expect(
          await readLazyMessages(toValueImport('../inspector/InspectorProperty'), networkOrganizationCardChunkFilePath),
        ).toEqual([]);
      });

      it('reports a value import of the data folder in the lazy chunk of the inspector', async () => {
        const messages = await readLazyMessages(
          toValueImport('../../api/directory/useOrganizationCard'),
          networkInspectorChunkFilePath,
        );

        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('directory data and table chunk');
      });

      it('does not restrict an organization-card folder outside of the network page', async () => {
        expect(await readLazyMessages(toValueImport('./organization-card/ProbeCard'), widgetFilePath)).toEqual([]);
      });
    });

    describe('next to the other restrictions', () => {
      const engineImportCode = 'import { probe } from \'@skladburg/demo-engine\';\n';
      const dynamicEngineImportCode = 'export const load = (): Promise<unknown> => import(\'@skladburg/demo-engine\');\n';
      const registryImportCode = 'import { probe } from \'@skladburg/contracts/registry\';\n';
      const apiTestingEntryCode = 'import { probe } from \'@/shared/api/index.testing\';\n';
      const routingTestingEntryCode = 'import { probe } from \'@/shared/routing/index.testing\';\n';
      const sideEffectCode = 'import \'./probe\';\n';
      const lazyImportCode = `import { probe } from '${personaSwitcherSpecifier}';\nexport const value = probe;\n`;

      it.each([
        ['app', applicationScriptFilePath],
        ['app/bootstrap', bootstrapFilePath],
        ['a widget', widgetFilePath],
        ['widgets/profile-menu', profileMenuFilePath],
      ])('keeps the engine, registry and testing entries restricted in %s', async (_name, filePath) => {
        const baseRestrictedCodes = [engineImportCode, registryImportCode, apiTestingEntryCode, routingTestingEntryCode];

        for (const code of baseRestrictedCodes) {
          const outcome = await lint(untypedEslint, code, filePath);

          expect(outcome.ruleIds, code).toContain('no-restricted-imports');
        }

        const dynamicOutcome = await lint(untypedEslint, dynamicEngineImportCode, filePath);

        expect(dynamicOutcome.ruleIds).toContain('no-restricted-syntax');
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['a widget', widgetFilePath],
        ['widgets/profile-menu', profileMenuFilePath],
      ])('reports the lazy module and the engine together in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${engineImportCode}${lazyImportCode}`, filePath);

        expect(outcome.ruleIds).toContain('no-restricted-imports');
        expect(outcome.ruleIds).toContain(lazyRuleId);
      });

      it.each([
        ['app', applicationScriptFilePath],
        ['app/bootstrap', bootstrapFilePath],
        ['a widget', widgetFilePath],
        ['widgets/profile-menu', profileMenuFilePath],
      ])('keeps the side-effect import restricted next to the lazy module in %s', async (_name, filePath) => {
        const outcome = await lint(untypedEslint, `${sideEffectCode}${lazyImportCode}`, filePath);

        expect(outcome.ruleIds).toContain('no-restricted-syntax');
        expect(outcome.ruleIds.filter(ruleId => ruleId === lazyRuleId)).toHaveLength(1);
      });

      it('applies the lazy restriction in app/bootstrap', async () => {
        expect(await readLazyMessages(lazyImportCode, bootstrapFilePath)).toHaveLength(1);
      });
    });
  });

  describe('service descriptors in the api client of the web application', () => {
    const descriptorSpecifier = '@skladburg/contracts/organization/v1/organization';
    const descriptorRuleId = '@typescript-eslint/no-restricted-imports';

    const readDescriptorMessages = async (code: string, filePath: string): Promise<string[]> => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(code, { filePath });

      return (result?.messages ?? []).flatMap(message => message.ruleId === descriptorRuleId ? [message.message] : []);
    };

    it('reports a value import of a service descriptor in the api client', async () => {
      const messages = await readDescriptorMessages(toValueImport(descriptorSpecifier), apiClientFilePath);

      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('api segment of the consuming slice');
      expect(messages[0]).toContain('use import type');
    });

    it('reports a re-export of a service descriptor in the api client', async () => {
      expect(await readDescriptorMessages(toReExport(descriptorSpecifier), apiClientFilePath)).toHaveLength(1);
    });

    it.each([
      ['an import type', toTypeImport],
      ['an import type query', toTypeQuery],
    ])('allows %s of a service descriptor in the api client', async (_name, toCode) => {
      expect(await readDescriptorMessages(toCode(descriptorSpecifier), apiClientFilePath)).toEqual([]);
    });

    it('allows the runtime entry of the contracts in the api client', async () => {
      expect(await readDescriptorMessages(toValueImport('@skladburg/contracts/runtime'), apiClientFilePath)).toEqual([]);
    });

    it('allows a value import of a service descriptor in a test of the api client', async () => {
      expect(await readDescriptorMessages(toValueImport(descriptorSpecifier), apiClientTestFilePath)).toEqual([]);
    });

    it.each([
      ['the api segment of an entity', entityApiFilePath],
      ['a page', pageFilePath],
    ])('allows a value import of a service descriptor in %s', async (_name, filePath) => {
      expect(await readDescriptorMessages(toValueImport(descriptorSpecifier), filePath)).toEqual([]);
    });

    it('keeps the scene boundary in the api client next to the descriptor boundary', async () => {
      const code = `${toValueImport(descriptorSpecifier)}import { scenePart } from './scene/part';\nexport const part = scenePart;\n`;

      expect(await readDescriptorMessages(code, apiClientFilePath)).toHaveLength(2);
    });
  });

  describe('catalog section modules in the web application', () => {
    const sectionRuleId = '@typescript-eslint/no-restricted-imports';
    const sectionMessagePart = 'catalog section module';
    const siblingSectionFilePath = fileURLToPath(
      new URL('../../apps/web/src/widgets/probe/i18n/probeSection.ts', import.meta.url),
    );
    const sectionSceneFilePath = fileURLToPath(new URL('../../apps/web/src/pages/probe/scene/ProbeScene.ts', import.meta.url));
    const sectionWidgetSceneFilePath = fileURLToPath(
      new URL('../../apps/web/src/widgets/probe/scene/ProbeScene.ts', import.meta.url),
    );
    const sectionWidgetTestFilePath = fileURLToPath(new URL('../../apps/web/src/widgets/probe/ui/ProbePanel.test.tsx', import.meta.url));
    const sectionSpecifiers = [
      '@/widgets/probe/i18n/catalogs/ru',
      '../i18n/catalogs/ru',
      './i18n/catalogs/ru',
    ];

    const readSectionMessages = async (code: string, filePath: string): Promise<string[]> => {
      if (untypedEslint === undefined) {
        throw new Error('ESLint is not initialized');
      }

      const [result] = await untypedEslint.lintText(code, { filePath });

      return (result?.messages ?? []).flatMap(message => message.ruleId === sectionRuleId ? [message.message] : []);
    };

    it.each(sectionSpecifiers)('reports a value import of %s in a widget', async (specifier) => {
      const messages = await readSectionMessages(toValueImport(specifier), widgetFilePath);

      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(sectionMessagePart);
      expect(messages[0]).toContain('use import type or import()');
    });

    it('reports a value import of the catalog next to the section file', async () => {
      const messages = await readSectionMessages(toValueImport('./catalogs/ru'), siblingSectionFilePath);

      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(sectionMessagePart);
    });

    it('reports a re-export of a section catalog', async () => {
      expect(await readSectionMessages(toReExport('./catalogs/ru'), siblingSectionFilePath)).toHaveLength(1);
    });

    it.each([
      ['a page', pageFilePath],
      ['a feature', featureViewFilePath],
      ['an entity api', entityApiFilePath],
      ['the application', applicationScriptFilePath],
      ['a widget', widgetFilePath],
      ['a test', widgetTestFilePath],
      ['the api client', apiClientFilePath],
      ['a scene of a page', sectionSceneFilePath],
      ['a scene of a widget', sectionWidgetSceneFilePath],
      ['a test next to a scene', sectionWidgetTestFilePath],
    ])('reports a value import of a section catalog in %s', async (_name, filePath) => {
      expect(await readSectionMessages(toValueImport('@/entities/probe/i18n/catalogs/ru'), filePath)).toHaveLength(1);
    });

    it.each([
      ['an import type', toTypeImport],
      ['an import type query', toTypeQuery],
      ['a dynamic import', toDynamicImport],
    ])('allows %s of a section catalog', async (_name, toCode) => {
      expect(await readSectionMessages(toCode('./catalogs/ru'), siblingSectionFilePath)).toEqual([]);
      expect(await readSectionMessages(toCode('@/widgets/probe/i18n/catalogs/ru'), widgetFilePath)).toEqual([]);
    });

    it.each([
      ['the section file', './probeSection'],
      ['a sibling folder', '../catalogs/ru'],
      ['a catalogs folder of another segment', './model/catalogs'],
    ])('allows a value import of %s', async (_name, specifier) => {
      expect(await readSectionMessages(toValueImport(specifier), widgetFilePath)).toEqual([]);
    });

    it('keeps the lazy module boundary of the widget next to the section boundary', async () => {
      const lazyImport = 'import { lazyPart } from \'@/features/switch-theme\';\nexport const part = lazyPart;\n';
      const code = `${toValueImport('./i18n/catalogs/ru')}${lazyImport}`;

      expect(await readSectionMessages(code, widgetFilePath)).toHaveLength(2);
    });
  });

  describe('import type without a side effect', () => {
    it('is enabled as an error for TypeScript files', async () => {
      expect(await readRuleSeverity(applicationScriptFilePath, '@typescript-eslint/no-import-type-side-effects')).toBe(2);
    });

    it.each([
      ['a package module', 'node:path', 'ParsedPath'],
      ['an alias module', '@/shared/lib', 'Probe'],
    ])('reports an import with only inline types from %s', async (_name, specifier, typeName) => {
      const code = `import { type ${typeName} } from '${specifier}';\nexport type Value = ${typeName};\n`;

      const outcome = await lint(untypedEslint, code, applicationScriptFilePath);

      expect(outcome.ruleIds).toContain('@typescript-eslint/no-import-type-side-effects');
    });

    it('fixes an import with only inline types into import type', async () => {
      const code = 'import { type ParsedPath } from \'node:path\';\nexport type Value = ParsedPath;\n';

      const { secondPass, text } = await fixTwice(code);

      expect(text).toBe('import type { ParsedPath } from \'node:path\';\nexport type Value = ParsedPath;\n');
      expect(secondPass.ruleIds).not.toContain('@typescript-eslint/no-import-type-side-effects');
    });

    it('does not report import type', async () => {
      const code = 'import type { ParsedPath } from \'node:path\';\nexport type Value = ParsedPath;\n';

      const outcome = await lint(untypedEslint, code, applicationScriptFilePath);

      expect(outcome.ruleIds).not.toContain('@typescript-eslint/no-import-type-side-effects');
    });

    it('does not report an import that mixes a value with an inline type', async () => {
      const code = [
        'import { type ParsedPath, basename } from \'node:path\';',
        'export const value = basename;',
        'export type Value = ParsedPath;',
        '',
      ].join('\n');

      const outcome = await lint(untypedEslint, code, applicationScriptFilePath);

      expect(outcome.ruleIds).not.toContain('@typescript-eslint/no-import-type-side-effects');
    });

    it('does not conflict with the import sorting', async () => {
      const code = [
        'import { type ParsedPath } from \'node:path\';',
        'import { type Linter } from \'eslint\';',
        'export type Value = Linter | ParsedPath;',
        '',
      ].join('\n');

      const { secondPass, text } = await fixTwice(code);

      expect(text).toContain('import type { ParsedPath } from \'node:path\';');
      expect(text).toContain('import type { Linter } from \'eslint\';');
      expect(secondPass.formattingRuleIds).toEqual([]);
      expect(secondPass.ruleIds).not.toContain('@typescript-eslint/no-import-type-side-effects');
    });
  });
});
