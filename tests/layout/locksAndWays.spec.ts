// Locks and ways that open on the GM's Move on (EB8, ticket #805; page 69 of december, frames 69-10, 69-11 C, D and F,
// 69-12 B and F, 69-15 A and B, approved 2026-12-07), in a real browser on the layout page (`?moveOn=locks`, `locked`,
// `locked-none`, `locked-messy`; src/gallery/MoveOnLockSpecimens.tsx). What it checks, in plain words:
//   1. 69-11 D, 69-12 B and F, 69-15 B: a locked way's row says "Locked: the strongroom door." after the lock mark; a way
//      not open says "Not open: …" (or "Not open.") and offers Open the way in place of its ways, a 44 px target 8 px
//      from the next; on a phone it takes the line under the name, as the ways do; long words wrap inside the row.
//   2. 69-10, 69-11 C, 69-15 A: the step's block says "Locked: the strongroom door" after the lock mark, then the key
//      in bold and who carries it (or "No one in the party carries it."), then the note; Yes and No, 44 px, 8 px apart,
//      neither the accent; centred on a tablet, a sheet from the foot on a phone.
//   3. 69-11 F: a lock that names no key, a long name and 999 turns: the heading wraps inside the pop-up.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};
/** The pop-up at rest: a sheet slides up on a phone, measured once it has stopped. */
const settled = (dialog: Locator) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`locks and ways that open (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (69-11 D, 69-12 B and F, 69-15 B): the lock line and Open the way on the list.
      test('the list: a locked way and ways not open', async ({ page }) => {
        await page.goto('/layout.html?moveOn=locks');
        const list = page.getByRole('dialog', { name: /where to\?/ });
        await list.getByRole('button', { name: 'Open the way to 5. The Reed Gate' }).waitFor();
        await settled(list);
        await page.evaluate(() => document.fonts.ready);
        const strongroom = list.getByRole('group', { name: '7. The Strongroom' });
        const lock = strongroom.locator('.destination-row__sub--lock');
        await expect(lock).toHaveText('Locked: the strongroom door.');
        await expect(lock.locator('svg')).toHaveCount(1);
        const gate = list.getByRole('group', { name: '5. The Reed Gate' });
        await expect(gate.locator('.destination-row__sub--lock')).toHaveText('Not open: when three lamps are lit.');
        await expect(list.getByRole('group', { name: '9. The Bell Loft' }).locator('.destination-row__sub--lock')).toHaveText('Not open.');
        const open = gate.getByRole('button', { name: 'Open the way to 5. The Reed Gate' });
        await expect(open).toHaveText('Open the way');
        await expect(gate.getByRole('button', { name: /^Walk/ })).toHaveCount(0);
        // 44 px, and 8 px from the next row's buttons.
        const buttons = await list.locator('.destination-row__ways button').all();
        const all = await Promise.all(buttons.map(box));
        for (const b of all) expect(b.height).toBeGreaterThanOrEqual(44);
        const sorted = [...all].sort((a, b) => a.y - b.y);
        for (let i = 1; i < sorted.length; i += 1) {
          const [above, below] = [sorted[i - 1]!, sorted[i]!];
          if (below.y >= above.y + above.height) expect(Math.round(below.y - (above.y + above.height))).toBeGreaterThanOrEqual(8);
        }
        // On a phone the button takes the line under the name, as the ways do (69-15 B); elsewhere it stands at the right.
        const [name, button] = await Promise.all([box(gate.locator('.destination-row__name')), box(open)]);
        if (size.name === 'phone') expect(button.y).toBeGreaterThanOrEqual(name.y + name.height);
        else expect(button.x).toBeGreaterThan(name.x + name.width);
        // Long words wrap inside their row.
        const stair = list.getByRole('group', { name: /^12\. The Water Stair/ });
        const [row, words] = await Promise.all([box(stair), box(stair.locator('.destination-row__sub--lock'))]);
        expect(words.x + words.width).toBeLessThanOrEqual(row.x + row.width + 1);
        const frame = size.name === 'phone' ? '69-15B-move-on-375' : `69-11D-12B-move-on-${size.name}`;
        await page.screenshot({ path: `test-results/layout-screens/${frame}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (69-10, 69-11 C, 69-15 A): the locked step, with the key carried and with no one carrying it.
      for (const [state, carriers] of [['locked', 'Wren carries it.'], ['locked-none', 'No one in the party carries it.']] as const) {
        test(`the locked step (${state})`, async ({ page }) => {
          await page.goto(`/layout.html?moveOn=${state}`);
          const step = page.getByRole('dialog', { name: 'Move on: Walk to 7. The Strongroom' });
          await step.getByRole('button', { name: 'Yes' }).waitFor();
          await settled(step);
          await page.evaluate(() => document.fonts.ready);
          const block = step.getByRole('group', { name: 'Locked: the strongroom door' });
          await expect(block.locator('.obstacle-block__head')).toHaveText('Locked: the strongroom door');
          await expect(block.locator('.obstacle-block__head svg')).toHaveCount(1);
          await expect(block.locator('.obstacle-block__words').first()).toHaveText(`Opens with the Iron key. ${carriers}`);
          await expect(block.locator('strong')).toHaveText('Iron key');
          await expect(step.getByText('Do they get through?')).toBeVisible();
          const [yes, no] = await Promise.all([box(step.getByRole('button', { name: 'Yes' })), box(step.getByRole('button', { name: 'No' }))]);
          expect(yes.height).toBeGreaterThanOrEqual(44);
          expect(no.height).toBeGreaterThanOrEqual(44);
          expect(Math.round(Math.abs(yes.x - no.x) - (yes.x < no.x ? yes.width : no.width))).toBeGreaterThanOrEqual(8);
          // No accent: the answer is the GM's.
          await expect(step.locator('.button-primary')).toHaveCount(0);
          if (size.name === 'phone') expect(Math.round((await box(step)).y + (await box(step)).height)).toBe(size.height);
          const frame = size.name === 'phone' ? `69-15A-${state}-375` : `69-10-${state}-${size.name}`;
          await page.screenshot({ path: `test-results/layout-screens/${frame}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose 3 (69-11 F): a lock that names no key; a long name wraps inside the pop-up; 999 turns.
      test('the locked step, messy', async ({ page }) => {
        await page.goto('/layout.html?moveOn=locked-messy');
        const step = page.getByRole('dialog', { name: /^Move on: Row to 10\. The Sea Gate/ });
        await step.getByRole('button', { name: 'Yes' }).waitFor();
        await settled(step);
        await page.evaluate(() => document.fonts.ready);
        const head = step.locator('.obstacle-block__head');
        await expect(head).toHaveText('Locked: the water gate of the Outer Mole and the Chain Tower');
        await expect(step.getByText(/Opens with/)).toHaveCount(0);
        await expect(step.getByText('Opens from the far side only.')).toBeVisible();
        const [card, words] = await Promise.all([box(step), box(head)]);
        expect(words.x + words.width).toBeLessThanOrEqual(card.x + card.width);
        await page.screenshot({ path: `test-results/layout-screens/69-11F-locked-messy-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
