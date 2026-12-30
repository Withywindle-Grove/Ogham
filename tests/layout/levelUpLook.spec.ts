// #2514: the level-up page, Training and the mentors in the standard look (sheets 4-level-up-training, approved
// 2026-12-29). What the pictures alone do not prove: the colors, the columns, the line of a change on a phone, the foot,
// the open book by tap and by keyboard, and no older typeface. The app's own pages, `layout.html?as=player&new=player&p1=1`
// with `levelUp=preview|previewset|previewmessy|downtime` and `training=plan`, and the GM's `as=gm&levelUp=downtime&training=gm`
// (src/testing/layoutHarness.tsx). Tablet 1180 × 820 and a phone 375 × 812. Invented names.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
type Size = (typeof SIZES)[number];
const LOOKS = [
  { dark: false, larger: false, end: 'light' },
  { dark: true, larger: false, end: 'dark' },
  { dark: false, larger: true, end: 'larger' },
] as const;
type Look = (typeof LOOKS)[number];

async function opened(page: Page, size: Size, look: Look, query: string) {
  if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.setViewportSize(size);
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function openPreview(page: Page, size: Size, look: Look, flag: string): Promise<Locator> {
  await opened(page, size, look, `as=player&new=player&p1=1&levelUp=${flag}`);
  await page.locator('.player-page .level-tile').click();
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** What stands in an older typeface or, for a heading, not in the book's red. */
const lookFaults = (root: Locator) =>
  root.evaluate((element) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--book-label)';
    element.append(probe);
    const red = getComputedStyle(probe).color;
    probe.remove();
    const faults: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const words = node.textContent!.trim();
      if (words && /^"?(EB Garamond|Atkinson)/.test(getComputedStyle(node.parentElement!).fontFamily)) faults.push(`"${words}" has an older typeface`);
    }
    for (const heading of element.querySelectorAll('.section-heading')) if (getComputedStyle(heading).color !== red) faults.push(`the heading "${heading.textContent}" is not red`);
    return faults;
  });

/** How far each row's button stands from the middle of the words beside it, in px; null where it stands under them. */
const buttonsOffMiddle = (list: Locator) =>
  list.locator('.training__row').evaluateAll((rows) =>
    rows.map((row) => {
      const words = row.querySelector('.training__mentor-words')!.getBoundingClientRect();
      const button = row.querySelector(':scope > button')!.getBoundingClientRect();
      return button.top >= words.bottom ? null : Math.abs((button.top + button.bottom - words.top - words.bottom) / 2);
    }),
  );

/** The words that a line's end breaks in two ("Bartholome / w"); a hyphen may end a line. */
const brokenWords = (names: Locator) =>
  names.evaluateAll((all) =>
    all.flatMap((name) => {
      const text = name.firstChild!;
      return [...text.textContent!.matchAll(/[^\s-]+/g)].flatMap((word) => {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1 ? [word[0]] : [];
      });
    }),
  );

