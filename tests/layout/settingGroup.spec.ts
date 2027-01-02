// A setting's chapters on the GM's Rules tab and set-up step 3 (docs/specs/setting-switches.md, C2 and C3, tickets #378
// and #379; mockup december/57, frames 57-1 to 57-5, approved 2026-11-30), in a real browser with messy data (`?setting=1`, layoutSetting.ts):
// an 85-letter rule, a long core rule, 999 items in a toolkit.
// Purposes:
//   Each frame, at 1180 × 820 and 375 px, light and dark: nothing scrolls sideways or is cut; every target (the folds, the
//   ⓘ, the Switches, the segments or the ▾ button, "Run by hand ›") is 44 px and 8 px from the others; a core rule has
//   nothing to tap but its ⓘ; rows sit one indent in, never more; axe finds no serious problem.
//   A pick-one is segments on a tablet and the ▾ button on a phone. A follow-up shows only once its parent is on.
//   A row with one line under its name is no taller than its two lines and its 12 px above and below (#2509: 77 px on a
//   tablet), and a name's ⓘ follows its last word, however the name wraps.
//   Each test saves a named picture of its frame into layout-screens, for the built screen beside the approved one.
//   92-6 (#1360): a toolkit switched glows its row once, no toast, on the Rules tab and on set-up step 3. Pictures named
//   1360-toolkit-glow-built-* and 1360-toolkit-glow-setup-built-*.
//   Page 62 (frames 62-1 and 62-3, approved 2026-12-04; 62-4's states): a pick list is a row right under the core rule
//   it limits, its button "9 of 12 allowed ▾" and its ⓘ; the Adventures fold comes after the last chapter, an
//   adventure's own rule one indent in, at its row's edge; an add-on is headed "Written for <setting>."; a chapter's line
//   is short at 375 px ("3 off"), two lines at most; 0 of 999 with a 70-letter name fits. Pictures named pick-lists-*.
//   62-4, nothing allowed (ds4-words): the setting's own list with none allowed says "No class is allowed: nobody can make a
//   character." under its line, whole, inside the row, and 8 px from every target. Pictures named nothing-allowed-*.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';

