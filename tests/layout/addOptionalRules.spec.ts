// The optional rules of setting rules being added to a running campaign (ticket #444; mockup december/60, frame 60-2,
// approved 2026-12-03), in a real browser on the layout page. The GM imports a file with six optional rules into a
// campaign: an on/off rule changed, one that locks, two named ways, four choices, an 85-letter name and a rule the app
// can't play; then a file with one rule only. Purposes:
//   1. Each rule is the shared row: an on/off rule the bare Switch, two named ways one pill of two buttons, four choices
//      the ▾ button; a rule that locks says "Can't change once added"; "Run by hand" starts no line with a comma (#445);
//      the 85-letter name wraps with nothing cut or scrolling sideways; every target is 44 px and 8 px from every other
//      (the parts of one pill excepted); axe finds no serious problem. At 375 px and on a tablet, light and dark.
//   2. Over the ▾ button, a long description and its page are one run of words on a phone and two lines on a tablet
//      (#552; mockup december/62, frame 62-5, approved 2026-12-04), the button 44 px, nothing past the row's edge.
//   Saves `test-results/layout-screens/add-optional-rules-*.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';
const ABOUT = 'How many of the company stay awake by the fire while the others sleep, and who wakes whom when a light shows on the water';
const ON_OFF = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const TIDES = { id: 'tides', name: 'Tides', source: 'p. 4', notes: 'The sea comes in twice a day.', choices: ON_OFF };
const SIX = [
  TIDES,
  { id: 'ferry-tolls', name: 'Ferry tolls', source: 'p. 6', changeLater: 'never', notes: 'Every crossing costs a coin.', choices: ON_OFF },
  { id: 'fog', name: 'Fog', source: 'p. 9', notes: 'How thick it lies.', choices: [{ id: 'light', name: 'Light' }, { id: 'thick', name: 'Thick' }] },
  {
    id: 'night-watch',
    name: 'Night watch',
    source: 'p. 999',
    changeLater: 'never',
    notes: ABOUT,
    default: 'two',
    choices: [{ id: 'none', name: 'None' }, { id: 'two', name: 'Two watches' }, { id: 'three', name: 'Three watches' }, { id: 'lot', name: 'By lot' }],
  },
  { id: 'second-lantern', name: LONG, source: 'p. 14', notes: 'The second one burns oil too.', choices: ON_OFF },
  { id: 'eel-luck', name: 'Eel luck', source: 'p. 21', manual: true, choices: ON_OFF },
];

/** The GM's Rules tab, importing setting rules with these optional rules: the step that asks for them. */
async function openStep(page: Page, name: string, options: unknown[]) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const file = JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { name, version: '0.1', kind: 'setting' }, options });
  await page.getByLabel('Import a file').setInputFiles({ name: 'rules.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('button', { name: 'Save to your library' }).click();
  await expect(page.getByRole('heading', { name: `Optional rules for ${name}` })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Every target of the list under 44 px, and every pair under 8 px apart (the parts of one pill excepted). */
async function targetProblems(page: Page) {
  return page.locator('.optional-rules').evaluate((step) => {
    const boxes = [...step.querySelectorAll('button, [role="switch"]')].map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40), box: el.getBoundingClientRect(), row: el.closest('.button-row') }));
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    return [
      ...boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${t.box.width}×${t.box.height}`),
      ...boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => !(t.row && t.row === o.row) && gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`)),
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

      test('six rules, one changed, two that lock and an 85-letter name (60-2)', async ({ page }) => {
        await openStep(page, 'Salt Marsh Almanac', SIX);
        await page.getByRole('switch', { name: 'Tides' }).click();
        await expect(page.getByRole('group', { name: 'Tides' })).toContainText('p. 4, changed (the book: Off)');
        await expect(page.getByText('1 choice changed from the defaults')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Ferry tolls' })).toContainText("p. 6. Can't change once added");
        await expect(page.getByRole('group', { name: 'Choose Fog' }).getByRole('button')).toHaveText(['Light', 'Thick']);
        await expect(page.getByRole('switch', { name: LONG })).toBeVisible();
        const byHand = page.getByRole('group', { name: 'Eel luck' });
        await expect(byHand).toContainText("the app doesn't apply this yet");
        await expect(byHand.locator('.rule-row__manual-comma')).toBeVisible({ visible: size.name === 'tablet' });

        // Purpose 2.
        const watch = page.getByRole('group', { name: 'Night watch' });
        const change = watch.getByRole('button', { name: /^Night watch: Two watches, \d of 4\. Change$/ });
        expect((await change.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const words = await watch.evaluate((row) => {
          const rects = (el: Element) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()];
          };
          const about = rects(row.querySelector('.rule-row__about')!);
          const source = rects(row.querySelector('.rule-row__source')!);
          const edge = row.getBoundingClientRect().right;
          return { sameLine: Math.abs(about.at(-1)!.top - source[0]!.top) < 2, past: [...about, ...source].filter((r) => r.right > edge + 1).length, lines: new Set(about.map((r) => Math.round(r.top))).size };
        });
        expect(words.past, 'no words past the row’s edge').toBe(0);
        expect(words.sameLine, 'the page on the description’s last line, on a phone only').toBe(size.name === 'phone');

        expect(await targetProblems(page)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The whole step in one picture: tall enough that the app's bottom bar covers none of it.
        await page.setViewportSize({ width: size.width, height: 1800 });
        await page.locator('.setting-rules').screenshot({ path: `test-results/layout-screens/add-optional-rules-${size.width}-${scheme}.png` });
      });

      test('one rule only (60-2, third pair)', async ({ page }) => {
        await openStep(page, 'Fen Rules, Basic', [TIDES]);
        const step = page.locator('.optional-rules');
        await expect(step.getByText('All defaults', { exact: true })).toBeVisible();
        await expect(step.getByRole('switch')).toHaveCount(1);
        expect(await targetProblems(page)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        await page.locator('.setting-rules').screenshot({ path: `test-results/layout-screens/add-optional-rules-one-${size.width}-${scheme}.png` });
      });
    });
  }
}
