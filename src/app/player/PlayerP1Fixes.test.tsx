// @vitest-environment jsdom
// The Player screen brought to frame P1 of december/14 (Francis's approval of 19 Nov 2026, with its fixes; plan dec-13,
// rows C10, C15 and the ten fixes of `dec13-fix-p1-departures`). Against the shared P1-like character (Brannoch, as the
// layout page's ?p1=1 makes him). Invented names only. From #1848 on the new Player tab (page 99); 5, 6, 7, 7a, 7b, 8, 8a,
// 9, P3a and P3b are of today's page, whose parts go with #1850: each says so at its test. Purposes:
//   0. The sample's weapon in hand reads a small to-hit sum ("d20 +3"), not the class's 18 read as a bonus ("+20").
//   2. The armour class and attack tiles are labelled in whole words, "Armour class" and "Attack", and the Player
//      screen's tile labels are drawn in plain case (no small capitals).
//   3. A score whose modifier is nothing reads "+0" under it, and is heard with it (tfr-3, which reversed fix 3 of
//      19 Nov 2026 on Francis's yes; row C11 of the test feedback, page M1).
//   3a. A score with a change waiting for the GM keeps its modifier under it, and the tile says nothing of the change
//      (page M1, frame M1g: his fix of 19 Nov 2026); the notices box says it (row C1).
//   3b. The full sheet's own page shows the same "+0" (one block, built once).
//   4. The top row ends with ⋯ and the player's "!"; the Log is under ≡, after the tabs.
//   5. The Movement card reads the fight's figure and the speed in two boxes, each with its unit (lsc-5, frame 91-P).
//   6. The load's line says "coins’ weight", and its card is left-aligned and upright (not italic, not centred).
//   7. A pinned weapon not in hand shows its two rolls with their die glyphs ("d20 +3", "d4"), not "+20, 1d4".
//   8. A trait with uses shows a plain ember beside its name; "1 of 1 left" is heard, not shown (lsc-6).
//   9. On the Player tab at every width the full sheet's foot names a trait with uses too, as frames 91-F1 and 91-F2
//      draw it (Francis, 18 Dec 2026), beside its own row above with Use (tried here on a landscape tablet; the
//      layout spec lsc-embers-foot pictures 820 and 375).
// Row P3 (page 28, approved 2026-11-20; pg28-3, ⚑ 26):
//   P3a. A pinned ability without uses leaves its foot row's line; the row still opens every one, the pinned one marked
//        with the star; it stands in the right column's list as a row, whose pop-up (its entry) moves it.
//   P3b. With every one of a foot row's names pinned, the row stays and its line says where they went.
// Row P4 (euf-2; page 26's fix 1, drawn on page 28's frame M4e):
//   P4a. In the Player tab's Abilities book each name has its Pin star; a tap pins it (an ability with no uses), and
//        pinned it reads "Unpin" and stands under the star line at the right.
//   P4b. The full sheet's own page carries no star on an entry (pins are the Player tab's).
// The review's nits of 19 Nov 2026 (P1 again):
//   2a. The Attack tile signs its figure when the rules read the attack as a bonus ("+1"), and a screen reader hears it.
//   5.  The sample says its speed as P1 does, in lsc-5's two boxes: "40" and "120", each "paces".
//   6a. The tier's name keeps a 44 px wide target, short as it is.
//   7a, 7b. A pinned weapon's and a pinned trait's star leads its name (P1's "★ Shortbow", "★ Horn charge").
//   8a. A trait row's ember is the plain kind (lsc-6 replaced the ink pips).
import { cleanup, render, screen, within } from '@testing-library/react';
import { openSections } from '../../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { openFullSheetFromMenu } from '../../testing/openFullSheet.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
// The stylesheets as written (the test run leaves CSS out), read as creationRetest3.test.tsx reads parts.css.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const playerCss = fs.readFileSync('./src/app/PlayerScreen.css', 'utf8');
const packCss = fs.readFileSync('./src/app/PackScreen.css', 'utf8');
const tilesCss = fs.readFileSync('./src/app/player/PlayerTiles.css', 'utf8');
const partsCss = fs.readFileSync('./src/ui/parts.css', 'utf8');

/** A landscape tablet: the media queries for 1024 px and up match (two columns, the full sheet's foot beside). */
function landscape() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /min-width:\s*(1024|700|600)px/.test(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  }));
}

/** Brannoch, as the layout page's ?p1=1 makes him. */
async function brannoch() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

/**
 * Today's page, for a test of a part that goes with #1850. Each such test names the ruling that ended its part and the
 * newer test of the same rule.
 */
