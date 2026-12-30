// A creation step in the standard look (#2396, #2397; page 106, frames 106-1 and 106-S1 to 106-S3, approved 2026-12-28), in a
// real browser on the creation world (?as=new&creation=full). What it checks, in plain words:
//   * the eight steps with rows to pick stand in two columns on a tablet, one while an entry is open beside them, and one
//     on a phone; a group's heading takes the whole width;
//   * a row is a raised tile with no edge; picked, it has the wash, one even edge and no shadow; picking moves nothing;
//   * Back is the arrow and the word, at least 44 px each way; no "Step N" is drawn (#2402);
//     Help me choose stands in the foot, at the left, and opens its words in a pop-up (#2492);
//   * a group's name is the shared section heading, a field's name the shared small name, Other a raised tile;
//   * with nothing picked the foot's line names the step's own word, plain until Next is tapped, then with the sign;
//   * at each width, light and dark, and with long names and Larger text: no control under 44 px, no word cut.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820, columns: 2 },
  { width: 820, height: 1180, columns: 2 },
  { width: 375, height: 812, columns: 1 },
] as const;

const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true });
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const rows = (page: Page) => page.locator('.creation-step .pick-row');
const box = async (at: Locator) => (await at.boundingBox())!;

/** Creation opened on its first step, with what the device keeps set first. */
async function open(page: Page, kept: Record<string, string>) {
  await page.addInitScript((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(`grimoire.${key}`, value)), kept);
  await page.goto('/layout.html?as=new&creation=full');
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

/** The columns the first group with two rows or more stands in. */
const columnsOf = (page: Page) =>
  page.evaluate(() => {
    const group = [...document.querySelectorAll('.creation-step .pick-rows')].find((g) => g.querySelectorAll(':scope > .pick-row').length > 1);
    return group ? new Set([...group.querySelectorAll(':scope > .pick-row')].map((r) => Math.round(r.getBoundingClientRect().left))).size : 0;
  });

/** The words of a step that run out of their own box, or out of the screen. */
const cutWords = (page: Page) =>
  page.evaluate(() => {
    const cut: string[] = [];
    const walker = document.createTreeWalker(document.querySelector('.creation-step')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent?.trim() || parent.closest('.visually-hidden, .creation-fold:not([open]) .creation-fold__rows')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const clip = parent.closest('button, .pick-row, .other-row, .creation-step__title')?.getBoundingClientRect();
      for (const r of range.getClientRects()) {
        if (r.right > innerWidth + 0.5 || r.left < -0.5 || (clip && (r.right > clip.right + 1 || r.bottom > clip.bottom + 1))) cut.push(node.textContent.trim().slice(0, 40));
      }
    }
    return cut;
  });

async function checked(page: Page, name: string | null) {
  if (name) await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await cutWords(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Walks the eight steps; `at` runs on each once it is drawn, before anything on it is picked. */
async function walk(page: Page, at: (step: string) => Promise<void>) {
  await at('method');
  await pick(page, 'Kindred, then calling').click();
  await tap(page, 'Next');
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Kindred');
  await at('kindred');
  await pick(page, 'Stone kin').click();
  await expect(h1(page)).toHaveText('Class');
  await at('class');
  await pick(page, 'Reed Witch').click();
  await expect(h1(page)).toHaveText('Patron');
  await at('patron');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Adjust scores');
  await tap(page, 'Next');
  await page.getByLabel('Name', { exact: true }).fill('Wren');
  await pick(page, 'Reed').click();
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('First spells');
  await at('first-spells');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Gear');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Languages');
  await at('languages');
  await pick(page, 'Reedspeak').click();
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Weapon skills');
  await at('weapon-skills');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Stone kin backgrounds');
  await at('backgrounds');
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    if (size.width === 820 && scheme === 'dark') continue;
    // Purpose: every step with rows to pick has the columns its width asks for and passes the layout checks as drawn.
    test(`the eight steps at ${size.width} (${scheme})`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: size.width, height: size.height });
      await open(page, { theme: scheme });
      const seen: string[] = [];
      await walk(page, async (step) => {
        seen.push(step);
        await expect(rows(page).first()).toBeVisible();
        const columns = await columnsOf(page);
        // A list of one row has no second column to show.
        // Spells are tiles with a name alone, three across where there is room (#2501).
        if (columns > 0) expect(columns, step).toBe(step === 'first-spells' && size.width === 1180 ? 3 : size.columns);
        const back = await box(page.locator('.creation-step__bar--app').getByRole('button', { name: 'Back', exact: true }));
        expect(Math.min(back.width, back.height), step).toBeGreaterThanOrEqual(44);
        await checked(page, `106-${step}-${size.width}-${scheme}`);
      });
      expect(seen).toHaveLength(8);
    });
  }

  // Purpose: the parts of 106-1 where they are drawn: no step number, Help me choose, a picked row, an entry beside the
  // list, and its shared parts' looks, each measured.
  test(`Class as drawn at ${size.width}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await open(page, {});
    await pick(page, 'Kindred, then calling').click();
    await tap(page, 'Next');
    await tap(page, 'Next');
    await pick(page, 'Stone kin').click();
    await expect(h1(page)).toHaveText('Class');
    const step = await box(page.locator('.creation-step'));
    // No "Step 4" is drawn (#2402): it is said to a screen reader only, and the scores line stands 16 px under the bar.
    await expect(page.locator('.step-counter')).toHaveCount(0);
    await expect(page.getByText(/^Step \d+$/)).toHaveClass('visually-hidden');
    const bar = await box(page.locator('.creation-step__bar'));
    const strip = await box(page.locator('.scores-strip'));
    const why = await box(page.locator('.creation-step__why .guided-instruction'));
    expect(Math.abs(strip.y - (bar.y + bar.height) - 16)).toBeLessThan(1);
    // The step's line has the whole width; Help me choose is in the foot.
    expect(why.width).toBeCloseTo(step.width, 0);
    await expect(page.locator('.creation-step__why').getByRole('button')).toHaveCount(0);
    await page.locator('.creation-step__foot').getByRole('button', { name: 'Help me choose', exact: true }).click();
    const help = page.getByRole('dialog', { name: 'Help me choose' });
    await expect(help).toBeVisible();
    await expect(help.getByRole('button')).toHaveCount(1);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/2492-help-open-${size.width}.png` });
    await help.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(help).toHaveCount(0);
    const title = await box(h1(page));
    expect(Math.abs(title.x + title.width / 2 - size.width / 2)).toBeLessThan(size.columns === 2 ? 2 : 24);

    const row = page.locator('.pick-row', { has: pick(page, 'Reed Witch') });
    const look = () =>
      row.evaluate((el) => {
        const s = getComputedStyle(el);
        const edge = (side: string) => `${s.getPropertyValue(`border-${side}-width`)} ${s.getPropertyValue(`border-${side}-color`)}`;
        return { edges: [...new Set(['top', 'right', 'bottom', 'left'].map(edge))], shadow: s.boxShadow, fill: s.backgroundColor, height: el.getBoundingClientRect().height };
      });
    const before = await look();
    expect(before.edges).toEqual(['2px rgba(0, 0, 0, 0)']);
    expect(before.shadow).not.toBe('none');
    // A pick moves on at once; the arrow comes back to the step with the pick on it.
    await pick(page, 'Reed Witch').click();
    await expect(h1(page)).toHaveText('Patron');
    await page.locator('.creation-step__bar--app').getByRole('button', { name: 'Back', exact: true }).click();
    await expect(pick(page, 'Reed Witch')).toBeChecked();
    const after = await look();
    expect(after.edges).toHaveLength(1);
    expect(after.edges).not.toEqual(before.edges);
    expect(after.shadow).toBe('none');
    expect(after.fill).not.toBe(before.fill);
    expect(after.height).toBe(before.height);
    await page.screenshot({ path: `test-results/layout-screens/106-1-class-picked-${size.width}.png` });

    // An entry open beside the list (106-1 with S1's rule): one column, the entry a raised tile with no edge.
    await page.getByRole('button', { name: /^Lantern Warden/ }).click();
    if (size.columns === 2) {
      expect(await columnsOf(page)).toBe(1);
      const entry = page.getByRole('complementary', { name: 'Lantern Warden' });
      expect(await entry.evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).boxShadow === 'none'])).toEqual(['0px', false]);
      // The entry's tile and the first row beside it start level.
      expect(Math.abs((await box(entry)).y - (await box(page.locator('.pick-row').first())).y)).toBeLessThan(1);
      await checked(page, `106-1-class-entry-${size.width}`);
    } else {
      await expect(page.getByRole('dialog', { name: 'Lantern Warden' })).toBeVisible();
    }
  });

  // Purpose (106-S3): a group's name is the shared section heading over its rows, Other opens its field inside its own
  // raised tile, the field's name is the shared small name as written, and Literacy is a tile.
  test(`Languages with Other open at ${size.width}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: size.width, height: size.height });
    await open(page, {});
    let done = false;
    await walk(page, async (step) => {
      if (step !== 'languages') return;
      done = true;
      const heading = page.getByRole('heading', { level: 2, name: /^Pick 1 more/ });
      await expect(heading).toHaveClass('section-heading');
      const group = await box(page.getByRole('group', { name: /^Pick 1 more/ }));
      expect((await box(heading)).width).toBe(group.width);
      const other = page.locator('.other-row');
      await other.getByRole('button', { name: /^Other/ }).click();
      const name = other.locator('label .small-name');
      await expect(name).toHaveText('Another language');
      expect(await name.evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
      // Other's words, its field's name and Literacy's start where a row's name does.
      const start = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects()[0]!.left;
      };
      const rowName = await page.locator('.pick-row__name').first().evaluate(start);
      for (const words of [other.locator('.other-row__name'), name, page.locator('.derived-line').first()]) expect(Math.abs((await words.evaluate(start)) - rowName)).toBeLessThan(1);
      const [tile, field] =[await box(other), await box(page.getByRole('textbox', { name: 'Another language' }))];
      expect(field.x).toBeGreaterThan(tile.x);
      expect(field.x + field.width).toBeLessThan(tile.x + tile.width);
      expect(await page.locator('.derived-line').first().evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
      await checked(page, `106-S3-languages-other-${size.width}`);
      // Everything Other does today still works: the language is added and picked.
      await page.getByRole('textbox', { name: 'Another language' }).fill('Heron');
      await tap(page, 'Add');
      await expect(page.getByRole('checkbox', { name: 'Pick Heron' })).toBeChecked();
      await page.getByRole('checkbox', { name: 'Pick Heron' }).click();
    });
    expect(done).toBe(true);
  });
}

// Purpose (106-S2, crs-13): Next before a pick. The foot's line says "kindred", in the ordinary look; a tap on Next puts
// the sign and the warning colour on it and opens the pop-up in the same words; nothing else on the page moves.
for (const { width, height, scheme, textSize } of [
  { width: 1180, height: 820, scheme: 'light', textSize: 'default' },
  { width: 1180, height: 820, scheme: 'dark', textSize: 'default' },
  { width: 375, height: 812, scheme: 'light', textSize: 'default' },
  { width: 375, height: 812, scheme: 'dark', textSize: 'default' },
  { width: 375, height: 812, scheme: 'light', textSize: 'larger' },
] as const) {
  test(`Next before a pick at ${width} (${scheme}, ${textSize} text)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, textSize === 'larger' ? { theme: scheme, textSize } : { theme: scheme });
    await pick(page, 'Kindred, then calling').click();
    await tap(page, 'Next');
    await tap(page, 'Next');
    await expect(h1(page)).toHaveText('Kindred');
    const line = page.getByRole('status', { name: 'Step status' });
    const color = () => line.evaluate((el) => getComputedStyle(el.querySelector('.warning-line') ?? el).color);
    const name = `106-S2-${width}-${scheme}${textSize === 'larger' ? '-larger' : ''}`;
    await expect(line).toHaveText('Pick a kindred first.');
    await expect(line.locator('.warning-sign')).toHaveCount(0);
    // Where Next stands on the page, whatever is scrolled.
    const nextAt = () => page.getByRole('button', { name: 'Next', exact: true }).evaluate((el) => ({ y: el.getBoundingClientRect().top + window.scrollY, height: el.getBoundingClientRect().height }));
    const [plain, next] = [await color(), await nextAt()];
    await checked(page, `${name}-before`);
    await tap(page, 'Next');
    const tip = page.locator('body > .button-tip');
    await expect(tip.getByRole('status')).toHaveText('Pick a kindred first.');
    await expect(line).toContainText('Pick a kindred first.');
    await expect(line.locator('.warning-sign')).toBeVisible();
    expect(await color()).not.toBe(plain);
    const after = await nextAt();
    expect(Math.abs(after.y - next.y)).toBeLessThan(0.5);
    expect(after.height).toBe(next.height);
    // On a phone the pop-up stands over the row above Next (#2492): it never covers a part of the sign. Clear of it, or
    // over it whole, its own round corners counted.
    if (width === 375) {
      const uncovered = await page.evaluate(() => {
        const over = document.querySelector('body > .button-tip')!;
        const tipBox = over.getBoundingClientRect();
        const radius = parseFloat(getComputedStyle(over).borderBottomLeftRadius);
        return [...document.querySelectorAll('.creation-step__hint .warning-sign *')].flatMap((part) => {
          const r = part.getBoundingClientRect();
          const [dx, dy] = [Math.max(0, tipBox.left + radius - r.left), Math.max(0, r.bottom - (tipBox.bottom - radius))];
          if (r.bottom <= tipBox.top || r.right <= tipBox.left) return [];
          return r.top >= tipBox.top && r.bottom <= tipBox.bottom && Math.hypot(dx, dy) <= radius ? [] : [`${part.tagName} ${dx} ${dy}`];
        });
      });
      expect(uncovered).toEqual([]);
    }
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/${name}-after.png` });
    // The next tap closes the pop-up (on a phone it stands over the line); the sign stays on the line.
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(line.locator('.warning-sign')).toBeVisible();
    await checked(page, `${name}-closed`);
  });
}

// Purpose: long names and Larger text cut no word and take no control under 44 px, on a tablet and on a phone. The rows'
// words are made long on the page itself, so every step has them.
for (const width of [1180, 375]) {
  test(`long names and Larger text at ${width}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 820 });
    await open(page, { textSize: 'larger' });
    await walk(page, async (step) => {
      await page.evaluate(() => {
        const last = (el: Element) => [...el.childNodes].reverse().find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        const row = document.querySelector('.creation-step .pick-row__name')!;
        const words = last(row)!;
        (window as unknown as { was: [ChildNode, string] }).was = [words, words.textContent!];
        words.textContent = 'Lanternkeepers of the Outermost Drowned Causewaystones';
      });
      await checked(page, step === 'class' || step === 'languages' ? `106-long-${step}-${width}` : null);
      await page.evaluate(() => {
        const [node, words] = (window as unknown as { was: [ChildNode, string] }).was;
        node.textContent = words;
      });
    });
  });
}
