// What waits for the GM, now that "Waiting for you" has left the place page (notices-for-the-gm, #1334; 92-1, 92-3b;
// in place of S8a's panel, page 16, T2, T6b and T8b), in a real browser on the layout page's invented harbour
// (`?placePage=spot&session=running`, with `&waiting=2|4|6` encounters waiting, the second with a long name). What it
// checks, in plain words:
//   * no "Waiting for you" on the place page, at any width, whatever waits;
//   * four and six waiting: the "!" names them all ("Urgent, 4 waiting"), and its pop-up holds each encounter whole,
//     one under another, its head counting them; nothing in it is the accent, and Move on is the page's one accent;
//   * the encounter's one card in the pop-up (sf-4; page 44, EN1 B, EN4 C): its answers on one row, each at least 88 px
//     wide (a card too narrow for that stands them one under another); "Change" opens the table's pop-up, centred, with
//     the picked row ticked and no accent in it; the band's Encounter check waits in Notices, its Hit there;
//   * the eye beside "An encounter" opens "Reveal to players", its "Show players" the accent; after it the eye stands
//     open and the answers keep their places;
//   * nothing waiting: no panel, the "!" quiet, Move on the accent;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark, at 375, 680,
//     834 and 1024 px. The doors stand on the Menu bar from 600 px: the phone's come with #1336, so on a phone only the
//     place page itself is checked.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, waiting: 0 | 2 | 4 | 6) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${waiting ? `&waiting=${waiting}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

const panel = (page: Page) => page.getByRole('region', { name: 'Waiting for you' });
const moveOn = (page: Page) => page.locator('.place-page__move');

/** Opens the "!" (named by its count) and gives its pop-up. */
async function openUrgent(page: Page, count: number) {
  await page.getByRole('button', { name: `Urgent, ${count} waiting` }).click();
  const pop = page.getByRole('dialog', { name: 'Urgent' });
  await expect(pop).toBeVisible();
  return pop;
}

/**
 * A full-page picture with the page's sticky top row at the top, where it is: a full-page capture otherwise draws it
 * part-way down, across the band (a capture artifact, the lead, 2026-11-15). Unstuck for the shot only.
 */
