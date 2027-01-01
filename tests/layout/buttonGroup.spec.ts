// The button group (la-4; LA2 of docs/specs/look-of-the-app.md; page 79, 79-4 G2, approved 2026-12-09), in a real
// browser on the gallery's `button-group` section, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * a group's buttons share one height (the tallest) and one width, 8 px apart, each at least 44 px;
//   * one button alone keeps its own width, and shares the row once a second comes in before it;
//   * an icon stands beside its word, on the same line, never over it;
//   * a count stands outside the group, after it, and overlaps no button;
//   * no button's words are cut; on a phone, words that don't fit one row turn the group into the list, one button
//     under another, the row's whole width, in reading order;
//   * a font that comes late does not leave a group in the list when its words fit the row.
// The whole gallery's pictures and accessibility checks are gallery.spec.ts's.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';

const specimen = (page: Page, caption: string) =>
  page.locator('#button-group .gallery__specimen').filter({ has: page.getByText(caption, { exact: true }) });

const boxes = async (page: Page, caption: string) => {
  const group = specimen(page, caption).locator('.button-group').first();
  await expect(group).toBeVisible();
  return Promise.all((await group.locator('button').all()).map(async (b) => (await b.boundingBox())!));
};

// Purpose: the order in which the fonts come does not choose the shape (#2770). Each group is first drawn in a wide
// stand-in font; once the real font is in, a group is the list only where its words do not fit its row.
test.describe('the button group when the font comes late (phone)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  const file = (name: string, as: string) => `url('/node_modules/@fontsource/${name}.woff2?${as}')`;

  for (const late of ['held back from the start', 'after the browser said that its fonts were in'] as const) {
    const held = late === 'held back from the start';
    (held ? test : test.fails)(`a group that gave up on its row in the stand-in font tries it again in the real one, ${late}`, async ({ page }) => {
      const gate = () => {
        let open = () => {};
        const opened = new Promise<void>((done) => (open = done));
        return { open, opened };
      };
      const [app, fonts] = [gate(), gate()];
      await page.route('**/src/gallery/main.tsx*', async (route) => {
        await app.opened;
        await route.continue();
      });
      await page.route(/\.woff2?$/, async (route) => {
        if (!held) return route.abort();
        await fonts.opened;
        await route.continue();
      });
      // Not awaited: `goto` waits for the fonts, which this test holds back or refuses.
      const opened = page.goto('/gallery.html?theme=light').catch(() => null);
      await page.locator('#root').waitFor({ state: 'attached' });
      // Georgia, the stand-in that the app's typefaces name, drawn twice as wide on every machine and there from the start.
      await page.addStyleTag({
        content: `@font-face { font-family: Georgia; src: ${file('bitter/files/bitter-latin-700-normal', 'stand-in')}; size-adjust: 200%; }`,
      });
      await page.evaluate(() => document.fonts.load('16px Georgia'));
      app.open();
      const first = specimen(page, 'G2: three small buttons, one height, equal widths').locator('.button-group');
      // The gallery draws late here, and nothing above waited for it.
      await expect(first).toHaveClass(/button-group--list/, { timeout: 20_000 });
      fonts.open();
      await opened;
      if (!held) {
        await page.evaluate(() => document.fonts.ready);
        await expect(first).toHaveClass(/button-group--list/);
        await page.addStyleTag({
          // The two faces that the groups' words are drawn in.
          content: [
            `@font-face { font-family: 'EB Garamond'; font-weight: 600; src: ${file('eb-garamond/files/eb-garamond-latin-600-normal', 'late')}; }`,
            `@font-face { font-family: Bitter; font-weight: 700; src: ${file('bitter/files/bitter-latin-700-normal', 'late')}; }`,
          ].join('\n'),
        });
      }
      // Every group whose shape is not the one its words ask for, in the font that is drawn now.
      const wrong = () =>
        page.locator('.button-group').evaluateAll((all) =>
          all.flatMap((group) => {
            const listed = group.classList.contains('button-group--list');
            group.classList.remove('button-group--list');
            const cut = [...group.children].some((button) => button.scrollWidth > button.clientWidth + 1);
            group.classList.toggle('button-group--list', listed);
            return listed === cut ? [] : [`${group.textContent}: ${listed ? 'list' : 'row'}`];
          }),
        );
      await expect.poll(wrong).toEqual([]);
      await expect(first).not.toHaveClass(/button-group--list/);
    });
  }
});

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`the button group (${size.name}, ${theme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test.beforeEach(async ({ page }) => {
        await page.goto(`/gallery.html?theme=${theme}`);
        await page.locator('#button-group').scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
      });

      // Purpose: the buttons of a group in a row share one height and one width, 8 px apart, each a 44 px target.
      test('one height, equal widths, 8 px apart, 44 px targets', async ({ page }) => {
        for (const caption of [
          'G2: three small buttons, one height, equal widths',
          'Icons beside their words',
          'A small button beside a full-size one: both take the taller height',
          'A count outside the group',
        ]) {
          const b = await boxes(page, caption);
          expect(b.length).toBeGreaterThan(1);
          const first = b[0]!;
          // On a phone an engine whose words run wider (WebKit) may make the list of a row Chromium keeps: then the
          // list's shape holds instead, one under another, 8 px apart. On a tablet the row always holds.
          const listed = await specimen(page, caption)
            .locator('.button-group')
            .first()
            .evaluate((el) => el.classList.contains('button-group--list'));
          if (size.name === 'tablet') expect(listed).toBe(false);
          for (const one of b) {
            expect(one.height).toBeGreaterThanOrEqual(44);
            expect(one.width).toBeGreaterThanOrEqual(44);
            expect(Math.abs(one.width - first.width)).toBeLessThanOrEqual(1);
            if (listed) continue;
            expect(Math.abs(one.height - first.height)).toBeLessThanOrEqual(0.5);
            expect(Math.abs(one.y - first.y)).toBeLessThanOrEqual(0.5);
          }
          b.slice(1).forEach((one, i) =>
            expect(Math.round(listed ? one.y - (b[i]!.y + b[i]!.height) : one.x - (b[i]!.x + b[i]!.width))).toBe(8),
          );
        }
      });

      // Purpose: a group with no note fills its row (79-4 G2: "fills its row in equal widths"), edge to edge.
      test('the group fills its row', async ({ page }) => {
        const stage = (await specimen(page, 'G2: three small buttons, one height, equal widths').locator('.gallery__stage').boundingBox())!;
        const inner = await specimen(page, 'G2: three small buttons, one height, equal widths')
          .locator('.gallery__stage')
          .evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight));
        const b = await boxes(page, 'G2: three small buttons, one height, equal widths');
        const last = b[b.length - 1]!;
        expect(Math.abs(last.x + last.width - b[0]!.x - (stage.width - inner))).toBeLessThanOrEqual(1);
      });

      // Purpose: a second button that comes in before one that stood alone makes a row of equal widths (Safari kept the
      // look of one alone; review of PR 2338).
      test('one alone keeps its own width; a second put in before it shares the row', async ({ page }) => {
        const caption = 'One button left standing keeps its own width';
        const group = specimen(page, caption).locator('.button-group').first();
        const row = (await group.boundingBox())!;
        expect((await boxes(page, caption))[0]!.width).toBeLessThan(row.width / 2);
        await group.evaluate((el) => {
          const second = el.firstElementChild!.cloneNode(true) as HTMLElement;
          second.textContent = 'Start the encounter';
          el.prepend(second);
        });
        const [first, last] = await boxes(page, caption);
        expect(Math.abs(first!.width - last!.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(first!.y - last!.y)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(last!.x + last!.width - first!.x - row.width)).toBeLessThanOrEqual(1);
      });

      // Purpose: an icon stands beside its word, on the same line, never above it.
      test('the icon beside its word', async ({ page }) => {
        for (const button of await allOf(specimen(page, 'Icons beside their words').locator('button'), { atLeast: 1 })) {
          const icon = (await button.locator('svg').first().boundingBox())!;
          const drawn = await button.locator('svg').first().evaluate((el) => Number(el.getAttribute('width')));
          expect(Math.abs(icon.width - drawn)).toBeLessThanOrEqual(0.5);
          const words = await button.evaluate((el) => {
            const range = document.createRange();
            const text = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())!;
            range.selectNodeContents(text);
            const r = range.getBoundingClientRect();
            return { x: r.x, y: r.y, height: r.height };
          });
          expect(icon.x + icon.width).toBeLessThanOrEqual(words.x + 0.5);
          const iconMiddle = icon.y + icon.height / 2;
          expect(iconMiddle).toBeGreaterThan(words.y);
          expect(iconMiddle).toBeLessThan(words.y + words.height);
        }
      });

      // Purpose: a count in the row stands outside the group, after it, and overlaps no button.
      test('the count outside the group', async ({ page }) => {
        const row = specimen(page, 'A count outside the group');
        const note = row.getByText('4 of 4 shown', { exact: true });
        expect(await note.evaluate((el) => el.closest('.button-group') === null)).toBe(true);
        const n = (await note.boundingBox())!;
        for (const b of await boxes(page, 'A count outside the group')) {
          const apart = n.x >= b.x + b.width || n.y >= b.y + b.height || n.x + n.width <= b.x || n.y + n.height <= b.y;
          expect(apart).toBe(true);
        }
      });

      // Purpose: no button's words are cut, and on a phone words that don't fit one row make the list, in order.
      test('nothing cut; the list in reading order', async ({ page }) => {
        const cut = await page.locator('#button-group .button-group button').evaluateAll((all) =>
          all.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
        );
        expect(cut).toEqual([]);
        const caption = "Words that don't fit one row: the list, in reading order";
        const group = specimen(page, caption).locator('.button-group').first();
        const listed = await group.evaluate((el) => el.classList.contains('button-group--list'));
        if (size.name === 'phone') expect(listed).toBe(true);
        if (!listed) return;
        const b = await boxes(page, caption);
        const g = (await group.boundingBox())!;
        expect(await group.locator('button').allTextContents()).toEqual([
          'Ask the wardens at the gate',
          'Search the drowned mill',
          'Wait for the Bog lurker',
          'Leave',
        ]);
        b.forEach((one, i) => {
          expect(Math.abs(one.width - g.width)).toBeLessThanOrEqual(1);
          const above = b[i - 1];
          if (above) expect(one.y).toBeGreaterThanOrEqual(above.y + above.height);
        });
      });

      // Purpose: a stacked button in a group takes the group's shape, its icon beside its word, never over it (la-4).
      test('a stacked button in a group: the icon beside its word', async ({ page }) => {
        const caption = "Stacked buttons take the group's shape: the icon beside the word";
        const group = specimen(page, caption).locator('.button-group').first();
        const listed = await group.evaluate((el) => el.classList.contains('button-group--list'));
        for (const button of await allOf(group.locator('button'), { atLeast: 1 })) {
          const icon = (await button.locator('svg').first().boundingBox())!;
          // The icon keeps its drawn size: a row too narrow for the icon and the words is the list, never a squeezed icon.
          const drawn = await button.locator('svg').first().evaluate((el) => Number(el.getAttribute('width')));
          expect(Math.abs(icon.width - drawn)).toBeLessThanOrEqual(0.5);
          const words = (await button.locator('span').first().boundingBox())!;
          expect(icon.x + icon.width).toBeLessThanOrEqual(words.x + 0.5);
          const iconMiddle = icon.y + icon.height / 2;
          expect(iconMiddle).toBeGreaterThan(words.y);
          expect(iconMiddle).toBeLessThan(words.y + words.height);
        }
        const b = await boxes(page, caption);
        if (!listed) expect(Math.abs(b[0]!.width - b[1]!.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(b[0]!.height - b[1]!.height)).toBeLessThanOrEqual(0.5);
      });

      // Purpose: one button left standing is no group (la-4: two or more): it keeps its own width at the row's start.
      test('one button alone keeps its own width', async ({ page }) => {
        const row = specimen(page, 'One button left standing keeps its own width');
        const stage = (await row.locator('.gallery__stage').boundingBox())!;
        const [b] = await boxes(page, 'One button left standing keeps its own width');
        expect(b!.width).toBeGreaterThanOrEqual(44);
        expect(b!.width).toBeLessThan(stage.width / 2);
      });

      // Purpose: the group's specimens as one named picture per width and theme, for sitting C beside 79-4 G2.
      test('the picture', async ({ page }) => {
        await page.locator('#button-group').screenshot({
          path: `test-results/layout-screens/79-4-G2-button-group-${size.width}-${theme}.png`,
          animations: 'disabled',
        });
      });
    });
  }
}
