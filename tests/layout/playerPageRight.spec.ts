// The new Player tab's right (#1837; docs/specs/player-tab.md, "The right"; page 99, 99-P3 to P7, P32, P33, Q3, Q4, Q19,
// approved 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&pinned=…`, layoutPlayerPage.ts), at
// five widths, in light and dark. What it checks, in plain words:
//   1. The star line, then the pinned tiles two across, 48 px or more, then the three groups; with nothing pinned the
//      groups alone.
//   2. Each group opens its three tiles under the row, whole on the screen, clear of a phone's tab bar; the groups'
//      icons are plum, coral and blue, the small ones in their group's colour (std-24, #2455), and the open group alone
//      has the picked wash (#2452).
//   3. An unavailable tile is flat and edged, and its tap says why in the middle of a tablet.
//   4. Long names, larger text, and each sheet a tile opens keep inside the screen: no sideways scroll, targets of 44 px,
//      axe clean. Each is saved as a picture.
//   5. Turning a tablet keeps the open group.
//   6. A pinned skill shows its whole roll, or its short form only where its name would wrap beside the whole one, from
//      the first frame drawn, at each width and in larger text (#2532).
//   7. The pinned details stand at the bottom of the left (Francis, 29 Dec 2026): under the level and the load where the
//      page has two columns, right after the left's rows where it has one, with long words and in larger text too.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.page-groups')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** From the page's start, every form of a pinned check that a person sees, looked at last thing before each frame is drawn. */
async function watchForms(page: Page) {
  await page.addInitScript(() => {
    const seen: Record<string, string[]> = ((window as unknown as { seen: Record<string, string[]> }).seen = {});
    const look = () => {
      for (const tile of document.querySelectorAll('.pinned-tile--check')) {
        const figure = tile.querySelector(':scope > .pinned-check__figure')!;
        if (getComputedStyle(figure).visibility === 'hidden' || figure.getBoundingClientRect().width === 0) continue;
        const forms = (seen[tile.getAttribute('aria-label')!] ??= []);
        if (forms.at(-1) !== figure.textContent) forms.push(figure.textContent!);
      }
    };
    const frame = () => {
      // A new observer answers in this frame, after the tiles' own and before the paint.
      const last = new ResizeObserver(() => {
        last.disconnect();
        look();
      });
      last.observe(document.documentElement);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

const formsSeen = (page: Page) => page.evaluate(() => Object.entries((window as unknown as { seen: Record<string, string[]> }).seen));

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const group = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const boxes = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), width, height })));

