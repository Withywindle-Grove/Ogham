// The Link in text on the GM's place page (pw-5, 2026-11-30; spec popups-wide, #297, Seam 2; page 55, frame 55-8 A,
// approved 2026-11-30), in a real browser on the layout page's invented river town with `&links=1`: a watch lead on
// the card and a fact in Knowledge, each naming the Heron Wardens and a Bog lurker (in the pack) and Captain Orla (not
// in it). What it checks, in plain words:
//   * each name the pack has is a link with a dotted underline in the accent, the line as thick as a control's line
//     (ff-9; page 94, frame 94-9B, approved 2026-12-18); the name it lacks is plain words;
//   * a link's tap area reaches 22 px above, below and to each side of its middle (44 × 44 px): a tap there lands on it;
//   * the line keeps its height: the fact measures the same with its links as with plain words in their place;
//   * a tap opens the named entry in the book entry pop-up;
//   * at 375 px and 1024 px, light and dark: nothing scrolls sideways, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens for sitting C to set beside 55-8 A and 94-9B; not compared pixel by pixel.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { regionTile } from './gmTiles.ts';

async function openTown(page: Page) {
  await page.goto('/layout.html?as=gm&gmTown=under&links=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/link-in-text-${name}.png`, fullPage: true });

/** Whether a tap 22 px above, below, left and right of the link's middle (just inside a 44 px box) lands on the link. */
async function tapArea(link: Locator): Promise<boolean[]> {
  return link.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    return [
      [x, y - 21.5],
      [x, y + 21.5],
      [x - 21.5, y],
      [x + 21.5, y],
    ].map(([px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      // Two links on lines next to each other share the room between them: a tap there lands on the other link,
      // which counts (the GM's 1024 px town since #1169 wraps "Heron Wardens" right above "Bog lurker").
      return !!hit && (hit === el || el.contains(hit) || (hit.closest('[role=link]') !== null && el.parentElement!.contains(hit)));
    });
  });
}

/** The line's height with its links, and with plain words in their place (a copy, measured beside it, then removed). */
async function heights(line: Locator): Promise<[number, number]> {
  return line.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[role=link]').forEach((b) => b.replaceWith(document.createTextNode(b.textContent ?? '')));
    el.after(copy);
    const both: [number, number] = [el.getBoundingClientRect().height, copy.getBoundingClientRect().height];
    copy.remove();
    return both;
  });
}

async function checkLinks(line: Locator) {
  const links = line.getByRole('link');
  await expect(links).toHaveText(['Heron Wardens', 'Bog lurker']);
  await expect(line).toContainText('under Captain Orla walk');
  for (const link of await allOf(links, { atLeast: 1 })) {
    expect(await tapArea(link)).toEqual([true, true, true, true]);
    const look = await link.evaluate((el) => {
      // The tokens as the browser resolves them here (light or dark), read off a probe beside the link.
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      probe.style.width = 'var(--line-control)';
      probe.style.display = 'block';
      el.parentElement!.appendChild(probe);
      const want = { colour: getComputedStyle(probe).color, thickness: getComputedStyle(probe).width };
      probe.remove();
      const style = getComputedStyle(el);
      return {
        line: style.textDecorationLine,
        style: style.textDecorationStyle,
        colour: style.textDecorationColor,
        thickness: style.textDecorationThickness,
        want,
      };
    });
    expect(look.line).toContain('underline');
    expect(look.style).toBe('dotted');
    expect(look.colour).toBe(look.want.colour);
    expect(look.thickness).toBe(look.want.thickness);
  }
  const [withLinks, plain] = await heights(line);
  expect(Math.abs(withLinks - plain)).toBeLessThanOrEqual(0.5);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Link in text (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: a watch lead's names are links with a dotted accent underline and a 44 × 44 px tap area on an unchanged
      // line; a tap opens the entry.
      test("a watch lead's names: dotted links, 44 px taps, the line's height kept", async ({ page }) => {
        await openTown(page);
        const watch = page.locator('.place-page__card').getByRole('group', { name: 'The watch' });
        const line = watch.locator('p', { hasText: 'By night.' });
        // Room under the page, then the line in the middle of the window: with the one-row band (pp93-1) the 1024 px
        // page scrolls only a few px, which left the line at the window's foot and the point under a link off-screen.
        // `!important`: the tablet's own room at the foot (`.gm:not(.gm--sub) .gm__main`) outranks a plain rule.
        await page.addStyleTag({ content: '.gm__main { padding-bottom: 1200px !important; }' });
        await line.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await checkLinks(line);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.scene-page')).toEqual([]);
        // The watch's own group, not the whole page: scrolled to the line, a full-page picture drew the folded strip
        // mid-page (review of PR 1381, nit 11).
        await watch.screenshot({ path: `test-results/layout-screens/link-in-text-watch-${size.width}-${scheme}.png` });
        await line.getByRole('link', { name: 'Bog lurker' }).click();
        await expect(page.getByRole('dialog', { name: 'Bog lurker' })).toBeVisible();
      });

      // Purpose: a fact in Knowledge draws its names the same way, and a tap opens the entry over the sheet.
      test("a fact's names in Knowledge: dotted links, 44 px taps, the line's height kept", async ({ page }) => {
        await openTown(page);
        await (await regionTile(page, 'Knowledge')).click();
        const sheet = page.getByRole('dialog', { name: /Knowledge/ });
        const line = sheet.getByRole('group', { name: 'Facts' }).locator('p', { hasText: 'Watch.' });
        await checkLinks(line);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, `knowledge-${size.width}-${scheme}`);
        await line.getByRole('link', { name: 'Heron Wardens' }).click();
        await expect(page.getByRole('dialog', { name: 'Heron Warden' })).toBeVisible();
      });
    });
  }
}
