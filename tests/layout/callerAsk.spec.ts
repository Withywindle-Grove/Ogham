// The GM gets the caller's ask (sl-1, ticket #911; page 81 of december, frame 81-3 C, approved 2026-12-09), in a real
// browser on the GM's Scene with the jetty's ways and Wren's ask (`?as=gm&placePage=spot&session=running&ways=1&
// callerAsk=1`; `ways=messy&callerAsk=long`: climbing 999 turns to the water stair named at length). Since #1334
// (notices-for-the-gm) the ask is an item of the Notices pop-up, opened from the Menu bar, and on a phone from its top
// row (#1336, 92-P5). What it checks, in plain words:
//   1. 81-3 C: the ask is a card of Notices: "Wren, the caller: move on", the place as the GM's list names it, the way
//      and its time, then Not now and Move side by side, equal, both plain (no accent inside the pop-up; Move on keeps
//      the page's accent); the long place's line wraps inside the card.
//   2. Move moves the party in one tap: no other pop-up, the card goes, the toast says where, with Undo; Undo brings the
//      card back.
//   3. Not now keeps the card, with Move alone and plain; Move on keeps the accent.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820, 1440 × 900 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C (81-3C-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const notices = (page: Page) => page.getByRole('dialog', { name: 'Notices' });
const openNotices = (page: Page) => page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();

async function openScene(page: Page, query: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  // The toasts of the set-up go first, so the picture shows the card alone.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await openNotices(page);
  const card = notices(page).getByRole('region', { name: 'Wren, the caller: move on' });
  await expect(card).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return card;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the caller’s ask on the GM’s Scene (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (sl-1; 81-3 C; notices-for-the-gm): the card names the caller, the place and the way, with Not now
      // and Move equal side by side, both plain inside Notices; Move on keeps the page's accent.
      test('the card as 81-3 C, in Notices', async ({ page }) => {
        test.setTimeout(90_000);
        const card = await openScene(page, 'ways=1&callerAsk=1');
        await expect(card.getByText('To 2. The wreck, rowing, 1 turn.')).toBeVisible();
        const [notNow, move] = [card.getByRole('button', { name: 'Not now' }), card.getByRole('button', { name: 'Move', exact: true })];
        const [a, b] = await Promise.all([box(notNow), box(move)]);
        expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
        expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(8);
        await expect(move).not.toHaveClass(/button-primary/);
        await expect(notices(page).locator('.button-primary')).toHaveCount(0);
        await expect(page.locator('.raised-tile--accent', { hasText: 'Move on' })).toBeAttached();
        await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shoot(page, `81-3C-card-${size.name}-${scheme}`);
      });

      // Purpose 1, messy (81-3 C): the long place and 999 turns wrap inside the card.
      test('a long place and 999 turns stay inside the card', async ({ page }) => {
        test.setTimeout(90_000);
        const card = await openScene(page, 'ways=messy&callerAsk=long');
        const line = card.locator('.caller-ask__line');
        await expect(line).toHaveText(/^To 4?\.? ?The water stair under the customs house, by the tarred door, climbing, 999 turns\.$/);
        const [outer, inner] = await Promise.all([box(card), box(line)]);
        expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
        await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shoot(page, `81-3C-card-long-${size.name}-${scheme}`);
      });

      // Purpose 2 (sl-1; SC1): Move moves at once, with no other pop-up; the toast says where, with Undo; Undo brings
      // the ask back into Notices.
      test('Move moves in one tap; Undo brings the ask back', async ({ page }) => {
        test.setTimeout(90_000);
        const card = await openScene(page, 'ways=1&callerAsk=1');
        await card.getByRole('button', { name: 'Move', exact: true }).click();
        await expect(page.getByRole('dialog').filter({ hasNot: page.locator('.waiting-pop') })).toHaveCount(0);
        const toast = page.locator('.toast').filter({ hasText: /^Moved to 2\. The wreck/ });
        await expect(toast).toBeVisible();
        await expect(card).toHaveCount(0);
        await toast.getByRole('button', { name: 'Undo' }).click();
        if ((await notices(page).count()) === 0) await openNotices(page);
        await expect(notices(page).getByRole('region', { name: 'Wren, the caller: move on' })).toBeVisible();
      });

      // Purpose 3 (SC1, story 21): Not now keeps the ask, Move alone and plain, and Move on keeps the accent.
      test('Not now keeps the card, Move plain', async ({ page }) => {
        test.setTimeout(90_000);
        const card = await openScene(page, 'ways=1&callerAsk=1');
        await card.getByRole('button', { name: 'Not now' }).click();
        await expect(card.getByRole('button', { name: 'Not now' })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Move', exact: true })).not.toHaveClass(/button-primary/);
        await expect(page.locator('.raised-tile--accent', { hasText: 'Move on' })).toBeAttached();
        await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shoot(page, `81-3C-notnow-${size.name}-${scheme}`);
      });
    });
  }
}