/** The Rules tab, the named setting's chapters opened. */
async function openSetting(page: Page, title: string, chapters: readonly string[], state: '1' | 'off' | 'none' = '1') {
  await page.goto(`/layout.html?as=gm&setting=${state}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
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
  // At least 3000 px, and taller for a part that is (the whole page at 375 px, review 10 of PR 1452, nit 3), so the
  // page never scrolls and a sticky bar never lands on the part.
  const tall = Math.ceil((await part.evaluate((el) => el.scrollHeight)) + 100);
  await page.setViewportSize({ width, height: Math.max(3000, tall) });
  await part.screenshot({ path: `test-results/layout-screens/${frame}-built-${width}-${scheme}.png` });
  await page.setViewportSize({ width, height });
}

/**
 * Stops the page's timers 50 ms ahead of its clock (as `revealGlow.spec.ts`): reading the clock and pausing it are two
 * round trips, so a pause aimed at a time already gone is refused once; the second try lands.
 */
async function pauseClockNow(page: Page) {
  for (let attempt = 1; ; attempt++) {
    const now = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(now + 50);
      return;
    } catch (error) {
      if (attempt >= 2 || !String(error).includes('Cannot fast-forward to the past')) throw error;
    }
  }
}

/**
 * A toolkit's switch tapped off (92-6, #1360): its line says so, no toast, its row glows; the page's timers stop while
 * the group is pictured with the row glowing (checked after the picture), then run past the glow's 1 s and it goes.
 * The page needs `page.clock.install()` before it opens.
 */
async function glowsOnce(page: Page, group: Locator, around: Locator, name: string, frame: string, scheme: string) {
  const row = group.getByRole('group', { name, exact: true });
  await expect(row).not.toHaveClass(/reveal-glow/);
  const before = await row.getByRole('switch', { name }).boundingBox();
  const rowBefore = await row.boundingBox();
  // The page's timers stop before the tap and then run in small steps, only until the glow is on, so a slow machine can't
  // let the glow's 1 s pass before it is read: a step for each late look ran past it (PR 2848).
  await pauseClockNow(page);
  await row.getByRole('switch', { name }).click();
  await expect(async () => {
    if (!(await row.evaluate((el) => el.classList.contains('reveal-glow')))) await page.clock.runFor(50);
    await expect(row).toHaveClass(/reveal-glow/, { timeout: 100 });
  }).toPass({ timeout: 5000 });
  await expect(row.getByText(/^GM toolkit, switched off\./)).toBeVisible();
  // The reduced-motion look is a 1 s animation on the browser's own clock, which `page.clock` does not stop: held
  // where it is, so a slow run still pictures the glow (review of PR 1452, minor 1). The fill is the row's layer
  // behind it (its `::before`), so its animations are the subtree's.
  await row.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => a.pause()));
  await expect(page.locator('.toast')).toHaveCount(0);
  // 92-6 (reviews of PR 1452, findings 1): the fill reaches 8 px past the row on each side, so its words sit 8 px
  // inside it, with rounded corners; the row's own box, its switch and its dotted rule do not move or widen; nothing
  // scrolls sideways while it glows.
  const look = await row.evaluate((el) => {
    const layer = getComputedStyle(el, '::before');
    return { inset: [layer.left, layer.right], radius: layer.borderTopLeftRadius, animations: el.getAnimations({ subtree: true }).length };
  });
  expect(look.inset).toEqual(['-8px', '-8px']);
  expect(look.radius).not.toBe('0px');
  expect(look.animations, 'the glow is drawn').toBeGreaterThan(0);
  const rowNow = await row.boundingBox();
  expect([rowNow?.x, rowNow?.width], 'the row keeps its box').toEqual([rowBefore?.x, rowBefore?.width]);
  expect((await row.getByRole('switch', { name }).boundingBox())?.x, 'the switch stays where it was').toBe(before?.x);
  expect(await layoutProblems(page)).toEqual([]);
  // Pictured with what is around the group (the page, as the fill reaches past the screen's column), so the ring's sides
  // show too (review of PR 1452, minor 2).
  await picture(page, around, frame, scheme);
  await expect(row, 'the row still glows as pictured').toHaveClass(/reveal-glow/);
  await page.clock.runFor(1100);
  await expect(row).not.toHaveClass(/reveal-glow/);
  // The timers run again for the checks that follow (axe waits on them).
  await page.clock.resume();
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
    // On set-up step 3 the group's folds stand on a tile of its own (#2525): the step is counted from the tile's inner edge.
    const tile = root.querySelector('.campaign-rules--tile');
    const left = tile ? tile.getBoundingClientRect().left + parseFloat(getComputedStyle(tile).paddingLeft) : root.getBoundingClientRect().left;
    // A fold's own rows step in under its name, so the rows after it read as outside it (sitting C of #459).
    // On the GM's tile a phone gives a chapter's rows the tile's own edge (#2509): no step there, but in a fold.
    const step = (tile ?? root.closest('.campaign-rules--tile')) && innerWidth < 700 ? 0 : 24;
    const strayed = [...root.querySelectorAll('.supplement__kind .rule-row')].map((row) => Math.round(row.getBoundingClientRect().left - left) - (row.closest('.supplement__topic') ? 24 : 0)).filter((indent) => indent !== step);
    const cut = [...root.querySelectorAll('.rule-row *')].filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 2 && getComputedStyle(el).display !== 'inline').map((el) => el.textContent);
    return { small, close, strayed: [...new Set(strayed)], cut, right: Math.max(...boxes.map((t) => t.box.right)) };
  });
  expect(m.small, 'every target 44 px').toEqual([]);
  expect(m.close, 'every target 8 px from the others').toEqual([]);
  expect(m.strayed, 'one indent, never more').toEqual([]);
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

      // A row's name on one line and what stands under it, in the 18 and 16 px of the GM's tile (#2509): one line under it
      // on a tablet, two on a phone.
      const oneLineRow = size.name === 'phone' ? 101 : 77;

      test('57-1: a chapter open, its fold too', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Adventuring', 'Other fight matters']);
        await expect(group.getByText(LONG)).toBeVisible();
        const core = group.getByRole('group', { name: 'Time, weight and moving', exact: true });
        await expect(core.getByText('Always on')).toBeVisible();
        await expect(core.getByRole('button')).toHaveCount(1);
        const carrying = group.getByRole('group', { name: 'Carrying', exact: true });
        await expect(carrying.getByRole('button', { name: 'Carrying: Light, 1 of 2. Change' })).toHaveCount(size.name === 'phone' ? 1 : 0);
        await expect(carrying.getByRole('button', { name: 'Detailed' })).toHaveCount(size.name === 'phone' ? 0 : 1);
        expect((await group.getByRole('group', { name: 'The long road back', exact: true }).boundingBox())!.height).toBeLessThanOrEqual(oneLineRow);
        // The ⓘ's 44 px box starts 6 px before the name's last word ends, so its ring is 7 px after it (std-21; on the tile
        // since #2509), on that word's line.
        const strayed = await group.locator('.rule-row__name:has(.info-button)').evaluateAll((names) =>
          names.flatMap((name) => {
            const words = document.createRange();
            words.selectNode(name.firstChild!);
            const last = [...words.getClientRects()].at(-1)!;
            const info = name.querySelector('.info-button')!.getBoundingClientRect();
            const beside = Math.abs(info.left + 6 - last.right) <= 1 && Math.abs(info.top + info.height / 2 - (last.top + last.height / 2)) <= 6;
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
        // No toast (#1341; page 92 part 2, 92-6), so the picture is the group's alone.
        await expect(page.locator('.toast')).toHaveCount(0);
        await check(page, group, size.width);
        await picture(page, group, '57-2-on', scheme);
      });

      test('57-3: set-up step 3, its first chapter open', async ({ page }) => {
        const group = await openSetUp(page, 'Fen Rules, Advanced');
        await expect(page.getByText(size.name === 'phone' ? 'Pick the rules your table plays. Core rules are always on.' : /Fen Rules, Advanced’s core rules are always on; read them later on the Rules tab\.$/)).toBeVisible();
        await expect(group.getByText('24 choices, 3 on as the book suggests')).toBeVisible();
        // The first chapter and the Adventures (62-3).
        await expect(group.locator('.campaign-rules__toggle[aria-expanded="true"]')).toHaveCount(2);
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
        await expect(chapter.getByText('Always on').first()).toBeVisible();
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
        expect((await row.boundingBox())!.height).toBeLessThanOrEqual(oneLineRow);
        await row.getByRole('button', { name: 'About The long road back' }).click();
        const about = page.getByRole('dialog', { name: 'The long road back' });
        await expect(about.getByText("p. 6. Can't change once the campaign starts.")).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.evaluate(() => document.fonts.ready);
        await about.screenshot({ path: `test-results/layout-screens/sitting-c-info-built-${size.width}-${scheme}.png` });
      });

      test('62-1: a pick list under its core rule, the Adventures after the last chapter', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Player characters']);
        // The chapter's line names what is off, in full on a tablet and as "3 off" on a phone: on one line on a tablet
        // (Q-crit-2), on two at most on a phone, where the name is 18 px as on every fold of the tile (#2509).
        const line = group.getByRole('button', { name: /^Player characters, / });
        await expect(line).toHaveAccessibleName(size.name === 'phone' ? /, \d+ choices, \w+ on; 3 off$/ : /, \d+ choices, \w+ on; 3 classes off$/);
        const label = line.locator('.campaign-rules__label');
        const lineHeight = await label.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
        expect((await label.boundingBox())!.height, 'the lines of the chapter line').toBeLessThan(lineHeight * (size.name === 'phone' ? 2.5 : 1.5));
        const chapter = group.getByRole('group', { name: 'Player characters', exact: true });
        const list = chapter.getByRole('group', { name: 'Allowed classes', exact: true });
        await expect(list.getByText('Changes Classes and levels')).toBeVisible();
        await expect(list.getByRole('button', { name: 'Allowed classes: 9 of 12 allowed. Change' })).toBeVisible();
        await expect(list.getByText('Reed-witch is off and used by 2 characters')).toBeVisible();
        // Right under the core rule it limits.
        const before = await list.evaluate((row) => row.previousElementSibling?.getAttribute('aria-label'));
        expect(before).toBe('Classes and levels');
        // The Adventures fold is the setting's last, after every chapter.
        const folds = await group.locator('.campaign-rules__toggle').evaluateAll((all) => all.map((b) => b.textContent ?? ''));
        expect(folds.filter((f) => !f.includes('Making characters') && !f.includes('Other fight')).at(-1)).toMatch(/^▸Adventures, 2, 1 allowed$/);
        await group.getByRole('button', { name: 'Adventures, 2, 1 allowed' }).click();
        await expect(group.getByText('From Up the Slow River')).toBeVisible();
        const left = async (name: string) => (await group.getByRole(name === 'Rising water' ? 'group' : 'switch', { name, exact: name === 'Rising water' }).first().boundingBox())!.x;
        expect(await left('Rising water'), 'an adventure’s own rule one indent in, at its row’s edge').toBeCloseTo(await left('Up the Slow River'), 0);
        await check(page, group, size.width);
        await picture(page, group, 'pick-lists-62-1', scheme);
        // Its ⓘ says what off does to a character already made (critique finding 2).
        await list.getByRole('button', { name: 'About Allowed classes' }).click();
        await expect(page.getByRole('dialog', { name: 'Allowed classes' }).getByText('Off: nobody new can pick it. A character who has it keeps it, and you are told.')).toBeVisible();
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('62-2: kindreds off and in use, on the Rules tab', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Kindreds']);
        const list = group.getByRole('group', { name: 'Allowed kindreds', exact: true });
        await expect(list.getByRole('button', { name: 'Allowed kindreds: 8 of 10 allowed. Change' })).toBeVisible();
        await expect(list.getByText('Changes Kindreds and their traits')).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, 'pick-lists-62-2', scheme);
      });

      test('62-3: set-up step 3, every class allowed, the Adventures last', async ({ page }) => {
        const group = await openSetUp(page, 'Fen Rules, Advanced', 'Fen Rules, Basic');
        const list = group.getByRole('group', { name: 'Allowed classes', exact: true });
        await expect(list.getByRole('button', { name: 'Allowed classes: 12 of 12 allowed. Change' })).toBeVisible();
        // No line while everything is allowed (critique finding 3), and no "Changes …": core rules are not listed here.
        await expect(list.locator('.rule-row__source')).toHaveCount(0);
        await expect(group.getByRole('button', { name: /^Player characters, \d+ choices, \w+ on$/ })).toBeVisible();
        const last = group.locator('.supplement__kind').last();
        await expect(last.getByRole('button', { name: 'Adventures, 2, none allowed' })).toHaveAttribute('aria-expanded', 'true');
        await expect(last.getByRole('switch', { name: /^The Drowned Abbey of Saint Ulla-under-the-Reeds/ })).toBeVisible();
        await check(page, group, size.width);
        // A setting with no choices stays as built on set-up (Q4): its name, "No choices.", the one line, its toolkit.
        const basic = page.getByRole('region', { name: 'Fen Rules, Basic' });
        await expect(basic.getByText('The setting. No choices.')).toBeVisible();
        await expect(basic.getByText('This setting has no optional rules. Its 38 core rules are always on, and its GM toolkit is on.')).toBeVisible();
        await picture(page, page.locator('.creation-step'), 'pick-lists-62-3', scheme);
      });

      test('62-4: an add-on, and nothing allowed of 999', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Marsh Country', ['Marsh folk']);
        await expect(group.getByText('Written for Fen Rules, Advanced. 1 choice, none on.')).toBeVisible();
        await expect(group.getByText('The setting.', { exact: false })).toHaveCount(0);
        const list = group.getByRole('group', { name: 'Allowed classes of the Lantern Wardens’ long roll, kept since the first flood', exact: true });
        await expect(list.getByRole('button', { name: /: 0 of 999 allowed\. Change$/ })).toBeVisible();
        await check(page, group, size.width);
        await picture(page, group, 'pick-lists-62-4', scheme);
      });

      test('62-4: nothing allowed in the setting’s own list', async ({ page }) => {
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Player characters'], 'none');
        const list = group.getByRole('group', { name: 'Allowed classes', exact: true });
        // 0 of 11: the layout page's other packs also have a Lantern Warden, which the list leaves to them while it is off here.
        await expect(list.getByRole('button', { name: /^Allowed classes: 0 of \d+ allowed\. Change$/ })).toBeVisible();
        const words = list.getByText('No class is allowed: nobody can make a character.', { exact: true });
        await expect(words).toBeVisible();
        const m = await words.evaluate((el) => {
          const line = el.closest('.warning-line, .rule-row__used')!.getBoundingClientRect();
          const row = el.closest('.rule-row')!.getBoundingClientRect();
          const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
          const targets = [...el.closest('.supplement__rows')!.querySelectorAll('button, [role="switch"]')].map((t) => ({ name: t.getAttribute('aria-label') ?? t.textContent ?? '', gap: gap(line, t.getBoundingClientRect()) }));
          return { inside: line.left >= row.left - 1 && line.right <= row.right + 1, cut: el.scrollWidth > el.clientWidth + 1, near: targets.filter((t) => t.gap < 8).map((t) => `${t.name} ${t.gap.toFixed(1)}`) };
        });
        expect(m.inside, 'the line inside its row').toBe(true);
        expect(m.cut, 'the line whole').toBe(false);
        expect(m.near, 'the line 8 px from every target').toEqual([]);
        await check(page, group, size.width);
        await picture(page, group.getByRole('group', { name: 'Player characters', exact: true }), 'nothing-allowed', scheme);
      });

      // Purpose (#1360; page 92 part 2, 92-6): a toolkit's switch gives no toast; its row glows once, its line changes,
      // and the glow goes. The picture is the row's chapter as the row glows (its outer ring and the rows beside it),
      // for the built screen beside 92-6: the page's timers stand still from just after the glow lands, so it is still
      // on when the picture is taken (checked after it), and they then run past the glow's 1 s to take it away.
      test('92-6: a toolkit switched, its row glows once', async ({ page }) => {
        await page.clock.install();
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Adventuring']);
        await glowsOnce(page, group, page.locator('body'), 'Advice for the party', '1360-toolkit-glow', scheme);
        await check(page, group, size.width);
      });

      // Purpose (#1360, review 10 of PR 1452, finding 1): the toolkit's new look stays on the toolkit's row: an
      // adventure's row in a setting's chapters still glows as every part row does, with no inside space, square, and
      // no layer behind it. The clock stands still from before the tap: the glow lasts one second from the tap, and on a
      // slow machine that second was over before the row was read (#2173).
      test('92-6: an adventure switched keeps the part rows’ own glow', async ({ page }) => {
        await page.clock.install();
        const group = await openSetting(page, 'Fen Rules, Advanced', ['Adventures']);
        const row = group.locator('.part-row').filter({ hasText: 'Up the Slow River' });
        const before = await row.evaluate((el) => [getComputedStyle(el).paddingInlineStart, getComputedStyle(el).paddingInlineEnd]);
        await pauseClockNow(page);
        await row.getByRole('switch').click();
        await expect(row).toHaveClass(/reveal-glow/);
        const look = await row.evaluate((el) => {
          const css = getComputedStyle(el);
          return { padding: [css.paddingInlineStart, css.paddingInlineEnd], radius: css.borderTopLeftRadius, layer: getComputedStyle(el, '::before').content };
        });
        expect(look).toEqual({ padding: before, radius: '0px', layer: 'none' });
        await page.clock.runFor(1100);
        await expect(row, 'the glow ends').not.toHaveClass(/reveal-glow/);
      });

      // Purpose (#1360, review of PR 1447 finding 1): set-up step 3 draws the same toolkit row; there too its switch
      // gives no toast, its row glows once with its line changed, and the glow goes; its own picture.
      test('92-6: a toolkit switched on set-up step 3, its row glows once', async ({ page }) => {
        await page.clock.install();
        await openSetUp(page, 'Fen Rules, Advanced', 'Fen Rules, Basic');
        const basic = page.getByRole('region', { name: 'Fen Rules, Basic' });
        await expect(basic.getByText('GM toolkit, on from the start. 214 creatures, 999 items')).toBeVisible();
        await glowsOnce(page, basic, page.locator('body'), 'Monsters, treasure and tables', '1360-toolkit-glow-setup', scheme);
        await check(page, basic, size.width);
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
