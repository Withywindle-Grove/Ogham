// The calls' place in the players' prompt slot (plan dec-9-the-players-scene, row P7; page 40), in a real browser on the
// layout page. Since #1689 a call and a rumour are tiles over the place's card (playersNotices.spec.ts), so the slot holds
// the find card alone. What it checks, in plain words:
//   * with a call and a rumour sent, the slot has no call card: each is said once on the page;
//   * the slot's live region is on the page, empty, and takes no room;
//   * nothing scrolls sideways, no text is under 14 px, every tap is 44 px, axe finds no serious problem, at 375 and
//     834 px, in light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, flags: string) {
  await page.goto(`/layout.html?as=player${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
}

for (const width of [375, 834] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the calls' place in the players' slot (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (#1689): a call is one tile over the card, and never a second card in the slot.
      test('has no call card: the calls are tiles', async ({ page }) => {
        await openScene(page, '&calls=1');
        await expect(page.locator('.notice-tile')).toHaveCount(2);
        await expect(page.getByRole('heading', { name: 'A call to adventure, for the party' })).toHaveCount(1);
        await expect(page.locator('.prompt-slot .call-card')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-calls-as-tiles-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (Home Two's last audit, new finding 1): the slot's live region is already on the page, empty, so the
      // session's first find is announced as a change inside it; it adds no height to the players' slot.
      test('keeps an empty live region, taking no room', async ({ page }) => {
        await openScene(page, '&placePage=spots&session=running');
        await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
        const live = page.locator('.prompt-slot .calls-slot__live');
        await expect(live).toHaveCount(1);
        await expect(live).toHaveText('');
        await expect(live).toHaveAttribute('role', 'status');
        // No room: the slot ends where its other prompts end (no gap left for the empty region), or keeps its own
        // reserved height when it holds nothing else.
        const room = await page.locator('.prompt-slot').first().evaluate((slot) => {
          const box = slot.getBoundingClientRect();
          const calls = slot.querySelector('.calls-slot')!.getBoundingClientRect();
          const others = [...slot.querySelectorAll(':scope > .prompt-slot__item:not(.prompt-slot__item--last) > *')].map((e) => e.getBoundingClientRect().bottom);
          const reserved = parseFloat(getComputedStyle(slot).minBlockSize);
          return { calls: calls.height, extra: others.length > 0 ? box.bottom - Math.max(...others) : box.height - reserved, others: others.length };
        });
        expect(room.calls).toBe(0);
        expect(Math.abs(room.extra)).toBeLessThanOrEqual(0.5);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
