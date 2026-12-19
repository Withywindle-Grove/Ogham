// LU10 (#832; the level-up loop; frames 75-D1 to D5, P3 and P4 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, approved 2026-12-08): training and mentors.
// The player's training sheet from Plan training (`layout.html?as=player&p1=1&levelUp=downtime&training=plan`), its
// mentors pop-up opened from inside the sheet (its own form), the sheet with a mentor and the cost, the cost short
// (`training=short`), the running training's pop-up (`training=running`), and the GM's training request on Waiting
// for you beside the Mentors list (`as=gm…&training=gm`); src/testing/layoutHarness.tsx. Tablet 1180 × 820, the PC
// 1440 × 900 and a phone 375 × 812, light and dark.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (width: number) => (width === 375 ? '375' : String(width));

async function opened(page: Page, width: number, height: number, scheme: Scheme, query: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * The level notice's pop-up in one tap, so it opens over the Player tab alone as frames 75-C3 to 75-D3 draw it (review
 * of #1049 delta, Important 5): on a phone straight from the Notices box when it is the one notice; on a tablet and a
 * PC from the head's one-tap strip (mpd-8). Else (more notices on a phone) from the Notices sheet.
 */
async function noticePopUp(page: Page, words: string, action: string, popTitle: string) {
  const opener = page.locator('.notices-box, .top-row--menu-bar .notices-button').first();
  await expect(opener).toBeVisible();
  const isBox = await opener.evaluate((el) => el.classList.contains('notices-box'));
  if (isBox) await expect(opener).toContainText(new RegExp(`${words}|\\d+ notices`));
  else await expect(opener).toHaveAttribute('aria-label', /^Notices, \d+ /);
  if (isBox && ((await opener.textContent()) ?? '').includes(action)) await opener.click();
  else if (!isBox) {
    // The head's strip names the notice once the bar counts it (the same read).
    const strip = page.locator('.player-head .notice-strip').filter({ hasText: words }).first();
    await expect(strip).toBeVisible();
    await strip.click();
  } else {
    await opener.click();
    const sheet = page.getByRole('dialog', { name: 'Notices' });
    await expect(sheet).toBeVisible();
    for (let i = 0; i < 10 && !(await sheet.getByText(words, { exact: true }).isVisible()); i++) await sheet.getByRole('button', { name: 'Next' }).click();
    await sheet.getByRole('button', { name: action, exact: true }).click();
  }
  const pop = page.getByRole('dialog', { name: popTitle });
  await expect(pop).toBeVisible();
  return pop;
}

/** The training sheet, from Plan training on the gate's pop-up (75-C3 → 75-D1). */
async function trainingSheet(page: Page) {
  const pop = await noticePopUp(page, 'Level 4 waits', 'Training', 'Level 4 waits');
  await pop.getByRole('button', { name: 'Plan training' }).click();
  const sheet = page.getByRole('dialog', { name: 'Training for level 4' });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

async function wholeOnScreen(dialog: ReturnType<Page['getByRole']>, width: number, height: number) {
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(-0.5);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
  expect(box.y).toBeGreaterThanOrEqual(-0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 0.5);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.name} ${size.width}, ${scheme}`;

    // Purpose (75-D1 to D3, P3, as redrawn 17 Dec, #1330): Plan training opens the training sheet: the rule's words,
    // Alone and With a mentor with their icons, the hint behind ⓘ as its name; With a mentor opens the mentors pop-up in its own form over the sheet (the long name wraps, the other-class
    // mentor named under it); picking Dame Orrin brings back the sheet with her, the weeks (1d4's average), the cost
    // in words, the purse and Ask the GM. Every button 44 px; nothing overflows at 375.
    test(`the training sheet and its mentors (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=downtime&training=plan');
      const sheet = await trainingSheet(page);
      await expect(sheet.getByRole('button', { name: 'With a mentor', exact: true })).toBeVisible();
      await expect(sheet).not.toContainText('Alone: the weeks come next.');
      await expect(sheet.getByRole('button', { name: 'Alone: the weeks come next. With a mentor: pick one the GM has shown you.' })).toBeVisible();
      for (const name of ['Alone', 'With a mentor']) await expect(sheet.getByRole('button', { name, exact: true }).locator('svg')).toHaveCount(1);
      await checked(page, `75-D1-training-${shot(size.width)}-${scheme}`);

      await sheet.getByRole('button', { name: 'With a mentor', exact: true }).click();
      const mentors = page.getByRole('dialog', { name: 'Mentors' });
      await expect(mentors).toBeVisible();
      await expect(mentors).toContainText('Bartholomew Reedwater-Finch of the Lower Fens');
      await expect(mentors).toContainText('Brother Fenn');
      // Opened from inside the sheet, it keeps its own form (CLAUDE.md, SheetScope): whole on screen, the sheet under it.
      await wholeOnScreen(mentors, size.width, size.height);
      await expect(page.getByRole('dialog', { name: 'Training for level 4' })).toHaveCount(1);
      await checked(page, `75-D2-mentors-${shot(size.width)}-${scheme}`);

      await mentors.getByRole('button', { name: 'Pick Dame Orrin' }).click();
      await expect(mentors).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Mentor: Dame Orrin. Change' })).toBeVisible();
      await expect(sheet).toContainText('herons');
      await expect(sheet.getByRole('button', { name: 'Ask the GM' })).toBeVisible();
      // la-4 (#1330; 75-P3): Alone and With a mentor one height and width at every size, 375 too.
      const alone = (await sheet.getByRole('button', { name: 'Alone', exact: true }).boundingBox())!;
      const withMentor = (await sheet.getByRole('button', { name: 'With a mentor', exact: true }).boundingBox())!;
      expect(Math.abs(alone.height - withMentor.height)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(alone.width - withMentor.width)).toBeLessThanOrEqual(0.5);
      // Nit 12 (75-P3): the cost's sum stays at the right of its working's first line, at 375 too.
      const working = (await sheet.locator('.training__cost > span').boundingBox())!;
      const sum = (await sheet.locator('.training__cost > b').boundingBox())!;
      expect(sum.x).toBeGreaterThanOrEqual(working.x + working.width - 0.5);
      expect(Math.abs(sum.y - working.y)).toBeLessThanOrEqual(8);
      await checked(page, `75-D3-${size.name === 'phone' ? 'P3-' : ''}training-mentor-${shot(size.width)}-${scheme}`);
    });

    // Purpose (#1406; 92-T, 92-8): − at one week says "Training takes a week or more." in the pop-up from −, wholly in
    // view over the sheet, with no centred pop-up and no toast; the weeks stay at 1. Pictures at 1180 and 375.
    test(`the weeks' limit, said from − (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=downtime&training=plan');
      const sheet = await trainingSheet(page);
      await sheet.getByRole('button', { name: 'Alone', exact: true }).click();
      const field = sheet.getByRole('textbox', { name: 'Weeks' });
      const lower = sheet.getByRole('button', { name: 'Lower Weeks' });
      for (let i = 0; i < 10 && (await field.inputValue()) !== '1'; i++) await lower.click();
      await expect(field).toHaveValue('1');
      await lower.click();
      const tip = page.locator('body > .button-tip');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(/^How many weeks/);
      await expect(tip).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('dialog', { name: 'How many weeks' })).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveCount(0);
      await expect(field).toHaveValue('1');
      if (size.width === 1180 || size.width === 375) await checked(page, `1406-weeks-limit-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-P4): with 210 herons in the purse the cost is short: the sheet says how short, in words, and still
    // lets the player ask (the GM decides).
    test(`the training sheet with the cost short (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=downtime&training=short');
      const sheet = await trainingSheet(page);
      await sheet.getByRole('button', { name: 'Alone', exact: true }).click();
      await expect(sheet).toContainText('short');
      await checked(page, `75-P4-training-short-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-D5): a training the GM allowed shows as "Training · Week 1 of 3": its pop-up names the mentor and
    // where she is, the weeks as segments, "No XP while training", and Got it.
    test(`the running training's pop-up (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=downtime&training=running');
      const pop = await noticePopUp(page, 'Training', 'Week 1 of 3', 'Training for level 4');
      await expect(pop).toContainText('Dame Orrin');
      await expect(pop).toContainText('No XP while training.');
      await expect(pop.getByRole('img', { name: 'Week 1 of 3' })).toBeVisible();
      await checked(page, `75-D5-training-running-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-D4): in downtime the GM sees the Mentors list with Dame Orrin and three Shown buttons, and on the
    // Players tab Wren's request to train for level 4 with Allow.
    test(`the GM's training request and Mentors list (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm');
      const mentors = page.getByRole('region', { name: 'Mentors' });
      await expect(mentors).toBeVisible();
      await expect(mentors).toContainText('Dame Orrin');
      await expect(mentors.getByRole('button', { name: /^Shown: .+\. Tap to hide from players$/ })).toHaveCount(3);
      await mentors.scrollIntoViewIfNeeded();
      await checked(page, `75-D4-gm-mentors-${shot(size.width)}-${scheme}`);
      await openTab(page, 'Players');
      const ask = page.getByText(/asks to train for level 4/).first();
      await expect(ask).toBeVisible();
      await expect(page.getByRole('button', { name: 'Allow' }).first()).toBeVisible();
      await ask.scrollIntoViewIfNeeded();
      await checked(page, `75-D4-gm-request-${shot(size.width)}-${scheme}`);
    });

    // Purpose (#1406; 92-8; review of PR 1441, Important 1): Allow refused while the card is still on screen (the purse
    // holds 210 herons of the 600) is said in the pop-up from Allow, wholly in view, with no toast; the card stays.
    if (scheme === 'light' && (size.width === 1180 || size.width === 375)) {
      test(`the GM's Allow refused, said from Allow (${at})`, async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm-short');
        await openTab(page, 'Players');
        const ask = page.getByText(/asks to train for level 4/).first();
        await expect(ask).toBeVisible();
        await ask.scrollIntoViewIfNeeded();
        const allow = page.getByRole('button', { name: 'Allow' }).first();
        await allow.click();
        const tip = page.locator('body > .button-tip');
        await expect(tip).toBeVisible();
        await expect(tip).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await expect(allow).toBeVisible();
        await checked(page, `1406-allow-refused-${shot(size.width)}-light`);
      });

      // Purpose (#1406; 92-8; review 2 of PR 1441, nit 4): the same card behind the GM's Notices pop-up says the refused
      // Allow from Allow too, over the pop-up, wholly in view, with no toast; the card stays.
      test(`the GM's Allow refused in Notices, said from Allow (${at})`, async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm-short');
        await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).first().click();
        const notices = page.getByRole('dialog', { name: 'Notices' });
        await expect(notices).toBeVisible();
        await expect(notices.getByText(/asks to train for level 4/).first()).toBeVisible();
        const allow = notices.getByRole('button', { name: 'Allow' }).first();
        await allow.scrollIntoViewIfNeeded();
        await allow.click();
        const tip = page.locator('body > .button-tip');
        await expect(tip).toBeVisible();
        await expect(tip).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await expect(allow).toBeVisible();
        await checked(page, `1406-allow-refused-notices-${shot(size.width)}-light`);
      });
    }
  }
}