for (const size of SIZES) {
  for (const look of LOOKS) {
    const at = `${size.width}, ${look.end}`;
    const end = `${size.width}-${look.end}`;

    // Purpose (#2514): the page as approved: four red headings, no line under the title, the lists and the table on
    // tiles, the table's last column at the right with no shaded cell, and Confirm 56 px high in the right half of the
    // foot, on a phone in a row of its own. The same with nothing to choose, and with long names and twelve figures.
    for (const flag of ['preview', 'previewset', 'previewmessy'] as const) {
      test(`the level-up page in the standard look: ${flag} (${at})`, async ({ page }) => {
        const sheet = await openPreview(page, size, look, flag);
        await expect(sheet.locator('.section-heading')).toHaveCount(4);
        expect(await lookFaults(sheet)).toEqual([]);
        expect(await sheet.locator('.dialog__bar').first().evaluate((bar) => getComputedStyle(bar).borderBottomWidth)).toBe('0px');
        const table = sheet.getByRole('table', { name: 'What changes at level 4' });
        const cells = await table.evaluate((element) => ({
          onTile: !!element.closest('.tile-surface'),
          right: [...element.querySelectorAll('tr > :last-child')].map((cell) => getComputedStyle(cell).textAlign),
          // Every column whole on its tile: a figure in words wraps, and the last column is never cut (375, long words).
          cut: element.getBoundingClientRect().right - element.closest('.tile-surface')!.getBoundingClientRect().right,
          grounds: [...element.querySelectorAll('tr, th, td')].map((cell) => getComputedStyle(cell).backgroundColor),
        }));
        expect(cells.onTile).toBe(true);
        expect(cells.cut).toBeLessThanOrEqual(0);
        expect(new Set(cells.right)).toEqual(new Set(['end']));
        expect(new Set(cells.grounds)).toEqual(new Set(['rgba(0, 0, 0, 0)']));
        const confirm = (await sheet.getByRole('button', { name: 'Confirm level 4' }).boundingBox())!;
        const foot = (await sheet.locator('.level-up__foot').boundingBox())!;
        const say = (await sheet.locator('.level-up__foot-say').boundingBox())!;
        expect(confirm.height).toBeGreaterThanOrEqual(55.5);
        if (size.width === 1180) {
          expect(confirm.x).toBeGreaterThanOrEqual(foot.x + foot.width / 2 - 0.5);
          expect(confirm.width).toBeGreaterThan(foot.width * 0.4);
        } else {
          expect(confirm.y).toBeGreaterThanOrEqual(say.y + say.height);
          expect(confirm.width).toBeGreaterThan(foot.width * 0.85);
        }
        await page.screenshot({ path: `test-results/layout-screens/2514-${flag}-${end}.png` });
        await sheet.locator('.section-heading').last().evaluate((heading) => heading.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/2514-${flag}-choices-${end}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (#2514, the phone fault): on a phone a change ("6+ on d6 → 5+ on d6") stands whole on its own line under
    // the name and the words; on a tablet it stands beside a short name. A long name keeps its words whole too.
    test(`a change stands clear of its name (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size, look, 'preview');
      const row = sheet.locator('.list-row').filter({ has: page.getByRole('button', { name: 'Read Hark' }) });
      const value = row.locator('.list-row__value');
      await expect(value).toHaveText('6+ on d6 → 5+ on d6');
      await expect(value.locator('[data-die="6"]')).toHaveCount(2);
      const words = (await row.locator('.list-row__text').boundingBox())!;
      const change = (await value.boundingBox())!;
      if (size.width === 375) expect(change.y).toBeGreaterThanOrEqual(words.y + words.height - 0.5);
      else if (!look.larger) expect(change.x).toBeGreaterThanOrEqual(words.x + words.width - 0.5);
    });

    // Purpose (#2514, the phone fault; the review): no change runs out of its row's words or under Read, with a long
    // name, a long change, no line and a line of one sentence; on a tablet the sentence does not push the change down.
    // Figures of 0 and 999, and four choices, keep the page whole.
    test(`many choices, long changes, 0 and 999 (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size, look, 'previewmany');
      const rows = sheet.locator('.list-row').filter({ has: page.locator('.list-row__action') });
      await expect(rows).toHaveCount(4);
      const faults = await rows.evaluateAll((all) =>
        all.flatMap((row) => {
          const value = row.querySelector('.list-row__value');
          if (!value) return [];
          // The words themselves, not their box: a text that does not wrap runs out of a box that shrank.
          const rects: DOMRect[] = [];
          const walker = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            rects.push(...range.getClientRects());
          }
          const end = Math.max(...rects.map((rect) => rect.right));
          const body = row.querySelector('.list-row__body')!.getBoundingClientRect().right;
          const read = row.querySelector('.list-row__action')!.getBoundingClientRect().left;
          return end > body + 0.5 || end > read ? [`"${value.textContent}" ends at ${end}, its row at ${body}, Read starts at ${read}`] : [];
        }),
      );
      expect(faults).toEqual([]);
      if (size.width === 1180 && !look.larger) {
        const hark = rows.filter({ has: page.getByRole('button', { name: 'Read Hark' }) });
        const words = (await hark.locator('.list-row__text').boundingBox())!;
        const change = (await hark.locator('.list-row__value').boundingBox())!;
        expect(change.x).toBeGreaterThanOrEqual(words.x + words.width - 0.5);
      }
      await expect(sheet.getByRole('table', { name: 'What changes at level 4' })).toContainText('999');
      await page.screenshot({ path: `test-results/layout-screens/2514-previewmany-${end}.png` });
      await sheet.locator('.section-heading').last().evaluate((heading) => heading.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/2514-previewmany-choices-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      await sheet.getByRole('button', { name: 'Fen knack, choose' }).click();
      const choice = page.getByRole('dialog', { name: 'Fen knack' });
      await expect(choice).toBeVisible();
      expect(await lookFaults(choice)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2514-choice-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#2514): the open book beside the ✕ stands at the title's right, is a 44 px target, and opens the class's
    // level rules by a tap and by the keyboard; a screen reader hears "Your class’s level rules".
    test(`the open book opens the class's level rules by tap and keyboard (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size, look, 'preview');
      const book = sheet.getByRole('button', { name: 'Your class’s level rules', exact: true });
      const box = (await book.boundingBox())!;
      const close = (await sheet.getByRole('button', { name: /^Close/ }).first().boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      expect(box.x + box.width).toBeLessThanOrEqual(close.x + 0.5);
      expect(close.x - (box.x + box.width)).toBeLessThanOrEqual(16);
      const opens = async () => {
        await expect(page.getByRole('dialog')).toHaveCount(2);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(1);
      };
      await book.click();
      await opens();
      await book.focus();
      await page.keyboard.press('Enter');
      await opens();
    });

    // Purpose (#2514): the level's pop-up, Training and its mentors keep to the standard look: no older typeface, the
    // mentors on a tile, and the open book of the training rule in the title's row.
    test(`the gate, Training and the mentors in the standard look (${at})`, async ({ page }) => {
      await opened(page, size, look, 'as=player&new=player&p1=1&levelUp=downtime&training=plan');
      await page.locator('.player-page .level-tile').click();
      const gate = page.getByRole('dialog', { name: 'Level 4 waits' });
      expect(await lookFaults(gate)).toEqual([]);
      // Francis, 2026-12-30: every roll has its die before it, the weeks' roll in a need too.
      await expect(gate.locator('.level-need__sub [data-die="4"]')).toHaveCount(1);
      await page.screenshot({ path: `test-results/layout-screens/2514-gate-${end}.png` });
      // The open book at a need's end opens the rule by the keyboard too.
      // eslint-disable-next-line tome/layout-open-tab
      const needRule = gate.getByRole('button', { name: /^Rules for / }).first();
      await needRule.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toHaveCount(2);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await gate.getByRole('button', { name: 'Plan training' }).click();
      const sheet = page.getByRole('dialog', { name: 'Training for level 4' });
      await sheet.getByRole('button', { name: 'With a mentor', exact: true }).click();
      const mentors = page.getByRole('dialog', { name: 'Mentors' });
      await expect(mentors.locator('.tile-surface').getByRole('button', { name: 'Pick Dame Orrin' })).toBeVisible();
      expect(await lookFaults(mentors)).toEqual([]);
      expect(await brokenWords(mentors.locator('.training__mentor-name'))).toEqual([]);
      // Pick stands in the middle of its row, also beside a name of two lines.
      const off = await buttonsOffMiddle(mentors);
      expect(off).toHaveLength(2);
      if (size.width === 1180) expect(off).not.toContain(null);
      for (const px of off) expect(px ?? 0).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/2514-mentors-${end}.png` });
      await mentors.getByRole('button', { name: 'Pick Dame Orrin' }).click();
      await expect(sheet.getByRole('button', { name: 'Mentor: Dame Orrin. Change' })).toBeVisible();
      expect(await lookFaults(sheet)).toEqual([]);
      // eslint-disable-next-line tome/layout-open-tab
      const book = (await sheet.getByRole('button', { name: 'Rules for training' }).boundingBox())!;
      const close = (await sheet.getByRole('button', { name: /^Close/ }).first().boundingBox())!;
      // The shared open book is 4 px taller than the shared ✕, and both hang from one line.
      expect(Math.abs(book.y - close.y)).toBeLessThanOrEqual(0.5);
      await page.screenshot({ path: `test-results/layout-screens/2514-training-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      // Alone takes longer, and the page says so before the number is changed.
      await sheet.getByRole('button', { name: 'Alone', exact: true }).click();
      const longer = sheet.getByText(/^× 2 alone: \d+ weeks\.$/);
      await longer.scrollIntoViewIfNeeded();
      await expect(longer).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/2514-alone-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#2514, the review): the states the pictures lacked, in the standard look: no mentor in the player's
    // pop-up, and the training that runs.
    test(`no mentor yet, and a training that runs (${at})`, async ({ page }) => {
      await opened(page, size, look, 'as=player&new=player&p1=1&levelUp=downtime&training=nomentors');
      await page.locator('.player-page .level-tile').click();
      await page.getByRole('dialog', { name: 'Level 4 waits' }).getByRole('button', { name: 'Plan training' }).click();
      await page.getByRole('dialog', { name: 'Training for level 4' }).getByRole('button', { name: 'With a mentor', exact: true }).click();
      const mentors = page.getByRole('dialog', { name: 'Mentors' });
      await expect(mentors).toContainText('No mentor your GM has shown you');
      expect(await lookFaults(mentors)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2514-mentors-none-${end}.png` });
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=downtime&training=running');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.locator('.player-page .level-tile').click();
      const running = page.getByRole('dialog', { name: 'Training for level 4' });
      await expect(running).toContainText('No XP while training.');
      expect(await lookFaults(running)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2514-training-running-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#2514, the review): the GM's Mentors list with no mentor, and with its read failed, says so on its card.
    for (const [flag, words] of [['gm-nomentors', 'No mentors yet.'], ['gm-failed', 'Couldn’t read the mentors.']] as const) {
      test(`the GM's Mentors list: ${flag} (${at})`, async ({ page }) => {
        await opened(page, size, look, `as=gm&p1=1&levelUp=downtime&training=${flag}`);
        const mentors = page.getByRole('region', { name: 'Mentors' });
        await expect(mentors).toContainText(words);
        expect(await lookFaults(mentors)).toEqual([]);
        await mentors.evaluate((list) => list.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/2514-${flag}-${end}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    // Purpose (#2514): the GM's Mentors list has a red heading and no older typeface, and the request to train is
    // pictured where the GM reads it, in Waiting for you on the Players tab.
    test(`the GM's Mentors list and the request to train (${at})`, async ({ page }) => {
      await opened(page, size, look, 'as=gm&p1=1&levelUp=downtime&training=gm');
      const mentors = page.getByRole('region', { name: 'Mentors' });
      await expect(mentors.locator('.section-heading')).toHaveCount(1);
      expect(await lookFaults(mentors)).toEqual([]);
      expect(await brokenWords(mentors.locator('.training__mentor-name'))).toEqual([]);
      await expect(mentors.locator('.training__row').first()).toBeVisible();
      const off = await buttonsOffMiddle(mentors);
      expect(off.length).toBeGreaterThan(0);
      if (size.width === 1180) expect(off).not.toContain(null);
      for (const px of off) expect(px ?? 0).toBeLessThanOrEqual(1);
      await mentors.evaluate((list) => list.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/2514-gm-mentors-${end}.png` });
      await openTab(page, 'Players');
      const ask = page.getByText(/asks to train for level 4/).first();
      await expect(ask).toBeVisible();
      await ask.evaluate((words) => words.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/2514-gm-request-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
