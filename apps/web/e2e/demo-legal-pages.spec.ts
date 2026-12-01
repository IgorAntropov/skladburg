import { expectNoAxeViolations } from './fixtures/axe.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import { FIRST_SECTION } from './fixtures/routes.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createPwaRobot } from './robots/pwa-robot.ts';

const DOCUMENTS = ['privacy', 'terms', 'refunds', 'cookies'] as const;

test.use({ initialGraphicsPreference: null, serviceWorkers: 'allow' });

test('opens the four documents before starting the demo, without tracking or local writes', async ({ browserName, context, page }) => {
  await page.setViewportSize({ height: 740, width: 360 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });

  const requests = new Set<string>();
  page.on('request', (request) => {
    requests.add(new URL(request.url()).origin);
  });

  await page.goto('./demo/');
  await expect(page.getByTestId('demo-documents')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  const linkFocusKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.keyboard.press(linkFocusKey);
  await expect(page.getByTestId('demo-open')).toBeFocused();
  await page.keyboard.press(linkFocusKey);
  await expect(page.getByTestId('demo-document-privacy')).toBeFocused();
  await expectNoAxeViolations(page);

  for (const slug of DOCUMENTS) {
    await page.getByTestId(`demo-document-${slug}`).click();
    await expect(page).toHaveURL(new RegExp(`/demo/${slug}\\.html$`, 'u'));
    await expect(page.getByTestId('demo-document-title')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId('demo-documents-home').click();
    await expect(page).toHaveURL(/\/demo\/$/u);
  }

  expect([...requests]).toEqual([new URL(page.url()).origin]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(async () => ({
    cacheNames: await caches.keys(),
    localKeys: Object.keys(window.localStorage),
    registrations: await navigator.serviceWorker.getRegistrations(),
    tabKeys: Object.keys(window.sessionStorage),
  }))).toEqual({ cacheNames: [], localKeys: [], registrations: [], tabKeys: [] });

  await page.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await page.getByTestId('demo-open').click();
  await createNavigationRobot(page).expectSection(FIRST_SECTION);
  expect([...requests]).toEqual([new URL(page.url()).origin]);
});

test('keeps the start page and legal documents available offline after the demo has loaded', async ({ context, page }) => {
  await page.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await page.emulateMedia({ colorScheme: 'light' });
  const navigation = createNavigationRobot(page);
  const pwa = createPwaRobot(page, context);

  await navigation.openRoot();
  await navigation.expectSection(FIRST_SECTION);
  await pwa.waitForPrecache();
  await pwa.goOffline();

  await page.goto('./demo/');
  await expect(page.getByTestId('demo-documents')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light');

  for (const slug of DOCUMENTS) {
    await page.getByTestId(`demo-document-${slug}`).click();
    await expect(page.getByTestId('demo-document-title')).toBeVisible();
    await page.getByTestId('demo-documents-home').click();
  }
});
