// KG-5 (#971; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)"): the GM's side of a
// status from a secret condition, against frames 83-1, 83-3, 83-4 (tablet) and 83-P2 (phone) of
// docs/design/mockups/december/83-keep-pack-gaps-sitting-a.html, approved 2026-12-10, on the P1 test character's
// `secret` head (`layout.html?as=gm&p1=secret`, src/testing/layoutSecretStatus.ts): "Fen lure", which players see as
// "Restless", its name, effect and length secret. Purposes, each a test below, at 1180 × 820 and 375, light and dark:
//   1. 83-1: the GM's + Status lists "Fen lure" with its effect, then the closed eye and "Players see “Restless”.".
//   2. 83-3 / 83-P2: the GM's sheet shows the truth ("Fen lure", the time left), then "What players see": one row per
//      secret part (Name, What it does, How long it lasts), each with its closed eye at the right, inside the screen.
//   3. 83-4: one tap on the name's eye opens it, with no toast (the eye shows it; Undo in the log): spec row 92-7 of
//      docs/specs/notices-for-the-gm.md dropped frame 83-4's toast, so the picture shows the open eye alone.
//   4. Messy data (`secretmessy`): a long name players see, a long effect and 99 stacks: the sheet keeps to the screen,
//      each eye at its row's right.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const EYES = ['Shown to players: Name', 'Shown to players: What it does', 'Shown to players: How long it lasts'];

/** The status rings of Brannoch's Player tab, as the GM: his circle on the Scene opens it (SB25, gms-2). */
async function openRings(page: Page, head: 'secret' | 'secretmessy') {
  await page.goto(`/layout.html?as=gm&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: /^Brannoch Fenward, .*Open their character$/ }).first().click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.player-head');
}

/** The GM's sheet of the secret status, from its ring: the true name and time (gms-2's exception to pg32-3). */
async function openSheet(page: Page, head: 'secret' | 'secretmessy') {
  const rings = await openRings(page, head);
  await rings.getByRole('button', { name: /^Fen lure.*Details$/ }).click();
  return page.getByRole('dialog', { name: 'Fen lure' });
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

/** Each eye inside the screen, at its row's right edge. */
async function eyesAtRight(page: Page, width: number) {
  const rows = await page.locator('.status-sheet .list-row--control').evaluateAll((els) =>
    els.map((el) => {
      const row = el.getBoundingClientRect();
      const eye = el.querySelector('.eye-toggle')!.getBoundingClientRect();
      return { rowRight: row.right, eyeRight: eye.right, eyeLeft: eye.left, wide: el.scrollWidth > el.clientWidth + 1 };
    }),
  );
  expect(rows).toHaveLength(3);
  for (const r of rows) {
    expect(r.wide).toBe(false);
    expect(r.eyeRight).toBeLessThanOrEqual(Math.min(r.rowRight, width) + 0.5);
    expect(r.rowRight - r.eyeRight).toBeLessThanOrEqual(16);
  }
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a secret condition's status, the GM's side, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`83-1: + Status says what players will see (${size.name}, ${scheme})`, async ({ page }) => {
        const rings = await openRings(page, 'secret');
        await rings.getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
        const add = page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
        const row = add.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Add Fen lure' }) });
        await expect(row.getByText('Players see “Restless”.')).toBeVisible();
        await expect(row.locator('.add-status__players-see svg')).toHaveCount(1);
        await row.scrollIntoViewIfNeeded();
        await waitForSettled(page, '83-1 picture');
        await page.screenshot({ path: shot(`83-1-gm-add-status-secret-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      test(`${size.name === 'phone' ? '83-P2' : '83-3'}: the GM's sheet, one eye per secret part (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openSheet(page, 'secret');
        await expect(sheet.getByText('Brannoch Fenward')).toBeVisible();
        await expect(sheet.locator('.status-sheet__count')).toHaveText('3 of 3 days left');
        const group = sheet.getByRole('group', { name: 'What players see' });
        await expect(group.getByRole('switch')).toHaveCount(3);
        for (const eye of EYES) await expect(group.getByRole('switch', { name: eye })).toHaveAttribute('aria-checked', 'false');
        await expect(group.getByText('Fen lure, players see “Restless”')).toBeVisible();
        await eyesAtRight(page, size.width);
        await waitForSettled(page, '83-3 picture');
        await page.screenshot({ path: shot(`${size.name === 'phone' ? '83-P2' : '83-3'}-gm-secret-sheet-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      test(`83-4: one tap shows the name, with no toast (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openSheet(page, 'secret');
        await sheet.getByRole('switch', { name: 'Shown to players: Name' }).click();
        await expect(sheet.getByRole('switch', { name: 'Shown to players: Name' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { name: 'Shown to players: What it does' })).toHaveAttribute('aria-checked', 'false');
        // 92-7: the open eye is the answer; no toast, and its Undo is the log's (src/app/statusSecretGm.test.tsx).
        await expect(page.locator('.toast')).toHaveCount(0);
        await waitForSettled(page, '83-4 picture');
        await page.screenshot({ path: shot(`83-4-gm-secret-shown-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      test(`messy data: a long name players see, a long effect, 99 stacks (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openSheet(page, 'secretmessy');
        await expect(sheet.getByText('99 stacks')).toBeVisible();
        await expect(sheet.getByRole('group', { name: 'What players see' }).getByText(/still water/)).toBeVisible();
        const box = (await sheet.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await eyesAtRight(page, size.width);
        await waitForSettled(page, '83-3 messy picture');
        await page.screenshot({ path: shot(`${size.name === 'phone' ? '83-P2' : '83-3'}-gm-secret-sheet-messy-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}
