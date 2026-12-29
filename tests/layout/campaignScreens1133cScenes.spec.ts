// #1133 group c, the rows no earlier scene reached (review of PR 1439, finding 1; the driver's ruling, 19 Dec 2026), in
// a real browser on the layout page with the scenes of src/testing/la1133cCScenes.ts (?g1133c=<scene>). Built without
// a drawing under #1133's waiver; Francis approves from these pictures. Purposes, in plain words, at the tablet held
// sideways (1180 × 820) and the phone (375), light:
//   * a sheet change waiting in the GM's Notices: Approve and Refuse, then the refuse form's Refuse and Cancel, each
//     draw their icon left of the word, Refuse a cross and Cancel the crossed circle (R3-43, R3-44);
//   * the account that can't load: Try again and Sign out each draw their icon left of the word (R3-47);
//   * Give to a player with no player in the campaign says the fact only, "No players yet." (R4-38);
//   * guided creation's Class step with no class open says the fact only (R4-52);
//   * the Languages step with no language in the setting says the fact only (R4-55);
//   * First spells with the class's table kept for the GM: its group holds no line, and the ⓘ beside its title, on the
//     title's row at 375 too, opens the how-to (R4-57);
//   * the Languages search with no match says the fact only (R4-55);
//   * low scores offer Start over and Keep them, each with its icon (R3-12);
//   * a kit's roll at the table, in its own pop-up: Back and Done with their icons (R3-11);
//   * "Which season?" from the Weather sheet (the band's ⋯ > Weather, gpp-12): the seasons and Not now, and its ⓘ
//     opens what picking does (R4-6);
//   * What we know with nothing shared: the fact, and the ⓘ beside it, with no title (R4-60; #1745);
//   * the step back: the back icon in a full pop-up's bar (a table from the Table library), and the back icon in a
//     sheet's head (a town place's part) (R3-52, both forms).
// Every ⓘ is a 44 px target; nothing scrolls sideways; axe finds no serious problem. Saves
// `test-results/layout-screens/1133c-c-<screen>-<width>-light.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const iconFirst = (scope: Page | ReturnType<Page['locator']>, name: string) => expect(scope.getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const shot = (page: Page, screen: string, width: number) => page.screenshot({ path: `test-results/layout-screens/1133c-c-${screen}-${width}-light.png` });

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

/** Guided creation in The Fen Census, as the creation world's walk (creationWorld.spec.ts), up to the step `to`. */
async function walk(page: Page, to: 'Class' | 'First spells' | 'Languages') {
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await next(page);
  await expect(h1(page)).toHaveText(/^Scores/);
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await next(page);
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1(page)).toHaveText('Class');
  if (to === 'Class') return;
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  await expect(h1(page)).toHaveText('Patron');
  await page.getByRole('checkbox', { name: 'Pick The Drowned Lamp' }).click();
  await next(page);
  await expect(h1(page)).toHaveText('Adjust scores');
  await next(page);
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await page.getByRole('checkbox', { name: 'Pick Reed' }).click();
  await next(page);
  await expect(h1(page)).toHaveText('First spells');
  if (to === 'First spells') return;
  await page.getByRole('checkbox', { name: 'Pick Reed whisper' }).click();
  await page.getByRole('checkbox', { name: 'Pick Mire grip' }).click();
  // On its number: on a phone the middle of a short row is the ⓘ after its name (#2404).
  await page.getByRole('radio', { name: /Damp wick/ }).click({ position: { x: 20, y: 20 } });
  await page.getByRole('checkbox', { name: 'Pick Frog chorus' }).click();
  await page.getByRole('checkbox', { name: 'Pick Dry boots' }).click();
  await next(page);
  await expect(h1(page)).toHaveText('Gear');
  await next(page);
  await expect(h1(page)).toHaveText('Languages');
}

