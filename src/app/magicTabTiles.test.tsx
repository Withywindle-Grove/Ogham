// @vitest-environment jsdom
// The Magic tab rebuilt (loop 9a, RC-6 #984; spec magic-tab-read-and-cast, Solution: The head, The bento, The spells in
// memory; frames 84-A1, 84-B1, 84-P1 and the head's 84-Q1 to 84-Q4, approved 2026-12-10 and 2026-12-13). Rendered on
// the stand-in database with the real commands. Invented names only (hard rule 2): the Fen Rules, Wenna a Reed-reader
// (an arcane book caster) and Brother Aldo a Lantern Warden (a divine caster serving the Lantern Saint). Purposes:
//   1. An arcane caster's tab opens with the head (the "Arcane caster" chip and "Reed-reader, level 1"), then the tiles
//      in 84-R1's reading order: In memory today, Spell save, Next rest, Spell book, Running now; then Magic rules and
//      Spell lists; no Prepare row, no "x of y" on the tiles.
//   2. In memory today shows a level's embers, and a screen reader hears what is left and cast; a cast turns an ember
//      into a cold ring.
//   3. Next rest has no ⓘ (F-044) and no recovery words; its figure is the Same as today switch (84-R1), on while
//      nothing is chosen; for an arcane caster turning it off opens Memorise (MP-3, 84-C1), and closing that with
//      nothing chosen leaves it on; its Memorise button opens Memorise too. With a choice it is off, "1 spell chosen" under it; turning it on drops the
//      choice, with no toast (an on/off control, 06 Toasts).
//   4. Spellbook opens the book's spells; a spell there opens its sheet.
//   5. Spell save (F-078; 84-R1, 84-R3) shows the save's roll in short, "Roll d20: 13+ saves.", or "Save 13" with no roll
//      for saves in the rules; no chevron, no tap, no casting needs; its ⓘ opens only that save's sheet (its name and
//      number), never Magic rules.
//   6. Magic rules opens at the start; Spell lists opens the lists' sheet.
//   7. Running now says "Nothing running"; after a cast of a spell that brings light it names the light, its time left,
//      and opens the spell's sheet.
//   8. A divine caster's tab has the "Divine caster" chip, Pray, and Serves with the patron's name.
//   9. (RC-8 #986; 84-N4; MP-5 #993) A tap on Serves opens the patron's pop-up, whose Full entry › opens the patron's
//      whole entry from its pack, word for word, in the book
//      format (the built `patronEntry`): its title, blurb, symbol, strictures, prayer, spells and garb, and its source
//      line naming the pack; a plain ✕ closes it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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

const TURN = 600;

/**
 * A level 1 caster of the Fen Rules: `kind` arcane (Wenna, a book caster) or divine (Aldo, serving the Lantern Saint).
 * `roll`: the rules carry a d20 roll for saves, at or over; `chosen`: spells chosen for the next rest.
 */
