// @vitest-environment jsdom
// The Magic tab's page (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7, B3 and Q1 to Q5, approved
// 2026-12-24). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the Fen
// Rules, Wenna a Reed-reader (an arcane book caster) and Brother Aldo a Lantern Warden (a divine caster serving the
// Lantern Saint). Purposes:
//   1. An arcane caster's page: the portrait, Memorise, Grimoire, Arcana and Spellcasting, then the list; nothing of the
//      page before (no Running now, no Spell save, no In memory, no caster chip, no rule buttons).
//   2. A divine caster's page: the portrait, Pray, Patron, Divinity and Spellcasting.
//   3. The portrait opens the Player tab; Memorise opens Memorise; Spellcasting opens the rules' book.
//   4. A lost book turns Memorise and Grimoire red, and both say so in their spoken names.
//   5. The list goes by level, then in the order prepared, a spell taken twice one row.
//   6. Cast acts at once with no toast: an ember turns into a cold ring. With none left the row is grey, its Cast looks
//      unavailable and says why, and spends nothing.
//   7. A level the patron withholds: its row says so, and its Cast says who withholds it, on the row and in the pop-up,
//      also when nothing is left of it.
//   8. Next rest, for a class with no casting kind: its figure is the Same as today switch (84-R1), on while nothing is
//      chosen; turning it off opens Prepare, and closing that with nothing chosen leaves it on; its Memorise button opens
//      Prepare too. With a choice it is off, "1 spell chosen" under it; turning it on drops the choice, with no toast.
//   9. Grimoire opens the book's spells; a spell there opens its sheet.
//  10. (#2136; 104-F1) A tap on Patron opens the patron's page: a patron whose pack gives its fields alone reads as its
//      entry does (the built `patronEntry`), its title, blurb, symbol, strictures, prayer, spells and garb, and its
//      source line naming the pack; a plain ✕ closes it.
//  11. With nothing ready, the list's place says so in the built words.
//  12. (#1000; 104-D5) The GM marks a book Lost, Found and Destroyed at its foot, each at once with no toast and one log
//      line; the Log's Undo of each puts the book back as it was, a destroyed one too, which has no Found.
//  13. (#1000) The GM's mark on another device turns the player's tiles and the open book red without a reload, and Found
//      turns them back; the player has no button for it, and a direct call by the player changes nothing.
//  14. (#1000) A mark that the server refuses says why from the tapped button, and the book stays as it was.
import { cleanup,render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { markSpellBook, type SpellBookState } from '../modules/characters/spellBook.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openSections, openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Spell = { spell: string; level: number };
const GLIMMER = { spell: 'glimmer', level: 1 };

/**
 * A level 1 caster of the Fen Rules: `kind` arcane (Wenna, a book caster) or divine (Aldo, serving the Lantern Saint).
 * `noKind`: the class says neither; `prepared`: today's spells, Glimmer twice by default; `chosen`: spells chosen for the
 * next rest; `withheld`: the patron is displeased and withholds these spell levels; `as`: who opens the tab, the player
 * or the GM, from Players.
 */
async function caster(
  kind: 'arcane' | 'divine',
  {
    noKind = false,
    prepared = [GLIMMER, GLIMMER],
    chosen = null,
    withheld = [],
    books = [],
    bookRule = null,
    as = 'player',
  }: { as?: 'player' | 'gm'; noKind?: boolean; prepared?: Spell[]; chosen?: Spell[] | null; withheld?: number[]; /** The spell books' rows (#998). */ books?: { name: string; state: string | null; spells: string[] }[]; /** The campaign's spell-book rule. */ bookRule?: 'standard' | null } = {},
) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],    magic: { text: { blocks: [{ h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }, { h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Praying for spells' }, { p: 'A warden asks at dusk.' }] }, sections: [{ heading: 'Praying for spells', castingTypes: ['divine'] }] },
  });
  const arcane = kind === 'arcane';
  entry('class', 'reed-reader', arcane ? 'Reed-reader' : 'Lantern Warden', {
    spellcasting: arcane
      ? { listId: 'fen-list', type: 'book', ...(noKind ? {} : { castingType: 'arcane' }), recover: 'restAndStudy' }
      : { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { range: 'Touch', notes: 'The reeds carry a word.' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Self', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'reed-whisper'] }, { level: 2, spells: ['heron-hush'] }] });
  entry('patron', 'lantern-saint', 'The Lantern Saint', {
    title: 'Warden of the last light',
    blurb: 'Keeper of the marsh lights.',
    // Only the divine class follows it: an arcane caster it took would have a patron still to pick (#2681).
    followers: { classes: [arcane ? 'lantern-warden' : 'reed-reader'] },
    holySymbol: 'A horn lantern, shuttered on one side.',
    holyGarb: [{ atSpellLevel: 0, text: 'A grey hood with a lantern badge' }],
    strictures: 'Never let a lit flame die by your neglect.',
    prayer: 'At dusk, with a lamp set facing the road.',
    spells: { swap: [{ level: 1, with: 'glimmer', replaces: 'reed-whisper' }] },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, arcane ? 'Wenna Rook' : 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }],
    spell_book: arcane ? ['glimmer', 'reed-whisper'] : [],
    creation: arcane ? {} : { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } },
  });
  if (bookRule) entry('option', 'fen-books', 'Book learning', { ruleKey: 'spell-books', default: bookRule, choices: [{ id: 'standard', name: 'Standard books' }] });
  books.forEach((book, i) => world.tables.spell_books.push({ id: `book-${i + 1}`, campaign_id: campaign, actor_id: actor, ...book, place: i + 1, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' }));
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared,
    chosen,
    spells_cast: {},
    uses_spent: {},
    ac_override: null,
    form_id: null,
    version: 1,
    rested_once: true,
  });
  if (withheld.length > 0)
    world.tables.patron_standings.push({ actor_id: actor, campaign_id: campaign, favoured: false, since: null, rolls: null, spells_a_day: withheld.map((level) => ({ level, count: 0 })), other: null, why: null, atone: null });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: /^Open .* magic$/ }));
  } else await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const row = () => within(screen.getByRole('group', { name: 'Magic today' }));
