// The vote on the players' Scene (scene-build SB15; #1686; page 97, 97-P5, 97-P8, 97-P24, 97-P28, 97-P29, approved
// 2026-12-21; the phone's 97-Q6, 97-Q11 by Claude), in a real browser on the layout page's invented harbour, at 1180 and
// 375 px, light and dark. The page's clock is held, so the time left never moves. What it checks, in plain words:
//   * the tile stands over the place's card, first on a phone; its three buttons are one size on one line, each word
//     whole; the runes stay inside the tile, 24 or a phone's 12;
//   * the caller's own tile, a very long name, the time over, a vote the GM holds, and the result as a notice;
//   * Vote stands beside Notes under the open Caller tile;
//   * with reduced motion the glow stands still; without it only the last rune that burns breathes;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openScene(page: Page, extra: string) {
  // The time stands: 2:41 is 2:41 in every picture.
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00Z'));
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spots&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's vote (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/vote-${name}-${size.width}-${scheme}.png` });
      const clean = async (page: Page) => {
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      /** The three buttons: one size, one line, no word cut or wrapped; the runes inside the tile. */
      const fits = async (page: Page, title: string) => {
        const tile = page.getByRole('region', { name: title });
        await expect(tile).toBeVisible();
        const edge = await box(tile);
        const buttons = await allOf(tile.getByRole('group', { name: 'Vote' }).getByRole('button'), { atLeast: 3 });
        const boxes = await Promise.all(buttons.map((b) => box(b)));
        for (const b of boxes) {
          expect(Math.abs(b.y - boxes[0]!.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.height - boxes[0]!.height)).toBeLessThanOrEqual(1);
        }
        for (const b of buttons) expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
        const runes = tile.locator('.rune__line');
        await expect(runes).toHaveCount(phone ? 12 : 24);
        for (const rune of [runes.first(), runes.last()]) {
          const at = await box(rune);
          expect(at.x).toBeGreaterThanOrEqual(edge.x);
          expect(at.x + at.width).toBeLessThanOrEqual(edge.x + edge.width);
          expect(at.y + at.height).toBeLessThanOrEqual(edge.y + edge.height);
        }
        return tile;
      };

      // Purpose (97-P24, 97-Q11): another player's vote, over the place's card; one tap fills the button.
      test('another player’s, and a vote given', async ({ page }) => {
        await openScene(page, '&vote=open');
        const tile = await fits(page, 'Briar calls for a decision!');
        await expect(tile.getByRole('timer')).toHaveText('2:41');
        await expect(tile.locator('.rune--out')).toHaveCount(phone ? 1 : 2);
        expect((await box(tile)).y).toBeLessThan((await box(page.locator('[data-area="card"] .players-page__card').first())).y);
        await shot(page, 'open');
        await clean(page);
        await tile.getByRole('button', { name: 'Abstain' }).click();
        await expect(tile.getByRole('button', { name: 'Abstain' })).toHaveAttribute('aria-pressed', 'true');
        await fits(page, 'Briar calls for a decision!');
        await shot(page, 'given');
        await clean(page);
      });

      // Purpose (97-P28): the caller's own; Nay and Abstain look closed and say why, from their button.
      test('the caller’s own', async ({ page }) => {
        await openScene(page, '&vote=mine');
        const tile = await fits(page, 'Explain your proposition to the party');
        await shot(page, 'mine');
        await clean(page);
        // Playwright waits for `aria-disabled` to go before a click; a finger does not.
        await tile.getByRole('button', { name: 'Nay' }).click({ force: true });
        await expect(page.getByText('Your vote is Yay')).toBeVisible();
        await shot(page, 'mine-why');
        await clean(page);
      });

      // Purpose (messy data): a very long name wraps beside the clock and pushes nothing out.
      test('a very long name', async ({ page }) => {
        await openScene(page, '&vote=long');
        const tile = await fits(page, 'Fenna of the Long Causeway below the Old Lantern calls for a decision!');
        const [title, clock] = [await box(tile.getByRole('heading')), await box(tile.getByRole('timer'))];
        expect(title.x + title.width).toBeLessThanOrEqual(clock.x + 1);
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose (97-P29): 0:00, every rune dark, the buttons as they were; a tap says that it has ended.
      test('the time over', async ({ page }) => {
        await openScene(page, '&vote=over');
        const tile = await fits(page, 'Briar calls for a decision!');
        await expect(tile.getByRole('timer')).toHaveText('0:00');
        await expect(tile.locator('.rune--out')).toHaveCount(phone ? 12 : 24);
        await shot(page, 'over');
        await clean(page);
        await tile.getByRole('button', { name: 'Yay' }).click();
        await expect(page.getByText('That vote has ended.')).toBeVisible();
        await shot(page, 'over-why');
        await clean(page);
      });

      // Purpose (97-P25): the last seconds, the player's own answer given: three runes burn, on a phone two.
      test('the last seconds', async ({ page }) => {
        await openScene(page, '&vote=last');
        const tile = await fits(page, 'Briar calls for a decision!');
        await tile.getByRole('button', { name: 'Yay' }).click();
        await expect(tile.getByRole('button', { name: 'Yay' })).toHaveAttribute('aria-pressed', 'true');
        await expect(tile.getByRole('timer')).toHaveText('0:19');
        await expect(tile.locator('.rune--out')).toHaveCount(phone ? 10 : 21);
        await shot(page, 'last');
        await clean(page);
      });

      // Purpose (SB14's "!"): the vote waits under "!" with its own words, and its Vote goes to the tile on the Scene.
      test('under the "!"', async ({ page }) => {
        await openScene(page, '&vote=open');
        await page.getByRole('button', { name: /^Urgent, / }).click();
        const urgent = page.getByRole('dialog', { name: 'Urgent' });
        await expect(urgent.getByText('Briar calls for a decision!')).toBeVisible();
        await shot(page, 'urgent');
        await clean(page);
        await urgent.getByRole('button', { name: 'Vote' }).click();
        await expect(urgent).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Briar calls for a decision!' })).toBeVisible();
      });

      // Purpose (Undo over confirm): the caller's tap opens the vote at once, and a toast can take it back.
      test('the caller calls one, and a second is refused', async ({ page }) => {
        await openScene(page, '&vote=ready');
        const callVote = async () => {
          await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
          await page.getByRole('group', { name: 'Caller' }).getByRole('button', { name: 'Vote' }).click();
        };
        await callVote();
        await expect(page.getByText('You called a vote')).toBeVisible();
        await expect(page.getByRole('region', { name: 'Explain your proposition to the party' })).toBeVisible();
        await shot(page, 'called');
        await clean(page);
        await callVote();
        await expect(page.getByText('A vote is open already.')).toBeVisible();
        await shot(page, 'open-already');
        await clean(page);
      });

      // Purpose (#2495): nobody is the caller yet, and a player's tap still calls a vote.
      test('with no caller', async ({ page }) => {
        await openScene(page, '&vote=nobody');
        await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
        await page.getByRole('group', { name: 'Caller' }).getByRole('button', { name: 'Vote' }).click();
        await expect(page.getByText('You called a vote')).toBeVisible();
        await expect(page.getByRole('region', { name: 'Explain your proposition to the party' })).toBeVisible();
        await shot(page, 'no-caller');
        await clean(page);
      });

      // Purpose (#2495; hard rule 10): a player whose character waits for approval reads what they need.
      test('with no character in play', async ({ page }) => {
        await openScene(page, '&vote=waiting');
        await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
        await page.getByRole('group', { name: 'Caller' }).getByRole('button', { name: 'Vote' }).click();
        await expect(page.getByText('You can call a vote once you have a character in play.')).toBeVisible();
        await shot(page, 'no-character');
        await clean(page);
      });

      // Purpose (#2685; 108-1, 108-1b; ssc-2 to ssc-5): one whose only character died reads the vote with no button, no red
      // edge and no "!" lit; the page has no Move on, no Vote, no ⋯ and no circle of theirs, and Notes has its whole row.
      test('one who only watches', async ({ page }) => {
        await openScene(page, '&map=shown&vote=watch');
        const tile = page.getByRole('region', { name: 'Briar calls for a decision!' });
        await expect(tile.getByRole('timer')).toHaveText('2:41');
        await expect(tile.locator('.rune__line')).toHaveCount(phone ? 12 : 24);
        await expect(tile.getByRole('button')).toHaveCount(0);
        const card = page.locator('[data-area="card"] .players-page__card').first();
        // A plain tile: the ground and the shadow of the tile beside it, no red line round it.
        const look = (at: ReturnType<Page['locator']>) => at.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).boxShadow]);
        expect(await look(tile)).toEqual(await look(page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ })));
        expect((await box(tile)).y).toBeLessThan((await box(card)).y);
        const words = (area: string) => page.locator(`.players-page__area[data-area="${area}"] .raised-tile__word`);
        await expect(words('top')).toHaveText(['Briar', 'Light']);
        await expect(words('bottom')).toHaveText(['Quest', 'Adventure']);
        // Front first, which the arrow draws at the right.
        await expect(page.locator('.party-circle')).toHaveText(['A', 'B', 'R']);
        // The Scene's ⋯ menu, not the Scene tab.
        // eslint-disable-next-line tome/layout-open-tab
        await expect(page.getByRole('button', { name: 'Scene options' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeVisible();
        await shot(page, 'watch');
        await clean(page);
        await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
        const notes = page.getByRole('group', { name: 'Caller' }).getByRole('button');
        await expect(notes).toHaveText(['Notes']);
        expect(Math.abs((await box(notes)).width - (await box(page.getByRole('group', { name: 'Scene facts' }))).width)).toBeLessThanOrEqual(1);
        await shot(page, 'watch-caller');
        await clean(page);
        // Light opens the group's lights to read.
        await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light/ }).click();
        await expect(page.getByRole('dialog').getByText(/Reed/)).toBeVisible();
        await shot(page, 'watch-light');
        await clean(page);
        await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
        // A hold on a circle says whose order it is.
        const circle = await box(page.locator('.party-circle').first());
        await page.mouse.move(circle.x + circle.width / 2, circle.y + circle.height / 2);
        await page.mouse.down();
        await page.mouse.move(circle.x + circle.width / 2 + 12, circle.y + circle.height / 2, { steps: 4 });
        await expect(page.getByRole('dialog', { name: "Can't move them now" }).getByText('You watch this group: its players set the order.')).toBeVisible();
        await page.mouse.up();
        await shot(page, 'watch-order');
        await clean(page);
      });

      // Purpose (#2685; ssc-3, ssc-4): one whose only character died reads the camp, each step and who is on each watch,
      // with nothing to tap but the book's words, and is not asked for the day's weather. Its pictures are for approval:
      // no frame draws a watcher's camp.
      test('the camp of one who only watches', async ({ page }) => {
        await page.goto('/layout.html?as=player&vote=camp');
        await page.getByRole('button', { name: /The Reed Camp/ }).click();
        await openTab(page, 'Scene');
        const camp = page.locator('section.camp');
        await expect(camp.getByText('Nobody has led it yet')).toBeVisible();
        await expect(camp.getByText('Moss', { exact: true })).toBeVisible();
        // The one button left is an ⓘ, which only says words.
        await expect(camp.getByRole('button')).toHaveCount(1);
        await expect(camp.locator('.info-button')).toHaveCount(1);
        // The roll due today is asked of the players, not of them.
        await expect(page.getByText('Roll for weather')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Force march' })).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await shot(page, 'watch-camp-top');
        await camp.scrollIntoViewIfNeeded();
        await shot(page, 'watch-camp');
        await clean(page);
        // Its foot: both watches, the prowlers and Sleep, above the tab bar.
        await camp.evaluate((el) => el.scrollIntoView({ block: 'end' }));
        await page.mouse.wheel(0, 200);
        await expect(camp.getByText('Sleep', { exact: true })).toBeInViewport();
        await shot(page, 'watch-camp-foot');
      });

      // Purpose (hard rule 5; a ballot is secret from the GM too): the GM in a player's view sees the tile with no answer
      // chosen, and a tap says whose it is.
      test('in the GM’s view of a player', async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-12-23T18:00:00Z'));
        await page.goto('/layout.html?as=gm&placePage=spot&ways=1&viewScene=1&vote=open');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ scene' }).click();
        await expect(page.getByRole('note')).toHaveAttribute('aria-label', /^Sam’s view of /);
        const tile = await fits(page, 'Briar calls for a decision!');
        await expect(tile.locator('[aria-pressed="true"]')).toHaveCount(0);
        await shot(page, 'gm-view');
        await clean(page);
        await tile.getByRole('button', { name: 'Yay' }).click();
        await expect(page.getByRole('dialog', { name: 'Only Sam can vote here' })).toBeVisible();
        await shot(page, 'gm-view-why');
        await clean(page);
        await page.getByRole('dialog', { name: 'Only Sam can vote here' }).getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: /^Caller:/ }).click();
        await page.getByRole('group', { name: 'Caller' }).getByRole('button', { name: 'Vote' }).click();
        await expect(page.getByRole('dialog', { name: 'Only Sam can call a vote here' })).toBeVisible();
        await shot(page, 'gm-view-call');
        await clean(page);
      });

      // Purpose (SB19; 97-P30's look): held by the GM, the word stands before the clock and the players still vote.
      test('held by the GM', async ({ page }) => {
        await openScene(page, '&vote=paused');
        const tile = await fits(page, 'Briar calls for a decision!');
        await expect(tile.getByText('Paused', { exact: true })).toBeVisible();
        await expect(tile.getByRole('timer')).toHaveText('1:40');
        await shot(page, 'paused');
        await clean(page);
        await tile.getByRole('button', { name: 'Yay' }).click();
        await expect(tile.getByRole('button', { name: 'Yay' })).toHaveAttribute('aria-pressed', 'true');
      });

      // Purpose (97-P8, #2372): the result is one line with ✕, and a row of the Player tab's menu; put away, it is gone.
      test('the result', async ({ page }) => {
        await openScene(page, '&vote=result');
        const result = page.getByRole('group', { name: 'The Yays have it!' });
        await expect(result).toBeVisible();
        await shot(page, 'result');
        await clean(page);
        await openTab(page, 'Player');
        await page.getByRole('button', { name: /^Notices, \d+ new$/ }).click();
        const menu = page.getByRole('dialog', { name: 'Notifications' });
        await expect(menu.getByText('The Yays have it!')).toBeVisible();
        await shot(page, 'result-menu');
        await clean(page);
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await openTab(page, 'Scene');
        await result.getByRole('button', { name: /^Put away/ }).click();
        await expect(result).toHaveCount(0);
      });

      // Purpose (97-P5, 97-Q6): Vote and Notes share the row under the open Caller tile, and a player who is not the caller calls a vote (#2495).
      test('Vote beside Notes', async ({ page }) => {
        await openScene(page, '&vote=other');
        await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
        const row = page.getByRole('group', { name: 'Caller' });
        const [vote, notes] = [await box(row.getByRole('button', { name: 'Vote' })), await box(row.getByRole('button', { name: 'Notes' }))];
        expect(Math.abs(vote.width - notes.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(vote.y - notes.y)).toBeLessThanOrEqual(1);
        await shot(page, 'caller-tiles');
        await clean(page);
        await row.getByRole('button', { name: 'Vote' }).click();
        await expect(page.getByText('You called a vote')).toBeVisible();
        await expect(page.getByRole('region', { name: 'Explain your proposition to the party' })).toBeVisible();
        await shot(page, 'not-the-caller');
        await clean(page);
      });

      // Purpose (scn-6, "reduce motion"): still, the glow has no movement and a rune would go out at once.
      test('stands still with reduced motion, and breathes without it', async ({ page }) => {
        await openScene(page, '&vote=open');
        const moving = () => page.evaluate(() => [...document.querySelectorAll('.rune__glow')].filter((el) => getComputedStyle(el).animationName !== 'none').length);
        expect(await moving()).toBe(0);
        expect(await page.locator('.rune__line').first().evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThan(0.01);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        expect(await moving()).toBe(1);
      });
    });
  }
}
