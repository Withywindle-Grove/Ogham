// #1169 (T3 of the menu put-away, rulings mpd-1, mpd-2, mpd-3, mpd-5, mpd-7; frames 89-D5 and 89-D6 of
// docs/design/mockups/december/png/, approved 2026-12-11): the GM's Menu bar and drawer, at a tablet held upright and
// sideways and a PC, light and dark. Purposes, each a plain sentence:
//   1. On Players, the bar holds ≡ then Notices on the left, the campaign's name in the middle, the "!" and Messages on the
//      right; no menu column, no tab row, no Log, Reference or ⋯ in the bar, and no heading row under it. (The Scene's
//      header has the time and the ⋯ in place of the name and Messages, #1670: sceneMenu.spec.ts, layout.spec.ts.)
//   2. ≡ opens the drawer: Sections first (Scene marked, Players with what waits in its words, Rules, Log), Reference
//      first under As the GM, then Parties; a Sections row changes the section and closes the drawer.
//   3. Notices says in its name how much waits for the GM, and a tap opens its pop-up, "Notices", in the middle
//      (notices-for-the-gm, #1333; frame 92-2), the GM staying on Scene.
//   4. On Players, the campaign's name in the bar is the tap that renames it: a 60-character name saved there shows in the
//      bar, cut with "…" where it does not fit (at 820 always; at 1180 with no session it may stand whole), and nothing
//      runs off the page.
//   5. A retired campaign shows its Retired mark after Notices; its pop-up holds the banner's words and Bring back, and
//      its name, on Players, is not a tap.
//   6. A phone keeps its heading row (on Players; the Scene has none since #1670) and its tab bar, with no Menu bar.
//   7. A section starts the Player screen's gap under the bar, and Players and Rules start where Scene does.
//   8. With no expedition, the GM's Players on a phone keeps the 8 px empty slot under its top row, as on main.
//   9. With no expedition, the GM's stash (a sub screen) keeps the 8 px empty slot under its top row, as on main.
//  10. With nothing waiting, Notices opens "Nothing waits for you." as a centred pop-up, the GM stays on Scene, and ✕
//      closes it, focus back on Notices (#1257; frame 89-D7, approved 2026-12-13).
//   Each with the shared checks. Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'upright', width: 820, height: 1180 },
  { name: 'tablet-small', width: 1024, height: 768 },
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const CAMPAIGN = 'The Drowned Marches of the Lantern Coast';

