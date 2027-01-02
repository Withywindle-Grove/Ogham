// The top and the foot of every page stay free (#2161, scene-build SB2, "Header"; #539, ds4-9, frame 62-7 A), on the
// layout page's invented harbour. What it checks, in plain words:
//   1. The top 24 px of the window hold the page's own colour and nothing else (the iPad's clock lies there): on the GM's
//      Scene, the Rules tab, a player's tabs, Your campaigns, signing in and a step of character creation, at the top of the page,
//      a little down it and at its end.
//   2. A device that reports a larger inset gets that much, not 24 px more, and what sticks under the row follows.
//   3. On a phone the ≡ drawer and the Log, which fill the window's height, keep the same space at their top.
//   4. A toast at a page's end covers no target, and the page is as long with it as without it.
// Named pictures go to test-results/layout-screens (edges-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { allOf, layoutProblems } from './checks.ts';

const HARBOUR = /The Drowned Marches/;
const CLEAR = 24;

async function open(page: Page, query: string, tab?: string) {
  await page.goto(`/layout.html?${query}`);
  if (tab) {
    await page.getByRole('button', { name: HARBOUR }).click();
    await openTab(page, tab);
  }
  await page.evaluate(() => document.fonts.ready);
}

async function scrollTo(page: Page, y: number) {
  await page.evaluate(async (to) => {
    window.scrollTo(0, to);
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, y);
}

/** Whether the window's top `height` px look the same with the page's words and parts hidden: only the ground is there. */
async function topIsEmpty(page: Page, height = CLEAR): Promise<boolean> {
  const clip = { x: 0, y: 0, width: page.viewportSize()!.width, height };
  const drawn = await page.screenshot({ clip });
  const hide = await page.addStyleTag({ content: '#root { visibility: hidden !important; } #root * { visibility: hidden !important; }' });
  const bare = await page.screenshot({ clip });
  await hide.evaluate((el) => (el as unknown as { remove: () => void }).remove());
  return drawn.equals(bare);
}

const SCREENS: { name: string; go: (page: Page) => Promise<void> }[] = [
  { name: 'gm-scene', go: (page) => open(page, 'as=gm', 'Scene') },
  { name: 'gm-rules', go: (page) => open(page, 'as=gm', 'Rules') },
  { name: 'player', go: (page) => open(page, 'as=player&new=player&p1=1', 'Player') },
  { name: 'campaigns', go: (page) => open(page, 'as=gm') },
  { name: 'signing-in', go: (page) => open(page, 'code=1') },
  {
    name: 'creation',
    go: async (page) => {
      await open(page, 'as=new&creation=full');
      await page.getByRole('button', { name: HARBOUR }).click();
      await page.getByRole('button', { name: /^(Create|Make|New) .*character/i }).first().click();
      await expect(page.locator('.creation-step__bar').first()).toBeVisible();
    },
  },
];

const SIZES = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the edges of a page (${scheme})`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    for (const screen of SCREENS) {
      for (const size of SIZES) {
        // Purpose (#2161): nothing that can be read or tapped stands in the top 24 px, wherever the page is scrolled.
        test(`the top 24 px are empty: ${screen.name} at ${size.width}`, async ({ page }) => {
          await page.setViewportSize(size);
          await screen.go(page);
          await expect.poll(() => topIsEmpty(page), 'at the top').toBe(true);
          await page.screenshot({ path: `test-results/layout-screens/edges-${screen.name}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          // Room to scroll in, so a short page's words pass under the top too.
          await page.addStyleTag({ content: 'main { padding-bottom: 1200px !important; }' });
          for (const y of [60, 200, 1e6]) {
            await scrollTo(page, y);
            await expect.poll(() => topIsEmpty(page), `scrolled to ${y}`).toBe(true);
          }
        });
      }
    }
  });
}