async function caster(
  kind: 'arcane' | 'divine',
  {
    roll = false,
    chosen = null,
    books = [],
    bookRule = null,
    typedSave,
  }: { /** The save as typed in Edit (#1846). */ typedSave?: number; roll?: boolean; chosen?: { spell: string; level: number }[] | null; /** The spell books' rows (#998). */ books?: { name: string; state: string | null; spells: string[] }[]; /** The campaign's spell-book rule. */ bookRule?: 'standard' | null } = {},
) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }],
    ...(roll ? { rolls: { save: { die: 'd20', pass: 'atOrOver' } } } : {}),
    magic: { text: { blocks: [{ h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }, { h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Praying for spells' }, { p: 'A warden asks at dusk.' }] }, sections: [{ heading: 'Praying for spells', castingTypes: ['divine'] }] },
  });
  const arcane = kind === 'arcane';
  entry('class', 'reed-reader', arcane ? 'Reed-reader' : 'Lantern Warden', {
    spellcasting: arcane
      ? { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', castingNeeds: 'Speak and move your hands.' }
      : { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('lightType', 'fen-glow', 'Fen glow', { duration: 6, unit: 'turn', radius: '20 ft', warnAt: 1 });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', lightTypeId: 'fen-glow', notes: 'A small green light.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { range: 'Touch', notes: 'The reeds carry a word.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'reed-whisper'] }] });
  entry('patron', 'lantern-saint', 'The Lantern Saint', {
    title: 'Warden of the last light',
    blurb: 'Keeper of the marsh lights.',
    followers: { classes: ['reed-reader'] },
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
  if (typedSave !== undefined) {
    world.tables.field_definitions.push({ id: 'field-spells', campaign_id: campaign, applies_to: 'pc', key: 'saveSpells', label: 'Save vs spells', type: 'number', choices: [], field_group: '', sort_order: 1, show_on_card: false, hidden: false, fill: 'saves.S', required: false, from_list: null, created_at: '2026-10-18T12:00:00Z' });
    Object.assign(world.tables.actors.find((a) => a.id === actor)!, { fields: { STR: 10, saveSpells: typedSave }, edited_fields: ['saveSpells'] });
  }
  if (bookRule) entry('option', 'fen-books', 'Book learning', { ruleKey: 'spell-books', default: bookRule, choices: [{ id: 'standard', name: 'Standard books' }] });
  books.forEach((book, i) => world.tables.spell_books.push({ id: `book-${i + 1}`, campaign_id: campaign, actor_id: actor, ...book, place: i + 1, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' }));
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: [
      { spell: 'glimmer', level: 1 },
      { spell: 'glimmer', level: 1 },
    ],
    chosen,
    spells_cast: {},
    uses_spent: {},
    ac_override: null,
    form_id: null,
    version: 1,
    rested_once: true,
  });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 2 * TURN;
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const bento = () => within(screen.getByRole('group', { name: 'Magic today' }));
// A label's own words: Spell save's ⓘ (84-R1) is a button inside it, not a word of it.
const tileLabels = () => [...screen.getByRole('group', { name: 'Magic today' }).querySelectorAll('.tile__label')].map((l) => l.textContent?.replace('ⓘ', ''));
const memory = () => screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-memory')!;

describe('the Magic tab rebuilt (RC-6; 84-A1, 84-B1, 84-Q1, 84-Q2)', () => {
  it('an arcane caster: the head, then the tiles in 84-R1’s reading order, the rule buttons, and no Prepare row', async () => {
    await caster('arcane');
    const head = document.querySelector('.magic-head')!;
    expect(within(head as HTMLElement).getByText('Arcane caster')).toBeTruthy();
    expect(within(head as HTMLElement).getByText('Reed-reader, level 1')).toBeTruthy();
    expect(tileLabels()).toEqual(['In memory today', 'Spell save', 'Next rest', 'Spell book', 'Running now']);
    expect(bento().getByRole('button', { name: 'Magic rules' })).toBeTruthy();
    expect(bento().getByRole('button', { name: 'Spell lists' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Prepare/ })).toBeNull();
    // No "x of y" on the tiles (mt-15): the marks say it.
    expect(screen.getByRole('group', { name: 'Magic today' }).textContent).not.toMatch(/\d+ of \d+/);
  });

  it('In memory today: a level’s embers, the words a screen reader hears, and a cast turning an ember cold', async () => {
    const user = await caster('arcane');
    expect(within(memory() as HTMLElement).getByText('Level 1')).toBeTruthy();
    expect(memory().querySelectorAll('.embers--large .embers__ember')).toHaveLength(2);
    expect(within(memory() as HTMLElement).getByText('2 left')).toBeTruthy();
    const level = within(screen.getByRole('region', { name: 'Level 1, 2 a day' }));
    await user.click(level.getByRole('button', { name: 'Cast Glimmer' }));
    await waitFor(() => expect(memory().querySelectorAll('.embers--large .embers__spent')).toHaveLength(1));
    expect(memory().querySelectorAll('.embers--large .embers__ember')).toHaveLength(1);
    expect(within(memory() as HTMLElement).getByText('1 left, 1 cast')).toBeTruthy();
  });

  it('Next rest: no ⓘ, the Same as today switch on; off opens Memorise, and closing it with nothing chosen leaves it on', async () => {
    const user = await caster('arcane');
    const rest = screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-rest') as HTMLElement;
    // F-044: no ⓘ and no recovery words on the tile; Magic rules says them.
    expect(within(rest).queryByRole('button', { name: /^About/ })).toBeNull();
    expect(bento().queryByText('After a full night’s sleep, then study')).toBeNull();
    const same = within(rest).getByRole('switch', { name: 'Same as today' });
    expect(same.getAttribute('aria-checked')).toBe('true');
    await user.click(same);
    const memorise = await screen.findByRole('dialog', { name: 'Memorise' });
    await user.click(within(memorise).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
    expect(within(rest).getByRole('switch', { name: 'Same as today' }).getAttribute('aria-checked')).toBe('true');
    expect(world.tables.character_play[0]!.chosen).toBeNull();
    await user.click(within(rest).getByRole('button', { name: 'Memorise' }));
    expect(await screen.findByRole('dialog', { name: 'Memorise' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Prepare' })).toBeNull();
  });

  it('Next rest with a choice: the switch off, the count under it; turned on, the choice is dropped with no toast', async () => {
    const user = await caster('arcane', { chosen: [{ spell: 'reed-whisper', level: 1 }] });
    const rest = screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-rest') as HTMLElement;
    const same = within(rest).getByRole('switch', { name: 'Same as today' });
    expect(same.getAttribute('aria-checked')).toBe('false');
    expect(within(rest).getByText('1 spell chosen')).toBeTruthy();
    await user.click(same);
    await waitFor(() => expect(world.tables.character_play[0]!.chosen).toBeNull());
    await waitFor(() => expect(within(rest).getByRole('switch', { name: 'Same as today' }).getAttribute('aria-checked')).toBe('true'));
    expect(within(rest).queryByText('1 spell chosen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose (#1133 B, M5; Francis, 2026-12-17: "we see it top left"): the spell level's heading ("Level 1, 2 a day")
  // is for a screen reader only on the Magic tab; "In memory today" shows the level.
  it('keeps the spell level’s heading for a screen reader only', async () => {
    await caster('arcane');
    const level = screen.getByRole('region', { name: 'Level 1, 2 a day' });
    const heading = within(level).getByRole('heading', { name: 'Level 1, 2 a day' });
    expect(heading.className).toBe('visually-hidden');
    expect(within(memory() as HTMLElement).getByText('Level 1')).toBeTruthy();
  });

  it('Spell book: the count, and Spellbook opening the book’s spells, each opening its sheet', async () => {
    const user = await caster('arcane');
    expect(bento().getByText('2 spells')).toBeTruthy();
    await user.click(bento().getByRole('button', { name: 'Spellbook' }));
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
    await user.click(bento().getByRole('button', { name: 'Spellbook' }));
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
    await user.click(bento().getByRole('button', { name: 'Spellbook' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Spell book' }));
    expect(sheet.getByRole('heading', { name: 'Level 1' })).toBeTruthy();
    expect(sheet.queryByText(/\d\/\d/)).toBeNull();
  });

  // Purpose: a lost or destroyed book says so in words and in its spoken name, shows no count, and Replace stores nothing (MGT9, MGT11).
  it('Spell books: a lost and a destroyed book, and what Replace says', async () => {
    const books = [{ name: 'Mossy ledger', state: 'lost', spells: ['glimmer'] }, { name: 'Grey folio', state: 'destroyed', spells: ['glimmer'] }];
    const user = await caster('arcane', { books, bookRule: 'standard' });
    await user.click(bento().getByRole('button', { name: 'Spellbook' }));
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
    await user.click(bento().getByRole('button', { name: 'Spellbook' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Spell book' })).getByRole('button', { name: 'Spell book rules' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByRole('button', { name: 'Casting spells' })).toBeTruthy();
    expect(within(rules).queryByRole('button', { name: 'Praying for spells' })).toBeNull();
    await user.click(within(rules).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Magic rules' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Spell book' })).toBeTruthy();
  });

  it('Spell save: "Save 13" with no roll for saves in the rules; no chevron, no tap, no casting needs', async () => {
    await caster('arcane');
    const tile = screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-save') as HTMLElement;
    expect(within(tile).getByText('Save 13')).toBeTruthy();
    expect(within(tile).queryByText('Speak and move your hands.')).toBeNull();
    expect(tile.querySelector('.magic-tile__tap')).toBeNull();
    // No chevron: the tile draws no icon at all (the ⓘ is a word).
    expect(tile.querySelector('svg')).toBeNull();
    expect(within(tile).getAllByRole('button')).toHaveLength(1);
  });

  it('Spell save: the roll in short, and its ⓘ opening only that save’s sheet, not Magic rules', async () => {
    const user = await caster('arcane', { roll: true });
    const tile = screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-save') as HTMLElement;
    expect(tile.textContent).toBe('Spell saveⓘRoll d20: 13+ saves.');
    expect(within(tile).getByText('Roll d20:').tagName).toBe('STRONG');
    await user.click(within(tile).getByRole('button', { name: 'About Spell save' }));
    const sheet = await screen.findByRole('dialog', { name: 'Save vs spells' });
    expect(sheet.textContent).toContain('Roll d20: 13 or higher succeeds.');
    expect(screen.queryByRole('dialog', { name: 'Magic rules' })).toBeNull();
  });

  // Purpose (#1846): the spell save typed in Edit is the figure on this tab too, and its sheet has the setting's under it.
  it('Spell save: the figure typed in Edit, with the setting’s on its sheet', async () => {
    const user = await caster('arcane', { roll: true, typedSave: 9 });
    const tile = screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-save') as HTMLElement;
    expect(tile.textContent).toBe('Spell saveⓘRoll d20: 9+ saves.');
    await user.click(within(tile).getByRole('button', { name: 'About Spell save' }));
    const sheet = await screen.findByRole('dialog', { name: 'Save vs spells' });
    expect([...sheet.querySelectorAll('.breakdown__row')].map((r) => [...r.children].map((c) => c.textContent))).toEqual([['Typed in Edit', '9'], ['Reed-reader, level 1', '13']]);
  });

  it('Magic rules opens at the chapter’s start; Spell lists opens the lists', async () => {
    const user = await caster('arcane');
    await user.click(bento().getByRole('button', { name: 'Magic rules' }));
    expect(await screen.findByRole('dialog', { name: 'Magic rules' })).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Magic rules' })).getByRole('button', { name: 'Close' }));
    await user.click(bento().getByRole('button', { name: 'Spell lists' }));
    expect(await screen.findByRole('dialog', { name: 'Spell lists' })).toBeTruthy();
  });

  it('Running now: "Nothing running", then the light a cast lit, its time left, opening the spell’s sheet', async () => {
    const user = await caster('arcane');
    expect(bento().getByText('Nothing running')).toBeTruthy();
    const level = within(screen.getByRole('region', { name: 'Level 1, 2 a day' }));
    await user.click(level.getByRole('button', { name: 'Cast Glimmer' }));
    const tile = await waitFor(() => bento().getByRole('button', { name: /^Running now/ }));
    expect(within(tile).getByText('6 turns left')).toBeTruthy();
    await user.click(tile);
    expect(await screen.findByRole('dialog', { name: /^Glimmer, \d of \d left today$/ })).toBeTruthy();
  });

  it('a divine caster: the Divine caster chip, Pray, and Serves with the patron’s name', async () => {
    await caster('divine');
    expect(within(document.querySelector('.magic-head') as HTMLElement).getByText('Divine caster')).toBeTruthy();
    expect(tileLabels()).toEqual(['In memory today', 'Spell save', 'Next rest', 'Serves', 'Running now']);
    expect(bento().getByRole('button', { name: 'Pray' })).toBeTruthy();
    expect(bento().getByText('The Lantern Saint')).toBeTruthy();
  });

  it('Serves: the whole tile opens the patron’s pop-up, whose Full entry opens the entry from its pack, word for word, closed by a plain ✕ (RC-8, 84-N4; MP-5)', async () => {
    const user = await caster('divine');
    const tile = bento().getByRole('button', { name: /^Serves/ });
    expect(within(tile).getByText('The Lantern Saint')).toBeTruthy();
    await user.click(tile);
    const popUp = await screen.findByRole('dialog', { name: 'The Lantern Saint' });
    await user.click(within(popUp).getByRole('button', { name: 'Full entry ›' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Full entry ›' })).toBeNull());
    const sheet = await screen.findByRole('dialog', { name: 'The Lantern Saint' });
    const entry = within(sheet);
    // The book format (the built `patronEntry`): the title line, the blurb, each heading in the pack's words.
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
