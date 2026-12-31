// The book format's one look in a real browser (spec docs/specs/creation-entry-format.md, CEF1, #704; rulings cef-2,
// cef-7, cef-10, cef-11 and page 70's findings 1, 2 and 4; docs/design/mockups/december/70-creation-entry-format-sitting-a.html,
// frames A1, D1 to D4 and F1 to F5, approved 2026-12-06). Two entries: a class's, opened on creation's Class step in the
// creation world (?as=new&creation=full: the Lantern Warden; beside the step on a wide screen, the sheet from the foot on
// a phone), and a save's pop-up you only read on the Player tab (?as=player&p1=1). At 1180 × 820, 1440 × 900 and
// 375 × 812, light and dark. Purposes, in plain words:
//   1. The name is Bitter 700 in its own case, with no letter-spacing, in the book label's colour, 24 px.
//   2. Sub-headings are 700 at 20 px, in ink in light and the muted colour in dark.
//   3. Labelled lines sit 8 px apart; 8 px under the head row, also when the name takes two lines, with ✕ level with
//      the name's first line.
//   4. No rule over Pick's foot; a pop-up you only read has no foot (onp-5).
//   5. The page's layout checks (44 px targets 8 px apart, no sideways scroll) and axe find nothing.
// It saves pictures in test-results/layout-screens for sitting C to set beside page 70. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';
const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
/** An entry's name: a pop-up's one title (#2321), or the book's heading in the panel beside a step. */
const NAME = '.dialog__title, .book-heading';
const LONG_NAME = 'Warden of the Drowned Lantern Fen, Keeper of the Nine Causeways and the Reed Gate';

async function open(page: Page, url: string, width: number, height: number, scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(url);
}

/** The Lantern Warden's entry on creation's Class step, once it has come to rest. */
async function classEntry(page: Page, width: number, height: number, scheme: Scheme): Promise<Locator> {
  await open(page, '/layout.html?as=new&creation=full', width, height, scheme);
  const h1 = page.getByRole('heading', { level: 1 }).first();
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1).toHaveText('Class');
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Lantern Warden', exact: true }).click();
  const entry = page.locator('aside.entry-panel[aria-label="Lantern Warden"], [role=dialog][aria-label="Lantern Warden"]');
  await settled(entry);
  return entry;
}

/** A save's pop-up on the Player tab, a pop-up you only read. */
async function savePopUp(page: Page, width: number, height: number, scheme: Scheme): Promise<Locator> {
  await open(page, '/layout.html?as=player&p1=1', width, height, scheme);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  const tile = page.getByRole('button', { name: /: where it comes from$/ }).filter({ hasText: 'Mire' }).first();
  await tile.scrollIntoViewIfNeeded();
  await tile.click();
  const dialog = page.getByRole('dialog').last();
  await settled(dialog);
  return dialog;
}

async function settled(box: Locator) {
  await expect(box).toBeVisible();
  await box.evaluate(() => document.fonts.ready);
  await box.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
}

/** The name's look, and the colours the tokens give inside the card (read through a probe, so no value is copied). */
async function nameLook(card: Locator) {
  return card.locator(NAME).evaluate((name) => {
    const token = (t: string) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${t})`;
      name.parentElement!.appendChild(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    };
    const s = getComputedStyle(name);
    return { weight: s.fontWeight, transform: s.textTransform, spacing: s.letterSpacing, size: parseFloat(s.fontSize), family: s.fontFamily, colour: s.color, label: token('--book-label') };
  });
}

/** Each sub-heading's weight, size and colour, beside ink's and muted's in the card. */
async function subheadLooks(card: Locator) {
  return card.locator('.book-subhead').evaluateAll((heads) =>
    heads.map((h) => {
      const token = (t: string) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${t})`;
        h.parentElement!.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      };
      const s = getComputedStyle(h);
      return { weight: s.fontWeight, size: parseFloat(s.fontSize), colour: s.color, ink: token('--ink'), muted: token('--muted') };
    }),
  );
}