async function open(page: Page, { retired = false } = {}) {
  await page.goto('/layout.html?as=gm');
  if (retired) {
    await page.getByText('Retired: 1').click();
    await page.getByRole('button', { name: /The Old Fen Road/ }).click();
  } else await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const bar = (page: Page) => page.locator('.top-row--menu-bar');
const drawerOf = (page: Page) => page.locator('.dialog--drawer:not(.dialog--preview)');

/** Players, by the drawer: a tab whose bar has the campaign's name and Messages (the Scene's has the time, #1670). */
async function toPlayers(page: Page) {
  await openTab(page, 'Players');
  await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${size.name} ${size.width}×${size.height}, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('1. the bar: ≡ and Notices, the campaign, Messages; no column, no tab row, no heading row (89-D5)', async ({ page }) => {
        // Drawn as frame 89-D5 draws it: a campaign with no sigil (review of PR 1182 round 3, nit 7). The sigil before
        // the name (mpd-7) is layout.spec.ts's check and picture, mn2-bar-sigil-1024.png.
        await open(page);
        await toPlayers(page);
        await expect(page.locator('.gm__side')).toHaveCount(0);
        await expect(page.locator('.campaign-heading')).toHaveCount(0);
        await expect(page.getByRole('navigation', { name: 'Campaign sections' })).toHaveCount(0);
        const menu = (await bar(page).getByRole('button', { name: 'Menu' }).boundingBox())!;
        const notices = (await bar(page).getByRole('button', { name: /^Notices/ }).boundingBox())!;
        const name = bar(page).getByRole('button', { name: `Rename ${CAMPAIGN} and change its sigil` });
        await expect(name).toHaveText(CAMPAIGN);
        await expect(name.locator('.top-row__title-sigil')).toHaveCount(0);
        const title = (await name.boundingBox())!;
        const messages = (await bar(page).getByRole('button', { name: /^Messages/ }).boundingBox())!;
        expect(menu.x).toBeLessThan(notices.x);
        expect(notices.x + notices.width).toBeLessThanOrEqual(title.x + 0.5);
        expect(title.x + title.width).toBeLessThanOrEqual(messages.x + 0.5);
        expect(title.height).toBeGreaterThanOrEqual(43.5);
        await expect(bar(page).getByRole('button', { name: 'Log' })).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: 'Reference' })).toHaveCount(0);
        await expect(bar(page).locator('.more-menu__button')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa3-89-D5-bar-${size.name}-${scheme}.png` });
      });

      test('2. ≡ opens the drawer: Sections, Scene marked, Log; Reference then Parties as the GM (89-D6)', async ({ page }) => {
        await open(page);
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        const drawer = drawerOf(page);
        const sections = drawer.getByRole('region', { name: 'Sections' });
        await expect(sections.getByRole('button')).toHaveText([/^Scene$/, /^Players(, \d+ waiting)?$/, /^Rules$/, /^Log$/]);
        await expect(sections.getByRole('button', { name: 'Scene' })).toHaveAttribute('aria-current', 'page');
        expect(await drawer.locator('.nav-drawer__group').first().getAttribute('aria-label')).toBe('Sections');
        const gm = drawer.getByRole('region', { name: 'As the GM' });
        await expect(gm.getByRole('button')).toHaveText(['Reference', 'Parties', 'GM notes']);
        await expect(drawer.getByRole('button', { name: /Compan/ })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa3-89-D6-drawer-${size.name}-${scheme}.png` });
        await sections.getByRole('button', { name: /^Players/ }).click();
        await expect(drawer).toBeHidden();
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
      });

      test('7. the section starts the player’s gap under the bar (frame 89-D5, about 33 px at 1180)', async ({ page }) => {
        await open(page);
        const under = (await bar(page).boundingBox())!;
        const main = (await page.locator('.gm__main').boundingBox())!;
        const gap = main.y - (under.y + under.height);
        // The Player screen's gap under its bar: --space-5 (24 px) upright, --space-6 (32 px) from a landscape tablet
        // up (`.player--wide`); never the phone's tighter --pad (12 px). PR 1182 delta review, Important 1.
        const want = size.width >= 1024 ? 32 : 24;
        expect(gap).toBeGreaterThanOrEqual(want - 0.5);
        expect(gap).toBeLessThanOrEqual(want + 0.5);
        // With no expedition under way, Players and Rules start their content as far under the bar as Scene does: the
        // empty slot for the Compact time strip takes no space (PR 1182 delta review 3, Important 1).
        // Measured from the bar's top: the slot sits inside the bar, so an empty slot would grow the bar itself.
        await expect(page.locator('.top-row__below')).toHaveCount(0);
        const onScene = main.y - under.y;
        for (const [section, heading] of [
          [/^Players/, 'Players and characters'],
          [/^Rules$/, 'Setting rules'],
        ] as const) {
          await bar(page).getByRole('button', { name: 'Menu' }).click();
          await drawerOf(page).getByRole('region', { name: 'Sections' }).getByRole('button', { name: section }).click();
          await expect(drawerOf(page)).toBeHidden();
          // The section is open before it is measured, as check 2 waits for it (PR 1182 delta review 4, nit 3).
          await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
          await expect(page.locator('.top-row__below .time-strip')).toHaveCount(0);
          const there = (await bar(page).boundingBox())!;
          const content = (await page.locator('.gm__main').boundingBox())!;
          expect(Math.abs(content.y - there.y - onScene), `${section}`).toBeLessThanOrEqual(0.5);
          expect(Math.abs(there.height - under.height), `${section}: the bar's height`).toBeLessThanOrEqual(0.5);
        }
      });

      test('3. Notices names what waits and opens its pop-up', async ({ page }) => {
        await open(page);
        const notices = bar(page).getByRole('button', { name: /^Notices/ });
        await expect(notices).toHaveAccessibleName(/^Notices(, \d+ waiting)?$/);
        const box = (await notices.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(43.5);
        expect(box.height).toBeGreaterThanOrEqual(43.5);
        await notices.click();
        await expect(page.getByRole('dialog', { name: /^(Notices|Nothing waits for you\.)$/ })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toHaveCount(0);
      });
    });
  }
}

