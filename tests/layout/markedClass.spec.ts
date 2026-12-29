// A class the pack marks for certain creation methods only (FX7; fxb-1 to fxb-5; spec creation-entry-format, CEF5,
// #708: the fixes retro's item 4), in a real browser on the layout page's full creation world with `&marked=1`: the
// Marsh Chaplain is marked `creationMethodsOnly` and lists only "Kindred, then calling", and the scene offers a third
// method, "Point buy", which leaves it out. What it checks, in plain words, at 1180 × 820 and 375 × 812, light and dark:
//   * under Point buy, the Marsh Chaplain is not on the Class step at all: not among the open rows, and not in the fold
//     of classes needing the GM's approval, opened;
//   * with the Marsh Chaplain picked under Kindred, then calling, picking Point buy clears the class with FX7's toast,
//     "Marsh Chaplain isn't offered with Point buy. Your class was cleared.", and Undo: the words fit inside the toast,
//     Undo is a 44 px tap inside the toast and the screen, 8 px clear of the words, and Undo puts back both the method
//     and the class (FX7 a);
//   * every row tapped is 44 px with 8 px between; nothing scrolls sideways; axe finds no serious problem.
// Without the switch the harness pack and the shared creation fixture are unchanged, so no other check or picture moves.
// It saves pictures in test-results/layout-screens for sitting C; not compared pixel by pixel.
// Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const METHOD_TITLE = 'How do you want to build?';
const CLEARED = "Marsh Chaplain isn't offered with Point buy. Your class was cleared.";

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/marked-class-${name}.png`, fullPage: true });

/** From the campaign list to guided creation's Method step, in the marked scene. */
async function openMethod(page: Page) {
  await page.goto('/layout.html?as=new&creation=full&marked=1');
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await expect(h1(page)).toHaveText(METHOD_TITLE);
}

/** Picks a method on the Method step and goes on through Scores and Kindred (Stone kin) to the Class step. */
async function toClass(page: Page, method: string) {
  await page.getByRole('checkbox', { name: `Pick ${method}` }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1(page)).toHaveText(/^Scores/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1(page)).toHaveText('Kindred');
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1(page)).toHaveText('Class');
}

/** The gap between each row and the next one: beside it where the two share a line (a tablet's two columns, #2396), else under it. */
async function gapsBetween(rows: Locator): Promise<number[]> {
  const boxes = await rows.evaluateAll((all) => all.map((r) => r.getBoundingClientRect()).filter((b) => b.height > 0).map((b) => ({ top: b.top, bottom: b.bottom, left: b.left, right: b.right })));
  return boxes.slice(1).map((b, i) => Math.max(b.top - boxes[i]!.bottom, b.left - boxes[i]!.right));
}

/** Every visible row is a 44 px tap with at least 8 px to the next. */
async function rowsAreTaps(rows: Locator) {
  for (const height of await rows.evaluateAll((all) => all.map((r) => r.getBoundingClientRect().height).filter((h) => h > 0))) expect(height).toBeGreaterThanOrEqual(44);
  for (const gap of await gapsBetween(rows)) expect(gap).toBeGreaterThanOrEqual(8 - 0.5);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a class marked for some methods only (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (FX7, fxb-1 to fxb-3): under a method that leaves the marked class out, it is not offered at all: not
      // among the Class step's open rows, nor in its fold of classes needing the GM's approval.
      test('under Point buy the Marsh Chaplain is absent from the Class step and its fold', async ({ page }) => {
        await openMethod(page);
        await rowsAreTaps(page.getByRole('group', { name: 'Methods' }).getByRole('checkbox'));
        await toClass(page, 'Point buy');
        await expect(page.getByText('Marsh Chaplain')).toHaveCount(0);
        // The fold holds the classes Point buy leaves out without a mark (they need the GM's approval); opened, it
        // still has no Marsh Chaplain.
        const fold = page.locator('details.creation-fold');
        await expect(fold).toHaveCount(1);
        await fold.locator('summary').click();
        await expect(fold).toHaveAttribute('open', '');
        await expect(fold.getByRole('checkbox', { name: 'Pick Lantern Warden' })).toBeVisible();
        await expect(page.getByText('Marsh Chaplain')).toHaveCount(0);
        await rowsAreTaps(page.locator('main').getByRole('checkbox'));
        await shot(page, `class-step-${size.width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (FX7 a): picking a method that hides the class already chosen clears it with a toast whose words fit
      // and whose Undo is a reachable 44 px tap; Undo puts the method and the class back.
      test('Point buy over a picked Marsh Chaplain: the clear toast, and Undo puts both back', async ({ page }) => {
        await openMethod(page);
        await toClass(page, 'Kindred, then calling');
        await page.getByRole('checkbox', { name: 'Pick Marsh Chaplain' }).click();
        await expect(h1(page)).not.toHaveText('Class');
        // Back to the Method step, through the steps between.
        for (let n = 0; n < 6 && (await h1(page).textContent()) !== METHOD_TITLE; n++) {
          const was = await h1(page).textContent();
          await page.getByRole('button', { name: 'Back', exact: true }).click();
          await expect(h1(page)).not.toHaveText(was ?? '');
        }
        await expect(h1(page)).toHaveText(METHOD_TITLE);

        await page.getByRole('checkbox', { name: 'Pick Point buy' }).click();
        const toast = page.locator('.toast').filter({ hasText: CLEARED });
        await expect(toast).toBeVisible();
        await expect(toast.locator('.toast__text')).toHaveText(CLEARED);
        const undo = toast.getByRole('button', { name: 'Undo' });
        const m = await toast.evaluate((el) => {
          const box = (e: Element) => e.getBoundingClientRect();
          const text = el.querySelector('.toast__text')!;
          const button = [...el.querySelectorAll('button')].find((b) => (b.textContent ?? b.getAttribute('aria-label') ?? '').includes('Undo'))!;
          const [t, w, u] = [box(el), box(text), box(button)];
          return {
            screen: { width: window.innerWidth, height: window.innerHeight },
            toast: { left: t.left, right: t.right, top: t.top, bottom: t.bottom },
            text: { left: w.left, right: w.right, top: w.top, bottom: w.bottom, cut: text.scrollWidth > text.clientWidth + 1 },
            undo: { left: u.left, right: u.right, top: u.top, bottom: u.bottom, width: u.width, height: u.height },
          };
        });
        // The words fit: inside the toast, not cut.
        expect(m.text.cut).toBe(false);
        expect(m.text.left).toBeGreaterThanOrEqual(m.toast.left);
        expect(m.text.right).toBeLessThanOrEqual(m.toast.right);
        // Undo: a 44 px tap, inside the toast and inside the screen, 8 px clear of the words.
        expect(m.undo.height).toBeGreaterThanOrEqual(44);
        expect(m.undo.width).toBeGreaterThanOrEqual(44);
        expect(m.undo.left).toBeGreaterThanOrEqual(m.toast.left);
        expect(m.undo.right).toBeLessThanOrEqual(m.toast.right);
        expect(m.undo.top).toBeGreaterThanOrEqual(m.toast.top);
        expect(m.undo.bottom).toBeLessThanOrEqual(m.toast.bottom);
        expect(m.undo.left).toBeGreaterThanOrEqual(0);
        expect(m.undo.right).toBeLessThanOrEqual(m.screen.width);
        expect(m.undo.top).toBeGreaterThanOrEqual(0);
        expect(m.undo.bottom).toBeLessThanOrEqual(m.screen.height);
        const apart = m.undo.top >= m.text.bottom ? m.undo.top - m.text.bottom : m.undo.left - m.text.right;
        expect(apart).toBeGreaterThanOrEqual(8 - 0.5);
        await shot(page, `toast-${size.width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        // Undo puts back the method and the class, on the Method step.
        await undo.click();
        await expect(h1(page)).toHaveText(METHOD_TITLE);
        await expect(page.getByRole('checkbox', { name: 'Pick Kindred, then calling' })).toBeChecked();
        await expect(page.getByRole('checkbox', { name: 'Pick Point buy' })).not.toBeChecked();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(h1(page)).toHaveText(/^Scores/);
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(h1(page)).toHaveText('Kindred');
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(h1(page)).toHaveText('Class');
        await expect(page.getByRole('checkbox', { name: 'Pick Marsh Chaplain' })).toBeChecked();
      });
    });
  }
}
