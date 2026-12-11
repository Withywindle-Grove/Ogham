// #878, look of the app, review round 4 (Francis, 11 Dec 2026, on the Player tab of an upright tablet at 820 px:
// "Status circles here"; and on the 1180 px picture beside frame 79-11: "Statuses here and in circles!"; the driver's
// ruling on his words for fix round 4b: bare circles at every count, one and two included). Purposes:
//   1. On a tablet held upright (820 × 1180), the status rings leave their own row and stand in the head's row: level
//      with the portrait (their tops within its height), at the right of the notices box, inside the head, bare
//      circles with no words beside or under them; light and dark, on the P1 character with four statuses, as in the
//      picture he commented on (sitting-c/14-player-tab-upright-820.png).
//   2. With one status, and with two long-named ones, the rings are bare circles too, at 820 and at 600 (the narrowest
//      upright tablet): no name or time beside them, level with the portrait, inside the head's right edge.
//   3. With the most statuses (the messy P1 character, nine and Down), four rings and "+6" stand on one line beside the
//      box at 820, inside the head's right edge; at 600 they may wrap, but stay inside it. `layoutProblems` adds that
//      nothing scrolls sideways and no target or text is too small.
//   4. With the one-tap notice ("No light, Light a …", on Bram, &torch=1) and five statuses, at 820 and 600, the box's
//      words stay inside the box (nothing spills or is cut) and the rings give way: none overlaps the box, all inside
//      the head. The same with a long light name (&torch=long).
//   5. A tap on a ring opens that status's sheet; a tap on "+N" opens the sheet of every status.
//   6. On a phone (375 px) the rings keep their own row under the head, with their words under them (64-C1, pp-16).
// Named pictures go to test-results/layout-screens/ for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SCHEMES = ['light', 'dark'] as const;
const UPRIGHT = [
  { width: 820, height: 1180 },
  { width: 600, height: 960 },
] as const;
const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openPlayer(page: Page, p1: string, extra = '') {
  await page.goto(`/layout.html?as=player&p1=${p1}${extra}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function openBram(page: Page, torch: '1' | 'long') {
  await page.goto(`/layout.html?as=player&torch=${torch}&crowd=1`);
  await page.getByRole('button', { name: /The Weary Causeway/ }).click();
  await expect(page.getByRole('button', { name: /^No light\. Light a / })).toBeVisible();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (l: Locator) => (await l.boundingBox())!;

/** Every box in the head ends inside the head's right edge. */
async function insideHead(page: Page) {
  const head = await box(page.locator('.player-head'));
  for (const r of await page.locator('.player-head *').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) {
    expect(r).toBeLessThanOrEqual(head.x + head.width + 0.5);
  }
}

/** The rings are bare circles: none with words beside or under it. */
async function bare(page: Page, count: number) {
  await expect(page.locator('.player-head .status-ring-row > .status-ring')).toHaveCount(count);
  await expect(page.locator('.player-head .status-ring--bare')).toHaveCount(count);
  await expect(page.locator('.player-head .status-ring__beside, .player-head .status-ring__words, .player-head .status-ring__name')).toHaveCount(0);
}

/** The rings' row starts level with the portrait: its top within the portrait's height. */
async function levelWithPortrait(page: Page) {
  const portrait = await box(page.locator('.player-head > :first-child'));
  const row = await box(page.locator('.player-head .status-ring-row'));
  expect(row.y).toBeGreaterThanOrEqual(portrait.y - 0.5);
  expect(row.y).toBeLessThanOrEqual(portrait.y + portrait.height);
}

for (const scheme of SCHEMES) {
  test.describe(`the head on a tablet held upright (${scheme})`, () => {
    test.use({ viewport: { width: 820, height: 1180 }, colorScheme: scheme });

    test(`purpose 1: the rings stand in the head's row at the right of the notices box, bare (${scheme})`, async ({ page }) => {
      await openPlayer(page, '1');
      await levelWithPortrait(page);
      const notices = await box(page.locator('.player-head__notices'));
      const row = await box(page.locator('.player-head .status-ring-row'));
      expect(row.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
      await insideHead(page);
      await bare(page, 4);
      await page.screenshot({ path: shot(`la-r4-head-820-${scheme}`) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
    });
  });
}

