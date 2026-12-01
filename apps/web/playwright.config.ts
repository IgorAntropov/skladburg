import {
  defineConfig,
  devices,
} from '@playwright/test';

import { APP_BASE_PATH } from './build-base/appBasePath.ts';

const PREVIEW_PORT = '4174';
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}${APP_BASE_PATH}`;
const SCENE_SPECS = [
  /scene-(?:budget|network-(?:selection|trip)|notification-focus|world-edge)\.spec\.ts$/,
  /scene-warehouse(?:-(?:equipment|night|parking|playback|staff|yard-dispatch|yard-markings))?\.spec\.ts$/,
];
const SERVICE_WORKER_SPECS = /(?:app-offline|system-notifications)\.spec\.ts$/;

export default defineConfig({
  expect: {
    timeout: 15_000,
  },
  forbidOnly: true,
  fullyParallel: true,
  projects: [
    {
      name: 'chromium',
      testIgnore: SCENE_SPECS,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-scene',
      testIgnore: SERVICE_WORKER_SPECS,
      testMatch: SCENE_SPECS,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
      workers: 1,
    },
    {
      name: 'webkit',
      testIgnore: [/accessibility\.spec\.ts$/, SERVICE_WORKER_SPECS, ...SCENE_SPECS],
      use: { ...devices['Desktop Safari'] },
    },
  ],
  reporter: [['list'], ['html', { open: 'never' }]],
  retries: 0,
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: PREVIEW_URL,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm exec vite preview --port ${PREVIEW_PORT} --strictPort`,
    env: {
      DEV_HTTPS_CERT_FILE: '',
      DEV_HTTPS_KEY_FILE: '',
    },
    reuseExistingServer: false,
    timeout: 60_000,
    url: PREVIEW_URL,
  },
});
