// The book's bold, italic and underlined words on the screen (#2366; Francis, 28 Dec 2026: a text keeps the source's
// formatting exactly), in a real browser on the invented jetty (`&bookRows=marks`) and on a player's card alone
// (`?placeCard=marks`: the players' read sends them from #2367). In plain words:
//   * bold is the book face's 700 and italic its own italic face, never one the browser slants;
//   * the book's underline is solid and in the ink; a link's is dotted and in the accent, and a link in underlined words
//     shows both, apart;
//   * a link inside a style is still a tap, over its row's own; the rest of the row opens what the row opens;
//   * on a player's card the same words, and nothing in them to tap;
//   * nothing is cut or scrolls sideways, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openGmCard(page: Page) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=marks');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.book-rows');
}

/** How the words of each style are drawn, and how the words round them are. */
const drawnIn = (rows: Locator) =>
  rows.evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--accent)';
    el.appendChild(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    const all = (selector: string) => [...el.querySelectorAll(selector)].map((one) => getComputedStyle(one));
    return {
      bold: [...new Set(all('b').map((s) => s.fontWeight))],
      italic: [...new Set(all('i').map((s) => s.fontStyle))],
      under: [...el.querySelectorAll('u')].map((u) => {
        const style = getComputedStyle(u);
        return { line: `${style.textDecorationLine} ${style.textDecorationStyle}`, ink: style.textDecorationColor === getComputedStyle(u.closest('p, li, td')!).color, accent: style.textDecorationColor === accent };
      }),
      links: [...el.querySelectorAll('.link-in-text')].map((link) => {
        const style = getComputedStyle(link);
        const book = link.closest('u');
        return { line: style.textDecorationStyle, accent: style.color === accent, apart: !book || parseFloat(style.textUnderlineOffset) - parseFloat(getComputedStyle(book).textUnderlineOffset) >= 3 };
      }),
      faces: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Bitter' && f.style === 'italic' && f.status === 'loaded').map((f) => f.weight),
    };
  });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the book's own styles (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      test('on the GM’s card', async ({ page }) => {
        const rows = await openGmCard(page);
        const drawn = await drawnIn(rows);
        expect(drawn.bold).toEqual(['700']);
        expect(drawn.italic).toEqual(['italic']);
        expect([...new Set(drawn.faces)].sort()).toEqual(['400', '700']);
        expect(drawn.under.length).toBeGreaterThan(6);
        for (const under of drawn.under) expect(under).toEqual({ line: 'underline solid', ink: true, accent: false });
        expect(drawn.links.length).toBeGreaterThan(5);
        for (const link of drawn.links) expect(link).toEqual({ line: 'dotted', accent: true, apart: true });
        await expect(rows).not.toContainText('[[');
        await page.screenshot({ path: `test-results/layout-screens/book-marks-gm-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('on a player’s card', async ({ page }) => {
        await page.goto('/layout.html?placeCard=marks');
        const card = page.getByRole('region', { name: /^Where you are: / });
        await card.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const drawn = await drawnIn(card.locator('.book-rows'));
        expect(drawn.bold).toEqual(['700']);
        expect(drawn.italic).toEqual(['italic']);
        for (const under of drawn.under) expect(under).toEqual({ line: 'underline solid', ink: true, accent: false });
        expect(drawn.under.length).toBeGreaterThan(5);
        await expect(card.getByRole('link')).toHaveCount(0);
        await expect(card).not.toContainText('[[');
        await page.screenshot({ path: `test-results/layout-screens/book-marks-player-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

test.describe('a style and the taps', () => {
  test.use({ viewport: { width: 375, height: 820 }, reducedMotion: 'reduce' });

  // Purpose: in the danger's box a link inside bold words takes its own tap; bold words with no link leave the tap to the box.
  test('a link in bold words opens its entry, the box still opens the encounter', async ({ page }) => {
    const rows = await openGmCard(page);
    const danger = rows.locator('.book-rows__box').filter({ hasText: 'Danger.' });
    const crabs = danger.getByRole('link', { name: 'tide crabs' });
    const under = async (one: Locator) => {
      // To the middle of the screen: the phone's tabs lie over its foot, where a word can stand and still count as in view.
      await one.evaluate((word) => word.scrollIntoView({ block: 'center' }));
      const at = (await one.boundingBox())!;
      return page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.className ?? '', [at.x + at.width / 2, at.y + at.height / 2]);
    };
    expect(await under(crabs)).toBe('link-in-text');
    expect(await under(danger.locator('u').first())).toBe('book-rows__tap');
    await crabs.click();
    await expect(page.getByRole('dialog')).toContainText('A clicking shore scavenger.');
  });
});

// Purpose: the rule's own words, open over the page, print the same styles.
test('a rule’s words keep the book’s styles', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const rows = await openGmCard(page);
  await rows.getByRole('button', { name: 'Open the rule: Black water' }).click();
  await page.getByRole('button', { name: 'Black water rule' }).click();
  const rule = page.locator('.rule-text');
  await expect(rule.locator('b').first()).toHaveCSS('font-weight', '700');
  await expect(rule.locator('i')).toHaveText(['the cold', 'Breath']);
  await expect(rule.locator('u')).toHaveText(['save', 'rope']);
  await page.screenshot({ path: 'test-results/layout-screens/book-marks-rule-1180-light.png' });
  expect(await layoutProblems(page)).toEqual([]);
});