for (const width of [820, 1180]) {
  test.describe(`a 60-character name saved from the bar (${width}px)`, () => {
    test.use({ viewport: { width, height: 820 } });

    test('4. the name in the bar opens Edit the campaign; the long name is cut with "…" where it does not fit (always at 820), nothing overflows, and no toast', async ({ page }) => {
      const long = 'The Lanterns of the Seven Drowned Marches and Their Kin XXXX';
      expect(long).toHaveLength(60);
      await open(page);
      await toPlayers(page);
      await bar(page).getByRole('button', { name: /^Rename .* and change its sigil$/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Edit the campaign' });
      await dialog.locator('#campaign-rename').fill(long);
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      const name = bar(page).getByRole('button', { name: `Rename ${long} and change its sigil` });
      await expect(name).toBeVisible();
      // Cut with "…" at 820. At 1180 with no session it stands whole in Chromium (551 px); another engine's wider
      // glyphs may cut it, always with "…". Either way it ends before Messages.
      const title = await name.locator('.top-row__title').evaluate((el) => ({ cut: el.scrollWidth > el.clientWidth + 1, ellipsis: getComputedStyle(el).textOverflow, overflow: getComputedStyle(el).overflowX }));
      if (width < 1180) expect(title.cut, 'the name cut at 820').toBe(true);
      expect(title.ellipsis, 'cut with "…"').toBe('ellipsis');
      expect(title.overflow, 'cut inside its box').toBe('hidden');
      const t = (await name.boundingBox())!;
      const messages = (await bar(page).getByRole('button', { name: /^Messages/ }).boundingBox())!;
      expect(t.x + t.width).toBeLessThanOrEqual(messages.x + 0.5);
      // The bar shows the new name, so Save leaves no "Campaign saved." toast (table 92-T, #1340).
      await expect(page.getByText('Campaign saved.')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/mpa3-long-name-${width}.png` });
    });
  });
}

for (const size of SIZES.filter((s) => s.width === 820 || s.width === 1180)) {
  for (const scheme of SCHEMES) {
    test.describe(`nothing waits for the GM, ${size.name} ${size.width}×${size.height}, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('10. Notices with nothing waiting opens "Nothing waits for you." and the GM stays on Scene (89-D7)', async ({ page }) => {
        // The Reedmouth Delve has no character, invite or request waiting for the GM.
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: /The Reedmouth Delve/ }).click();
        await expect(bar(page)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        // The players read lands first (Players says it has none), then back to Scene: until it lands, Notices opens
        // Players (review of PR 1262, Important 1; delta review 1, nit 5).
        const sections = drawerOf(page).getByRole('region', { name: 'Sections' });
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        await sections.getByRole('button', { name: /^Players/ }).click();
        await expect(page.getByText('No players yet. Invite someone to get started.')).toBeVisible();
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        await sections.getByRole('button', { name: 'Scene' }).click();
        await expect(drawerOf(page)).toBeHidden();
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toHaveCount(0);
        const notices = bar(page).getByRole('button', { name: 'Notices', exact: true });
        await notices.click();
        const popUp = page.getByRole('dialog', { name: 'Nothing waits for you.' });
        await expect(popUp).toBeVisible();
        await expect(popUp.getByRole('button', { name: 'Got it' })).toHaveCount(0);
        const box = (await popUp.boundingBox())!;
        expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThanOrEqual(2);
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa3-notices-empty-${size.width}-${scheme}.png` });
        await popUp.getByRole('button', { name: 'Close' }).click();
        await expect(popUp).toHaveCount(0);
        await expect(notices).toBeFocused();
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toHaveCount(0);
      });
    });
  }
}

test.describe('a retired campaign (1180×820)', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  for (const scheme of SCHEMES) {
    test(`5. the Retired mark after Notices, its pop-up with the words and Bring back; no rename tap (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, { retired: true });
      const notices = (await bar(page).getByRole('button', { name: /^Notices/ }).boundingBox())!;
      const mark = bar(page).getByRole('button', { name: 'Retired campaign: read more' });
      await expect(mark).toHaveText('Retired');
      const m = (await mark.boundingBox())!;
      expect(m.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
      expect(m.height).toBeGreaterThanOrEqual(43.5);
      await toPlayers(page);
      await expect(bar(page).locator('.top-row__title:not(:empty)')).toHaveText('The Old Fen Road');
      await expect(bar(page).getByRole('button', { name: /^Rename / })).toHaveCount(0);
      await expect(page.getByRole('note', { name: 'Retired campaign' })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/mpa3-retired-1180-${scheme}.png` });
      await mark.click();
      const popUp = page.getByRole('dialog', { name: 'Retired campaign' });
      await expect(popUp.getByText(/Everyone can still read it, but nothing in it can change\./)).toBeVisible();
      await expect(popUp.getByRole('button', { name: 'Bring back' })).toBeVisible();
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
});

test.describe('a phone (375×812)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('6. keeps its heading row on Players and its tab bar, with no Menu bar', async ({ page }) => {
    await page.goto('/layout.html?as=gm');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await expect(page.locator('.campaign-heading')).toHaveCount(0); // the Scene's header names no campaign (#1670)
    await openTab(page, 'Players');
    await expect(page.locator('.campaign-heading')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Campaign sections' })).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
  });

  test('8. with no expedition, the GM’s Players keeps its top row as on main: the empty slot under it pads 8 px', async ({ page }) => {
    // Only the Menu bar drops an empty slot (PR 1182 delta review 4, Important 1); the phone's row keeps --space-2.
    await page.goto('/layout.html?as=gm');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await page.getByRole('navigation', { name: 'Campaign sections' }).getByRole('button', { name: /^Players/ }).click();
    await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
    expect(await emptySlot(page)).toEqual({ shown: true, height: 8 });
  });
});

// The empty slot under a top row that is not the Menu bar: whether it is laid out, and its height in whole px.
const emptySlot = (page: Page) =>
  page.locator('.top-row:not(.top-row--menu-bar) > .top-row__below').evaluate((el) => ({
    shown: getComputedStyle(el).display !== 'none',
    height: Math.round(el.getBoundingClientRect().height),
  }));

test.describe('a sub screen at a tablet (1180×820)', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('9. with no expedition, the GM’s stash keeps its top row as on main: the empty slot under it pads 8 px', async ({ page }) => {
    // Whose pack's own top row (‹ Players) is not the Menu bar, so it stays as on main (PR 1182 delta review 4). The
    // stash stands over that page as a pop-up (#1881).
    await page.goto('/layout.html?as=gm&new=pack');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await bar(page).getByRole('button', { name: 'Menu' }).click();
    await drawerOf(page).getByRole('region', { name: 'Sections' }).getByRole('button', { name: /^Players/ }).click();
    await expect(drawerOf(page)).toBeHidden();
    await page.getByRole('button', { name: 'Inventory' }).click();
    await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: 'Party Stash' }).click();
    await expect(page.getByRole('dialog', { name: 'Party Stash' }).getByRole('button', { name: /^Silver ewer/ })).toBeVisible();
    await expect(page.locator('.top-row__below .time-strip')).toHaveCount(0);
    expect(await emptySlot(page)).toEqual({ shown: true, height: 8 });
  });
});
