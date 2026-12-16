// Spell lists' look against 84-H1 (review of PR 1009, Important 4 (a) to (c)), from the gallery's drawn sheet
// (#spell-lists), at 1180 px, light and dark. Purpose, as a plain sentence:
//   The sheet looks as 84-H1 draws it: the title in ink, as the Magic rules sheet has it (not the book's red); each
//   table's caption centred in sentence case; the pack pick drawn as the small secondary button with ▾ after its words.
// Named pictures go to test-results/layout-screens (84-H1-spell-lists-look-*) for sitting C, beside 84-H1.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';

for (const theme of ['light', 'dark'] as const) {
  test(`Spell lists look as 84-H1 draws them (tablet 1180 px, ${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto(`/gallery.html?theme=${theme}`);
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
    const section = page.locator('#spell-lists');
    await section.scrollIntoViewIfNeeded();
    const sheet = section.locator('.dialog--preview').first();

    const title = sheet.locator('.dialog__title');
    expect(await title.evaluate((el) => el.classList.contains('book-heading')), 'the title is not the book’s red heading').toBe(false);
    const ink = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--ink)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    expect(await title.evaluate((el) => getComputedStyle(el).color), 'the title is in ink').toBe(ink);

    for (const caption of await allOf(sheet.locator('.spell-lists__table caption'), { atLeast: 1 })) {
      const look = await caption.evaluate((el) => ({ align: getComputedStyle(el).textAlign, transform: getComputedStyle(el).textTransform }));
      expect(look, 'a caption is centred in sentence case').toEqual({ align: 'center', transform: 'none' });
    }

    const pick = sheet.getByRole('combobox', { name: 'Pack' });
    expect(await pick.evaluate((el) => el.classList.contains('button-secondary') && el.classList.contains('button-secondary--small')), 'the pick is the small secondary button').toBe(true);
    expect(await pick.evaluate((el) => getComputedStyle(el).appearance)).toBe('none');
    await expect(sheet.locator('.spell-lists__pack-open')).toHaveText('▾');

    await sheet.screenshot({ path: `test-results/layout-screens/84-H1-spell-lists-look-1180-${theme}.png`, animations: 'disabled' });
  });
}

// Delta review 1 of PR 1009 (Important 2, nit 3). Purpose, as a plain sentence:
//   The title is 24 px in ink, as 84-H1 draws it (`.ptitle`, `--text-24`), and the pack pick's ▾ sits right after its
//   chosen words (84-H1, "All packs ▾"), not at the far end of a pick as wide as its longest pack's name.
test('Spell lists title is 24 px and the pack pick ▾ sits right after its words (tablet 1180 px, light)', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/gallery.html?theme=light');
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  const section = page.locator('#spell-lists');
  await section.scrollIntoViewIfNeeded();
  const sheet = section.locator('.dialog--preview').first();

  const title = sheet.locator('.dialog__title');
  const size24 = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.fontSize = 'var(--text-24)';
    document.body.append(probe);
    const size = getComputedStyle(probe).fontSize;
    probe.remove();
    return size;
  });
  expect(await title.evaluate((el) => getComputedStyle(el).fontSize), 'the title is 24 px').toBe(size24);

  // The shortest pack chosen: the ▾ follows its words, wherever the longest name would end.
  const pick = sheet.getByRole('combobox', { name: 'Pack' });
  await pick.selectOption({ label: 'Salt Zine' });
  const gap = await pick.evaluate((select) => {
    const el = select as HTMLSelectElement;
    const style = getComputedStyle(el);
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = style.font;
    const words = el.selectedOptions[0]?.textContent ?? '';
    const box = el.getBoundingClientRect();
    const wordsEnd = box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) + context.measureText(words).width;
    const mark = el.parentElement!.querySelector('.spell-lists__pack-open')!;
    const glyph = document.createRange();
    glyph.selectNodeContents(mark);
    return glyph.getBoundingClientRect().left - wordsEnd;
  });
  expect(gap, `the ▾ is ${Math.round(gap)} px after the words`).toBeGreaterThanOrEqual(0);
  expect(gap, `the ▾ is ${Math.round(gap)} px after the words`).toBeLessThanOrEqual(10);
  await sheet.screenshot({ path: 'test-results/layout-screens/84-H1-spell-lists-title-1180-light.png', animations: 'disabled' });
});
