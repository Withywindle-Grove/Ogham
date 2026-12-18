// @vitest-environment jsdom
// The Magic tab rebuilt (loop 9a, RC-6 #984; spec magic-tab-read-and-cast, Solution: The head, The bento, The spells in
// memory; frames 84-A1, 84-B1, 84-P1 and the head's 84-Q1 to 84-Q4, approved 2026-12-10 and 2026-12-13). Rendered on
// the stand-in database with the real commands. Invented names only (hard rule 2): the Fen Rules, Wenna a Reed-reader
// (an arcane book caster) and Brother Aldo a Lantern Warden (a divine caster serving the Lantern Saint). Purposes:
//   1. An arcane caster's tab opens with the head (the "Arcane caster" chip and "Reed-reader, level 1"), then the tiles
//      in page 84's order: In memory today, Next rest, Spell book, Casting, Running now; then Magic rules and Spell
//      lists; no Prepare row, no "x of y" on the tiles.
//   2. In memory today shows a level's embers, and a screen reader hears what is left and cast; a cast turns an ember
//      into a cold ring.
//   3. Next rest says "Same as today"; the recovery is behind its ⓘ, which opens Magic rules (#1133 B, M1); its
//      Memorise opens the built Prepare screen.
//   4. Spellbook opens the book's spells; a spell there opens its sheet.
//   5. Casting shows the save, not what casting needs (#1133 B, M2); the tile is one tap that opens Magic rules at its
//      casting section.
//   6. Magic rules opens at the start; Spell lists opens the lists' sheet.
//   7. Running now says "Nothing running"; after a cast of a spell that brings light it names the light, its time left,
//      and opens the spell's sheet.
//   8. A divine caster's tab has the "Divine caster" chip, Pray, and Serves with the patron's name.
//   9. (RC-8 #986; 84-N4) A tap on Serves opens the patron's whole entry from its pack, word for word, in the book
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

/** A level 1 caster of the Fen Rules: `kind` arcane (Wenna, a book caster) or divine (Aldo, serving the Lantern Saint). */
async function caster(kind: 'arcane' | 'divine') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }],
    magic: { text: { blocks: [{ h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }, { h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }] } },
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
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: [
      { spell: 'glimmer', level: 1 },
      { spell: 'glimmer', level: 1 },
    ],
    chosen: null,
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
// A label's own words: Next rest's ⓘ (#1133 B, M1) is a button inside it, not a word of it.
const tileLabels = () => [...screen.getByRole('group', { name: 'Magic today' }).querySelectorAll('.tile__label')].map((l) => l.textContent?.replace('ⓘ', ''));
const memory = () => screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-memory')!;

describe('the Magic tab rebuilt (RC-6; 84-A1, 84-B1, 84-Q1, 84-Q2)', () => {
  it('an arcane caster: the head, then the tiles in page 84’s order, the rule buttons, and no Prepare row', async () => {
    await caster('arcane');
    const head = document.querySelector('.magic-head')!;
    expect(within(head as HTMLElement).getByText('Arcane caster')).toBeTruthy();
    expect(within(head as HTMLElement).getByText('Reed-reader, level 1')).toBeTruthy();
    expect(tileLabels()).toEqual(['In memory today', 'Next rest', 'Spell book', 'Casting', 'Running now']);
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

  it('Next rest: "Same as today", the recovery behind its ⓘ opening Magic rules, and Memorise opening Prepare', async () => {
    const user = await caster('arcane');
    expect(bento().getByText('Same as today')).toBeTruthy();
    // #1133 B, M1: the recovery's words are not on the tile; its ⓘ (named with them) opens the full rules.
    expect(bento().queryByText('After a full night’s sleep, then study')).toBeNull();
    await user.click(bento().getByRole('button', { name: 'About Next rest: After a full night’s sleep, then study' }));
    expect(await screen.findByRole('dialog', { name: 'Magic rules' })).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Magic rules' })).getByRole('button', { name: 'Close' }));
    await user.click(bento().getByRole('button', { name: 'Memorise' }));
    expect(await screen.findByRole('dialog', { name: 'Prepare' })).toBeTruthy();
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
    expect(await screen.findByRole('dialog', { name: 'Reed whisper' })).toBeTruthy();
  });

  it('Casting: the save, no casting needs line; the whole tile opens Magic rules at its casting section', async () => {
    const user = await caster('arcane');
    const tile = bento().getByRole('button', { name: /^Casting/ });
    expect(within(tile).getByText('Save 13')).toBeTruthy();
    // #1133 B, M2: what casting needs is in Magic rules and each spell's sheet, not on the tile.
    expect(within(tile).queryByText('Speak and move your hands.')).toBeNull();
    await user.click(tile);
    const rules = within(await screen.findByRole('dialog', { name: 'Magic rules' }));
    expect(rules.getByRole('heading', { name: 'Casting spells' })).toBeTruthy();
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
    expect(await screen.findByRole('dialog', { name: 'Glimmer' })).toBeTruthy();
  });

  it('a divine caster: the Divine caster chip, Pray, and Serves with the patron’s name', async () => {
    await caster('divine');
    expect(within(document.querySelector('.magic-head') as HTMLElement).getByText('Divine caster')).toBeTruthy();
    expect(tileLabels()).toEqual(['In memory today', 'Next rest', 'Serves', 'Casting', 'Running now']);
    expect(bento().getByRole('button', { name: 'Pray' })).toBeTruthy();
    expect(bento().getByRole('button', { name: 'About Next rest: After rest, then prayer' })).toBeTruthy();
    expect(bento().getByText('The Lantern Saint')).toBeTruthy();
  });

  it('Serves: the whole tile opens the patron’s entry from its pack, word for word, closed by a plain ✕ (RC-8, 84-N4)', async () => {
    const user = await caster('divine');
    const tile = bento().getByRole('button', { name: /^Serves/ });
    expect(within(tile).getByText('The Lantern Saint')).toBeTruthy();
    await user.click(tile);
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