/** The picture shows the step alone: the last pick's Undo toast gone first. */
const noToast = (page: Page) => expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  test.describe(`#1133 group c scenes (${size.name}, light)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light' });

    // Purpose: a sheet change's card and its refuse form draw their icons left of the words (R3-43, R3-44).
    test("a sheet change waiting: Approve, Refuse, and the refuse form's Refuse and Cancel", async ({ page }) => {
      await page.goto('/layout.html?as=gm&g1133c=sheetChange');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      const card = page.getByRole('group', { name: /^Sheet change waiting: Wren of the Lantern Wardens/ });
      await expect(card).toBeVisible();
      await iconFirst(card, 'Approve');
      await iconFirst(card, 'Refuse');
      await card.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await clean(page);
      await shot(page, 'sheet-change', size.width);
      await card.getByRole('button', { name: 'Refuse', exact: true }).click();
      await iconFirst(card, 'Refuse');
      await iconFirst(card, 'Cancel');
      const marks = await card.locator('.gm__actions button svg.icon').evaluateAll((s) => s.map((e) => e.innerHTML));
      expect(marks[0]).not.toBe(marks[1]);
      await card.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await clean(page);
      await shot(page, 'sheet-change-refuse', size.width);
    });

    // Purpose: the account that can't load draws Try again and Sign out with their icons (R3-47).
    test("the account that can't load: Try again and Sign out", async ({ page }) => {
      await page.goto('/layout.html?as=player&g1133c=noAccount');
      await expect(page.getByText(/Couldn't load your account/)).toBeVisible();
      await iconFirst(page, 'Try again');
      await iconFirst(page, 'Sign out');
      await clean(page);
      await shot(page, 'no-account', size.width);
    });

    // Purpose: Give to a player with nobody to give to says the fact only, with Invite a player (R4-38).
    test('Give to a player with no players: the fact only', async ({ page }) => {
      await page.goto('/layout.html?as=gm&g1133c=noPlayers');
      await page.getByRole('button', { name: /The Heron Watch/ }).first().click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: 'More for Ilka of the Heron Watch' }).click();
      await page.getByRole('button', { name: 'Give to a player', exact: true }).click();
      const pop = page.getByRole('dialog', { name: 'Give to a player' });
      await expect(pop.getByText('No players yet.', { exact: true })).toBeVisible();
      await expect(pop.getByText(/Invite someone/)).toHaveCount(0);
      await expect(pop.getByRole('button', { name: 'Invite a player' })).toBeVisible();
      await clean(page);
      await shot(page, 'give-no-players', size.width);
    });

    // Purpose: the Class step with no class open says the fact only (R4-52).
    test('the Class step with no class open: the fact only', async ({ page }) => {
      await page.goto('/layout.html?as=new&creation=full&g1133c=noClass');
      await walk(page, 'Class');
      await expect(page.getByText('No class is open to this pick.', { exact: true })).toBeVisible();
      await expect(page.getByText(/Go back and change it/)).toHaveCount(0);
      await noToast(page);
      await clean(page);
      await shot(page, 'creation-no-class', size.width);
    });

    // Purpose: First spells with the class's table kept for the GM: no line in the group, the ⓘ opens it (R4-57).
    test("First spells with the GM's table: the how-to behind the group's ⓘ", async ({ page }) => {
      await page.goto('/layout.html?as=new&creation=full&g1133c=unshared');
      await walk(page, 'First spells');
      const info = page.getByRole('button', { name: 'About Rolled at the table' });
      await expect(info).toBeVisible();
      await expect(page.getByText(/Roll it with your GM at the table/)).toHaveCount(0);
      const box = (await info.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      // The ⓘ stands beside the title, on its row, at 375 too.
      const title = (await page.locator('.pick-group__title', { hasText: 'Rolled at the table' }).boundingBox())!;
      expect(box.y).toBeLessThan(title.y + title.height);
      expect(box.y + box.height).toBeGreaterThan(title.y);
      await info.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await noToast(page);
      await clean(page);
      await shot(page, 'creation-unshared', size.width);
      await info.click();
      await expect(page.getByRole('dialog', { name: 'Rolled at the table' }).getByText(/Roll it with your GM at the table/)).toBeVisible();
      await shot(page, 'creation-unshared-info', size.width);
    });

    // Purpose: the Languages step with no language in the setting says the fact only (R4-55).
    test('the Languages step with none listed: the fact only', async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=new&creation=full&g1133c=noLanguages');
      await walk(page, 'Languages');
      await expect(page.getByText('Your setting lists no other language.', { exact: true })).toBeVisible();
      await expect(page.getByText(/Type one with Other/)).toHaveCount(0);
      await noToast(page);
      await clean(page);
      await shot(page, 'creation-no-languages', size.width);
    });

    // Purpose: a search that finds no language says the fact only, under the search (R4-55).
    test('the Languages search with no match: the fact only', async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=new&creation=full&g1133c=manyLanguages');
      await walk(page, 'Languages');
      await page.getByRole('searchbox', { name: 'Search languages' }).fill('Gull speech');
      await expect(page.getByText('No language by that name.', { exact: true })).toBeVisible();
      await noToast(page);
      await clean(page);
      await shot(page, 'creation-language-no-match', size.width);
    });

    // Purpose: low scores offer Start over and Keep them, each with its icon left of the words (R3-12).
    test('a weak roll: Start over and Keep them', async ({ page }) => {
      await page.goto('/layout.html?as=new&creation=full&g1133c=weakRoll');
      await page.getByRole('button', { name: /The Fen Census/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
      await next(page);
      await expect(h1(page)).toHaveText(/^Scores/);
      for (const score of ['Muscle', 'Nimbleness', 'Grit', 'Wit', 'Lore', 'Charm']) await page.getByLabel(score, { exact: true }).fill('4');
      await expect(page.getByText(/^Weak roll\./)).toBeVisible();
      await iconFirst(page, 'Start over');
      await iconFirst(page, 'Keep them');
      await page.getByRole('button', { name: 'Start over', exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await clean(page);
      await shot(page, 'creation-weak-roll', size.width);
    });

    // Purpose: a kit's roll at the table, in its own pop-up: Back and Done each draw their icon left of the word (R3-11).
    test("a kit's roll sequence: Back and Done", async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=new&creation=full&g1133c=quickKit');
      await walk(page, 'First spells');
      await page.getByRole('checkbox', { name: 'Pick Reed whisper' }).click();
      await page.getByRole('checkbox', { name: 'Pick Mire grip' }).click();
      await page.getByRole('radio', { name: /Damp wick/ }).click({ position: { x: 20, y: 20 } });
      await page.getByRole('checkbox', { name: 'Pick Frog chorus' }).click();
      await page.getByRole('checkbox', { name: 'Pick Dry boots' }).click();
      await next(page);
      await expect(h1(page)).toHaveText('Gear');
      await page.getByRole('button', { name: 'Quick bundle', exact: true }).click();
      await page.getByRole('dialog', { name: 'Quick bundle' }).getByRole('button', { name: 'Pick Quick bundle' }).click();
      const rolls = page.getByRole('dialog', { name: 'Quick bundle' });
      await expect(rolls.getByText('Roll 1 of 1')).toBeVisible();
      await iconFirst(rolls, 'Back');
      await iconFirst(rolls, 'Done');
      await noToast(page);
      await clean(page);
      await shot(page, 'creation-kit-rolls', size.width);
    });

    // Purpose: "Which season?" from the Weather sheet shows the seasons and Not now; its ⓘ opens what picking does (R4-6).
    // The GM reaches the Weather sheet from the Scene's Weather tile (#1677); the ⋯ has no Weather row since #1670.
    test('Which season? and its ⓘ', async ({ page }) => {
      await page.goto('/layout.html?as=gm&date=1&g1133c=season');
      await page.getByRole('button', { name: /The Wet Road/ }).click();
      await page.getByRole('button', { name: 'Roll for weather', exact: true }).click();
      await page.getByRole('button', { name: 'Which season?', exact: true }).click();
      const ask = page.getByRole('dialog', { name: 'Which season?' });
      await expect(ask.getByRole('button', { name: 'autumn', exact: true })).toBeVisible();
      await expect(ask.getByRole('button', { name: 'Not now', exact: true })).toBeVisible();
      const info = ask.getByRole('button', { name: 'About picking the season' });
      const box = (await info.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      await clean(page);
      await shot(page, 'which-season', size.width);
      await info.click();
      await expect(page.getByRole('dialog').last()).toBeVisible();
      await shot(page, 'which-season-info', size.width);
    });

    // Purpose: What we know with nothing shared says the fact only, its ⓘ beside it (R4-60).
    test('What we know with nothing shared: the fact, and the ⓘ', async ({ page }) => {
      await page.goto('/layout.html?as=player&g1133c=unshown');
      await page.getByRole('button', { name: /The Long Fen Road/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^What we know/ }).click();
      const known = page.getByRole('dialog', { name: 'What we know' });
      await expect(known.getByText('Nothing shared yet.', { exact: true })).toBeVisible();
      const info = known.getByRole('button', { name: 'About What we know' });
      const box = (await info.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      await clean(page);
      await shot(page, 'what-we-know-empty', size.width);
      await info.click();
      await expect(page.getByRole('dialog', { name: 'What we know' })).toHaveCount(2);
      await shot(page, 'what-we-know-info', size.width);
    });

    // Purpose: a full pop-up's bar draws its back mark as the back icon, not "‹" (R3-52, the bar form): a table opened
    // from the Table library.
    test("the step back in a full pop-up's bar: the back icon", async ({ page }) => {
      await page.goto('/layout.html?as=gm&tables=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await page.getByRole('button', { name: 'Table library ›' }).click();
      await page.getByRole('button', { name: /^Mortal, d4/ }).click();
      const table = page.getByRole('dialog', { name: 'Mortal' });
      await expect(table.getByRole('button', { name: 'Back', exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
      await expect(table.getByText('‹')).toHaveCount(0);
      await clean(page);
      await shot(page, 'back-bar', size.width);
    });

    // Purpose: a sheet's step back in its head is the back icon, not "‹" (R3-52, the head form): a town place's part
    // opened from its place.
    test("the step back in a sheet's head: the back icon", async ({ page }) => {
      await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
      await page.goto('/layout.html?as=gm&gmTown=under&townPlaces=8');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      const places = page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
      await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
      await places.getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Open 1a. The crypt' }).click();
      const back = page.getByRole('dialog').getByRole('button', { name: 'Back', exact: true });
      await expect(back.locator('svg.icon:first-child')).toHaveCount(1);
      await expect(back).not.toContainText('‹');
      await clean(page);
      await shot(page, 'back-head', size.width);
    });
  });
}
