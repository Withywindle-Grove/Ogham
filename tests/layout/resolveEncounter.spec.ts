// Resolve encounter (scene-build SB7, "Resolve"; #1679; page 97, 97-G20 and 97-G21, approved 2026-12-21), in a real
// browser on the layout page's invented harbour. Its XP tab takes the place of the Foes' XP pop-up (LU13; page 86,
// 86-A1 to A4), whose rules it keeps (lu-34 to lu-36). What it checks, in plain words:
//   1. XP (97-G20): the two tabs of one width; the foes' table with the stepper at the count met, Additional XP under
//      them; the pack's words in italic, their page behind ⓘ; Skip and the accent Add 70 XP.
//   2. Add closes the encounter, and its toast says what it added, with Undo.
//   3. Messy data (86-A4): a dice count with its quiet line, 999 of a 45-letter foe, a seven-digit sum and a foe with no
//      XP fit, with nothing cut off.
//   4. Treasure (97-G21): what is left, each with Give, a long name wrapping; Skip and the accent Send to party stash.
//      The pop-up keeps its width as the tabs change.
//   5. The pop-up that says why a count can't go below 0 opens over Resolve in its own form (CLAUDE.md, a pop-up opened
//      from inside a sheet).
//   6. Everywhere: nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at
//      1180 × 820, the PC (1440) and 375, light and dark.
//   7. A magic item's sheet over Resolve has its rows with an eye each, 44 px, in the book's face (97-G31, #2090).
//   8. Each − + pill of the XP rows stands whole, at 0, at 999 and beside a seven-digit sum, also with Larger text
//      (#2477): on a phone the name stands over the pill and its XP; wider, the three keep one line.
// It saves pictures in test-results/layout-screens for sitting C to set beside page 97's frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The harbour after a run, with Resolve encounter open. */
async function openResolve(page: Page, query: string) {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&encounter=after&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.encounter-stage__panel').getByRole('button', { name: 'Resolve encounter' }).click();
  const pop = page.getByRole('dialog', { name: 'Resolve encounter' });
  await expect(pop.getByRole('table', { name: 'XP' })).toBeVisible();
  return pop;
}

