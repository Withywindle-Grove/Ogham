// The harness world that reaches every step of guided creation (?as=new&creation=full; row test-creation-world), and
// the harness's send and slow flags, in a real browser on a phone (375 px). Test tooling: no screen changes here.
// Purposes, in plain words:
//   1. In the new world, guided creation walks every step a setting can give, in order, and each step's heading shows:
//      Method, Scores, Kindred, Class, Patron, Adjust scores, Who they are (with the hit points row and Roll for a name
//      from the kindred's name table), First spells, Gear (with the given gear's pick sheet and the kindred's trinket
//      sheet), Languages, Weapon skills, the kindred's backgrounds, Details (with a table sheet of its own), and the
//      review.
//   2. With &send=refuse, Send to the GM on the review comes back refused while online: the "Not sent" sheet opens and
//      the foot says it couldn't send, not that the device is offline.
//   3. With &send=offline, the same send fails as a dropped connection does: the "Not sent" sheet opens and the foot
//      says the device is offline.
//   4. With &slow=1, the database's answers wait long enough that creation's loading state shows its line (the
//      review's "Opening the review…", whose loads are never kept from earlier), and the walk still reaches the review.
//   5. #1133 group c: the Not sent sheet's Try again and Save and leave, and Start over?'s Start over, draw their icons
//      left of the words (R3-9, R3-10); the steppers, the foot, the class pick's Undo toast and the Looks sheet's Take it
//      do too (R3-11, R3-50, R3-51, R3-13), pictured at 375 and 1180 (1133c-c-creation-<at>-<width>-light.png, 1133c-c-not-sent-<375|1180>-light.png).
//   6. #2741: in the name table that Who they are opens, a tap marks a row and its list stays open; one pick is enough,
//      and the foot names it alone (pictured as 1133c-c-creation-names-<width>-light.png).
// Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

/** Couldn't send / offline: the review's foot after a send that didn't go (CreationReview.tsx). */
const SEND_FAILED = "Couldn't send it to your GM. Nothing is lost.";
const SEND_OFFLINE = "You're offline. Nothing is saved until you're back: keep this screen open, then try again.";

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

/**
 * A pick on a one-of-many step moves to the next step at once, with an Undo toast (ct-1): the one thing the app
 * guarantees, so there is no Next tap and no fixed wait. `then` is the heading of the step it leads to.
 */
async function pick(page: Page, name: string, then: string | RegExp) {
  await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
  await expect(h1(page)).toHaveText(then);
}

