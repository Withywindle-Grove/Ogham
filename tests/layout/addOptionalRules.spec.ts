// The optional rules of setting rules being added to a running campaign (ticket #444; mockup december/60, frame 60-2,
// approved 2026-12-03), in a real browser on the layout page. The GM imports a file with five optional rules into a
// campaign: an on/off rule changed, one that locks, two named ways, four choices and an 85-letter name; then a file with
// one rule only. Purposes:
//   Each rule is the shared row: an on/off rule the bare Switch at the row's right, two named ways two buttons, four
//   choices the ▾ button; a rule that locks says "Can't change once added"; the 85-letter name wraps with nothing cut or
//   scrolling sideways; every target is 44 px and 8 px from every other; axe finds no serious problem. At 375 px, light
//   and dark, and on a tablet. Saves `test-results/layout-screens/add-optional-rules-*.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';
const ON_OFF = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const TIDES = { id: 'tides', name: 'Tides', source: 'p. 4', notes: 'The sea comes in twice a day.', choices: ON_OFF };
const FIVE = [
  TIDES,
  { id: 'ferry-tolls', name: 'Ferry tolls', source: 'p. 6', changeLater: 'never', notes: 'Every crossing costs a coin.', choices: ON_OFF },
  { id: 'fog', name: 'Fog', source: 'p. 9', notes: 'How thick it lies.', choices: [{ id: 'light', name: 'Light' }, { id: 'thick', name: 'Thick' }] },
  {
    id: 'night-watch',
    name: 'Night watch',
    source: 'p. 11',
    changeLater: 'never',
    notes: 'How many keep watch.',
    default: 'two',
    choices: [{ id: 'none', name: 'None' }, { id: 'two', name: 'Two watches' }, { id: 'three', name: 'Three watches' }, { id: 'lot', name: 'By lot' }],
  },
  { id: 'second-lantern', name: LONG, source: 'p. 14', notes: 'The second one burns oil too.', choices: ON_OFF },
];

/** The GM's Rules tab, importing setting rules with these optional rules: the step that asks for them. */
async function openStep(page: Page, name: string, options: unknown[]) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const file = JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { name, version: '0.1', kind: 'setting' }, options });
  await page.getByLabel('Import a file').setInputFiles({ name: 'rules.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('button', { name: 'Save to your library' }).click();
  await expect(page.getByRole('heading', { name: `Optional rules for ${name}` })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Every target of the step under 44 px, and every pair under 8 px apart. */
async function targetProblems(page: Page) {
  return page.locator('.setting-rules').evaluate((step) => {
    const boxes = [...step.querySelectorAll('button, [role="switch"]')].map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40), box: el.getBoundingClientRect() }));
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    return [
      ...boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${t.box.width}×${t.box.height}`),
      ...boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`)),
    ];
  });
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`optional rules while adding setting rules (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('five rules, one changed, two that lock and an 85-letter name (60-2)', async ({ page }) => {
        await openStep(page, 'Salt Marsh Almanac', FIVE);
        await page.getByRole('switch', { name: 'Tides' }).click();
        await expect(page.getByRole('group', { name: 'Tides' })).toContainText('p. 4, changed (the book: Off)');
        await expect(page.getByText('1 choice changed from the defaults')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Ferry tolls' })).toContainText("p. 6. Can't change once added");
        await expect(page.getByRole('group', { name: 'Choose Fog' }).getByRole('button')).toHaveText(['Light', 'Thick']);
        await expect(page.getByRole('button', { name: /^Night watch: Two watches, \d of 4\. Change$/ })).toBeVisible();
        await expect(page.getByRole('switch', { name: LONG })).toBeVisible();
        expect(await targetProblems(page)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The whole step in one picture: tall enough that the app's bottom bar covers none of it.
        await page.setViewportSize({ width: size.width, height: 1400 });
        await page.locator('.setting-rules').screenshot({ path: `test-results/layout-screens/add-optional-rules-${size.width}-${scheme}.png` });
      });

      test('one rule only (60-2, third pair)', async ({ page }) => {
        await openStep(page, 'Fen Rules, Basic', [TIDES]);
        await expect(page.getByText('All defaults', { exact: true })).toBeVisible();
        await expect(page.getByRole('switch')).toHaveCount(1);
        expect(await targetProblems(page)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        await page.locator('.setting-rules').screenshot({ path: `test-results/layout-screens/add-optional-rules-one-${size.width}-${scheme}.png` });
      });
    });
  }
}