const todaysPage = () => window.history.replaceState(null, '', '/');

/** The CSS rule bodies for an exact selector. */
const ruleOf = (css: string, selector: string) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
};

describe('the Player screen brought to frame P1', () => {
  // Purpose 0.
  it('reads a small to-hit sum on the weapon in hand, not the class figure read as a bonus', async () => {
    await brannoch();
    const block = await screen.findByRole('region', { name: 'Weapon in hand' });
    const hit = [...block.querySelectorAll('.weapon-tile__roll')].map((r) => r.textContent!.replace(/\s+/g, ' ').trim())[0];
    expect(hit).toBe('d20 +3 to hit');
  });

  // Purpose 2.
  it('labels the armour class and attack tiles in whole words, drawn in plain case', async () => {
    await brannoch();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    expect([...vitals.querySelectorAll('.vitals__tiles .tile > .stat-tile .stat-tile__label')].map((l) => l.textContent)).toEqual(['Armour class', 'Attack']);
    // The tiles' labels (scores, saves; and, in their tiles since la-5, armour class and attack).
    const rule = ruleOf(playerCss, '.player .book-type :is(.stat-row, .score-row, .save-tiles) .stat-tile__label');
    const tileRule = ruleOf(tilesCss, '.player .book-type .vitals__tiles .stat-tile__label');
    for (const r of [rule, tileRule]) {
      expect(r).toMatch(/font-variant:\s*normal/);
      expect(r).toMatch(/font-family:\s*var\(--font-book-text\)/);
      expect(r).toMatch(/letter-spacing:\s*0/);
    }
  });

  // Purpose 2a.
  it('signs the Attack tile’s figure when the rules read the attack as a bonus, and says it so', async () => {
    await brannoch();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    const attack = within(vitals).getByRole('button', { name: /^Attack / });
    expect(attack.querySelector('.stat-tile__value')!.textContent).toBe('+1');
    expect(attack.getAttribute('aria-label')).toBe("Attack +1: how it's worked out");
  });

  // Purpose A3 (test feedback of 19 Nov 2026, item 5; tfw-7): the Attack box's small line and its pop-up read the same
  // figures, each kind with a capital ("Back to Missile", Francis, 2026-11-25, reversing dec-14 row 7b). The sample's
  // setting names no AC style, so both read the scores' modifiers (the pop-up's old lines, A4); a setting with a style
  // reads the totals (sheetCombat.test.tsx).
  it('reads the Attack box’s small line as its pop-up does, with a capital on each kind', async () => {
    const { user } = await brannoch();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    const attack = within(vitals).getByRole('button', { name: /^Attack / });
    expect(attack.querySelector('.stat-tile__caption')!.textContent).toBe('Melee +2, Missile +1');
    await user.click(attack);
    const sheet = within(await screen.findByRole('dialog', { name: 'Attack' }));
    expect(sheet.getByText('Melee +2 from Muscle')).toBeTruthy();
    expect(sheet.getByText('Missile +1 from Nimbleness')).toBeTruthy();
  });

  // Row 7a of docs/plans/dec-14-player-audit-fixes.md (A2, page 39; approved 2026-11-24). Purpose: the armour class
  // tile's line names the score by the setting's own long name, then its figure ("Nimbleness +1"), never "AC", "from"
  // or the short name; its pop-up names the score the same way (page 39's A2-7).
  it('reads the armour class tile’s line in whole words, as its pop-up names the score', async () => {
    const { user } = await brannoch();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    const ac = within(vitals).getByRole('button', { name: /^Armour class / });
    const line = ac.querySelector('.stat-tile__caption')!.textContent!;
    expect(line).toBe('Nimbleness +1');
    expect(line).not.toMatch(/\bAC\b|\bfrom\b|NIM/);
    await user.click(ac);
    const sheet = await screen.findByRole('dialog', { name: 'Armour class' });
    expect(sheet.textContent).toContain('Nimbleness');
  });

  // Purpose 3.
  it('shows "+0" under a score whose modifier is nothing, and says it', async () => {
    await brannoch();
    const lore = await screen.findByRole('button', { name: /^Lore 9/ });
    expect(lore.textContent).toBe('Lore9+0');
    expect(lore.getAttribute('aria-label')).toBe('Lore 9, +0 save bonus: where it comes from');
    // Heard as the others are, with its column's words.
    expect(screen.getByRole('button', { name: /^Muscle 15/ }).getAttribute('aria-label')).toBe('Muscle 15, +2 melee: where it comes from');
    // A score with a modifier keeps it.
    expect(screen.getByRole('button', { name: /^Muscle 15/ }).textContent).toBe('Muscle15+2');
  });

  // Purpose 3b.
  it('shows "+0" under that score on the full sheet’s own page too', async () => {
    const { user } = await brannoch();
    await openFullSheetFromMenu(user);
    await screen.findByRole('region', { name: 'Level' });
    const scores = within(screen.getByRole('region', { name: 'Scores' }));
    expect(scores.getByRole('button', { name: /^Lore 9/ }).textContent).toBe('Lore9+0');
    expect(scores.getByRole('button', { name: /^Muscle 15/ }).textContent).toBe('Muscle15+2');
  });

  // Purpose 3a.
  it('keeps a score’s modifier while a change to it waits for the GM, and says nothing of the change on the tile', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    await addP1Character(world, { gm, sam, fenPack, head: 'bare' });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    // Muscle 15 → 16 waits: the notices say so (row C1), behind the Menu bar's Notices on a tablet (mpd-3).
    await user.click(await screen.findByRole('button', { name: /, open it$|^Notices, 1 new$/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Notices' })).getByText('Waiting for your GM: Muscle 15 → 16')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    const muscle = screen.getByRole('button', { name: /^Muscle 15/ });
    expect(muscle.textContent).toBe('Muscle15+2');
    expect(muscle.getAttribute('aria-label')).not.toMatch(/waiting/);
    expect(screen.queryByText(/16 waiting/)).toBeNull();
  });

  // Purpose 4.
  // On the new page (#1833, #1844; 99-P1) the bar ends with ⋯ and the player's "!" (92-11), and nothing else: Messages is
  // under ≡ (playerPage/editBook.test.tsx), and so is Log, after the tabs (mpd-1).
  it('keeps only ⋯ then the "!" at the end of the bar, and puts Log in the drawer after the tabs', async () => {
    const { user } = await brannoch();
    const names = [...document.querySelectorAll('.top-row__end button')].map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Character options', 'Urgent, nothing waiting']);
    const rows = (await openSections(user)).getAllByRole('button').map((b) => b.textContent);
    expect(rows.at(-1)).toBe('Log');
  });

  // Purpose 5. From lsc-5 (frame 91-P) the card holds two boxes, the fight's figure then the speed, each with "paces"
  // (speedTile.test.tsx holds the rest); the speed is still named "Speed" to a screen reader. Today's page: the new one
  // has one figure (page 99, Movement; playerPage/playerPageVitals.test.tsx, "shows one speed, and both in the pop-up").
  it('reads the speed and the fight’s figure in two boxes, each with its unit', async () => {
    todaysPage();
    await brannoch();
    const speed = await screen.findByRole('button', { name: /^Speed 120.*: how it's worked out$/ });
    expect([...speed.querySelectorAll('.sheet__speed-figure')].map((f) => f.textContent)).toEqual(['40', '120']);
    expect([...speed.querySelectorAll('.sheet__speed-unit')].map((f) => f.textContent)).toEqual(['paces', 'paces']);
  });

  // Purpose 6, as the Load tile of 85-N (LR-4) says it: the load of the most, then the next level and where it starts.
  // Today's page: the new one's Load tile opens the Pack (ptb-25; playerPage/playerPageVitals.test.tsx, "the load at the
  // foot").
  it('says the load of the most with the next level, left-aligned and upright', async () => {
    todaysPage();
    await brannoch();
    const load = document.querySelector('.pack__load--once')!;
    expect(load).not.toBeNull();
    expect(load.querySelector('.auth__meta')!.textContent).toMatch(/^\d[\d,]* of 1,200(, \w[\w ]* at [\d,]+)?$/);
    expect(ruleOf(packCss, '.pack__load--once')).toMatch(/align-items:\s*stretch/);
    const tier = ruleOf(packCss, '.pack__load--once .pack__tier');
    expect(tier).toMatch(/font-style:\s*normal/);
    expect(tier).toMatch(/text-align:\s*start/);
  });

  // Purpose 6a: with no side padding, a short tier's name ("Light") still keeps a 44 px wide target.
  it('keeps the tier’s name a 44 px wide target', () => {
    expect(ruleOf(packCss, '.pack__load--once .pack__tier')).toMatch(/min-inline-size:\s*var\(--tap\)/);
  });

  // Purpose 7. Today's page: the new one's row says the rolls in words, "d20 +3 to hit, d4 damage" (ptb-22;
  // playerPage/playerPageLeft.test.tsx, "draws the ten pinned things of 99-P2 in order, with their lines and buttons").
  it('draws a pinned weapon’s rolls with their die glyphs, not "+20, 1d4"', async () => {
    todaysPage();
    await brannoch();
    const atHand = await screen.findByRole('region', { name: 'At hand' });
    const knife = within(atHand).getByRole('button', { name: /^Eel knife/ });
    const rolls = [...knife.querySelectorAll('.roll-figures__roll')];
    expect(rolls.map((r) => r.textContent)).toEqual(['d20 +3', 'd4']);
    expect(rolls.map((r) => r.querySelector('svg.die-glyph') !== null)).toEqual([true, true]);
    expect(knife.textContent).not.toMatch(/\+20|1d4/);
  });

  // Purpose 7a: the pinned knife's star leads its name, as P1 draws "★ Shortbow"; a screen reader still hears the name
  // first, then "pinned". Today's page: on the new one a row starts with the icon of its kind, and the star is in its
  // pop-up (ptb-22, ptb-24; itemPopUpPage.test.tsx).
  it('puts a pinned weapon’s star before its name', async () => {
    todaysPage();
    await brannoch();
    const atHand = await screen.findByRole('region', { name: 'At hand' });
    const knife = within(atHand).getByRole('button', { name: /^Eel knife, pinned/ });
    const name = knife.querySelector('.pack__name')!;
    expect(name.firstElementChild?.classList.contains('pinned-mark')).toBe(true);
    expect(knife.querySelector('.pack__sub .pinned-mark')).toBeNull();
  });

  // Purpose 7b: a pinned trait has its star before its name too (P1's "★ Horn charge"), and its uses as plain embers
  // (lsc-6); since row P3 it is a block in the right column's list, not At hand. Today's page: on the new one it is a row
  // at the left with its kind's icon first (ptb-22, ptb-23; playerPage/playerPageLeft.test.tsx).
  it('puts a pinned trait’s star before its name', async () => {
    todaysPage();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const id = await addP1Character(world, { gm, sam, fenPack });
    world.tables.character_play.find((p) => p.actor_id === id)!.pins = [{ kind: 'trait', key: 'Steady flame' }];
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const row = await within(list).findByRole('button', { name: /^Steady flame, pinned/ });
    // The title holds one line (91-E1, option B): the star, the name, its embers, then any roll figure.
    expect(row.querySelector('.list-row__title > .uses-title')!.firstElementChild?.classList.contains('pinned-mark')).toBe(true);
    expect(row.querySelector('.list-row__sub .pinned-mark')).toBeNull();
    expect(row.querySelector('.list-row__title .embers--plain')).not.toBeNull();
  });

  // Purpose 8 (lsc-6; 91-E1): a trait with uses shows a plain ember beside its name, and the words "1 of 1 left, back
  // each day" leave the row: a screen reader hears them after the name. Today's page: the new one has no list of traits,
  // and a pinned one's row has its marks (ptb-22; playerPage/playerPageLeft.test.tsx, "draws 0, 5, 6 and 28 uses").
  it('shows a trait’s uses as an ember beside its name, the words heard only', async () => {
    todaysPage();
    await brannoch();
    const row = await screen.findByRole('button', { name: 'Steady flame, 1 of 1 left, back each day' });
    const embers = row.querySelector('.list-row__title .embers')!;
    expect(embers.querySelectorAll('.embers__ember')).toHaveLength(1);
    expect(row.querySelector('.list-row__sub')).toBeNull();
    expect(embers.getAttribute('aria-hidden')).toBe('true');
  });

  // Purpose 8a (lsc-6, replacing the ink pips): a trait row's ember is the plain kind, in verdigris green, never ink.
  // Today's page, as Purpose 8.
  it('draws a trait row’s ember in the plain kind', async () => {
    todaysPage();
    await brannoch();
    const row = await screen.findByRole('button', { name: /^Steady flame/ });
    expect(row.querySelector('.embers.embers--plain')).not.toBeNull();
    expect(row.querySelector('.use-pips')).toBeNull();
    // Set off from the name by a further space step (91-E2's gap), on top of the title's own gap.
    expect(ruleOf(partsCss, '.uses-title > .embers')).toMatch(/margin-inline-start:\s*var\(--space-1\)/);
  });

  // Purpose 9. Today's page: the foot's rows are the three tiles on the new one (ptb-26), and the Abilities book lists
  // every ability (playerPage/playerPageRight.test.tsx, "Skills and Abilities").
  it('names a trait with uses in the full sheet’s foot too, beside its own row with Use', async () => {
    todaysPage();
    landscape();
    await brannoch();
    // The foot's Abilities row names the abilities without uses and Steady flame (with uses) too; Steady flame keeps
    // its own row with Use above.
    const abilities = await screen.findByRole('button', { name: /^Abilities/ });
    expect(abilities.textContent).toMatch(/Oath of light/);
    expect(abilities.textContent).toMatch(/Steady flame/);
    expect(screen.getByRole('button', { name: 'Use Steady flame' })).toBeTruthy();
  });

  // Purpose P3a: a pinned ability without uses leaves its foot row's line, the row still opening it with the star; it is
  // a row in the right column's list, and its entry moves it. Today's page: on the new one it is a half tile under the
  // star line (ptb-24, ptb-26; playerPage/playerPageRight.test.tsx, "shows the star line, then each pin with its words").
  it('takes a pinned ability out of the foot row’s line and into the list, its entry moving it', async () => {
    todaysPage();
    landscape();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const id = await addP1Character(world, { gm, sam, fenPack });
    world.tables.character_play.find((p) => p.actor_id === id)!.pins = [
      { kind: 'trait', key: 'Steady flame' },
      { kind: 'trait', key: 'Oath of light' },
    ];
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const row = await within(list).findByRole('button', { name: 'Oath of light, pinned' });
    expect(row.closest('.pinned-box')?.classList.contains('pinned-box--block')).toBe(false);
    // The foot's Abilities row no longer names it; it still opens it, with the star.
    const abilities = await screen.findByRole('button', { name: /^Abilities/ });
    expect(abilities.textContent).not.toMatch(/Oath of light/);
    await user.click(abilities);
    const opened = await screen.findByRole('dialog', { name: 'Abilities' });
    expect(within(opened).getByRole('button', { name: /^Oath of light.*, pinned$/ })).toBeTruthy();
    await user.click(within(opened).getByRole('button', { name: 'Close' }));
    // Its own pop-up (the entry) ends with Move up, the last pinned one having no Move down.
    await user.click(row);
    const entry = await screen.findByRole('dialog', { name: 'Oath of light' });
    expect(within(entry).queryByRole('button', { name: 'Move Oath of light down in At hand' })).toBeNull();
    await user.click(within(entry).getByRole('button', { name: 'Move Oath of light up in At hand' }));
    await vi.waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === id)!.pins).toEqual([
      { kind: 'trait', key: 'Oath of light' },
      { kind: 'trait', key: 'Steady flame' },
    ]));
  });

  // Purpose P3b: with every name in a foot row pinned, the row stays and its line says where they went. Today's page: the
  // new one has no foot rows (ptb-26), and its book lists every ability, pinned or not.
  it('keeps a foot row whose every name is pinned, its line saying so', async () => {
    todaysPage();
    landscape();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const id = await addP1Character(world, { gm, sam, fenPack });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    const traitsRow = await screen.findByRole('button', { name: /^Traits/ });
    const names = traitsRow.querySelector('.list-row__sub')!.textContent!.split(', ');
    cleanup();
    world.tables.character_play.find((p) => p.actor_id === id)!.pins = names.map((key) => ({ kind: 'trait', key }));
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    const after = await screen.findByRole('button', { name: /^Traits/ });
    // Frame M4h's words exactly (the review's finding 6 on #23).
    await vi.waitFor(() => expect(after.querySelector('.list-row__sub')?.textContent).toBe('All pinned: they are in the list above'));
  });

  // Purpose P4a: in the Abilities book an ability's star pins it with no toast; pinned, the star reads "Unpin" and the
  // ability stands on the page under the star line (ptb-2, ptb-24).
  it('pins an ability without uses by its star in the book, with no toast', async () => {
    landscape();
    const { user } = await brannoch();
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    const star = book.getByRole('button', { name: 'Pin Oath of light to top' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    await user.click(star);
    await vi.waitFor(() => expect(world.tables.character_play[0]!.pins).toEqual([{ kind: 'trait', key: 'Oath of light' }]));
    expect((await book.findByRole('button', { name: 'Unpin Oath of light' })).getAttribute('aria-pressed')).toBe('true');
    await user.click(book.getByRole('button', { name: 'Close' }));
    const line = await screen.findByRole('heading', { name: 'Pinned' });
    expect(within(line.nextElementSibling as HTMLElement).getByRole('button', { name: 'Oath of light' })).toBeTruthy();
    expect(screen.queryByText('Oath of light pinned to the top')).toBeNull();
  });

  // Purpose P4b: the full sheet's own page carries no star on an entry.
  it('puts no star on an entry of the full sheet’s own page', async () => {
    const { user } = await brannoch();
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: /^Oath of light/ }));
    const entry = await screen.findByRole('dialog', { name: 'Oath of light' });
    expect(within(entry).queryByRole('button', { name: 'Pin to top' })).toBeNull();
  });
});