async function shoot(page: Page, name: string) {
  const unstick = await page.addStyleTag({ content: '.top-row { position: static !important; }' });
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  await unstick.evaluate((el) => (el as HTMLElement).remove());
}
/** The visible accent buttons on the page (one accent a screen), less the encounter tiles' cards' own (F-059's tiers). */
const accents = (page: Page) => page.locator('.button-primary:visible:not(.encounter-tile .button-primary)');

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'two columns from', width: 680, height: 1000 },
  { name: 'upright iPad', width: 834, height: 1194 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  const doors = size.width >= 600;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`What waits for the GM (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (#1334; 92-1; F-059, 92-12): with four waiting the place page draws no "Waiting for you" but four
      // encounter tiles, and Move on is its one accent outside the cards' own tiers; the "!" reads "Urgent, 4 waiting"
      // and its pop-up holds the four encounters whole (the tiles empty meanwhile), "4 waiting" in its head, each card's
      // Done its own accent.
      test('four waiting', async ({ page }) => {
        await openScene(page, 4);
        await expect(panel(page)).toHaveCount(0);
        await expect(page.locator('.encounter-tile')).toHaveCount(4);
        await expect(moveOn(page)).toHaveClass(/button-primary/);
        await expect(accents(page)).toHaveCount(1);
        await shoot(page, `waiting-four-page-${size.width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        if (!doors) return;
        const pop = await openUrgent(page, 4);
        await expect(pop.locator('.waiting-pop__item')).toHaveCount(4);
        await expect(pop.getByRole('region', { name: /^Encounter waiting, / })).toHaveCount(4);
        await expect(pop.locator('.waiting-pop__count')).toHaveText('4 waiting');
        await expect(pop.locator('.button-primary:not(.waiting-encounter__done)')).toHaveCount(0);
        await expect(page.locator('.encounter-tile')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/waiting-four-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (#1334; in place of T6b's "N more"): six waiting are all in the pop-up, one under another, the last
      // reached by scrolling it; the "!" names six.
      test('six waiting', async ({ page }) => {
        await openScene(page, 6);
        await expect(panel(page)).toHaveCount(0);
        if (!doors) return;
        const pop = await openUrgent(page, 6);
        const items = pop.locator('.waiting-pop__item');
        await expect(items).toHaveCount(6);
        await items.last().scrollIntoViewIfNeeded();
        await expect(items.last()).toBeInViewport();
        await page.screenshot({ path: `test-results/layout-screens/waiting-six-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (S8b; sf-4, EN1 B and EN4 C; #1334): a mix of kinds: the band's Encounter check waits in Notices with
      // its Hit, not on the page; an encounter in the "!" is whole, as its one card ("An encounter" with its eye, the
      // picked line with Change, then Done alone (no Message, es-2; no Reveal button, F-059), at least 88 px wide, the
      // card's accent with no run to start; no Start). Change opens the table's pop-up, centred, with the row ticked and
      // no accent of its own.
      test('a mix of kinds (T2)', async ({ page }) => {
        await openScene(page, 2);
        await page.getByRole('group', { name: 'Quick actions' }).getByRole('button', { name: 'Encounter check' }).click();
        await expect(panel(page)).toHaveCount(0);
        await expect(page.locator('.place-page section[aria-label="Due"]')).toHaveCount(0);
        if (!doors) return;
        await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
        const notices = page.getByRole('dialog', { name: 'Notices' });
        await expect(notices.getByRole('button', { name: /^Hit, Encounter check, now/ })).toBeVisible();
        await notices.getByRole('button', { name: /^Close/ }).click();
        const pop = await openUrgent(page, 2);
        const open = pop.getByRole('region', { name: /^Encounter waiting, / }).first();
        await expect(open.getByRole('heading', { name: 'An encounter' })).toBeVisible();
        await expect(open.getByRole('button', { name: 'Done' })).toHaveClass(/button-primary/);
        await expect(open.getByRole('switch', { name: 'An encounter shown to the players' })).toBeVisible();
        await expect(open.getByRole('button', { name: 'Start' })).toHaveCount(0);
        await expect(open.getByRole('button', { name: 'View' })).toHaveCount(0);
        // Done alone (no run to start), at least the stacked button's 88 px.
        const answers = await open.locator('.waiting-encounter__answers > button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), width: r.width })));
        const cardWidth = (await open.boundingBox())!.width;
        expect(answers.length).toBe(1);
        for (const a of answers) expect(a.width).toBeGreaterThanOrEqual(88);
        if (cardWidth >= 280) expect(answers.map((a) => a.top)).toEqual(Array(answers.length).fill(answers[0]!.top));
        else for (const a of answers) expect(Math.abs(a.width - cardWidth)).toBeLessThanOrEqual(1);
        await open.screenshot({ path: `test-results/layout-screens/waiting-encounter-card-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await open.getByRole('button', { name: /^Change/ }).click();
        const table = page.getByRole('dialog', { name: 'On the water' });
        await expect(table).toBeVisible();
        await expect(table.getByRole('radio', { name: /Bog lurkers/ })).toHaveAttribute('aria-checked', 'true');
        await expect(table.locator('.button-primary')).toHaveCount(0);
        await expect.poll(() => table.boundingBox().then((b) => Math.abs(b!.x + b!.width / 2 - size.width / 2))).toBeLessThanOrEqual(2);
        if (scheme === 'light') await page.screenshot({ path: `test-results/layout-screens/waiting-change-${size.width}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (sf-4; page 44, EN6 A, F; EN1 C; F-059): in the "!", the eye beside "An encounter" opens "Reveal to
      // players", centred, its "Show players" the pop-up's accent; after "Show players" the eye stands open, the answers
      // keep their places (each still at least 88 px) and the line quoting the words fits the card.
      test('reveal to players, then the eye open', async ({ page }) => {
        test.skip(!doors, 'the phone\'s "!" comes with #1336');
        await openScene(page, 2);
        const open = (await openUrgent(page, 2)).getByRole('region', { name: /^Encounter waiting, / }).first();
        const places = () => open.locator('.waiting-encounter__answers > button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: Math.round(r.left), width: Math.round(r.width) })));
        const before = await places();
        const eye = open.getByRole('switch', { name: 'An encounter shown to the players' });
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await eye.click();
        const pop = page.getByRole('dialog', { name: 'An encounter: Reveal to players' });
        await expect(pop).toBeVisible();
        await expect(pop.getByRole('button', { name: 'Show players' })).toHaveClass(/button-primary/);
        await expect.poll(() => pop.boundingBox().then((b) => Math.abs(b!.x + b!.width / 2 - size.width / 2))).toBeLessThanOrEqual(2);
        if (scheme === 'light') await page.screenshot({ path: `test-results/layout-screens/sf4-reveal-popup-${size.width}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await pop.getByRole('button', { name: 'Show players' }).click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(open.locator('.waiting-encounter__shown')).toContainText('Players see:');
        // The buttons may move down the card (the line stands over them), never across, and keep their widths.
        expect(await places()).toEqual(before);
        for (const b of before) expect(b.width).toBeGreaterThanOrEqual(88);
        await open.screenshot({ path: `test-results/layout-screens/sf4-revealed-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (#1334; page 11, 4b): nothing waiting: no panel at any width, the "!" quiet, Move on the accent.
      test('nothing waits', async ({ page }) => {
        await openScene(page, 0);
        await expect(panel(page)).toHaveCount(0);
        await expect(moveOn(page)).toHaveClass(/button-primary/);
        if (doors) await expect(page.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeVisible();
        await shoot(page, `waiting-none-${size.width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (the approval's fix 5, 2026-11-18; #1334): at a place that holds spots, nothing waiting, the right
      // column has no "Waiting for you"; Locations stands there.
      test('nothing waits, at a place with spots', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spots&session=running&daylight=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByRole('region', { name: 'Locations' })).toBeVisible();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        // The approval's fix 1 (the fixture) and ⚑ 1 ruled ("yes, b", 2026-11-18): in a dungeon the sun's line is gone,
        // and the Light fact (the party's lit torch) is the only light fact.
        await expect(page.locator('.scene-band__light')).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Scene facts' })).not.toContainText('No light');
        await expect(panel(page)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
