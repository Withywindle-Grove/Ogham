// The trap's pop-up and "Who is caught?" at the GM's place (#1697; scene-build SB24, SB25; page 97, 97-G70 to 97-G75 and
// 97-G79, approved 2026-12-22; the phone's 97-H26 to 97-H31 and 97-H34 by Claude), in a real browser on the layout page's
// invented jetty (`&bookRows=1&traps=1&caught=1`; `bookRows=long`, the messy one; `caught=ten`, ten long names). In
// plain words:
//   * each trap's name is underlined in the text and is a tap of 44 px; the text says no kind and no state;
//   * a card in the middle on a tablet, a sheet from the foot on a phone, never over 90% of its height;
//   * the kind's ring is 52 px, 44 px on a phone, and the eye, the book and the ✕ stand 8 px apart;
//   * the state in force is red, green or blue; the three are equal and at least 44 px;
//   * in "Who is caught?" the title and Apply stay in view while the people scroll; no name and no tag is cut;
//   * on a phone two names that don't fit on Apply become a count.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPlace(page: Page, { rows = '1', caught = '1' }: { rows?: '1' | 'folds' | 'long' | 'marks'; caught?: '1' | 'ten' } = {}) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=${rows}&caught=${caught}&traps=1`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const nameOf = (page: Page, name: string) => page.getByRole('link', { name: `Open the trap: ${name}` });
async function openTrap(page: Page, name = 'Loose planks', kind = 'Room trap') {
  await nameOf(page, name).click();
  const popUp = page.getByRole('dialog', { name: `${kind}: ${name}` });
  await expect(popUp.getByRole('button', { pressed: true })).toBeVisible();
  return popUp;
}
/** "Who is caught?" of the jar of oil, Ash and Wren picked, as 97-G75 draws them. */
const WREN = 'Wren of the Lantern Wardens';
async function openCaught(page: Page, picks = ['Ash', WREN], trap = 'Oil jar', caught: '1' | 'ten' = '1') {
  await openPlace(page, { caught });
  await (await openTrap(page, trap)).getByRole('button', { name: 'Sprung' }).click();
  const sheet = page.getByRole('dialog', { name: 'Who is caught?' });
  await expect(sheet.locator('.picked-people__pick')).toHaveCount(caught === 'ten' ? 10 : 8);
  for (const name of picks) await sheet.getByRole('button', { name, exact: true }).click();
  return sheet;
}
/** Puts an effect on a picked person: `turns` taps on +, then the condition's row. */
async function addEffect(page: Page, sheet: Locator, who: string, effect: string, turns = 0) {
  await sheet.getByRole('button', { name: `Add an effect to ${who}` }).click();
  const list = page.getByRole('dialog', { name: `Add an effect to ${who}` });
  for (let i = 0; i < turns; i++) await list.getByRole('button', { name: /^More/ }).click();
  await list.getByRole('searchbox').fill(effect);
  await list.getByRole('button', { name: `Add ${effect}`, exact: true }).click();
  await expect(list).toBeHidden();
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/trap-${name}.png` });
/** The ring is this token's colour, and the picked state's pill is tinted with the same colour (Francis, 2026-12-28). */
async function inItsColour(popUp: Locator, token: string) {
  const drawn = await popUp.evaluate((e, name) => {
    const probe = e.appendChild(document.createElement('i'));
    const colourOf = (colour: string) => {
      probe.style.color = colour;
      return getComputedStyle(probe).color;
    };
    const wanted = { ring: colourOf(`var(${name})`), state: colourOf(`color-mix(in srgb, var(${name}) 22%, var(--choice-pill))`) };
    probe.remove();
    const state = getComputedStyle(e.querySelector('.trap-sheet__foot [aria-pressed="true"]')!, '::before').backgroundColor;
    return { wanted, drawn: { ring: getComputedStyle(e.querySelector('.trap-kind__ring')!).color, state } };
  }, token);
  expect(drawn.drawn).toEqual(drawn.wanted);
}
const box = async (of: Locator) => (await of.boundingBox())!;
async function checked(page: Page, name: string) {
  await shot(page, name);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the trap (${width} px, ${scheme})`, () => {
      const phone = width === 375;
      test.use({ viewport: { width, height: phone ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-G70, 97-H26): the names of the three traps are the taps, underlined; nothing opened by itself, the
      // danger with no row is no tap, and no word of a kind or a state stands in the text.
      test('in the place’s text its name is the tap', async ({ page }) => {
        await openPlace(page);
        await nameOf(page, 'Loose planks').scrollIntoViewIfNeeded();
        await shot(page, `text-${width}-${scheme}`);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('link', { name: /^Open the trap/ })).toHaveCount(3);
        await expect(page.locator('.book-rows').first()).not.toContainText(/Armed|Room trap|Treasure trap/);
        for (const trap of ['Loose planks', 'Oil jar', 'Iron box']) expect(await nameOf(page, trap).evaluate((e) => getComputedStyle(e).textDecorationLine + getComputedStyle(e).borderBottomStyle)).toMatch(/underline|solid/);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (SB24 with 102-G1): a heading that is a trap keeps its place among the folding ones, as high and with its
      // words in line; the chevron and the name are two taps, each of 44 px, and neither covers the other.
      test('a heading that is a trap', async ({ page }) => {
        await openPlace(page, { rows: 'folds' });
        const chevron = page.getByRole('button', { name: 'What stands under Crack in the Floor' });
        // To the window's middle: on a phone WebKit brings a part at the foot into view under the tabs, which take its tap.
        await chevron.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot(page, `heading-${width}-${scheme}`);
        const starts = await page.locator('.book-rows__fold-name').evaluateAll((names) => names.map((name) => Math.round(name.getBoundingClientRect().left - name.closest('.book-rows')!.getBoundingClientRect().left)));
        expect(starts).toEqual([24, 24, 24, 24, 24]);
        const highs = await page.locator('.book-rows__fold').evaluateAll((folds) => folds.map((fold) => Math.round(fold.getBoundingClientRect().height)));
        expect(new Set(highs).size).toBe(1);
        const tap = await box(chevron);
        expect(Math.min(tap.width, tap.height)).toBeGreaterThanOrEqual(44);
        const at = await box(nameOf(page, 'Crack in the Floor'));
        const hit = (x: number, y: number) => page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest('button, [role="link"]')?.getAttribute('aria-label'), [x, y]);
        // All of its 44 px takes the tap, to both edges.
        for (const x of [tap.x + 1, tap.x + 22, tap.x + tap.width - 1]) expect(await hit(x, tap.y + 22)).toBe('What stands under Crack in the Floor');
        expect(await hit(at.x + 3, at.y + at.height / 2)).toBe('Open the trap: Crack in the Floor');
        await chevron.click();
        await expect(chevron).toHaveAttribute('aria-expanded', 'true');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await openTrap(page, 'Crack in the Floor', 'Room trap');
        await checked(page, `heading-open-${width}-${scheme}`);
      });

      // Purpose (#2486): a trap whose words hold a stat line: the line stands in the pop-up as on the place card, its labels
      // in the label's colour, its die drawn, the book's bold kept, and nothing is cut.
      test('its pop-up with a stat line', async ({ page }) => {
        await openPlace(page, { rows: 'marks' });
        const line = (await openTrap(page, 'Crab pit')).locator('.book-rows__stat');
        await expect(line).toHaveText('AC 4, HD 1 (5 hp), Att 1 × pincer (1d4)');
        await expect(line.locator('.stat-block__label b')).toHaveText(['AC', 'HD', 'Att']);
        await expect(line.locator('.stat-block__die svg')).toHaveCount(1);
        await checked(page, `stat-line-${width}-${scheme}`);
      });

      // Purpose (97-G71, 97-H27): the pop-up as the frame draws it, armed: the ring's size, the three tools 8 px apart,
      // three equal states of 44 px or more, the chance, and its place on the screen.
      test('its pop-up, armed', async ({ page }) => {
        await openPlace(page);
        const popUp = await openTrap(page);
        await checked(page, `armed-${width}-${scheme}`);
        const at = await box(popUp);
        if (phone) expect(Math.abs(at.y + at.height - 812)).toBeLessThanOrEqual(1);
        else expect(Math.abs(at.x + at.width / 2 - width / 2)).toBeLessThanOrEqual(2);
        const ring = await box(popUp.locator('.trap-kind__ring'));
        expect([Math.round(ring.width), Math.round(ring.height)]).toEqual(phone ? [44, 44] : [52, 52]);
        const drawn = await popUp.locator('.trap-kind__ring').evaluate((e) => ({ round: getComputedStyle(e).borderTopLeftRadius, glow: getComputedStyle(e).boxShadow }));
        expect(drawn.round).toBe('50%');
        expect(drawn.glow).not.toBe('none');
        const tools = [await box(popUp.getByRole('switch')), await box(popUp.getByRole('button', { name: 'Trap rules' })), await box(popUp.getByRole('button', { name: 'Close' }))];
        for (const [left, right] of [[tools[0]!, tools[1]!], [tools[1]!, tools[2]!]] as const) expect(right.x - (left.x + left.width)).toBeGreaterThanOrEqual(7.5);
        const states = await popUp.getByRole('group', { name: 'The trap' }).getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]));
        expect(states).toHaveLength(3);
        for (const [w, h] of states) {
          expect(Math.abs(w! - states[0]![0]!)).toBeLessThanOrEqual(1);
          expect(h).toBeGreaterThanOrEqual(44);
        }
        await expect(popUp.getByText('Springs on 1–2 on d6')).toBeVisible();
        // The picked state's pill stands off the pop-up's ground, in dark too, and its words are in the row's own face (125-10).
        const row = await popUp.getByRole('button', { pressed: true }).evaluate((e) => ({ picked: getComputedStyle(e, '::before').backgroundColor, ground: getComputedStyle(e.closest('[role="dialog"]')!).backgroundColor, face: getComputedStyle(e).fontFamily }));
        expect(row.picked).not.toBe(row.ground);
        expect(row.face).toMatch(/^"?Bitter/);
        await inItsColour(popUp, '--danger');
      });

      // Purpose (97-G73, 97-G74; 97-H29, 97-H30; 125-10; Francis, 2026-12-28): disarmed is green and sprung blue, on the
      // ring and in the picked state's pill, and neither says a chance.
      test('its pop-up, disarmed and sprung', async ({ page }) => {
        await openPlace(page);
        await (await openTrap(page)).getByRole('button', { name: 'Disarmed' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        const disarmed = await openTrap(page);
        await expect(disarmed.getByRole('button', { pressed: true })).toHaveText('Disarmed');
        await checked(page, `disarmed-${width}-${scheme}`);
        await expect(disarmed.getByText(/Springs on/)).toHaveCount(0);
        await inItsColour(disarmed, '--safe');
        await disarmed.getByRole('button', { name: 'Close' }).click();
        await (await openTrap(page, 'Oil jar')).getByRole('button', { name: 'Sprung' }).click();
        const noOne = page.getByRole('dialog', { name: 'Who is caught?' }).getByRole('button', { name: 'No one is caught' });
        await noOne.waitFor();
        await page.waitForTimeout(500); // for 0.4 s the button takes no tap: it may be the second half of the one on Sprung
        await noOne.click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        const sprung = await openTrap(page, 'Oil jar');
        await expect(sprung.getByRole('button', { pressed: true })).toHaveText('Sprung');
        await checked(page, `sprung-${width}-${scheme}`);
        await expect(sprung.getByText(/Springs on/)).toHaveCount(0);
        await inItsColour(sprung, '--spent');
      });

      // Purpose (97-G72, 97-H28): a treasure trap says so, with its own mark, the two words on one line on a phone too.
      test('its pop-up, a treasure trap', async ({ page }) => {
        await openPlace(page);
        const popUp = await openTrap(page, 'Iron box', 'Treasure trap');
        await checked(page, `treasure-${width}-${scheme}`);
        const lines = await popUp.locator('.trap-kind').evaluate((e) => {
          const range = document.createRange();
          range.selectNodeContents(e.lastChild!);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        });
        expect(lines).toBe(1);
      });

      // Purpose (messy data): a name of ten words, a trap with no kind, eleven faces of a d20 not in a row: all of it is
      // read, and on a phone the head and the states stay in view.
      test('its pop-up, long words', async ({ page }) => {
        await openPlace(page, { rows: 'long' });
        const long = page.getByRole('link', { name: /^Open the trap: The ledger of/ });
        await long.click();
        const popUp = page.getByRole('dialog', { name: /^Trap: The ledger of/ });
        await expect(popUp.getByRole('button', { pressed: true })).toBeVisible();
        await checked(page, `long-${width}-${scheme}`);
        const at = await box(popUp);
        // 90% is the phone's sheet; the card on a tablet keeps every card's own margins.
        if (phone) expect(at.height).toBeLessThanOrEqual(812 * 0.9 + 1);
        for (const part of [popUp.getByRole('button', { name: 'Close' }), popUp.getByRole('group', { name: 'The trap' })]) {
          const b = await box(part);
          expect(b.y).toBeGreaterThanOrEqual(at.y);
          expect(b.y + b.height).toBeLessThanOrEqual(at.y + at.height + 1);
        }
      });

      // Purpose (97-G75, 97-H31): two people picked, one with hit points and the fire, the other with the GM's own words:
      // the title and Apply in view, two columns on a tablet, a count on a phone where two names don't fit.
      test('"Who is caught?", as the frame', async ({ page }) => {
        const sheet = await openCaught(page);
        for (let i = 0; i < 4; i++) await sheet.getByRole('button', { name: 'More hit points Ash loses' }).click();
        await addEffect(page, sheet, 'Ash', 'On fire', 3);
        await checked(page, `caught-${width}-${scheme}`);
        const [first, second] = await sheet.locator('.picked-people__person').evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().top));
        expect(first === second).toBe(!phone);
        const apply = sheet.locator('.dialog__actions .button-primary');
        await expect(apply).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('heading', { name: 'Who is caught?' })).toBeInViewport({ ratio: 1 });
        await expect(apply).toHaveAccessibleName(phone ? 'Apply to 2 people' : `Apply to Ash and ${WREN}`);
        const steps = await sheet.locator('.picked-people__person .stepper button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
        expect(steps.length).toBe(4);
        for (const size of steps) expect(size).toBeGreaterThanOrEqual(phone ? 48 : 44);
        if (phone) expect((await box(sheet)).height).toBeLessThanOrEqual(812 * 0.9 + 1);
      });

      // Purpose (messy data): ten people with long names, one with a long typed effect and a stack of tags: nothing cut,
      // the tags whole, and the title and Apply in view from the first name to the last.
      test('"Who is caught?", ten long names and long words', async ({ page }) => {
        const sheet = await openCaught(page, [], 'Oil jar', 'ten');
        const names = await sheet.locator('.picked-people__name').allTextContents();
        const who = [names[0]!, names.find((n) => n.startsWith('Bartholomew'))!];
        for (const name of who) await sheet.getByRole('button', { name, exact: true }).click();
        await sheet.getByRole('button', { name: `Add an effect to ${who[0]}` }).click();
        const list = page.getByRole('dialog', { name: `Add an effect to ${who[0]}` });
        await list.getByRole('searchbox').fill('Your boots are full of cold black water and something in there is moving');
        await list.getByRole('button', { name: /^Write “Your boots/ }).click();
        for (const effect of ['Bog poison', 'Viper poison']) await addEffect(page, sheet, who[0]!, effect);
        await sheet.locator('.chip--remove').last().scrollIntoViewIfNeeded();
        await checked(page, `caught-long-${width}-${scheme}`);
        const cut = await sheet.locator('.chip--remove, .picked-people__name, .dialog__actions .button-primary').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
        expect(cut).toEqual([]);
        await sheet.locator('.picked-people__pick').last().scrollIntoViewIfNeeded();
        await expect(sheet.locator('.dialog__actions .button-primary')).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('heading', { name: 'Who is caught?' })).toBeInViewport({ ratio: 1 });
      });

      // Purpose (97-G79, 97-H34): "+ Effect" opens the list of page 97's status picker with the typed words first, and the
      // conditions that match under them.
      test('"+ Effect", typed words first', async ({ page }) => {
        const sheet = await openCaught(page);
        await sheet.getByRole('button', { name: 'Add an effect to Ash' }).click();
        const list = page.getByRole('dialog', { name: 'Add an effect to Ash' });
        await list.getByRole('searchbox').fill('Save vs poison');
        await expect(list.getByRole('button', { name: /^Write “Save vs poison”/ })).toBeVisible();
        await checked(page, `effect-${width}-${scheme}`);
        const first = await list.locator('.add-status__row').first().getAttribute('aria-label');
        expect(first).toMatch(/^Write “Save vs poison”/);
        // The two poisons stand under one row, their family's, as the list draws them on the Player tab.
        await expect(list.locator('.add-status__row')).toHaveCount(2);
        await expect(list.getByText('2 kinds: Bog poison, Viper poison')).toBeVisible();
        // Its row opens the two, with the shared Back alone on the first line.
        await list.locator('.add-status__row').nth(1).click();
        await expect(page.getByRole('list', { name: /^Kinds of / }).getByRole('button', { name: 'Add Viper poison', exact: true })).toBeVisible();
        await checked(page, `effect-family-${width}-${scheme}`);
      });
    });
  }
}