/** The row's buttons as a screen reader names them, in reading order. */
const tileNames = () => row().getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
const list = () => within(screen.getByRole('region', { name: 'Spells' }));
const spellNames = () => list().getAllByRole('listitem').map((li) => li.querySelector('.prepared-spell__open')!.getAttribute('aria-label'));
const castsStored = () => world.tables.character_play[0]!.spells_cast;
/** The small pop-up from the tapped button, whole. */
const said = async (words: string) => (await screen.findByText(words)).closest('[role="status"]')!.textContent;

describe('the row of tiles (104-A1, A2, Q1 to Q4)', () => {
  it('an arcane caster: the portrait, Memorise, Grimoire, Arcana, Spellcasting, and nothing of the page before', async () => {
    await caster('arcane');
    expect(tileNames()).toEqual(['Wenna Rook, open the Player tab', 'Memorise', 'Grimoire', 'Arcana', 'Spellcasting']);
    expect(document.querySelector('.caster-portrait--arcane')).not.toBeNull();
    for (const gone of ['Running now', 'Nothing running', 'Spell save', 'In memory today', 'Arcane caster', 'Magic rules', 'Spell lists', 'Next rest']) expect(screen.queryByText(gone)).toBeNull();
  });

  it('a divine caster: the portrait, Pray, Patron, Divinity, Spellcasting', async () => {
    await caster('divine');
    expect(await row().findByRole('button', { name: 'Patron, favoured' })).toBeTruthy();
    expect(tileNames()).toEqual(['Brother Aldo, open the Player tab', 'Pray', 'Patron, favoured', 'Divinity', 'Spellcasting']);
    expect(document.querySelector('.caster-portrait--divine')).not.toBeNull();
  });

  it('the portrait opens the Player tab', async () => {
    const user = await caster('arcane');
    await user.click(row().getByRole('button', { name: 'Wenna Rook, open the Player tab' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Magic today' })).toBeNull());
    expect((await openSections(user)).getByRole('button', { name: /^Player/ }).getAttribute('aria-current')).toBeTruthy();
  });

  it('Memorise opens Memorise, and Spellcasting opens the rules’ book', async () => {
    const user = await caster('arcane');
    await user.click(row().getByRole('button', { name: 'Memorise' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Memorise' })).getByRole('button', { name: 'Close' }));
    await user.click(row().getByRole('button', { name: 'Spellcasting' }));
    expect(await screen.findByRole('dialog', { name: 'Spellcasting' })).toBeTruthy();
  });

  // Purpose: never by colour alone: both red tiles say what is wrong; a second book at hand does not hide the lost one.
  it.each(['lost', 'destroyed'])('a %s book: Memorise and Grimoire say so', async (state) => {
    await caster('arcane', { books: [{ name: 'Mossy ledger', state, spells: ['glimmer'] }, { name: 'Grey folio', state: null, spells: ['glimmer'] }] });
    expect(tileNames().slice(1, 3)).toEqual([`Memorise, a spell book is ${state}`, `Grimoire, a spell book is ${state}`]);
    expect(row().getByRole('button', { name: /^Memorise/ }).textContent).toBe('Memorise');
  });
});

describe('the prepared spells (104-A1, A3, A5, B3)', () => {
  it('go by level, then in the order prepared, a spell taken twice one row', async () => {
    await caster('arcane', { prepared: [{ spell: 'heron-hush', level: 2 }, { spell: 'reed-whisper', level: 1 }, GLIMMER, { spell: 'reed-whisper', level: 1 }] });
    expect(spellNames()).toEqual(['Reed whisper, 2 of 2 left today, Level 1, Touch', 'Glimmer, 1 of 1 left today, Level 1, Instant, 30 ft', 'Heron hush, 1 of 1 left today, Level 2, Self']);
  });

  it('Cast at once, with no toast: an ember turns cold; with none left the row is grey and Cast says why', async () => {
    const user = await caster('arcane');
    const embers = () => [document.querySelectorAll('.prepared-spells .embers__ember').length, document.querySelectorAll('.prepared-spells .embers__spent').length];
    const cast = () => list().getByRole('button', { name: 'Cast Glimmer' });
    expect(embers()).toEqual([2, 0]);
    expect(cast().getAttribute('aria-disabled')).toBeNull();
    await user.click(cast());
    await waitFor(() => expect(embers()).toEqual([1, 1]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(cast());
    await waitFor(() => expect(embers()).toEqual([0, 2]));
    expect(cast().getAttribute('aria-disabled')).toBe('true');
    await user.click(cast());
    expect(await said('None left today.')).toBe('None left today.It comes back after a night’s rest.');
    expect(castsStored()).toEqual({ '1:glimmer': 2 });
  });

  // Purpose: a spell of a withheld level still has its embers, but Cast spends none and says who withholds it: a night's
  // rest would not bring it back, so that is never said. The level that is not withheld casts as ever.
  it('a withheld level: grey, its row and its Cast say who withholds it, and nothing is spent', async () => {
    const user = await caster('divine', { withheld: [2], prepared: [GLIMMER, { spell: 'heron-hush', level: 2 }] });
    expect(await list().findByRole('button', { name: 'Heron hush, 1 of 1 left today, Level 2, withheld by the Lantern Saint, Self' })).toBeTruthy();
    const cast = list().getByRole('button', { name: 'Cast Heron hush' });
    expect(cast.getAttribute('aria-disabled')).toBe('true');
    await user.click(cast);
    expect(await said('Level 2 spells are withheld.')).toBe('Level 2 spells are withheld.They are withheld by the Lantern Saint until you atone.');
    await user.click(document.body);
    await user.click(list().getByRole('button', { name: /^Heron hush/ }));
    await user.click(within(await screen.findByRole('dialog', { name: /^Heron hush/ })).getByRole('button', { name: 'Cast Heron hush' }));
    expect(await said("Can't cast Heron hush")).toBe("Can't cast Heron hushLevel 2 spells are withheld. They are withheld by the Lantern Saint until you atone.");
    expect(castsStored()).toEqual({});
    expect(list().getByRole('button', { name: 'Cast Glimmer' }).getAttribute('aria-disabled')).toBeNull();
  });

  // Purpose (review of PR 2182, nit 5): while the patron's standing could not be read, the row stays as it is and Cast
  // says why and spends nothing, on the tab and on the pinned spell; that tap reads it again, so the next one casts.
  it('a standing that could not be read: Cast says so, reads again, and then casts', async () => {
    world.failTable('patron_standings', 'Failed to fetch');
    const user = await caster('divine');
    const cast = () => list().getByRole('button', { name: 'Cast Glimmer' });
    expect(cast().getAttribute('aria-disabled')).toBeNull();
    await waitFor(async () => {
      await user.click(cast());
      expect(await said('Couldn’t read your patron’s favour.')).toBe('Couldn’t read your patron’s favour.Check your connection and try again.');
    });
    expect(castsStored()).toEqual({});
    world.failTable('patron_standings', null);
    await user.click(document.body);
    await user.click(cast());
    await waitFor(async () => {
      await user.click(cast());
      expect(castsStored()).toEqual({ '1:glimmer': 1 });
    });
  });

  it('nothing ready says so, in the words for this caster', async () => {
    await caster('arcane', { prepared: [] });
    expect(list().getByText('Nothing ready')).toBeTruthy();
    expect(list().getByText(/^You haven't chosen since your last rest\./)).toBeTruthy();
    expect(list().queryByRole('button', { name: /^Cast/ })).toBeNull();
  });
});

describe('Next rest, for a class with no casting kind (84-R1, until #2145)', () => {
  const restTile = () => screen.getByRole('group', { name: 'More magic' }).querySelector('.magic-rest') as HTMLElement;

  it('the Same as today switch on; off opens Prepare, and closing it with nothing chosen leaves it on', async () => {
    const user = await caster('arcane', { noKind: true });
    expect(tileNames()).toEqual(['Wenna Rook, open the Player tab', 'Spellcasting']);
    const rest = restTile();
    const same = within(rest).getByRole('switch', { name: 'Same as today' });
    expect(same.getAttribute('aria-checked')).toBe('true');
    await user.click(same);
    const prepare = await screen.findByRole('dialog', { name: 'Prepare' });
    await user.click(within(prepare).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Prepare' })).toBeNull());
    expect(within(rest).getByRole('switch', { name: 'Same as today' }).getAttribute('aria-checked')).toBe('true');
    expect(world.tables.character_play[0]!.chosen).toBeNull();
    await user.click(within(rest).getByRole('button', { name: 'Memorise' }));
    expect(await screen.findByRole('dialog', { name: 'Prepare' })).toBeTruthy();
  });

  it('with a choice: the switch off, the count under it; turned on, the choice is dropped with no toast', async () => {
    const user = await caster('arcane', { noKind: true, chosen: [{ spell: 'reed-whisper', level: 1 }] });
    const rest = restTile();
    const same = within(rest).getByRole('switch', { name: 'Same as today' });
    expect(same.getAttribute('aria-checked')).toBe('false');
    expect(within(rest).getByText('1 spell chosen')).toBeTruthy();
    await user.click(same);
    await waitFor(() => expect(world.tables.character_play[0]!.chosen).toBeNull());
    await waitFor(() => expect(within(rest).getByRole('switch', { name: 'Same as today' }).getAttribute('aria-checked')).toBe('true'));
    expect(within(rest).queryByText('1 spell chosen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

});

describe('what the Grimoire and Patron tiles open', () => {
  it('Spell book: Grimoire opens the book’s spells, each opening its sheet', async () => {
    const user = await caster('arcane');
    await user.click(row().getByRole('button', { name: 'Grimoire' }));
    const book = within(await screen.findByRole('dialog', { name: 'Spell book' }));
    await user.click(book.getByRole('button', { name: /^Reed whisper/ }));
    const spell = within(await screen.findByRole('dialog', { name: 'Reed whisper' }));
    // From a book a spell is only to read (MGT5).
    expect(spell.queryByRole('button', { name: /^Cast/ })).toBeNull();
  });

  // Purpose: each book shows its own spells, folds by its name, and counts them only where the rule has a limit (MGT9).
  it('Spell books: a box for each, its count under the rule’s limit, and its name folding it', async () => {
    const books = [{ name: 'Mossy ledger', state: null, spells: ['glimmer', 'reed-whisper'] }, { name: 'Grey folio', state: null, spells: ['glimmer'] }];
    const user = await caster('arcane', { books, bookRule: 'standard' });
    await user.click(row().getByRole('button', { name: /^Grimoire/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Spell books' }));
    const ledger = within(sheet.getByRole('region', { name: 'Mossy ledger' }));
    expect(ledger.getByRole('heading', { name: /^Level 1 ?, 2 of 2$/ })).toBeTruthy();
    const folio = within(sheet.getByRole('region', { name: 'Grey folio' }));
    expect(folio.getByRole('heading', { name: /^Level 1 ?, 1 of 2$/ })).toBeTruthy();
    expect(folio.queryByRole('button', { name: /^Reed whisper/ })).toBeNull();
    await user.click(folio.getByRole('button', { name: 'Grey folio', expanded: true }));
    expect(folio.getByRole('button', { name: 'Grey folio', expanded: false })).toBeTruthy();
    expect(folio.queryByRole('button', { name: /^Glimmer/ })).toBeNull();
    // The other book stays open; a player has no button that marks a book.
    expect(sheet.getByRole('button', { name: /^Reed whisper/ })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /lost|destroyed|found/i })).toBeNull();
  });

  // Purpose: with no rule about books there is no limit, so no count shows (MGT9).
  it('Spell books: no count without a limit', async () => {
    const user = await caster('arcane');
    await user.click(row().getByRole('button', { name: /^Grimoire/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Spell book' }));
    expect(sheet.getByRole('heading', { name: 'Level 1' })).toBeTruthy();
    expect(sheet.queryByText(/\d\/\d/)).toBeNull();
  });

  // Purpose: a lost or destroyed book says so in words and in its spoken name, shows no count, and Replace stores nothing (MGT9, MGT11).
  it('Spell books: a lost and a destroyed book, and what Replace says', async () => {
    const books = [{ name: 'Mossy ledger', state: 'lost', spells: ['glimmer'] }, { name: 'Grey folio', state: 'destroyed', spells: ['glimmer'] }];
    const user = await caster('arcane', { books, bookRule: 'standard' });
    await user.click(row().getByRole('button', { name: /^Grimoire/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Spell books' }));
    expect(sheet.getByText('Spell book lost')).toBeTruthy();
    expect(sheet.getByText('Spell book destroyed')).toBeTruthy();
    expect(sheet.getByRole('button', { name: /^Mossy ledger ?, spell book lost$/ })).toBeTruthy();
    expect(sheet.queryByText(/\d\/\d/)).toBeNull();
    const events = world.tables.events.length;
    await user.click(sheet.getByRole('button', { name: 'Replace Mossy ledger' }));
    const said = await screen.findByText('Downtime is not in the app yet.');
    expect(said.closest('.button-tip, [role="dialog"]')?.textContent).toContain('Tell your GM what you want to do.');
    expect(world.tables.events).toHaveLength(events);
  });

  // Purpose: the book icon opens the setting's magic rules as this caster reads them, without a section marked for the
  // other kind (MGT13), and they close back to the books (06, Rule book).
  it('Spell books: the book icon opens the caster’s own rules over the books', async () => {
    const user = await caster('arcane');
    await user.click(row().getByRole('button', { name: /^Grimoire/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Spell book' })).getByRole('button', { name: 'Spell book rules' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByRole('button', { name: 'Casting spells' })).toBeTruthy();
    expect(within(rules).queryByRole('button', { name: 'Praying for spells' })).toBeNull();
    await user.click(within(rules).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Magic rules' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Spell book' })).toBeTruthy();
  });

  it('Patron opens the patron’s page, its fields word for word, closed by a plain ✕ (#2136; 104-F1)', async () => {
    const user = await caster('divine');
    await user.click(row().getByRole('button', { name: /^Patron/ }));
    const sheet = await screen.findByRole('dialog', { name: 'The Lantern Saint' });
    const entry = within(sheet);
    // The title under the name, the blurb, each field in the pack's words.
    expect(entry.getByText('Warden of the last light')).toBeTruthy();
    expect(entry.getByText('Keeper of the marsh lights.')).toBeTruthy();
    expect(entry.getByText('A horn lantern, shuttered on one side.')).toBeTruthy();
    expect(entry.getByText('Never let a lit flame die by your neglect.')).toBeTruthy();
    expect(entry.getByText('At dusk, with a lamp set facing the road.')).toBeTruthy();
    expect(sheet.textContent).toContain('Glimmer in place of Reed whisper');
    expect(sheet.textContent).toContain('A grey hood with a lantern badge');
    // Its source line names the pack (the patron's entry gives no source of its own).
    expect(entry.getByText('From your setting’s rules: Fen Rules.')).toBeTruthy();
    // Only to read: no Pick at its foot.
    expect(entry.queryByRole('button', { name: /Pick/ })).toBeNull();
    await user.click(entry.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'The Lantern Saint' })).toBeNull());
  });
});

describe('the GM marks a spell book (#1000; 104-D5)', () => {
  const TWO = [{ name: 'Mossy ledger', state: null, spells: ['glimmer', 'reed-whisper'] }, { name: 'Grey folio', state: null, spells: ['glimmer'] }];
  const campaign = () => String(world.tables.campaigns[0]!.id);
  const person = (role: 'gm' | 'player'): CurrentUser => ({ id: String(world.tables.members.find((m) => m.base_role === role)!.user_id), roles: { [campaign()]: role } });
  const stateOf = (id: string) => world.tables.spell_books.find((b) => b.id === id)!.state;
  const marks = () => world.tables.events.filter((e) => e.type === 'spellBook.mark');
  const mark = (by: 'gm' | 'player', bookId: string, state: SpellBookState) =>
    runCommand(createAppRegistry(), world.db, person(by), markSpellBook, { character: { id: String(world.tables.spell_books[0]!.actor_id), campaignId: campaign() }, bookId, state });
  const openBooks = async (user: Awaited<ReturnType<typeof caster>>) => {
    await user.click(row().getByRole('button', { name: /^Grimoire/ }));
    return within(await screen.findByRole('dialog', { name: 'Spell books' }));
  };
  const marksOn = (book: ReturnType<typeof within>) => book.queryAllByRole('button', { name: /^(Lost|Destroyed|Found), / }).map((b: HTMLElement) => b.textContent);

  it('Lost, Found and Destroyed act at once with no toast, each one log line, and the Log’s Undo puts each back', async () => {
    const user = await caster('arcane', { books: TWO, bookRule: 'standard', as: 'gm' });
    const sheet = await openBooks(user);
    const ledger = within(sheet.getByRole('region', { name: 'Mossy ledger' }));
    const folio = within(sheet.getByRole('region', { name: 'Grey folio' }));
    expect(marksOn(ledger)).toEqual(['Lost', 'Destroyed']);
    const undo = () => undoNewestFromLog(world, person('gm'), campaign(), 'spellBook.mark');

    await user.click(ledger.getByRole('button', { name: 'Lost, Mossy ledger' }));
    expect(await ledger.findByText('Spell book lost')).toBeTruthy();
    expect(marksOn(ledger)).toEqual(['Found']);
    // The other book is untouched, and the focus stays in the pop-up, on the book's name.
    expect(marksOn(folio)).toEqual(['Lost', 'Destroyed']);
    expect(document.activeElement).toBe(ledger.getByRole('button', { name: /^Mossy ledger/ }));
    expect(marks()).toHaveLength(1);
    expect((await undo()).ok).toBe(true);
    await waitFor(() => expect(marksOn(ledger)).toEqual(['Lost', 'Destroyed']));
    expect(stateOf('book-1')).toBeNull();

    await user.click(ledger.getByRole('button', { name: 'Lost, Mossy ledger' }));
    await user.click(await ledger.findByRole('button', { name: 'Found, Mossy ledger' }));
    await waitFor(() => expect(ledger.queryByText('Spell book lost')).toBeNull());
    expect(stateOf('book-1')).toBeNull();
    expect((await undo()).ok).toBe(true);
    expect(await ledger.findByText('Spell book lost')).toBeTruthy();
    expect(stateOf('book-1')).toBe('lost');

    await user.click(folio.getByRole('button', { name: 'Destroyed, Grey folio' }));
    expect(await folio.findByText('Spell book destroyed')).toBeTruthy();
    expect(marksOn(folio)).toEqual([]);
    expect((await undo()).ok).toBe(true);
    await waitFor(() => expect(marksOn(folio)).toEqual(['Lost', 'Destroyed']));
    expect(stateOf('book-2')).toBeNull();
    expect(stateOf('book-1')).toBe('lost');
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('on the player’s device the tiles and the open book turn red, and back, without a reload; the player can mark nothing', async () => {
    const user = await caster('arcane', { books: TWO });
    const sheet = await openBooks(user);
    const ledger = within(sheet.getByRole('region', { name: 'Mossy ledger' }));
    // The tiles stand behind the pop-up, so they are read by their labels.
    const tiles = () => [...document.querySelectorAll('[role="group"][aria-label="Magic today"] button')].map((b) => b.getAttribute('aria-label') ?? b.textContent).slice(1, 3);
    const gmMarks = async (state: SpellBookState) => {
      world.signInAs(person('gm').id);
      const result = await mark('gm', 'book-1', state);
      world.signInAs(person('player').id);
      expect(result.ok).toBe(true);
    };
    expect(marksOn(sheet)).toEqual([]);
    await gmMarks('lost');
    expect(await ledger.findByText('Spell book lost')).toBeTruthy();
    expect(tiles()).toEqual(['Memorise, a spell book is lost', 'Grimoire, a spell book is lost']);
    expect(marksOn(sheet)).toEqual([]);
    await gmMarks(null);
    await waitFor(() => expect(ledger.queryByText('Spell book lost')).toBeNull());
    expect(tiles()).toEqual(['Memorise', 'Grimoire']);

    // A direct call: refused by the command, and by the database's own function.
    const before = marks().length;
    expect((await mark('player', 'book-1', 'lost')).ok).toBe(false);
    expect((await world.db.rpc('mark_spell_book', { book: 'book-1', state: 'lost' })).error).not.toBeNull();
    expect(stateOf('book-1')).toBeNull();
    expect(marks()).toHaveLength(before);
  });

  it('a mark the server refuses says why from the button, and the book stays as it was', async () => {
    const user = await caster('arcane', { books: TWO, as: 'gm' });
    const sheet = await openBooks(user);
    const ledger = within(sheet.getByRole('region', { name: 'Mossy ledger' }));
    // Another device took the book away since this one read it.
    world.tables.spell_books.find((b) => b.id === 'book-1')!.undone = true;
    await user.click(ledger.getByRole('button', { name: 'Lost, Mossy ledger' }));
    expect(await screen.findByText("That spell book isn't there any more.")).toBeTruthy();
    expect(ledger.queryByText('Spell book lost')).toBeNull();
    expect(marks()).toEqual([]);
  });
});
