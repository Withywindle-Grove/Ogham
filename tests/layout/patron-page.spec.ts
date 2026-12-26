// The patron's page on the app's own screen (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F1 to F6, F8 and
// Q21, approved 2026-12-23). The world is layout.html's ?magic=1&embers=divine&magicTab=1&patronPage=1 (Wren serves Old
// Mother Sedge), &patronPage=long (a long name, a word that cannot break, many parts, 0 and 999) and &patronPage=empty
// (a patron with no words); &patron=displeased for disfavour. At 1440, 1180, 1024, 820 and 375 px, light and dark.
// Purposes, each a plain sentence:
//   1. The tile opens the book: the name in the book's red, the standing beside it (under it on a phone), the pack's
//      words with no raw link mark, the first part on the left page and the last on the right, the source at the end.
//   2. The chevron turns to the next leaf, which opens with its own name, and back; a phone has one scroll and no chevron.
//      The next leaf's name and its first heading stand together on the left page (Safari left the name there alone).
//   3. In disfavour the standing opens Why, Penalty and To atone over the rule; in favour the rule alone.
//   4. For a player and for the GM a prayer's name opens the spell over the page, with no Cast, and the rule's name opens
//      the standing (#2143).
//   5. A patron with no words is a small card with its name and its standing.
//   6. Long words, 0 and 999, and larger text: every part can be reached by the chevrons, whole, on its page.
//   7. On each: 44 px targets inside the book, nothing sideways, the ✕ free, and the page's own checks find nothing.
//   8. A thing the words name opens its entry over the page.
//   9. The GM's standing keeps the rule behind the open book, which opens it in a card over the standing.
//   10. A prayer that an item's notes name opens the same pop-up over the item's sheet, with no Cast (#2143).
// Each run saves its pictures (`layout-screens/2136-<frame>-<width>-<scheme>.png`). Every name is invented.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound, type Scheme } from './openBookScreen.ts';
import { openTab } from './playerTabs.ts';

const NAME = 'Old Mother Sedge';

interface World {
  scheme?: Scheme;
  as?: 'player' | 'gm';
  page?: '1' | 'long' | 'empty';
  displeased?: boolean;
  larger?: boolean;
}

const atRest = (card: Locator) => card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

async function openPatron(page: Page, { scheme = 'light', as = 'player', page: flag = '1', displeased = false, larger = false }: World = {}): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=${as}&magic=1&embers=divine&magicTab=1&patronPage=${flag}${displeased ? '&patron=displeased' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  if (as === 'gm') {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: /^Open Wren.*magic$/ }).click();
  } else await openTab(page, 'Magic');
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Patron/ }).click();
  const book = page.getByRole('dialog', { name: NAME });
  await expect(book).toBeVisible();
  await expect(standing(book)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the patron’s page');
  await atRest(book);
  return book;
}

const standing = (book: Locator) => book.getByRole('button', { name: /^(Favoured|Disfavoured)$/ });

/** Which page of the opening each of the words' lines stands on, and any line that is cut or off the page. */
const pagesOf = (book: Locator) =>
  book.locator('.open-book__columns').evaluate((el) => {
    const frame = el.getBoundingClientRect();
    const fold = frame.left + frame.width / 2;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const shown: { text: string; page: 'left' | 'right' }[] = [];
    const cut: string[] = [];
    while (walk.nextNode()) {
      // A wide table moves in its own frame, so its cells may lie past the page.
      if (walk.currentNode.parentElement!.closest('.book-table__box')) continue;
      const text = walk.currentNode.textContent!.trim();
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.right <= frame.left || r.left >= frame.right) continue;
        shown.push({ text, page: r.left < fold ? 'left' : 'right' });
        if (r.left < frame.left || r.right > frame.right || r.top < frame.top || r.bottom > frame.bottom || (r.left < fold && r.right > fold)) cut.push(text);
      }
    }
    return { shown, cut };
  });