/** A token's colour as the browser computes it. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`the Player tab's right (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: 99-P4 to P6 and 99-Q3, Q4: what is pinned, then each group open in turn.
      test('the star line, the pinned tiles and each group open', async ({ page }) => {
        await openPage(page, 'p1=skills&away=1&pinned=1');
        const line = (await page.getByRole('heading', { name: 'Pinned' }).boundingBox())!;
        const tiles = await boxes(page, '.star-line + .pinned-tiles > .pinned-tile');
        expect(tiles).toHaveLength(4);
        expect(tiles[0]!.y).toBeGreaterThanOrEqual(line.y + line.height);
        expect([tiles[1]!.y, tiles[3]!.y]).toEqual([tiles[0]!.y, tiles[2]!.y]);
        for (const t of tiles) expect(t.height).toBeGreaterThanOrEqual(48);
        const groups = (await page.locator('.page-groups').boundingBox())!;
        expect(groups.y).toBeGreaterThanOrEqual(tiles[3]!.y + tiles[3]!.height);
        const tints = [];
        for (const icon of await allOf(page.locator('.page-groups .raised-tile__icon > svg'), { atLeast: 3 })) tints.push(await icon.evaluate((el) => getComputedStyle(el).color));
        expect(tints).toEqual([await colourOf(page, '--sky-plum'), await colourOf(page, '--sky-coral'), await colourOf(page, '--info')]);
        for (const [name, tint] of [
          ['Character', '--sky-plum'],
          ['Domain', '--sky-coral'],
          ['Rules', '--info'],
        ] as const) {
          await group(page, name).click();
          const small = page.locator('.page-groups .open-tiles');
          await expect(small).toHaveCount(1);
          await expect(small).toBeInViewport({ ratio: 1 });
          if (phone) {
            const bar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
            const shown = (await small.boundingBox())!;
            expect(shown.y + shown.height).toBeLessThanOrEqual(bar.y);
          }
          await expect(group(page, name)).toHaveCSS('background-color', await colourOf(page, '--selected'));
          for (const other of ['Character', 'Domain', 'Rules'].filter((n) => n !== name)) await expect(group(page, other)).toHaveCSS('background-color', await colourOf(page, '--tile-fill'));
          await expect(page.locator('.pinned-tile').first()).toHaveCSS('background-color', await colourOf(page, '--tile-fill'));
          // The Purse has its coin's metal, not its group's colour: standardLookPages.spec.ts.
          for (const small1 of await allOf(small.locator('.raised-tile').filter({ hasNotText: 'Purse' }), { atLeast: 2 })) {
            const none = (await small1.getAttribute('aria-disabled')) === 'true';
            await expect(small1.locator('.raised-tile__icon')).toHaveCSS('color', await colourOf(page, none ? '--muted' : tint));
          }
          await save(page, `player-right-${name.toLowerCase()}-${at}`);
          await clean(page);
        }
      });

      // Purpose 7.
      for (const text of ['standard', 'larger'] as const) {
        test(`the pinned details at the bottom of the left (${text} text)`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem('grimoire.textSize', value), text);
          await openPage(page, 'p1=details&away=1&pinned=details');
          const [box] = await boxes(page, '.pinned-tiles[aria-label="Pinned details"]');
          const [foot] = await boxes(page, '.player-page__foot');
          const [groups] = await boxes(page, '.page-groups');
          const [light] = await boxes(page, '.player-page__light-movement');
          const tiles = await boxes(page, '[aria-label="Pinned details"] > .pinned-tile');
          expect(tiles).toHaveLength(6);
          for (const t of tiles) expect(t.height).toBeGreaterThanOrEqual(48);
          expect([tiles[1]!.y, tiles[3]!.y, tiles[5]!.y]).toEqual([tiles[0]!.y, tiles[2]!.y, tiles[4]!.y]);
          if (size.width >= 1024) {
            expect(box!.x).toBe(foot!.x);
            expect(Math.abs(box!.y - (foot!.y + foot!.height + 12))).toBeLessThanOrEqual(1);
            expect(box!.x + box!.width).toBeLessThan(groups!.x);
          } else {
            expect(Math.abs(light!.y - (box!.y + box!.height + 12))).toBeLessThanOrEqual(1);
          }
          const spills = await page.locator('.pinned-tile').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
          expect(spills).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/player-left-details-${text}-${at}.png`, fullPage: true });
          await clean(page);
        });
      }

      // Purpose 1, 3: 99-P3 and 99-Q19 with nothing pinned; 99-P32 and P33, a tap on a grey tile.
      test('nothing pinned, and a tile with nothing behind it', async ({ page }) => {
        await openPage(page, 'p1=1');
        await expect(page.locator('.star-line, .pinned-tiles')).toHaveCount(0);
        await group(page, 'Rules').click();
        const magic = group(page, 'Magic');
        await expect(magic).toHaveCSS('box-shadow', 'none');
        await expect(magic).toHaveCSS('border-top-style', 'solid');
        await expect(magic).toHaveCSS('color', await colourOf(page, '--muted'));
        await save(page, `player-right-nothing-${at}`);
        await clean(page);
        // Playwright waits for a control that is not aria-disabled; the tap itself is an ordinary one.
        await magic.click({ force: true });
        const said = page.getByRole('dialog', { name: 'Magic' });
        await expect(said).toContainText('Brannoch Fenward has no magic.');
        if (!phone) {
          const card = (await said.boundingBox())!;
          expect(Math.abs(card.x + card.width / 2 - size.width / 2)).toBeLessThanOrEqual(2);
        }
        await save(page, `player-right-grey-${at}`);
        await clean(page);
      });

      // Purpose 4: long names and long words, then the app's larger text.
      test('long names, and larger text', async ({ page }) => {
        await openPage(page, 'p1=skills&pinned=long');
        await page.locator('.star-line + .pinned-tiles').scrollIntoViewIfNeeded();
        await group(page, 'Domain').click();
        await save(page, `player-right-long-${at}`);
        await clean(page);
        await page.evaluate(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=skills&pinned=long');
        await group(page, 'Domain').click();
        await save(page, `player-right-larger-${at}`);
        // No word of a tile is cut or runs over the next one.
        const spills = await page.locator('.pinned-tile, .page-groups .raised-tile').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
        expect(spills).toEqual([]);
        await clean(page);
      });

      // Purpose 6 (Francis, 29 Dec 2026: "use A, except where text would go to two lines, then use B").
      for (const text of ['standard', 'larger'] as const) {
        test(`each pinned skill's roll, whole where its name keeps one line (${text} text)`, async ({ page }) => {
          await page.addInitScript((size) => localStorage.setItem('grimoire.textSize', size), text);
          await watchForms(page);
          await openPage(page, 'p1=skillbook&pinned=checks');
          await page.locator('.pinned-tiles').scrollIntoViewIfNeeded();
          const tiles = await page.locator('.pinned-tile--check').evaluateAll((all) =>
            all.map((tile) => {
              const lines = (el: Element) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                return new Set([...range.getClientRects()].map((r) => Math.round(r.y))).size;
              };
              const name = tile.querySelector('.pinned-check__name')!;
              const [wholeName, , whole] = [...tile.querySelectorAll('.pinned-check__ruler > *')].map((el) => el.getBoundingClientRect().width);
              const room = tile.querySelector('.pinned-check__ruler')!.getBoundingClientRect().width;
              const shown = tile.querySelector(':scope > .pinned-check__figure')!;
              return { label: tile.getAttribute('aria-label')!, dice: shown.querySelector('.die-glyph--d100') !== null, shown: shown.textContent, nameLines: lines(name), figureHeight: shown.getBoundingClientRect().height, fits: wholeName! + 8 + whole! + 1 <= room, wideAsWhole: Math.abs(shown.getBoundingClientRect().width - whole!) < 1 };
            }),
          );
          expect(tiles.map((t) => t.label)).toEqual(['Hark, 6 or more on d6, 4+ when wading', 'Climb, 35%', 'Sound the water, 9 or more on d12', 'Forage, 2-in-6']);
          for (const t of tiles) {
            // One word is never broken, in larger text on a phone too ("Forage" beside "2-in-6").
            if (t.fits || !t.label.startsWith('Sound')) expect(t.nameLines, t.label).toBe(1);
            expect(t.wideAsWhole || !t.fits, t.label).toBe(true);
          }
          expect(tiles[0]!.shown).toBe(tiles[0]!.fits ? '6+ on 1d6' : '6+');
          expect(tiles[2]!.shown).toBe(tiles[2]!.fits ? '9+ on 1d12' : '9+');
          // A percent has its two dice where the line stays whole, and stands alone where it would not (#2555).
          expect(tiles[1]!.dice).toBe(tiles[1]!.fits);
          if (size.width === 1180 && text === 'standard') expect([tiles[0]!.shown, tiles[2]!.shown]).toEqual(['6+ on 1d6', '9+']);
          expect(await formsSeen(page)).toEqual(tiles.map((t) => [t.label, [t.shown]]));
          await save(page, `player-right-checks-${text}-${at}`);
          await clean(page);
        });
      }

      // Purpose 4: what each tile opens. (A pop-up opened from inside a book: playerPageDetails.spec.ts, its link.)
      // Six pop-ups, each pictured and checked in full: 12 s on a quick machine, over 30 s on a slow one of GitHub's.
      test('the sheets the tiles open', async ({ page }) => {
        test.setTimeout(60_000);
        await openPage(page, 'p1=skills&pinned=1');
        for (const [parent, name, dialog] of [['Character', 'Skills', 'Skills'], ['Character', 'Abilities', 'Abilities'], ['Character', 'Details', 'Details'], ['Domain', 'Purse', 'Purse'], ['Rules', 'Notes', 'Notes'], ['Rules', 'Reference', 'Reference']] as const) {
          if ((await group(page, parent).getAttribute('aria-expanded')) === 'false') await group(page, parent).click();
          await group(page, name).click();
          await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
          await save(page, `player-right-sheet-${name.toLowerCase()}-${at}`);
          await clean(page);
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
      });
    });
  }
}

// Purpose 6, on a first visit: the book's font comes after the page, and until then the words are narrower. The roll shows
// once, in the form that fits the font. (The page is opened by its address: this file's `goto` waits for the fonts.)
test("a pinned skill's roll shows in one form when the font is late", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.route('**/*.woff2', async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await watchForms(page);
  await page.evaluate((url) => window.location.assign(url), `${baseURL}/layout.html?as=player&new=player&p1=skillbook&pinned=checks`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.pinned-tile--check')).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.pinned-check__figure--waits')).toHaveCount(0);
  await expect.poll(() => formsSeen(page)).toEqual([
    ['Hark, 6 or more on d6, 4+ when wading', ['6+ on 1d6']],
    ['Climb, 35%', ['35%']],
    ['Sound the water, 9 or more on d12', ['9+']],
    ['Forage, 2-in-6', ['2-in-6']],
  ]);
});

// Purpose 5: the page has one column when a tablet stands upright and two on its side; the open group stays open.
test('turning the tablet keeps the open group', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openPage(page, 'p1=1');
  await group(page, 'Domain').click();
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator('.player-page__columns')).toHaveCount(0);
  await expect(group(page, 'Purse')).toBeVisible();
  await expect(group(page, 'Domain')).toHaveAttribute('aria-expanded', 'true');
});
