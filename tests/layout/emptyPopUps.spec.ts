// Pop-ups with nothing in them yet, on the shared head and foot (#2321; page 105, 105-2; the second review of PR 2319,
// finding B): a read still on its way, a read that failed, and an empty list. No other layout check opens them, so a
// change of the shared pop-up could break them unseen. What it checks, in plain words:
//   * the training sheet while the mentors are read, and when that read failed: Try again fills the foot in its face;
//   * Edit while the character is read: the line stands beside ✕;
//   * Skills for a character with none; the Light tile for a character with no light;
//   * "Do they go?": No and Yes have the typeface of Not now under them (finding A);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const player = (query: string) => `/layout.html?as=player&new=player&p1=${query}`;

async function openPlayer(page: Page, query: string) {
  await page.goto(player(query));
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
}

const face = (button: Locator) =>
  button.evaluate((el) => {
    const style = getComputedStyle(el);
    return `${style.fontWeight} ${style.fontFamily.split(',')[0]!.replace(/["']/g, '')}`;
  });

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  test.describe(`pop-ups with nothing in them (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light', reducedMotion: 'reduce' });

    const sound = async (page: Page, name: string) => {
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/empty-${name}-${size.width}-light.png`, animations: 'disabled' });
    };

    const planTraining = async (page: Page, query: string) => {
      await openPlayer(page, `1&levelUp=downtime&training=plan${query}`);
      await page.locator('.player-page .level-tile').click();
    };

    // Purpose: while the mentors are read, the training sheet shows its rows' places and can be closed.
    test('the training sheet while it reads', async ({ page }) => {
      await planTraining(page, '&net=live');
      await page.evaluate(() => {
        (window as unknown as { harnessNet?: string }).harnessNet = 'hold';
      });
      await page.getByRole('dialog').getByRole('button', { name: 'Plan training' }).click();
      const sheet = page.getByRole('dialog', { name: 'Training for level 4' });
      await expect(sheet.locator('.skeleton').first()).toBeVisible();
      await sound(page, 'training-reads');
    });

    // Purpose: a failed read says so, and its one button fills the foot in the foot's typeface.
    test('the training sheet when the read failed', async ({ page }) => {
      await planTraining(page, '&mentors=unread');
      await page.getByRole('dialog').getByRole('button', { name: 'Plan training' }).click();
      const sheet = page.getByRole('dialog', { name: 'Training for level 4' });
      await expect(sheet.getByRole('alert')).toContainText('Couldn’t read the mentors or the purse.');
      const again = sheet.locator('.dialog__actions').getByRole('button', { name: 'Try again' });
      expect(await face(again)).toBe('700 Bitter');
      const [foot, button] = [(await sheet.locator('.dialog__actions').boundingBox())!, (await again.boundingBox())!];
      expect(Math.abs(foot.width - button.width)).toBeLessThanOrEqual(1);
      await sound(page, 'training-failed');
    });

    // Purpose: Edit opened while the character is read shows the line that says so, beside ✕.
    test('Edit while the character is read', async ({ page }) => {
      await page.goto(player('1&net=campaigns'));
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: 'Character options' }).click();
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Edit' }).getByRole('status')).toHaveText('Opening…');
      await sound(page, 'edit-waits');
    });

    // Purpose: a character with no skills reads so, beside ✕.
    test('Skills with none', async ({ page }) => {
      await openPlayer(page, 'classless');
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Skills', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Skills' })).toContainText('No skills.');
      await sound(page, 'skills-none');
    });

    // Purpose: the Light tile's tap for a character with no light says so under the title.
    test('no light in the pack', async ({ page }) => {
      await page.goto('/layout.html?as=player&placePage=spots&session=running&explored=dungeon&gone=line-rushlights');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light/ }).click();
      await expect(page.getByRole('dialog', { name: 'Nothing to light' })).toContainText('No light in your pack.');
      await sound(page, 'nothing-to-light');
    });

    // Purpose: every button of one pop-up has one typeface, the pair over the foot too (105-2, prt-10).
    test('No and Yes have the foot’s typeface', async ({ page }) => {
      await page.goto('/gallery.html?theme=light');
      const pop = page.locator('#move-on-parts .dialog', { hasText: 'Do they go?' }).first();
      await pop.scrollIntoViewIfNeeded();
      for (const name of ['No', 'Yes', 'Not now']) expect(await face(pop.getByRole('button', { name, exact: true }))).toBe('700 Bitter');
      await pop.screenshot({ path: `test-results/layout-screens/do-they-go-${size.width}-light.png` });
    });
  });
}