/** A pop-up over the page: its targets, its edges and the page's checks. */
async function soundCard(page: Page, card: Locator) {
  await atRest(card);
  const box = (await card.getByRole('button', { name: 'Close' }).boundingBox())!;
  expect(Math.round(Math.min(box.width, box.height)), 'the ✕ is 44 px').toBeGreaterThanOrEqual(44);
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing sideways').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const size of SIZES) {
  const phone = size.width < 700;
  for (const scheme of SCHEMES) {
    const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2136-${name}-${size.width}-${scheme}.png`, animations: 'disabled' });

    test.describe(`${size.width} ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1, 2, 3, 7. In favour: the page, its next leaf and the rule (${size.width}, ${scheme})`, async ({ page }) => {
        const book = await openPatron(page, { scheme });
        const name = book.getByRole('heading', { name: NAME, exact: true });
        const [drawn, wanted] = await name.evaluate((el) => {
          const probe = document.createElement('span');
          probe.style.color = 'var(--book-label)';
          el.append(probe);
          const colours = [getComputedStyle(el).color, getComputedStyle(probe).color];
          probe.remove();
          return colours;
        });
        expect(drawn, 'the name is the book’s red').toBe(wanted);
        const [nameBox, chipBox] = [(await name.boundingBox())!, (await standing(book).boundingBox())!];
        if (phone) expect(chipBox.y, 'the standing stands under the name').toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
        await expect(book).toContainText('Garb: A grey shawl, worn from the first day.');
        await expect(book).not.toContainText('[[');
        await sound(page, book);
        await picture(page, phone ? 'Q21' : 'F1');

        if (phone) {
          await expect(book.getByRole('button', { name: 'Next page' })).toHaveCount(0);
          await book.getByText('What walks in them', { exact: false }).or(book.getByText('The reeds stand still', { exact: false })).first().scrollIntoViewIfNeeded();
          await expect(name).toBeInViewport({ ratio: 1 });
        } else {
          const first = await pagesOf(book);
          expect(first.cut, 'no line is cut').toEqual([]);
          expect(first.shown.find((s) => s.text === 'Followers')?.page).toBe('left');
          expect(first.shown.find((s) => s.text === 'Marks of favour')?.page).toBe('right');
          expect(first.shown.at(-1)!.text).toBe('From your setting’s rules: Fen Rules, p. 22.');
          await expect(book.getByRole('button', { name: 'Page before' })).toHaveCount(0);
          await book.getByRole('button', { name: 'Next page' }).click();
          await expect(book.getByRole('heading', { name: 'Prayers of Old Mother Sedge' })).toBeVisible();
          await expect(book.getByRole('button', { name: 'Next page' })).toHaveCount(0);
          const next = await pagesOf(book);
          expect(next.cut, 'no line of the next leaf is cut').toEqual([]);
          expect(next.shown[0], 'the leaf’s name opens the left page').toEqual({ text: 'Prayers of Old Mother Sedge', page: 'left' });
          expect(next.shown.find((s) => s.text === 'Quiet the reeds')?.page, 'its first heading stands under the name').toBe('left');
          await sound(page, book);
          await picture(page, 'F5');
          await book.getByRole('button', { name: 'Page before' }).click();
          await expect(name).toBeVisible();
        }

        await standing(book).click();
        const card = page.getByRole('dialog', { name: 'Favoured', exact: true });
        await expect(card.getByRole('heading', { name: 'A patron’s disfavour' })).toBeVisible();
        await expect(card.getByRole('heading', { name: 'Why' })).toHaveCount(0);
        await soundCard(page, card);
        await picture(page, 'F4');
      });

      test(`3, 7. In disfavour: the page and why (${size.width}, ${scheme})`, async ({ page }) => {
        const book = await openPatron(page, { scheme, displeased: true });
        await sound(page, book);
        await picture(page, phone ? 'Q21-disfavoured' : 'F2');
        await standing(book).click();
        const card = page.getByRole('dialog', { name: 'Disfavoured', exact: true });
        await expect(card.getByRole('heading')).toHaveText(['Disfavoured', 'Why', 'Penalty', 'To atone', 'A patron’s disfavour']);
        await expect(card).toContainText('−1 to attack. Level 2 spells are withheld.');
        await soundCard(page, card);
        await picture(page, 'F3');
      });

      for (const as of ['player', 'gm'] as const) {
        test(`4, 7. The ${as} opens a prayer from the page (${size.width}, ${scheme})`, async ({ page }) => {
          const book = await openPatron(page, { scheme, as });
          await sound(page, book);
          await book.getByRole('link', { name: 'Speak with the drowned' }).click();
          const spell = page.getByRole('dialog', { name: 'Speak with the drowned' });
          await expect(spell).toContainText('One of the drowned answers three questions.');
          await expect(spell.getByRole('button', { name: /^Cast/ })).toHaveCount(0);
          await soundCard(page, spell);
          await picture(page, as === 'gm' ? 'F6-gm' : 'F6');
        });
      }

      test(`7, 10. A prayer an item’s notes name opens over the item (${size.width}, ${scheme})`, async ({ page }) => {
        if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
        await page.goto('/layout.html?as=player&magic=1&embers=divine&magicTab=1&patronPage=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Pack');
        await expect(page.locator('body')).not.toContainText('[[');
        await page.getByRole('button', { name: /^Prayer card/ }).last().click();
        const item = page.getByRole('dialog', { name: 'Prayer card' });
        await item.getByRole('link', { name: 'how to speak with the drowned' }).click();
        const spell = page.getByRole('dialog', { name: 'Speak with the drowned' });
        await expect(spell).toContainText('One of the drowned answers three questions.');
        await expect(spell.getByRole('button', { name: /^Cast/ })).toHaveCount(0);
        await soundCard(page, spell);
        await picture(page, 'note-spell');
        await spell.getByRole('button', { name: 'Close' }).click();
        await expect(item).toBeVisible();
      });

      test(`5, 7. A patron with no words (${size.width}, ${scheme})`, async ({ page }) => {
        const card = await openPatron(page, { scheme, page: 'empty' });
        await expect(card.locator('.open-book')).toHaveCount(0);
        await soundCard(page, card);
        await picture(page, 'F8');
      });

      for (const larger of [false, true]) {
        test(`6, 7. Long words${larger ? ' in larger text' : ''} (${size.width}, ${scheme})`, async ({ page }) => {
          const book = await openPatron(page, { scheme, page: 'long', displeased: true, larger });
          await sound(page, book);
          await picture(page, larger ? 'long-larger' : 'long');
          if (!phone) {
            const seen: string[] = [];
            for (let turns = 0; turns < 40; turns += 1) {
              const { shown, cut } = await pagesOf(book);
              expect(cut, `no line is cut on opening ${turns + 1}`).toEqual([]);
              expect(shown.length, `opening ${turns + 1} holds words`).toBeGreaterThan(0);
              seen.push(...shown.map((s) => s.text));
              if (turns === 1) await picture(page, larger ? 'long-larger-next' : 'long-next');
              const next = book.getByRole('button', { name: 'Next page' });
              if ((await next.count()) === 0) break;
              await next.click();
            }
            for (let i = 1; i <= 14; i += 1) expect(seen, `Saying ${i} was shown`).toContain(`Saying ${i}`);
            expect(seen).toContain('Range:');
            // Back from the last leaf stands at the end of the leaf before it.
            await book.getByRole('button', { name: 'Page before' }).click();
            expect((await pagesOf(book)).shown.at(-1)!.text).toMatch(/p\. 22\.$/);
          }
        });
      }
    });
  }
}

test.describe('1180 light, once: the gold for sitting C, the links and the GM’s rule', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2136-${name}-1180-light.png`, animations: 'disabled' });

  test('1. The calf in the approved gold and in a darker one', async ({ page }) => {
    const book = await openPatron(page);
    await book.screenshot({ path: 'test-results/layout-screens/2136-F1-gold-approved.png' });
    await page.addStyleTag({ content: '.open-book .patron-icon { color: #8a5a0c; } .open-book .patron-chip { --patron-chip-edge: #8a5a0c; }' });
    await book.screenshot({ path: 'test-results/layout-screens/2136-F1-gold-darker.png' });
  });

  for (const as of ['player', 'gm'] as const) {
    test(`4. The rule’s name opens the standing for the ${as}`, async ({ page }) => {
      const book = await openPatron(page, { as });
      await expect(book).toContainText('Doing so brings her disfavour.');
      await book.getByRole('link', { name: 'her disfavour' }).click();
      await expect(page.getByRole('dialog', { name: 'Favoured', exact: true })).toBeVisible();
    });
  }

  test('8. A thing in the words opens its entry over the page', async ({ page }) => {
    const book = await openPatron(page);
    await book.getByRole('link', { name: 'A grey shawl' }).click();
    await soundCard(page, page.getByRole('dialog', { name: 'Grey shawl', exact: true }));
    await picture(page, 'thing');
  });

  test('9. The GM’s standing has the rule behind the open book, in a card over it', async ({ page }) => {
    const book = await openPatron(page, { as: 'gm' });
    await standing(book).click();
    const card = page.getByRole('dialog', { name: 'Favoured', exact: true });
    await soundCard(page, card);
    await picture(page, 'gm-standing');
    await card.getByRole('button', { name: /patron’s disfavour/ }).click();
    await expect(page.locator('.dialog').last()).toContainText('A Warden who breaks what the patron forbids loses favour.');
    await picture(page, 'gm-rule');
  });
});
