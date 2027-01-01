// The GM marks who slept well after an encounter in the night (#2793; page 125, approved 2027-01-01), on the app's own
// Scene (The Reed Camp, `&campSlept=…`, src/testing/layoutCampSlept.ts) at 1180 and 375 px, light and dark. In plain
// words:
//   * after an encounter each one who needs no roll has Slept well and Slept badly, of one width and one height (125-1);
//   * a mark takes the buttons' place, and Heal names only who slept well (125-2);
//   * with no encounter, and on a player's card, no such buttons (125-3, 125-4);
//   * a bad rest keeps its line above the buttons (125-5).
// Two people stand 16 px apart; on a phone the roll's box has a line of its own. Nothing overlaps or runs off the page.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function open(page: Page, as: 'gm' | 'player', flag: string) {
  await page.goto(`/layout.html?as=${as}&campSlept=${flag}`);
  await page.getByRole('button', { name: /The Reed Camp/ }).click();
  if (as === 'player') {
    const menu = page.locator('.top-row--menu-bar').getByRole('button', { name: 'Menu' });
    if (page.viewportSize()!.width > 700) await menu.click();
    const places = page.viewportSize()!.width > 700 ? page.locator('.dialog--drawer') : page.getByRole('navigation', { name: 'Main' });
    await places.getByRole('button', { name: /^\d*Scene/ }).first().click();
  }
  // The GM has everyone in the camp; a player has only their own.
  await expect(page.locator('.camp__sleeper')).toHaveCount(as === 'gm' ? 3 : 1);
  await page.evaluate(() => document.fonts.ready);
}

/** The Sleep step's own top at the top of the screen, as the page's frames show it; then its picture. */
async function picture(page: Page, name: string, scheme: string) {
  expect(await layoutProblems(page)).toEqual([]);
  await page.evaluate(() => {
    const step = [...document.querySelectorAll('.camp__name')].find((x) => x.textContent === 'Sleep')!;
    window.scrollTo(0, step.getBoundingClientRect().top + window.scrollY - (window.innerWidth < 600 ? 90 : 112));
  });
  await page.screenshot({ path: `test-results/layout-screens/2793-${name}-${page.viewportSize()!.width}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Who slept well after an encounter (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: after an encounter each of the three has one pair, its two buttons as wide and as high as each other and at
      // least 44 px high; two people stand 16 px apart; the roll's box is beside its pair, on a phone above it.
      test('125-1: after an encounter', async ({ page }) => {
        await open(page, 'gm', 'hit');
        await expect(page.locator('.camp__slept')).toHaveCount(3);
        await expect(page.getByText('A good rest, no roll')).toHaveCount(0);
        await expect(page.getByText(/^A good rest: heal/)).toHaveCount(0);
        for (const pair of await page.locator('.camp__slept').all()) {
          const [well, badly] = await Promise.all((await pair.getByRole('button').all()).map(async (b) => (await b.boundingBox())!));
          expect(Math.abs(well!.width - badly!.width)).toBeLessThan(1);
          expect(Math.abs(well!.height - badly!.height)).toBeLessThan(1);
          expect(well!.height).toBeGreaterThanOrEqual(43.5);
        }
        // From the last button of one person to the name of the next: an empty space inside a person's own box counts too.
        for (const i of [0, 1]) {
          const last = (await page.locator('.camp__sleeper').nth(i).getByRole('button').last().boundingBox())!;
          const next = (await page.locator('.camp__sleeper').nth(i + 1).boundingBox())!;
          expect(Math.round(next.y - last.y - last.height)).toBe(16);
        }
        const roll = (await page.getByRole('textbox', { name: 'Bryn’s roll' }).boundingBox())!;
        const pair = (await page.getByRole('group', { name: 'How did Bryn sleep?' }).boundingBox())!;
        if (size.width < 720) expect(pair.y).toBeGreaterThanOrEqual(roll.y + roll.height);
        else expect(pair.x).toBeGreaterThanOrEqual(roll.x + roll.width);
        await picture(page, '125-1-hit', scheme);
      });

      // Purpose: a marked one has the mark in place of the buttons, and Heal names only who slept well.
      test('125-2: marked', async ({ page }) => {
        await open(page, 'gm', 'marked');
        await expect(page.locator('.camp__slept')).toHaveCount(1);
        await expect(page.getByText('✓ Slept well')).toBeVisible();
        await expect(page.getByText('✓ Slept badly')).toBeVisible();
        const heal = (await page.getByText('A good rest: heal 1 HP to:').boundingBox())!;
        const list = (await page.locator('.camp__sleepers').boundingBox())!;
        expect(Math.round(heal.y - list.y - list.height)).toBe(16);
        await picture(page, '125-2-marked', scheme);
      });

      // Purpose: a night check that brought nothing leaves the card as it was: only the one who rolls has the buttons.
      test('125-3: no encounter', async ({ page }) => {
        await open(page, 'gm', 'miss');
        await expect(page.getByText('A good rest: heal 1 HP to:')).toBeVisible();
        await expect(page.locator('.camp__slept')).toHaveCount(1);
        await expect(page.getByText('A good rest, no roll')).toHaveCount(2);
        await picture(page, '125-3-miss', scheme);
      });

      // Purpose: the night's check is the GM's secret: the player's card does not change after the encounter.
      test('125-4: a player after an encounter', async ({ page }) => {
        await open(page, 'player', 'hit');
        await expect(page.getByText('A good rest, no roll').first()).toBeVisible();
        await expect(page.locator('.camp__slept')).toHaveCount(0);
        await picture(page, '125-4-player', scheme);
      });

      // Purpose (cs-55): a read of the night's check that fails is said on the card, and no good rest or heal is shown.
      test('the night’s check could not be read', async ({ page }) => {
        await open(page, 'gm', 'unread');
        const said = page.getByText("Couldn't read the night's check. Check your connection and try again.");
        await expect(said).toBeVisible();
        await expect(page.getByText(/^A good rest/)).toHaveCount(0);
        await picture(page, 'unread', scheme);
      });

      // Purpose (csw-6): a player's own roll has the same pair as the GM's: equal widths, and on a phone the box above it.
      test('a player who must roll', async ({ page }) => {
        await open(page, 'player', 'roll');
        const roll = (await page.getByRole('textbox', { name: /roll$/ }).boundingBox())!;
        const [well, badly] = await Promise.all((await page.locator('.camp__slept').getByRole('button').all()).map(async (b) => (await b.boundingBox())!));
        expect(Math.abs(well!.width - badly!.width)).toBeLessThan(1);
        if (size.width < 720) expect(well!.y).toBeGreaterThanOrEqual(roll.y + roll.height);
        else expect(well!.x).toBeGreaterThanOrEqual(roll.x + roll.width);
        await picture(page, 'player-roll', scheme);
      });

      // Purpose: a bad rest with no roll keeps its line, above its two buttons.
      test('125-5: a bad rest', async ({ page }) => {
        await open(page, 'gm', 'bad');
        const line = (await page.getByText('A bad rest, no roll').boundingBox())!;
        const pair = (await page.getByRole('group', { name: 'How did Bryn sleep?' }).boundingBox())!;
        expect(pair.y).toBeGreaterThanOrEqual(line.y + line.height);
        await picture(page, '125-5-bad', scheme);
      });
    });
  }
}
