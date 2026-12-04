// A setting's chapters on the GM's Rules tab and set-up step 3 (docs/specs/setting-switches.md, C2 and C3, tickets #378
// and #379; mockup december/57, frames 57-1 to 57-5, approved 2026-11-30), in a real browser with messy data (`?setting=1`, layoutSetting.ts):
// an 85-letter rule, a long core rule, 999 items in a toolkit.
// Purposes:
//   Each frame, at 1180 × 820 and 375 px, light and dark: nothing scrolls sideways or is cut; every target (the folds, the
//   ⓘ, the Switches, the segments or the ▾ button, "Run by hand ›") is 44 px and 8 px from the others; a core rule has
//   nothing to tap but its ⓘ; rows sit one indent in, never more; axe finds no serious problem.
//   A pick-one is segments on a tablet and the ▾ button on a phone. A follow-up shows only once its parent is on.
//   A row with one line under its name is no taller than page 57 draws it (73 px), and a name's ⓘ follows its last word,
//   however the name wraps.
//   Each test saves a named picture of its frame into layout-screens, for the built screen beside the approved one.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';

/** The Rules tab, the named setting's chapters opened. */
async function openSetting(page: Page, title: string, chapters: readonly string[], state: '1' | 'off' = '1') {
  await page.goto(`/layout.html?as=gm&setting=${state}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const group = page.getByRole('region', { name: title });
  for (const chapter of chapters) await group.getByRole('button', { name: new RegExp(`^${chapter}, `) }).click();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** New campaign's step 3, with these settings picked. */
async function openSetUp(page: Page, ...settings: string[]) {
  await page.goto('/layout.html?as=gm&setting=setup');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Lantern Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  for (const name of settings) await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const group = page.getByRole('region', { name: settings[0] });
  await expect(group).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** The part whole, clear of the screen's sticky bars: in a window as tall as it needs. */
async function picture(page: Page, part: Locator, frame: string, scheme: string) {
  const width = page.viewportSize()!.width;
  const height = page.viewportSize()!.height;
  await page.setViewportSize({ width, height: 3000 });
  await part.screenshot({ path: `test-results/layout-screens/${frame}-built-${width}-${scheme}.png` });
  await page.setViewportSize({ width, height });
}

async function check(page: Page, group: Locator, width: number) {
  const m = await group.evaluate((root) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const boxes = [...root.querySelectorAll('button')].map((el) => ({
      name: el.getAttribute('aria-label') ?? el.textContent ?? '',
      box: el.getBoundingClientRect(),
      fold: el.classList.contains('campaign-rules__toggle'),
      row: el.closest('.button-row'),
    }));
    const small = boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    // Two fold lines stack as a list, as the built groups do, and the segments of one control share their edge.
    const close = boxes.flatMap((t, i) =>
      boxes.slice(i + 1).filter((o) => !(t.fold && o.fold) && !(t.row && t.row === o.row) && gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`),
    );
    const left = root.getBoundingClientRect().left;
    // A fold's own rows step in under its name, so the rows after it read as outside it (sitting C of #459).
    const indents = [...root.querySelectorAll('.supplement__kind .rule-row')].map((row) => Math.round(row.getBoundingClientRect().left - left) - (row.closest('.supplement__topic') ? 24 : 0));
    const cut = [...root.querySelectorAll('.rule-row *')].filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 2 && getComputedStyle(el).display !== 'inline').map((el) => el.textContent);
    return { small, close, indents: [...new Set(indents)], cut, right: Math.max(...boxes.map((t) => t.box.right)) };
  });
  expect(m.small, 'every target 44 px').toEqual([]);
  expect(m.close, 'every target 8 px from the others').toEqual([]);
  expect(m.indents.filter((i) => i !== 24), 'one indent, never more').toEqual([]);
  expect(m.cut, 'no words cut').toEqual([]);
  expect(m.right).toBeLessThanOrEqual(width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a setting's chapters (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('57-1: a chapter open, its fold too', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Adventuring', 'Other fight matters']);
        await expect(group.getByText(LONG)).toBeVisible();
        const core = group.getByRole('group', { name: 'Time, weight and moving', exact: true });
        await expect(core.getByText('Always on')).toBeVisible();
        await expect(core.getByRole('button')).toHaveCount(1);
        const carrying = group.getByRole('group', { name: 'Carrying', exact: true });
        await expect(carrying.getByRole('button', { name: 'Carrying: Light, 1 of 2. Change' })).toHaveCount(size.name === 'phone' ? 1 : 0);
        await expect(carrying.getByRole('button', { name: 'Detailed' })).toHaveCount(size.name === 'phone' ? 0 : 1);
        expect((await group.getByRole('group', { name: 'The long road back', exact: true }).boundingBox())!.height).toBeLessThanOrEqual(73);
        // The ⓘ's 44 px box starts where the name's last word ends, on that word's line.
        const strayed = await group.locator('.rule-row__name:has(.info-button)').evaluateAll((names) =>
          names.flatMap((name) => {
            const words = document.createRange();
            words.selectNode(name.firstChild!);
            const last = [...words.getClientRects()].at(-1)!;
            const info = name.querySelector('.info-button')!.getBoundingClientRect();
            const beside = Math.abs(info.left - last.right) <= 1 && Math.abs(info.top + info.height / 2 - (last.top + last.height / 2)) <= 6;
            return beside ? [] : [name.textContent];
          }),
        );
        expect(strayed, 'every ⓘ beside its name’s last word').toEqual([]);
        await check(page, group, size.width);
        await picture(page, group.getByRole('group', { name: 'Adventuring', exact: true }), '57-1', scheme);
      });

      test('57-2: a follow-up, its parent off then on', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Kindreds'], 'off');
        await expect(group.getByText('1 more choice when on')).toBeVisible();
        await expect(group.getByRole('button', { name: 'Magic, 4 choices, none on; GM toolkit off' })).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, '57-2-off', scheme);
        await group.getByRole('switch', { name: 'Open every calling to every kindred' }).click();
        await expect(group.getByText('Follows Open every calling to every kindred')).toBeVisible();
        // The toast has gone, so the picture is the group's alone.
        await expect(page.getByText('Open every calling to every kindred: On')).toBeHidden({ timeout: 15000 });
        await check(page, group, size.width);
        await picture(page, group, '57-2-on', scheme);
      });

      test('57-3: set-up step 3, its first chapter open', async ({ page }) => {
        const group = await openSetUp(page, 'Fen Rules, Advanced');
        await expect(page.getByText(size.name === 'phone' ? 'Pick the rules your table plays. Core rules are always on.' : /Fen Rules, Advanced’s core rules are always on; read them later on the Rules tab\.$/)).toBeVisible();
        await expect(group.getByText('24 choices, 3 on as the book suggests')).toBeVisible();
        await expect(group.locator('.campaign-rules__toggle[aria-expanded="true"]')).toHaveCount(1);
        await expect(group.getByText('Always on')).toHaveCount(0);
        await expect(group.getByRole('button', { name: 'Making characters: Standard, 2 of 3. Change' })).toHaveCount(size.name === 'phone' ? 1 : 0);
        await check(page, group, size.width);
        await picture(page, page.locator('.creation-step'), '57-3', scheme);
        // Once the GM changes a choice the head is the plain count.
        await group.getByRole('switch', { name: 'Weapon training' }).click();
        await expect(group.getByText('24 choices, 4 on', { exact: true })).toBeVisible();
        await picture(page, page.locator('.creation-step'), '57-3-changed', scheme);
      });

      test('57-3: the long rule open, and a second setting with 999 items', async ({ page }) => {
        const group = await openSetUp(page, 'Fen Rules, Advanced', 'Fen Rules, Basic');
        await group.getByRole('button', { name: /^Adventuring, / }).click();
        await group.getByRole('button', { name: /^Other fight matters, / }).click();
        await expect(group.getByText(LONG)).toBeVisible();
        await check(page, group, size.width);
        const basic = page.getByRole('region', { name: 'Fen Rules, Basic' });
        await expect(basic.getByText('GM toolkit, on from the start. 214 creatures, 999 items')).toBeVisible();
        await check(page, basic, size.width);
        await picture(page, page.locator('.creation-step'), '57-3-two-settings', scheme);
      });

      test('57-4: a setting with no choices, its toolkit on', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Basic', []);
        await expect(group.getByText('This setting has no optional rules. Its 38 core rules are always on, and its GM toolkit is on.')).toBeVisible();
        await expect(group.getByText('GM toolkit, on from the start. 214 creatures, 999 items')).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, '57-4-no-choices', scheme);
      });

      test('57-4: a chapter of twenty rules', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Magic']);
        await expect(group.getByRole('group', { name: 'Magic', exact: true }).locator('.rule-row')).toHaveCount(20);
        await check(page, group, size.width);
        await picture(page, group.getByRole('group', { name: 'Magic', exact: true }), '57-4-twenty', scheme);
      });

      test('what page 57 does not draw: a fold named as its core rule, a chapter of pick-ones, one with no choices', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Player characters', 'Making characters', 'Travel', 'Treasure']);
        await expect(group.getByRole('button', { name: 'Travel, 2 choices, Quick, Hired' })).toBeVisible();
        await expect(group.getByRole('button', { name: 'Treasure, no choices' })).toBeVisible();
        await expect(group.getByText('GM toolkit, on. 3 tables')).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, 'flags', scheme);
      });

      test('sitting C: the rows after an open fold sit outside it', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Player characters']);
        const chapter = group.getByRole('group', { name: 'Player characters', exact: true });
        await expect(chapter.getByText('Always on')).toBeVisible();
        await chapter.getByRole('button', { name: /^Making characters, / }).click();
        const m = await chapter.evaluate((root) => {
          const fold = root.querySelector('.supplement__topic')!;
          const name = fold.querySelector('.campaign-rules__name')!.getBoundingClientRect().left;
          const inside = [...fold.querySelectorAll('.rule-row')].map((row) => row.getBoundingClientRect().left);
          const after = [...root.querySelectorAll('.supplement__rows > .rule-row')].filter((row) => fold.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).map((row) => row.getBoundingClientRect().left);
          return { name, fold: fold.getBoundingClientRect().left, inside: [...new Set(inside)], after: [...new Set(after)] };
        });
        expect(m.after.length, 'a row follows the fold').toBeGreaterThan(0);
        expect(m.inside, 'the fold’s rows under its name').toEqual([m.name]);
        expect(m.after, 'the rows after it at the fold line’s edge, not the fold’s rows’').toEqual([m.fold]);
        await check(page, group, size.width);
        await picture(page, chapter, 'sitting-c-fold', scheme);
      });

      test('sitting C: a rule’s ⓘ says its page and when it can change', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Adventuring']);
        // The row stays one line, as page 57 draws it: its page and when it can change wait behind the ⓘ.
        const row = group.getByRole('group', { name: 'The long road back', exact: true });
        await expect(row.getByText(/p\. 6/)).toHaveCount(0);
        expect((await row.boundingBox())!.height).toBeLessThanOrEqual(73);
        await row.getByRole('button', { name: 'About The long road back' }).click();
        const about = page.getByRole('dialog', { name: 'The long road back' });
        await expect(about.getByText("p. 6. Can't change once the campaign starts.")).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.evaluate(() => document.fonts.ready);
        await about.screenshot({ path: `test-results/layout-screens/sitting-c-info-built-${size.width}-${scheme}.png` });
      });

      test('57-5: a toolkit off and in use; a rule run by hand', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Basic', [], 'off');
        await expect(group.getByText('GM toolkit, switched off. 214 creatures, 999 items')).toBeVisible();
        await expect(group.getByText('Used by 1 character')).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, '57-5-toolkit-off', scheme);
        const advanced = page.getByRole('region', { name: 'Fen Rules, Advanced' });
        await advanced.getByRole('button', { name: /^Player characters, / }).click();
        await expect(advanced.getByRole('button', { name: 'Run by hand ›' })).toBeVisible();
        await check(page, advanced, size.width);
      });
    });
  }
}