/** Opens a sheet by its button, checks it shows under its name, and closes it. */
async function openSheet(page: Page, button: RegExp, sheet: RegExp) {
  await page.getByRole('button', { name: button }).click();
  const dialog = page.getByRole('dialog', { name: sheet });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/** From the campaign list to the review, through every step; each step's heading checked as it opens. */
async function walkToReview(page: Page, { slow = false, snap }: { slow?: boolean; snap?: (at: 'scores' | 'toast-undo' | 'who' | 'names' | 'languages' | 'looks') => Promise<void> } = {}) {
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();

  // Method: each player chooses.
  await expect(h1(page)).toHaveText('How do you want to build?');
  // Method is a pick that waits for Next; it is not one of the one-of-many steps that move on by themselves.
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await next(page);
  await expect(h1(page)).toHaveText(/^Scores/);

  // Scores: a Lore for the Reed Witch, a Wit giving one extra language.
  await expect(h1(page)).toHaveText(/^Scores/);
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await snap?.('scores');
  await next(page);

  await expect(h1(page)).toHaveText('Kindred');
  await pick(page, 'Stone kin', 'Class');
  await expect(h1(page)).toHaveText('Class');
  await pick(page, 'Reed Witch', 'Patron');
  await expect(h1(page)).toHaveText('Patron');
  await snap?.('toast-undo');
  // Patron: the pick stays on the step with an Undo toast, and Next moves on.
  await page.getByRole('checkbox', { name: 'Pick The Drowned Lamp' }).click();
  await next(page);
  await expect(h1(page)).toHaveText('Adjust scores');
  await next(page);

  // Who they are: the hit points row, and Roll for a name opening the kindred's name table.
  await expect(h1(page)).toHaveText('Who they are');
  await expect(page.getByRole('button', { name: 'Raise Hit points' })).toBeVisible();
  await snap?.('who');
  await openSheet(page, /^Roll for a name$/, /^Stone kin names$/);
  if (snap) {
    // #2741: the name table as creation draws it: a tap marks a row and its list stays open.
    await page.getByRole('button', { name: 'Roll for a name', exact: true }).click();
    const names = page.getByRole('dialog', { name: 'Stone kin names' });
    const lists = names.getByRole('group', { name: 'Parts of the name' }).getByRole('button');
    await lists.nth(1).click();
    await names.getByRole('radio').first().click();
    await expect(lists.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(names.getByRole('radio').first()).toBeChecked();
    await names.getByText(/^Picked: [^,]+\.$/).scrollIntoViewIfNeeded();
    await snap('names');
    await names.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(names).toHaveCount(0);
  }
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await page.getByRole('checkbox', { name: 'Pick Reed' }).click();
  await next(page);

  // First spells: two from the list, one rolled from the table (its row tapped), two of level 0.
  await expect(h1(page)).toHaveText('First spells');
  await page.getByRole('checkbox', { name: 'Pick Reed whisper' }).click();
  await page.getByRole('checkbox', { name: 'Pick Mire grip' }).click();
  // On its number: on a phone the middle of a short row is the ⓘ after its name (#2404).
  await page.getByRole('radio', { name: /Damp wick/ }).click({ position: { x: 20, y: 20 } });
  await page.getByRole('checkbox', { name: 'Pick Frog chorus' }).click();
  await page.getByRole('checkbox', { name: 'Pick Dry boots' }).click();
  await next(page);

  // Gear: the given gear's pick sheet and the trinket (keepsake) sheet.
  await expect(h1(page)).toHaveText('Gear');
  await openSheet(page, /^Open Odds and ends/, /^Odds and ends: pick up to 2$/);
  await openSheet(page, /^Open Trinket/, /^Trinket$/);
  await next(page);

  await expect(h1(page)).toHaveText('Languages');
  await snap?.('languages');
  await page.getByRole('checkbox', { name: 'Pick Reedspeak' }).click();
  await next(page);

  await expect(h1(page)).toHaveText('Weapon skills');
  await page.getByRole('checkbox', { name: 'Pick Eel knife' }).click();
  await next(page);

  await expect(h1(page)).toHaveText('Stone kin backgrounds');
  // A rolled book that stays on its step until Next (not one of the one-of-many steps).
  await page.getByRole('checkbox', { name: 'Pick 1–2: Causeway mason' }).click();
  await next(page);
  await expect(h1(page)).toHaveText('Details');

  // Details: one of its tables as a sheet.
  await expect(h1(page)).toHaveText('Details');
  if (snap) {
    // The Looks table's sheet, open for its picture (#1133 R3-13), then closed as openSheet closes it.
    await page.getByRole('button', { name: /^Open Looks/ }).click();
    const looks = page.getByRole('dialog', { name: /Looks/ });
    await expect(looks).toBeVisible();
    await snap('looks');
    await looks.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(looks).toHaveCount(0);
  } else await openSheet(page, /^Open Looks/, /Looks/);
  await next(page);
  // With &slow=1 the review's four loads each wait 600 ms: past 300 ms, its loading line shows first.
  if (slow) await expect(page.locator('.creation-loading__line')).toHaveText('Opening the review…');

  // The review, named after the character, with Send to the GM.
  await expect(h1(page)).toHaveText('Tam');
  await expect(page.getByRole('button', { name: 'Send to the GM' })).toBeVisible();
}

test.describe('the creation world (?creation=full) and the send and slow flags', () => {
  test.setTimeout(120_000);
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
  });

  test('guided creation reaches every step, each with its heading', async ({ page }) => {
    await page.goto('/layout.html?as=new&creation=full');
    await walkToReview(page);
  });

  // std-6, prt-6 (#2321; la-4 before): the Start over? pop-up's Keep going and Start over are equal parts of the shared
  // foot, one height and one width, in that order, on a phone and on a tablet.
  test("the Start over? pop-up's foot: equal parts, one height, one width, in order (375 px and 1180 px)", async ({ page }) => {
    await page.goto('/layout.html?as=new&creation=full');
    await walkToReview(page);
    // The walk's last Undo toast gone first, so the picture shows the pop-up alone.
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Start over' }).click();
    const sheet = page.getByRole('dialog', { name: 'Start over?' });
    await expect(sheet).toBeVisible();
    // #1133 R3-10 (Francis, 2026-12-19): Start over draws the turned-back arrow left of its word; Keep going has none.
    await expect(sheet.getByRole('button', { name: 'Start over' }).locator('svg.icon:first-child')).toHaveCount(1);
    await expect(sheet.getByRole('button', { name: 'Keep going' }).locator('svg')).toHaveCount(0);
    for (const size of [
      { name: '375', width: 375, height: 812 },
      { name: '1180', width: 1180, height: 820 },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => document.fonts.ready);
      await expect
        .poll(() =>
          sheet.locator('.dialog__actions > button').evaluateAll((bs) =>
            bs.map((b) => {
              const r = b.getBoundingClientRect();
              return [b.textContent, Math.round(r.width), Math.round(r.height)];
            }),
          ),
        )
        .toEqual([
          ['Keep going', expect.any(Number), expect.any(Number)],
          ['Start over', expect.any(Number), expect.any(Number)],
        ]);
      const boxes = await sheet.locator('.dialog__actions > button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
      expect(Math.abs(boxes[0]!.width - boxes[1]!.width), `one width (${size.name})`).toBeLessThanOrEqual(1);
      expect(Math.abs(boxes[0]!.height - boxes[1]!.height), `one height (${size.name})`).toBeLessThanOrEqual(1);
      expect(boxes[0]!.height, `56 px targets (${size.name})`).toBeGreaterThanOrEqual(56);
      expect(boxes[0]!.top, `side by side (${size.name})`).toBe(boxes[1]!.top);
      await sheet.screenshot({ path: `test-results/layout-screens/1121a-start-over-${size.name}-light.png` });
    }
  });

  for (const [flag, foot, notFoot] of [
    ['refuse', SEND_FAILED, SEND_OFFLINE],
    ['offline', SEND_OFFLINE, SEND_FAILED],
  ] as const) {
    test(`send=${flag}: the review shows its own not-sent state`, async ({ page }) => {
      await page.goto(`/layout.html?as=new&creation=full&send=${flag}`);
      await walkToReview(page);
      await page.getByRole('button', { name: 'Send to the GM' }).click();
      const sheet = page.getByRole('dialog', { name: 'Not sent' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
      // #1133 R3-9 (Francis, 2026-12-19): Try again and Save and leave each draw their icon left of the word.
      for (const name of ['Try again', 'Save and leave']) await expect(sheet.getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
      if (flag === 'refuse') {
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await page.screenshot({ path: 'test-results/layout-screens/1133c-c-not-sent-375-light.png' });
        // The same sheet on the tablet held sideways (review 5, nit 5).
        const phone = page.viewportSize()!;
        await page.setViewportSize({ width: 1180, height: 820 });
        await expect(sheet).toBeVisible();
        await page.screenshot({ path: 'test-results/layout-screens/1133c-c-not-sent-1180-light.png' });
        await page.setViewportSize(phone);
      }
      await sheet.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(sheet).toHaveCount(0);
      // Still on the review, its foot saying why.
      await expect(h1(page)).toHaveText('Tam');
      await expect(page.getByText(foot)).toBeVisible();
      await expect(page.getByText(notFoot)).toHaveCount(0);
    });
  }

  // #1133 group c (review of PR 1439, finding 1): the walk's faces that group c changed, pictured at 375 and 1180, light.
  // Scores: each score's − and + are icons (R3-51), and the foot's Back and Next draw their icons left of the words
  // (R3-11). The class pick's Undo toast: Undo draws its icon left of the word (R3-50). Who they are: the hit points
  // stepper's − and + are icons (R3-51). The Looks table's sheet: Take it draws its icon left of the word (R3-13).
  for (const width of [375, 1180] as const) {
    test(`#1133 group c: the steppers, the foot and the toast's Undo draw their icons (${width} px, light)`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 820 });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto('/layout.html?as=new&creation=full');
      const shot = (at: string) => page.screenshot({ path: `test-results/layout-screens/1133c-c-creation-${at}-${width}-light.png` });
      const iconFirst = (name: string) => expect(page.getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
      await walkToReview(page, {
        snap: async (at) => {
          if (at === 'scores') {
            for (const name of ['Lower Muscle', 'Raise Muscle']) {
              await iconFirst(name);
              await expect(page.getByRole('button', { name, exact: true })).not.toContainText(/[−+]/);
            }
            await iconFirst('Next');
            await iconFirst('Back to the step before');
          }
          if (at === 'toast-undo') await expect(page.locator('.toast').getByRole('button', { name: 'Undo' }).locator('svg.icon:first-child')).toHaveCount(1);
          if (at === 'who') for (const name of ['Lower Hit points', 'Raise Hit points']) await iconFirst(name);
          if (at === 'looks') await iconFirst('Take it');
          if (at !== 'languages') await shot(at);
        },
      });
    });
  }

  // #2594: with a class that cannot read (&cannotRead=1), the Languages step's literacy line names the class, not the
  // score; on the review, the Literacy figure's pop-up says the same. Pictured at 375 and 1180, light and dark.
  for (const width of [375, 1180] as const)
    for (const scheme of ['light', 'dark'] as const)
      test(`#2594: a class that cannot read is named as the reason in creation (${width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 375 ? 812 : 820 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/layout.html?as=new&creation=full&cannotRead=1');
        const shot = (at: string) => `test-results/layout-screens/class-facts-creation-${at}-${width === 375 ? 'phone' : 'tablet'}-${scheme}.png`;
        await walkToReview(page, {
          snap: async (at) => {
            if (at !== 'languages') return;
            const line = page.locator('.derived-line');
            await expect(line).toHaveText('Literacy: Cannot read, from Reed Witch (Derived values)');
            await line.scrollIntoViewIfNeeded();
            expect(await layoutProblems(page)).toEqual([]);
            await page.screenshot({ path: shot('languages') });
          },
        });
        await page.getByRole('region', { name: 'Derived values' }).locator('summary').click();
        await page.getByRole('region', { name: 'Derived values' }).getByRole('button', { name: /Literacy/ }).click({ timeout: 5_000 });
        const pop = page.getByRole('dialog', { name: 'Literacy' });
        await expect(pop.getByText('Cannot read: Reed Witch’s own at level 1.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await pop.screenshot({ path: shot('literacy') });
      });

  // #1133 R3-11 on a phone (review 14 of PR 1439, the driver's ruling): a step opened from the review says where its
  // Back goes (P22). At 820 and 1180 the Back reads "Back to review". Under 700 px, in a foot with Decide later, its
  // arrow shows alone (even "Review" overflowed the 343 px foot by 20 px), its name stays "Back to review", and "From
  // the review" stands where the step counter would be. Pictured at 375 and 1180, light: the step's top
  // (1133c-c-creation-from-review-top-<width>) and its foot (1133c-c-creation-from-review-<width>).
  for (const width of [375, 820, 1180] as const) {
    test(`#1133 group c: a step opened from the review says where its Back goes (${width} px, light)`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 820 });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto('/layout.html?as=new&creation=full');
      await walkToReview(page);
      await page.getByRole('button', { name: 'Change Gear' }).click();
      await expect(h1(page)).toHaveText('Gear');
      // A change on the step: the foot's Back comes back beside the forward button (while nothing changed, the forward
      // button alone reads "Back to review", 22-G4).
      await page.getByRole('button', { name: 'Raise Starting coin' }).click();
      const foot = page.locator('.creation-step__foot');
      await expect(foot.getByRole('button', { name: /^Decide later/ })).toBeVisible();
      const back = foot.locator('.creation-step__foot-back');
      await expect(back).toHaveAccessibleName('Back to review');
      await expect(back.locator('svg.icon:first-child')).toHaveCount(1);
      // The Back shows its whole words at every width (#2492); "From the review" at the top too.
      await expect(back).toHaveText('Back to review', { useInnerText: true });
      const fromReview = page.getByText('From the review', { exact: true });
      await expect(fromReview).toBeVisible();
      // The step's top, "From the review" where the step counter would be.
      await page.evaluate(() => window.scrollTo(0, 0));
      if (width !== 820) await page.screenshot({ path: `test-results/layout-screens/1133c-c-creation-from-review-top-${width}-light.png` });
      // Decide later, Back and the forward button on one line through their middles; on a phone and an upright tablet the
      // last two, in equal halves under the first, as "Back to review" is long (#2492).
      const oneLine = width === 1180;
      const boxes = await foot.locator(oneLine ? '.creation-step__later, .creation-step__actions > button' : '.creation-step__actions > button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { middle: (r.top + r.bottom) / 2, top: r.top, width: r.width }; }));
      expect(boxes.length).toBe(oneLine ? 3 : 2);
      const middles = boxes.map((b) => b.middle);
      expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(2);
      if (!oneLine) {
        expect(boxes[0]!.width + boxes[1]!.width + 8, 'the pair fills its row').toBeCloseTo((await foot.boundingBox())!.width, 0);
        expect(Math.abs(boxes[0]!.width - boxes[1]!.width), 'in halves').toBeLessThan(1);
        const later = (await foot.locator('.creation-step__later').boundingBox())!;
        const [first] = await foot.locator('.creation-step__actions > button').all();
        expect((await first!.boundingBox())!.y - (later.y + later.height), 'the row under Decide later').toBeGreaterThanOrEqual(7.5);
      }
      await foot.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1133c-c-creation-from-review-${width}-light.png` });
    });
  }

  test('slow=1: creation shows its loading line', async ({ page }) => {
    test.setTimeout(50_000); // about twice its measured run (23.5 s)
    await page.goto('/layout.html?as=new&creation=full&slow=1');
    await walkToReview(page, { slow: true });
  });
});