for (const size of UPRIGHT) {
  test.describe(`the head upright at ${size.width} px, one or two statuses`, () => {
    test.use({ viewport: size, colorScheme: 'light' });
    for (const [p1, count, name] of [
      ['one', 1, 'one'],
      ['twolong', 2, 'two'],
    ] as const) {
      test(`purpose 2: ${name} status${count > 1 ? 'es (long names)' : ''}: bare circles level with the portrait, inside the head`, async ({ page }) => {
        await openPlayer(page, p1);
        await bare(page, count);
        await levelWithPortrait(page);
        await insideHead(page);
        if (size.width === 820) await page.screenshot({ path: shot(`la-r4-head-820-${name}-light`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
      });
    }
  });
}

test.describe('the head on a tablet held upright, the most statuses', () => {
  test.use({ viewport: { width: 820, height: 1180 }, colorScheme: 'light' });
  test('purpose 3: four rings and "+6" beside the box on one line, inside the head', async ({ page }) => {
    await openPlayer(page, 'messy', '&down=1');
    await expect(page.locator('.player-head .status-ring-row > .status-ring')).toHaveCount(4);
    await expect(page.getByRole('button', { name: '6 more: see every status' })).toBeVisible();
    const notices = await box(page.locator('.player-head__notices'));
    const row = await box(page.locator('.player-head .status-ring-row'));
    expect(row.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
    await insideHead(page);
    const tops = await page.locator('.player-head .status-ring-row > *').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(8);
    await page.screenshot({ path: shot('la-r4-head-820-messy-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });

  test('purpose 3: at the narrowest upright tablet (600 px) the rings may wrap, but stay inside the head', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 960 });
    await openPlayer(page, 'messy', '&down=1');
    await expect(page.locator('.player-head__rings--beside')).toBeVisible();
    await insideHead(page);
    await page.screenshot({ path: shot('la-r4-head-600-messy-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});

for (const size of UPRIGHT) {
  test.describe(`the one-tap notice upright at ${size.width} px, five statuses`, () => {
    test.use({ viewport: size, colorScheme: 'light' });
    for (const torch of ['1', 'long'] as const) {
      test(`purpose 4: the box's words stay in the box and the rings give way (${torch === 'long' ? 'a long light name' : 'a torch'})`, async ({ page }) => {
        await openBram(page, torch);
        const notice = page.locator('.player-head .notices-box');
        await expect(notice).toHaveText(torch === 'long' ? /^No light, Light a Sluice-keeper's tarred reed torch/i : /^No light, Light a torch/i);
        // Nothing cut or spilling: each part of the words is as wide as it needs, and the box holds them.
        for (const part of [notice, notice.locator('.notices-box__words'), notice.locator('.notices-box__action')]) {
          const { scroll, client } = await part.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
          expect(scroll).toBeLessThanOrEqual(client);
        }
        const b = await box(notice);
        const action = await box(notice.locator('.notices-box__action'));
        expect(action.x + action.width).toBeLessThanOrEqual(b.x + b.width + 0.5);
        // The words never shrink below 14 px.
        const px = await notice.locator('.notices-box__action').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(px).toBeGreaterThanOrEqual(14);
        // No ring overlaps the box: each ring is right of it, or under it.
        for (const ring of await page.locator('.player-head .status-ring-row > *').all()) {
          const r = await box(ring);
          const apart = r.x >= b.x + b.width - 0.5 || r.y >= b.y + b.height - 0.5;
          expect(apart).toBe(true);
        }
        await expect(page.getByRole('button', { name: /more: see every status/ })).toBeVisible();
        await insideHead(page);
        if (torch === '1') await page.screenshot({ path: shot(`la-r4-head-${size.width}-nolight-light`) });
        else await page.screenshot({ path: shot(`la-r4-head-${size.width}-nolight-long-light`) });
        expect(await layoutProblems(page)).toEqual([]);
      });
    }
  });
}

test.describe('a tap on a ring and on "+N" upright', () => {
  test.use({ viewport: { width: 820, height: 1180 }, colorScheme: 'light' });
  test('purpose 5: a ring opens its status, "+N" opens every status', async ({ page }) => {
    await openPlayer(page, 'messy', '&down=1');
    // The first ring is Down (no tap until M6); the second is a status.
    await page.locator('.player-head .status-ring-row > button.status-ring').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: '6 more: see every status' }).click();
    await expect(page.getByRole('dialog', { name: 'Statuses' })).toBeVisible();
  });
});

test.describe('the head on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });
  test('purpose 6: the rings keep their own row under the head, words under each ring', async ({ page }) => {
    await openPlayer(page, 'timed');
    const portrait = await box(page.locator('.player-head > :first-child'));
    const row = await box(page.locator('.player-head__rings .status-ring-row'));
    expect(row.y).toBeGreaterThanOrEqual(portrait.y + portrait.height - 0.5);
    await expect(page.locator('.player-head .status-ring__words')).toHaveText(['1 turn left', '2 days left', 'until you rest']);
    await page.screenshot({ path: shot('la-r4-head-375-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});
