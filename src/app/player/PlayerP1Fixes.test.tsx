// @vitest-environment jsdom
// The Player screen brought to frame P1 of december/14 (Francis's approval of 19 Nov 2026, with its fixes; plan dec-13,
// rows C10, C15 and the ten fixes of `dec13-fix-p1-departures`). Against the shared P1-like character (Brannoch, as the
// layout page's ?p1=1 makes him). Invented names only. On the Player tab of page 99 (#1848). 5, 6, 7, 8, 9 and
// row P3 were of the parts that left with the old page (#1850). Purposes:
//   0. The sample's weapon in hand reads a small to-hit sum ("d20 +3"), not the class's 18 read as a bonus ("+20").
//   2. The armour class and attack tiles are labelled in whole words, "Armour class" and "Attack", and the Player
//      screen's tile labels are drawn in plain case (no small capitals).
//   3. A score whose modifier is nothing reads "+0" under it, and is heard with it (tfr-3, which reversed fix 3 of
//      19 Nov 2026 on Francis's yes; row C11 of the test feedback, page M1).
//   3a. A score with a change waiting for the GM keeps its modifier under it, and the tile says nothing of the change
//      (page M1, frame M1g: his fix of 19 Nov 2026); the notices box says it (row C1).
//   3b. The full sheet's own page shows the same "+0" (one block, built once).
//   4. The top row ends with ⋯ and the player's "!"; the Log is under ≡, after the tabs.
// Row P4 (euf-2; page 26's fix 1, drawn on page 28's frame M4e):
//   P4a. In the Player tab's Abilities book each name has its Pin star; a tap pins it (an ability with no uses), and
//        pinned it reads "Unpin" and stands under the star line at the right.
//   P4b. The full sheet's own page carries no star on an entry (pins are the Player tab's).
// The review's nits of 19 Nov 2026 (P1 again):
//   2a. The Attack tile signs its figure when the rules read the attack as a bonus ("+1"), and a screen reader hears it.
//   6a. The tier's name keeps a 44 px wide target, short as it is.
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
  // setting names no AC style, so the line reads the scores' modifiers (A4); the pop-up says the same modifier in each
  // row's words, and the total at its right (#2598). A setting with a style reads the totals (sheetCombat.test.tsx).
  it('reads the Attack box’s small line as its pop-up does, with a capital on each kind', async () => {
    const { user } = await brannoch();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    const attack = within(vitals).getByRole('button', { name: /^Attack / });
    expect(attack.querySelector('.stat-tile__caption')!.textContent).toBe('Melee +2, Missile +1');
    await user.click(attack);
    const sheet = within(await screen.findByRole('dialog', { name: 'Attack' }));
    expect(sheet.getByText('Melee: +2 from Muscle').closest('.breakdown-sheet__row')!.textContent).toBe('Melee: +2 from Muscle+3');
    expect(sheet.getByText('Missile: +1 from Nimbleness').closest('.breakdown-sheet__row')!.textContent).toBe('Missile: +1 from Nimbleness+2');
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

  // Purpose 6a: with no side padding, a short tier's name ("Light") still keeps a 44 px wide target.
  it('keeps the tier’s name a 44 px wide target', () => {
    expect(ruleOf(packCss, '.pack__load--once .pack__tier')).toMatch(/min-inline-size:\s*var\(--tap\)/);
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