// Purpose (#2161): the larger of the two is taken, never their sum: with a device's 47 px the row starts its parts at
// 47 px more than its own edge, and `--top-row-h`, which places what sticks under the row, counts them.
test('a larger inset takes the place of the 24 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, 'as=gm', 'Rules');
  const read = () =>
    page.evaluate(() => {
      const row = document.querySelector('.top-row')!;
      return {
        token: getComputedStyle(document.documentElement).getPropertyValue('--top-clear'),
        pad: parseFloat(getComputedStyle(row).paddingTop),
        height: Math.round(row.getBoundingClientRect().height),
        told: Math.round(parseFloat(document.documentElement.style.getPropertyValue('--top-row-h'))),
      };
    });
  const before = await read();
  expect(before.token).toMatch(/^max\(/);
  expect(before.pad).toBe(CLEAR);
  expect(before.told).toBe(before.height);
  // A browser here reports no inset: the token's own `max()` is given the number a device would report.
  await page.addStyleTag({ content: ':root { --top-clear: max(var(--space-5), 47px) !important; }' });
  // The inset of a device changes as it is turned, and the width with it: the row's height is read again then.
  await page.setViewportSize({ width: 390, height: 812 });
  await expect.poll(async () => (await read()).told).toBe(before.height + 47 - CLEAR);
  expect((await read()).pad).toBe(47);
  expect(await topIsEmpty(page, 47)).toBe(true);
});

// Purpose (#2161): a sheet that fills a phone's height keeps its words and buttons out of the top 24 px too.
test('the drawer and the Log keep the space on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, 'as=gm', 'Rules');
  const highest = async (selector: string) => {
    const parts = await allOf(page.locator(`${selector} :is(button, h2, a)`), { atLeast: 1 });
    const tops = await Promise.all(parts.map(async (part) => (await part.boundingBox())?.y ?? Infinity));
    return Math.min(...tops);
  };
  await page.getByRole('button', { name: 'Menu' }).first().click();
  await expect(page.locator('.dialog--drawer')).toBeVisible();
  expect(await highest('.dialog--drawer')).toBeGreaterThanOrEqual(CLEAR);
  await page.keyboard.press('Escape');
  await expect(page.locator('.dialog--drawer')).toBeHidden();
  await openTab(page, 'Log');
  await expect(page.locator('.log-panel')).toBeVisible();
  expect(await highest('.log-panel')).toBeGreaterThanOrEqual(CLEAR);
});

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };
const newer = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting' },
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
});

/** The GM's gift, told by a toast: on a phone its words take two lines. */
const gift = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stashArrives: (n: string, q: number) => Promise<void> }).__stashArrives('Lamp oil', 8));

const ENDS: { name: string; go: (page: Page) => Promise<void>; toast: (page: Page) => Promise<void> }[] = [
  {
    // The page where the fault was found (settingRulesUpdateUndo.spec.ts).
    name: 'rules',
    go: async (page) => {
      await open(page, 'as=gm', 'Rules');
      await page.getByLabel('Update River Rules from a new file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
      await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
    },
    toast: (page) => page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click(),
  },
  { name: 'player', go: (page) => open(page, 'as=player&finds=none', 'Player'), toast: gift },
  { name: 'pack', go: (page) => open(page, 'as=player&finds=none', 'Pack'), toast: gift },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const size of [SIZES[0]!, SIZES[4]!]) {
    for (const end of ENDS) {
      test.describe(`a toast at a page's end (${end.name}, ${size.width}, ${scheme})`, () => {
        test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

        // Purpose (#539, ds4-9): the last row stands clear of a showing toast, and nothing moves as the toast goes.
        test('covers no target, and the page keeps its length', async ({ page }) => {
          await end.go(page);
          await end.toast(page);
          const toast = page.locator('.toast');
          await expect(toast).toBeVisible();
          // Held, so it stays while it is measured (tr-15).
          await toast.hover();
          await scrollTo(page, 1e6);
          const read = () =>
            page.evaluate(() => {
              const t = document.querySelector('.toast')?.getBoundingClientRect();
              const last = [...document.querySelectorAll('main :is(button, a[href], input, select, textarea, label, [role=button])')]
                .filter((el) => !el.closest('.section-nav, .top-row, .toast-host'))
                .map((el) => el.getBoundingClientRect())
                .filter((b) => b.width > 2 && b.height > 2);
              return {
                long: document.documentElement.scrollHeight,
                atEnd: Math.abs(document.documentElement.scrollHeight - window.innerHeight - window.scrollY) <= 1,
                targets: last.length,
                covered: t ? last.filter((b) => b.top < t.bottom && b.bottom > t.top && b.left < t.right && b.right > t.left).length : -1,
              };
            });
          const during = await read();
          expect(during.targets).toBeGreaterThan(3);
          expect(during.atEnd).toBe(true);
          expect(during.covered).toBe(0);
          await page.screenshot({ path: `test-results/layout-screens/edges-toast-${end.name}-${size.width}-${scheme}.png` });
          await page.mouse.move(2, 400);
          await expect(toast).toHaveCount(0);
          expect((await read()).long).toBe(during.long);
        });
      });
    }
  }
}