/** The room under the head row, and between each labelled line and the next one after it. */
async function spacing(card: Locator) {
  return card.evaluate((el) => {
    const head = el.querySelector(':scope > .entry-panel__head, :scope > .dialog__head')!;
    const next = head.nextElementSibling!.getBoundingClientRect();
    const lines = [...el.querySelectorAll(':scope > .book-line')];
    const between = lines
      .map((line, i) => (line.nextElementSibling === lines[i + 1] && lines[i + 1] ? lines[i + 1]!.getBoundingClientRect().top - line.getBoundingClientRect().bottom : null))
      .filter((n): n is number => n !== null);
    const title = head.querySelector('.dialog__title, .book-heading')!;
    const ts = getComputedStyle(title);
    const firstLine = title.getBoundingClientRect().top + parseFloat(ts.paddingTop) + parseFloat(ts.lineHeight) / 2;
    const close = head.querySelector('.close-button')!.getBoundingClientRect();
    return {
      under: next.top - head.getBoundingClientRect().bottom,
      between,
      lines: Math.round((title.getBoundingClientRect().height - parseFloat(ts.paddingTop)) / parseFloat(ts.lineHeight)),
      closeOffLine: Math.abs(close.top + close.height / 2 - firstLine),
    };
  });
}

/** The foot's top rule, whether the pop-up's words go on under it (it then has the rule), and the buttons in it. */
async function foot(card: Locator) {
  return card.locator('.entry-panel__foot, .dialog__actions').evaluate((f) => ({
    scrolls: f.closest('.dialog--overflows') !== null,
    rule: getComputedStyle(f).borderTopStyle,
    ruleWidth: parseFloat(getComputedStyle(f).borderTopWidth),
    buttons: [...f.querySelectorAll('button')].map((b) => b.textContent),
    right: f.getBoundingClientRect().right - f.querySelector('button')!.getBoundingClientRect().right,
  }));
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: a class's entry reads in the new look (cef-2, findings 1, 2 and 4, cef-7), a two-line name keeps its
    // 8 px with ✕ level with its first line, and the screen passes the layout and accessibility checks (A1, D1, F2, F3).
    test(`a class's entry in the book's one look (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const entry = await classEntry(page, size.width, size.height, scheme);
      const name = await nameLook(entry);
      expect(name.weight).toBe('700');
      expect(name.transform).toBe('none');
      expect(name.spacing).toBe('normal');
      expect(name.size).toBe(24);
      expect(name.family).toContain('Bitter');
      expect(name.colour).toBe(name.label);
      const heads = await subheadLooks(entry);
      expect(heads.length).toBeGreaterThan(0);
      for (const h of heads) {
        expect(h.weight).toBe('700');
        expect(h.size).toBe(20);
        expect(h.colour).toBe(scheme === 'light' ? h.ink : h.muted);
      }
      const room = await spacing(entry);
      expect(room.under).toBeCloseTo(8, 0);
      expect(room.between.length).toBeGreaterThan(1);
      for (const gap of room.between) expect(gap).toBeCloseTo(8, 0);
      expect(room.closeOffLine).toBeLessThanOrEqual(2);
      const end = await foot(entry);
      // On a phone the entry is longer than its sheet: its foot is the pop-up's own (#2402), with the thin line over it.
      expect(end.ruleWidth === 0 || end.rule === 'none').toBe(!end.scrolls);
      expect(end.scrolls).toBe(size.width < 700);
      expect(end.buttons).toEqual(['Pick']);
      expect(end.right).toBeLessThan(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/70-A1-class-entry-${size.width}-${scheme}.png` });
      // F3: a name that takes two lines keeps 8 px under it, ✕ level with its first line.
      await entry.locator(NAME).evaluate((h, long) => (h.textContent = long), LONG_NAME);
      const two = await spacing(entry);
      expect(two.lines).toBeGreaterThanOrEqual(2);
      expect(two.under).toBeCloseTo(8, 0);
      expect(two.closeOffLine).toBeLessThanOrEqual(2);
      // The entry now taller than the phone's sheet: the card scrolls, and the level table keeps its height (it once
      // shrank to a 3 px sliver, a tap target too small).
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/70-F3-long-name-${size.width}-${scheme}.png` });
    });

    // Purpose: a pop-up you only read takes the same name, its own case in the book label's colour, and has no foot
    // (onp-5); the screen passes the checks.
    test(`a reading pop-up's name in the one look, with no foot (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const dialog = await savePopUp(page, size.width, size.height, scheme);
      const name = await nameLook(dialog);
      expect(name.weight).toBe('700');
      expect(name.transform).toBe('none');
      expect(name.spacing).toBe('normal');
      expect(name.colour).toBe(name.label);
      await expect(dialog.locator('.entry-panel__foot, .dialog__actions')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await dialog.screenshot({ path: `test-results/layout-screens/70-G-reading-popup-${size.width}-${scheme}.png` });
    });
  }
}