// Purpose 8, between the sizes (#2477): the smallest phone, and a narrow Split View on a tablet (under 700 px the pop-up
// is no wider than 440 px): every pill whole there too, under its name, beside a seven-digit sum and with Larger text.
for (const width of [320, 600, 690]) {
  for (const text of ['normal', 'larger'] as const) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`every pill of the XP rows stands whole in a ${width} px window (${text} text, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 820 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.addInitScript((chosen) => localStorage.setItem('grimoire.textSize', chosen), text);
        const pop = await openResolve(page, 'foesXp=messy');
        await expect(pop.locator('.stepper')).toHaveCount(3);
        const [name, pill] = [await box(pop.getByText('Bog lurker', { exact: true })), await box(pop.locator('.stepper').first())];
        expect(pill.y, 'the pill under the name').toBeGreaterThanOrEqual(name.y + name.height);
        await page.screenshot({ path: `test-results/layout-screens/2477-resolve-xp-pills-${text}-${width}-${scheme}.png` });
        expect(await pop.locator('.book-table__box').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        const problems = await layoutProblems(page);
        // At 320 px with Larger text the Scene page behind is 3 px too wide, under the 375 px the app is held to.
        expect(width === 320 && text === 'larger' ? problems.filter((p) => !p.startsWith('scrolls sideways')) : problems).toEqual([]);
      });
    }
  }
}

for (const size of SIZES) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Resolve encounter (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => `test-results/layout-screens/${name}-${size.width}-${scheme}.png`;

      /** The foot's two buttons: 56 px, one width, 8 px apart, in one row, or a `list` where their words don't fit (#2321). */
      const footStands = async (left: Locator, right: Locator, list = false) => {
        const [a, b] = [await box(left), await box(right)];
        for (const at of [a, b]) expect(at.height).toBeGreaterThanOrEqual(55.5);
        expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
        if (list) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height + 7.5);
        else expect(b.x).toBeGreaterThanOrEqual(a.x + a.width + 7.5);
      };

      // Purpose 1 (97-G20; lu-34).
      test('the XP tab: the foes met, Additional XP, Skip and Add', async ({ page }) => {
        const pop = await openResolve(page, 'foesXp=1');
        const tabs = pop.getByRole('group', { name: 'What to settle' }).getByRole('button');
        await expect(tabs).toHaveText(['XP', 'Treasure']);
        await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
        const [xp, treasure] = [await box(tabs.first()), await box(tabs.last())];
        expect(Math.abs(xp.width - treasure.width)).toBeLessThanOrEqual(1.5);
        expect(Math.abs(xp.y - treasure.y)).toBeLessThanOrEqual(1);
        expect(xp.y - (await box(pop)).y, 'room over the tabs').toBeGreaterThanOrEqual(11);
        // No drawn title says again what was tapped (#1745): the tabs share their row with the ✕.
        await expect(pop.getByRole('heading', { name: 'Resolve encounter' })).toHaveCount(0);
        const close = await box(pop.getByRole('button', { name: 'Close' }));
        expect(Math.abs(close.y + close.height / 2 - (xp.y + xp.height / 2))).toBeLessThanOrEqual(8);
        expect(close.x).toBeGreaterThanOrEqual(treasure.x + treasure.width + 7.5);
        // The head, the foe and Additional XP.
        await expect(pop.getByRole('table', { name: 'XP' }).getByRole('row')).toHaveCount(3);
        await expect(pop.getByRole('textbox', { name: 'Defeated Bog lurker' })).toHaveValue('2');
        await expect(pop.getByRole('textbox', { name: 'Additional XP' })).toHaveValue('0');
        await expect(pop.getByText('35 each')).toBeVisible();
        await expect(pop.locator('.foes-xp__rule')).toHaveCSS('font-style', 'italic');
        await expect(pop.getByRole('button', { name: /p\. 31/ })).toBeVisible();
        const add = pop.getByRole('button', { name: 'Add 70 XP' });
        await expect(add).toHaveClass(/button-primary/);
        await expect(page.locator('.dialog .button-primary')).toHaveCount(1);
        await footStands(pop.getByRole('button', { name: 'Skip' }), add);
        await page.screenshot({ path: shot('97-G20-resolve-xp') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (86-A3; lu-35): with no treasure the XP alone ends the encounter.
      test('Add ends the encounter with its toast', async ({ page }) => {
        const pop = await openResolve(page, 'foesXp=1');
        await pop.getByRole('button', { name: 'Add 70 XP' }).click();
        const toast = page.locator('.toast').filter({ hasText: 'Added 70 XP to party XP.' });
        await expect(toast).toBeVisible();
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(page.locator('.encounter-panel')).toHaveCount(0);
        await page.screenshot({ path: shot('97-resolve-added-toast') });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (86-A4; lu-36).
      test('the XP tab with messy data', async ({ page }) => {
        const pop = await openResolve(page, 'foesXp=messy');
        await expect(pop.getByText('Average of 1d4. Set it to how many.')).toBeVisible();
        await expect(pop.getByText('Bartholomew Reedwater-Finch of the Lower Fens')).toBeVisible();
        await expect(pop.getByText('1,248,750')).toBeVisible();
        await expect(pop.getByText('No XP in the pack', { exact: true })).toBeVisible();
        await expect(pop.getByRole('button', { name: 'Add 1,248,820 XP' })).toBeVisible();
        // Nothing cut off: the table's own box never scrolls sideways, even at 375 px.
        await page.screenshot({ path: shot('97-resolve-xp-messy') });
        expect(await pop.locator('.book-table__box').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 8 (#2477): on a phone each pill is whole, the foe's name over it and the XP beside it at the right edge; on
      // a tablet and the PC the name, the pill and the XP keep one line. The table still reads Foe, Defeated, XP.
      for (const text of ['normal', 'larger'] as const) {
        test(`every pill of the XP rows stands whole, with 0, 999 and a large sum (${text} text)`, async ({ page }) => {
          await page.addInitScript((chosen) => localStorage.setItem('grimoire.textSize', chosen), text);
          const pop = await openResolve(page, 'foesXp=messy');
          const table = pop.getByRole('table', { name: 'XP' });
          await expect(table.locator('[role=columnheader]')).toHaveText(['Foe', /^Defeated/, 'XP']); // The ⓘ stands after the word (#2456).
          await expect(table.locator('[role=row]')).toHaveCount(5);
          await pop.getByRole('textbox', { name: 'Defeated Bog lurker' }).fill('0');
          await pop.getByRole('textbox', { name: 'Additional XP' }).fill('999');
          await expect(pop.getByRole('button', { name: 'Add 1,249,749 XP' })).toBeVisible();
          const right = (await box(table)).x + (await box(table)).width;
          for (const foe of ['Bog lurker', 'Bartholomew Reedwater-Finch of the Lower Fens', 'Additional XP']) {
            const row = table.getByRole('row').filter({ hasText: foe });
            const [name, xp] = [await box(row.locator('.resolve__name')), await box(row.locator('strong'))];
            const [minus, plus] = [await box(row.getByRole('button', { name: /^Lower/ })), await box(row.getByRole('button', { name: /^Raise/ }))];
            for (const end of [minus, plus]) expect(Math.min(end.width, end.height), `${foe}: a full tap`).toBeGreaterThanOrEqual(47.5);
            expect(xp.x, `${foe}: the XP after the pill`).toBeGreaterThanOrEqual(plus.x + plus.width + 7.5);
            expect(Math.abs(xp.y + xp.height / 2 - (plus.y + plus.height / 2)), `${foe}: the XP level with the pill`).toBeLessThanOrEqual(phone ? 2 : 24);
            if (phone) {
              expect(minus.y, `${foe}: the pill under the name`).toBeGreaterThanOrEqual(name.y + name.height);
              expect(Math.abs(xp.x + xp.width - (right - 8)), `${foe}: the XP at the right edge`).toBeLessThanOrEqual(1.5);
            } else expect(minus.x, `${foe}: the pill beside the name`).toBeGreaterThanOrEqual(name.x + name.width);
          }
          // One width for the three, so each + stands under the last one ("Defeated" is over their middle).
          if (phone && text === 'normal') {
            const pills = await Promise.all((await allOf(table.locator('.stepper'), { atLeast: 3 })).map(box));
            for (const pill of pills) expect(Math.abs(pill.width - pills[0]!.width)).toBeLessThanOrEqual(1);
          }
          // A foe with no XP has no pill: its 0 stands beside its name.
          const none = table.getByRole('row').filter({ hasText: 'Mother Sedge' });
          const [sedge, zero] = [await box(none.getByRole('cell').first()), await box(none.locator('strong'))];
          expect(zero.y).toBeGreaterThanOrEqual(sedge.y);
          expect(zero.y + zero.height).toBeLessThanOrEqual(sedge.y + sedge.height + 1);
          await page.screenshot({ path: shot(`2477-resolve-xp-pills-${text}`) });
          expect(await pop.locator('.book-table__box').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose 4 (97-G21).
      test('the Treasure tab: what is left, Skip and Send to party stash', async ({ page }) => {
        const pop = await openResolve(page, 'give=1');
        const wide = (await box(pop)).width;
        await pop.getByRole('button', { name: 'Treasure', exact: true }).click();
        const rows = pop.getByRole('list', { name: 'Treasure' }).getByRole('listitem');
        await expect(rows).toHaveCount(4);
        expect(Math.abs((await box(pop)).width - wide), 'the pop-up keeps its width').toBeLessThanOrEqual(1);
        const send = pop.getByRole('button', { name: 'Send to party stash' });
        await expect(send).toHaveClass(/button-primary/);
        await footStands(pop.getByRole('button', { name: 'Skip' }), send, phone);
        await page.screenshot({ path: shot('97-G21-resolve-treasure') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 7 (97-G31; #2090): the comb's sheet over Resolve has its rows, each with its eye, and one shown stays shown;
      // both are in the book's face.
      test('a magic item’s sheet over Resolve has its rows and eyes', async ({ page }) => {
        const pop = await openResolve(page, 'give=1');
        await pop.getByRole('button', { name: 'Treasure', exact: true }).click();
        await pop.getByRole('button', { name: /^(?!Give).*Shell comb/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Comb of the Slack Water' });
        await expect(sheet.locator('.magic-rows__row')).toHaveCount(2);
        await expect(sheet.locator('.magic-rows__row p').first(), 'the book’s face, as the frame').toHaveCSS('font-family', /^"?Bitter/);
        await expect(pop.getByRole('button', { name: 'Treasure', exact: true }), 'and Resolve’s').toHaveCSS('font-family', /^"?Bitter/);
        const name = sheet.getByRole('switch', { name: 'Show players: Name' });
        await expect(name).toHaveAttribute('aria-checked', 'false');
        await expect(sheet.locator('.spark')).toHaveCount(0);
        await name.click();
        await expect(name).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.locator('.spark')).toHaveCount(1);
        for (const eye of await allOf(sheet.getByRole('switch'), { atLeast: 2 })) {
          const at = await box(eye);
          expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(44);
        }
        await page.screenshot({ path: shot('97-G31-encounter-magic') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 5: the "why" pop-up is a card of its own, whole on the screen, over Resolve.
      test('a count can’t go below 0, and a pop-up over Resolve says why', async ({ page }) => {
        const pop = await openResolve(page, 'foesXp=1');
        await pop.getByRole('button', { name: 'Lower Additional XP' }).click();
        const why = page.getByRole('dialog', { name: 'Additional XP' });
        await expect(why.getByText('Additional XP can’t go below 0.')).toBeVisible();
        const at = await box(why);
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.x + at.width).toBeLessThanOrEqual(size.width);
        // Centred, in a pop-up's own form: a sheet would stand on the bottom edge.
        expect(Math.abs(at.x + at.width / 2 - size.width / 2)).toBeLessThanOrEqual(2);
        expect(at.y + at.height).toBeLessThan(size.height - 8);
        await page.screenshot({ path: shot('97-resolve-why') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
