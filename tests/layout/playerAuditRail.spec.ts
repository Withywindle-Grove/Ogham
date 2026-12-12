// Batch B of plan dec-14-player-audit-fixes (page 38 of december, frames 38-1, approved 2026-11-24): the rail's tabs and
// the handle. Ruled 7a: the shared parts (SectionNav, DividerHandle) change on every screen that places them.
// From mpa2 (#1168) and mpa3 (#1169), ruling mpd-1: neither the player nor the GM has a rail or a handle on a tablet
// or a PC (the ≡ Menu bar and its drawer replace them), so 1a to 1d and 1f are retired. 1e still checks both on a
// phone.
// Purpose, as a plain sentence:
//   1e. The phone's tab bar (375 px) and a phone on its side (the short 600 to 1023 px bar) keep their tabs touching,
//       unchanged, and neither scrolls sideways.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

type Who = { name: string; url: string; row: RegExp; nav: string };
const PLAYER: Who = { name: 'the Player tab', url: '/layout.html?as=player&p1=1', row: /The Storm Lantern Road/, nav: 'Main' };
const GM: Who = { name: "the GM's campaign screen", url: '/layout.html?as=gm', row: /The Drowned Marches/, nav: 'Campaign sections' };

const boxes = async (nav: ReturnType<Page['getByRole']>) => {
  const tabs = nav.getByRole('button');
  const out = [];
  for (let i = 0; i < (await tabs.count()); i++) out.push((await tabs.nth(i).boundingBox())!);
  return out;
};

type Box = { x: number; y: number; width: number; height: number };
/** The room between each tab and the one beside it. */
const gaps = (tabs: Box[]) => tabs.slice(1).map((tab, i) => tab.x - (tabs[i]!.x + tabs[i]!.width));

for (const size of [
  { name: 'a phone', width: 375, height: 812 },
  { name: 'a phone on its side', width: 812, height: 375 },
]) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const who of [PLAYER, GM]) {
      test(`1e. the tab bar's tabs still touch (${size.name}, ${who.name})`, async ({ page }) => {
        await page.goto(who.url);
        await page.getByRole('button', { name: who.row }).click();
        const nav = page.getByRole('navigation', { name: who.nav });
        await expect(nav.getByRole('button').first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const tabs = await boxes(nav);
        for (const gap of gaps(tabs)) expect(Math.abs(gap)).toBeLessThanOrEqual(0.5);
        await expect(page.locator('.divider-handle')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      });
    }
  });
}
