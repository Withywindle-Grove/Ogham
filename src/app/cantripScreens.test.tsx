// @vitest-environment jsdom
// The cantrip group on screen (the magic loop, MG2 #666; spec docs/specs/magic-loop.md; page 68, frames 68-A1 to 68-B4,
// 68-D1 to 68-D3). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the Fen
// Rules, Wren a Lantern Warden, "Glimmers" the list's word for level 0, Spark of the Fen and Reed whistle glimmers.
// Purposes:
//   An always-ready caster sees "Glimmers, at will" first, before the spell levels, every book glimmer a row with Cast
//   (read aloud "Cast <spell>"), and Prepare has no glimmer group.
//   A prepared caster sees "Glimmers, 3 a day" with the chosen glimmers, a cast one crossed out saying "Cast".
//   Prepare puts a prepared caster's glimmers first, "Glimmers, 3 a day. 2 chosen"; + saves through chooseSpells, the
//   foot counts the glimmer places still empty, and a full group answers + with "Glimmers are full".
//   Same as yesterday fills the glimmer group too, with no toast, and the log's Undo gives the choice before back.
//   An always-ready caster with no glimmer in the book shows no group; a prepared one says "No glimmers to choose: none
//   in your book." in Prepare.
//   Twelve glimmers fold after 8 behind "4 more", which opens the rest in place.
//   Cast on an always-ready glimmer (MG3, 68-A4): no toast, logged, and the row never crossed out; with uses a day the
//   row has that many dots, read "2 of 3 left today", Cast hollows one, the last use crosses the row out, the log's
//   Undo fills the dot again, and the caster's rest fills them all (SB-4).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { chooseSpells } from '../modules/characters/magicState.ts';
import { undoChange } from '../core/undo.ts';
import { forgetFileLinks } from '../core/files.ts';
import { loadCharacterPlay } from '../modules/characters/playState.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { applyNightRest } from './NightRest.tsx';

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

const TWELVE = ['Spark of the Fen', 'Reed whistle', 'Mote of moss', 'Hush of the heron', 'Fen-fire wink', 'Knot of the net', 'Dew drop', 'Rush light', 'Eel slip', 'Owl ear', 'Mud mend', 'Bog bell'];
const idOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');

/**
 * Wren, a level 1 Lantern Warden (a book caster, 2 level-1 slots) whose list calls level 0 "Glimmers", on the Magic
 * tab. `memorise` is the class's `known.memorise`; `book` the glimmers in the book (Mire lamp, level 1, always there).
 */
async function wrenOnTheMagicTab({
  memorise,
  book,
  prepared = [],
  cast = {},
  usesPerDay,
  pins = [],
  rested = true,
}: {
  memorise: unknown;
  book: readonly string[];
  prepared?: { spell: string; level: number }[];
  cast?: Record<string, number>;
  /** The class's `known.usesPerDay` (MG3, 68-A4); none by default. */
  usesPerDay?: number;
  /** Wren's pins At hand; none by default. */
  pins?: { kind: 'spell'; key: string }[];
  /** Whether Wren has had the first rest; true by default. */
  rested?: boolean;
}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'book', known: { listLevel: 0, count: 3, ...(memorise === undefined ? {} : { memorise }), ...(usesPerDay === undefined ? {} : { usesPerDay }) } },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  for (const name of TWELVE) entry('spell', idOf(name), name, { range: 'Touch', duration: 'Instant' });
  entry('spell', 'mire-lamp', 'Mire lamp', { range: '30 paces', duration: '6 turns' });
  entry('spellList', 'warden-list', 'Warden spells', {
    levelNames: { '0': { one: 'glimmer', many: 'glimmers' } },
    levels: [
      { level: 0, spells: TWELVE.map(idOf) },
      { level: 1, spells: ['mire-lamp'] },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    spell_book: [...book.map(idOf), 'mire-lamp'],
  });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared, chosen: null, spells_cast: cast, uses_spent: {}, pins, ac_override: null, form_id: null, version: 1, rested_once: rested });
  world.addMember(campaign, me, 'player', wren);
  const user = await toTheMagicTab(me);
  return { user, gm, me, campaign, wren };
}

/** Signed in as `person`, the app opened on the campaign's Magic tab. */
async function toTheMagicTab(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await screen.findByRole('heading', { name: 'Spells' });
  return user;
}

const play = () => world.tables.character_play[0]!;
const spellsSection = () => screen.getByRole('heading', { name: 'Spells' }).closest('section')!;
const levelHeadings = () => within(spellsSection()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

async function openPrepare(user: ReturnType<typeof userEvent.setup>) {
  // Next rest's button opens Prepare (RC-6: it takes the Prepare row's place; "Memorise" or "Pray").
  await user.click(screen.getByRole('button', { name: /^(Memorise|Pray)$/ }));
  return within(await screen.findByRole('dialog', { name: 'Prepare' }));
}

describe('always ready (68-A1 to 68-A3)', () => {
  it('shows "Glimmers, at will" first, a row a book glimmer with Cast; Prepare has no glimmer group', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Spark of the Fen', 'Reed whistle'], prepared: [{ spell: 'mire-lamp', level: 1 }] });
    expect(levelHeadings()).toEqual(['Glimmers, at will', 'Level 1, 2 a day']);
    const group = within(screen.getByRole('region', { name: 'Glimmers, at will' }));
    expect(group.getByRole('button', { name: 'Cast Spark of the Fen' })).toBeTruthy();
    expect(group.getByRole('button', { name: 'Cast Reed whistle' })).toBeTruthy();
    // At will: nothing is crossed out.
    expect(group.queryByRole('button', { name: /, cast$/ })).toBeNull();

    const prepare = await openPrepare(user);
    expect(prepare.queryByText(/^Glimmers,/)).toBeNull();
    expect(prepare.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([expect.stringMatching(/^Level 1, 2 a day\. /)]);
  });

  it('a pack that says nothing is always ready too (mg-8)', async () => {
    await wrenOnTheMagicTab({ memorise: undefined, book: ['Spark of the Fen'] });
    expect(screen.getByRole('region', { name: 'Glimmers, at will' })).toBeTruthy();
  });

  it('none in the book: no group at all (68-D2)', async () => {
    await wrenOnTheMagicTab({ memorise: 'all', book: [], prepared: [{ spell: 'mire-lamp', level: 1 }] });
    expect(levelHeadings()).toEqual(['Level 1, 2 a day']);
  });

  it('twelve fold after 8 behind "4 more", which opens the rest (68-D1)', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 'all', book: TWELVE });
    const group = within(screen.getByRole('region', { name: 'Glimmers, at will' }));
    expect(group.getAllByRole('button', { name: /^Cast / })).toHaveLength(8);
    expect(group.queryByRole('button', { name: 'Cast Bog bell' })).toBeNull();
    await user.click(group.getByRole('button', { name: '4 more' }));
    expect(group.getAllByRole('button', { name: /^Cast / })).toHaveLength(12);
    expect(group.queryByRole('button', { name: '4 more' })).toBeNull();
  });
});

describe('prepared each day (68-B1 to 68-B4, 68-D3)', () => {
  it('the tab shows "Glimmers, 3 a day" with the chosen ones, a cast one crossed out', async () => {
    await wrenOnTheMagicTab({
      memorise: 3,
      book: ['Spark of the Fen', 'Reed whistle', 'Mote of moss'],
      prepared: [{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'spark-of-the-fen', level: 0 }, { spell: 'mote-of-moss', level: 0 }, { spell: 'mire-lamp', level: 1 }],
      cast: { '0:mote-of-moss': 1 },
    });
    expect(levelHeadings()).toEqual(['Glimmers, 3 a day', 'Level 1, 2 a day']);
    const group = within(screen.getByRole('region', { name: 'Glimmers, 3 a day' }));
    expect(group.getByRole('button', { name: 'Cast Spark of the Fen' })).toBeTruthy();
    expect(group.getByRole('button', { name: /^Spark of the Fen, 2 of 2 left/ })).toBeTruthy();
    expect(group.getByRole('button', { name: 'Mote of moss, cast' })).toBeTruthy();
    expect(group.queryByRole('button', { name: 'Cast Mote of moss' })).toBeNull();
    expect(group.queryByText('Reed whistle')).toBeNull();
  });

  it('nothing chosen: no empty group on the tab', async () => {
    await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen'], prepared: [{ spell: 'mire-lamp', level: 1 }] });
    expect(levelHeadings()).toEqual(['Level 1, 2 a day']);
  });

  it('Prepare: the group first, + saves through chooseSpells, the foot counts its places, full answers why', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'] });
    const prepare = await openPrepare(user);
    const lines = prepare.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(lines).toEqual(['Glimmers, 3 a day. None chosen', 'Level 1, 2 a day. None chosen']);
    expect(prepare.getByText('Saved as you go. 5 slots still empty')).toBeTruthy();

    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    await user.click(prepare.getByRole('button', { name: 'More Reed whistle' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'spark-of-the-fen', level: 0 }, { spell: 'reed-whistle', level: 0 }]));
    expect(world.tables.events.filter((e) => e.type === 'character.chooseSpells')).toHaveLength(3);
    expect(await prepare.findByText('Glimmers, 3 a day. 3 chosen')).toBeTruthy();
    expect(prepare.getByText('Saved as you go. 2 slots still empty')).toBeTruthy();

    await user.click(prepare.getByRole('button', { name: 'More Reed whistle' }));
    const why = within(await screen.findByRole('dialog', { name: 'Glimmers are full' }));
    expect(why.getByText('Wren has 3 glimmers a day and all 3 are chosen. Take one out first.')).toBeTruthy();
    expect(play().chosen).toHaveLength(3);
  });

  // Purpose (#1991): two quick taps on a slow line: the second choice is sent only once the first has answered, so the
  // choice kept is the newest, with both spells, whatever each request took. The same when Prepare was closed and opened
  // again between the two taps: it opens on the choice still being saved.
  it.each(['open all the time', 'closed and opened again'])('Prepare, %s, sends one save at a time: the second waits for the first, and the choice kept has both', async (how) => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'] });
    let prepare = await openPrepare(user);
    type Row = Record<string, unknown>;
    type Upsert = { upsert: (row: Row) => { select: (columns: string) => PromiseLike<unknown> } };
    const sent: Row[] = [];
    let answerFirst: () => void = () => undefined;
    const held = new Promise<void>((done) => (answerFirst = done));
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Upsert;
      if (table !== 'character_play') return query;
      const upsert = query.upsert.bind(query);
      query.upsert = (row) => {
        sent.push(row);
        // The first save's request is on a slow line; any other lands at once.
        return sent.length > 1 ? upsert(row) : { select: (columns) => held.then(() => upsert(row).select(columns)) };
      };
      return query;
    }) as never);
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    if (how !== 'open all the time') {
      await user.click(prepare.getByRole('button', { name: 'Close' }));
      prepare = await openPrepare(user);
      expect(prepare.getByText('Glimmers, 3 a day. 1 chosen')).toBeTruthy();
    }
    await user.click(prepare.getByRole('button', { name: 'More Reed whistle' }));
    expect(await prepare.findByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
    // Long enough for the second save to have gone out, had it not waited.
    await new Promise((done) => setTimeout(done, 50));
    expect(sent.map((row) => row.chosen)).toEqual([[{ spell: 'spark-of-the-fen', level: 0 }]]);
    answerFirst();
    const both = [{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'reed-whistle', level: 0 }];
    await waitFor(() => expect(sent).toHaveLength(2));
    await waitFor(() => expect(play().chosen).toEqual(both));
    expect(await prepare.findByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
  });

  /**
   * From now on the player's read of the Scene, which brings the play row, waits until the function given back is
   * called; the first `past` of them still answer at once, with the rows as they stand then.
   */
  function holdPlayReads(past = 0): () => void {
    let reads = 0;
    let answer: () => void = () => undefined;
    const held = new Promise<void>((done) => (answer = done));
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => PromiseLike<unknown>;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args?: unknown) => {
      const request = rpc(name, args);
      if (name === 'scene_for_players' && ++reads > past) request.then = ((done: never, fail: never) => held.then(() => rpc(name, args)).then(done, fail)) as never;
      return request;
    }) as never);
    return answer;
  }

  // Purpose (#1991, review): Prepare opened after a save has answered but before the sheet has read the row again starts
  // from the choice just saved, so the next tap adds to it. The same before the first rest, where the choice is stored as
  // the ready spells and not as a choice for later.
  it.each([
    { when: 'after a rest', rested: true },
    { when: 'before the first rest', rested: false },
  ])('Prepare opened again just after a save, $when, starts from the choice saved', async ({ rested }) => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'], rested });
    const stored = () => (rested ? play().chosen : play().prepared);
    let prepare = await openPrepare(user);
    const answerReads = holdPlayReads();
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    await waitFor(() => expect(stored()).toEqual([{ spell: 'spark-of-the-fen', level: 0 }]));
    // Long enough for the save's own answer to have come back to the screen.
    await new Promise((done) => setTimeout(done, 50));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    prepare = await openPrepare(user);
    expect(prepare.getByText('Glimmers, 3 a day. 1 chosen')).toBeTruthy();
    await user.click(prepare.getByRole('button', { name: 'More Reed whistle' }));
    await waitFor(() => expect(stored()).toEqual([{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'reed-whistle', level: 0 }]));
    answerReads();
    expect(await prepare.findByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
  });

  // Purpose (#1991, last review): before the first rest, a spell taken out and saved stays out when Prepare is opened again
  // before the row is read again: a list with no spell in it is a choice too.
  it('before the first rest, a spell taken out does not come back when Prepare is opened again', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'], prepared: [{ spell: 'spark-of-the-fen', level: 0 }], rested: false });
    let prepare = await openPrepare(user);
    const answerReads = holdPlayReads();
    await user.click(prepare.getByRole('button', { name: 'Less Spark of the Fen' }));
    await waitFor(() => expect(play().prepared).toEqual([]));
    await new Promise((done) => setTimeout(done, 50));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    prepare = await openPrepare(user);
    expect(prepare.getByText('Glimmers, 3 a day. None chosen')).toBeTruthy();
    answerReads();
  });

  // Purpose (#1991, last review): of two quick picks the first one's row can come back after the second is saved. Prepare
  // opened then still starts from both, not from the row that holds only the first.
  it('Prepare opened again after two quick picks starts from both, though the row on screen holds only the first', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'], rested: true });
    let prepare = await openPrepare(user);
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const answers: (() => void)[] = [];
    const saves = [0, 1].map(() => new Promise<void>((done) => answers.push(done)));
    let sent = 0;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { upsert: (row: Record<string, unknown>) => { select: (columns: string) => unknown } };
      if (table !== 'character_play') return query;
      const upsert = query.upsert.bind(query);
      query.upsert = (row) => {
        const mine = saves[sent++]!;
        return { select: (columns) => mine.then(() => upsert(row).select(columns)) };
      };
      return query;
    }) as never);
    const answerReads = holdPlayReads(1);
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    await user.click(prepare.getByRole('button', { name: 'More Reed whistle' }));
    answers[0]!();
    await waitFor(() => expect(sent).toBe(2));
    // Long enough for the row that holds only the first pick to be on screen.
    await new Promise((done) => setTimeout(done, 50));
    answers[1]!();
    const both = [{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'reed-whistle', level: 0 }];
    await waitFor(() => expect(play().chosen).toEqual(both));
    await new Promise((done) => setTimeout(done, 50));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    prepare = await openPrepare(user);
    expect(prepare.getByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
    answerReads();
  });

  // Purpose (#1991, review 11): a choice saved here gives way to what another device, or the night's rest, stored since:
  // the app's own reads say when they were asked for, or the choice saved here would stand for good.
  it('a choice saved here gives way to a later one from another device, then to the first rest', async () => {
    const { user, me, campaign, wren } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'], prepared: [], rested: false });
    const prepare = await openPrepare(user);
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    expect(await prepare.findByText('Glimmers, 3 a day. 1 chosen')).toBeTruthy();
    await waitFor(() => expect(play().prepared).toHaveLength(1));
    const reed = { spell: 'reed-whistle', level: 0 };
    const character = { id: wren, campaignId: campaign, ownerType: 'user' as const, ownerUserId: me, approval: 'approved' as const, archived: false };
    const elsewhere = (chosen: (typeof reed)[]) => runCommand(createAppRegistry(), world.db, { id: me, roles: { [campaign]: 'player' } }, chooseSpells, { character, chosen, slots: [2], glimmers: { level: 0, size: 3, title: 'Glimmers' } });
    expect((await elsewhere([reed, reed, reed])).ok).toBe(true);
    expect(await prepare.findByText('Glimmers, 3 a day. 3 chosen')).toBeTruthy();
    // The first rest, then a choice for the next one: today's spells stay the rest's.
    Object.assign(play(), { rested_once: true, prepared: [reed], chosen: null });
    expect((await elsewhere([reed, reed])).ok).toBe(true);
    expect(await prepare.findByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
    expect(play()).toMatchObject({ prepared: [reed], chosen: [reed, reed] });
  });

  // Purpose (#1991, second pass): a save that was not kept is told of at once, and the row's read after it, which may take
  // long on the same broken line, is not waited for.
  it('a save that is refused is told of while no read answers', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'] });
    const prepare = await openPrepare(user);
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { upsert: unknown };
      if (table === 'character_play') query.upsert = () => ({ select: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) });
      return query;
    }) as never);
    holdPlayReads();
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    expect(await screen.findByText('Failed to fetch')).toBeTruthy();
    expect(prepare.getByText('Glimmers, 3 a day. None chosen')).toBeTruthy();
  });

  // Purpose (#1991, review): Prepare opened again during a save that is then refused goes back to the choice as saved,
  // and does not keep showing the one that was not.
  it('Prepare opened again during a save that is then refused goes back to what is saved', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'] });
    let prepare = await openPrepare(user);
    let refuse: () => void = () => undefined;
    const held = new Promise<void>((done) => (refuse = done));
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { upsert: unknown };
      if (table === 'character_play') query.upsert = () => ({ select: () => held.then(() => ({ data: null, error: { message: 'Failed to fetch' } })) });
      return query;
    }) as never);
    await user.click(prepare.getByRole('button', { name: 'More Spark of the Fen' }));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    prepare = await openPrepare(user);
    expect(prepare.getByText('Glimmers, 3 a day. 1 chosen')).toBeTruthy();
    refuse();
    expect(await prepare.findByText('Glimmers, 3 a day. None chosen')).toBeTruthy();
    expect(play().chosen).toBeNull();
  });

  // Purpose: Same as yesterday fills the glimmer group with no toast (the steppers show it, page 92 part 2, 92-7), and
  // the log's Undo of its line gives the choice before back.
  it('Same as yesterday fills the glimmer group with no toast, and the log’s Undo gives the choice before back', async () => {
    const yesterday = [{ spell: 'spark-of-the-fen', level: 0 }, { spell: 'reed-whistle', level: 0 }, { spell: 'mire-lamp', level: 1 }];
    const { user, me, campaign } = await wrenOnTheMagicTab({ memorise: 3, book: ['Spark of the Fen', 'Reed whistle'], prepared: yesterday });
    const prepare = await openPrepare(user);
    await user.click(prepare.getByRole('button', { name: 'Pick the same as yesterday' }));
    await waitFor(() => expect(play().chosen).toEqual(yesterday));
    expect(await prepare.findByText('Glimmers, 3 a day. 2 chosen')).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const line = world.tables.events.find((e) => e.type === 'character.sameAsYesterday')!;
    const undone = await runCommand(createAppRegistry(), world.db, { id: me, roles: { [campaign]: 'player' } }, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: me });
    expect(undone.ok).toBe(true);
    await waitFor(() => expect(play().chosen).toBeNull());
  });

  it('none in the book: "No glimmers to choose: none in your book." and the foot counts only the spells (68-D3)', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 3, book: [] });
    const prepare = await openPrepare(user);
    expect(prepare.getByText('Glimmers, 3 a day. None chosen')).toBeTruthy();
    expect(prepare.getByText('No glimmers to choose: none in your book.')).toBeTruthy();
    expect(prepare.getByText('Saved as you go. 2 slots still empty')).toBeTruthy();
  });
});

describe('casting an always-ready glimmer (68-A4; MG3)', () => {
  // Purpose: an at-will cast gives no toast, is logged, and the row is never crossed out; the log's Undo reverses it.
  it('at will: no toast, logged, the row never crossed out, and the log’s Undo reverses it', async () => {
    const { user, me, campaign } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Spark of the Fen'] });
    const group = () => within(screen.getByRole('region', { name: 'Glimmers, at will' }));
    await user.click(group().getByRole('button', { name: 'Cast Spark of the Fen' }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'character.castSpell')).toHaveLength(1));
    expect(screen.queryByText('Spark of the Fen cast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(group().getByRole('button', { name: 'Cast Spark of the Fen' })).toBeTruthy();
    expect(group().queryByRole('button', { name: /, cast$/ })).toBeNull();

    expect((await undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.castSpell')).ok).toBe(true);
    expect(group().getByRole('button', { name: 'Cast Spark of the Fen' })).toBeTruthy();
  });

  // Purpose (sitting C, M4): a pack that gives its glimmers uses a day heads the group "Glimmers, 2 a day", in the
  // words the other levels use, never "at will", and every glimmer shows its dots.
  it('uses a day: headed "2 a day"; the dots, Cast hollows one, the last use crosses out, the log’s Undo fills it again', async () => {
    const { user, me, campaign } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Reed whistle'], usesPerDay: 2 });
    expect(screen.queryByRole('region', { name: 'Glimmers, at will' })).toBeNull();
    const group = () => within(screen.getByRole('region', { name: 'Glimmers, 2 a day' }));
    expect(group().getByRole('button', { name: /^Reed whistle, 2 of 2 left today/ })).toBeTruthy();
    await user.click(group().getByRole('button', { name: 'Cast Reed whistle' }));
    expect(await group().findByRole('button', { name: /^Reed whistle, 1 of 2 left today/ })).toBeTruthy();
    await user.click(group().getByRole('button', { name: 'Cast Reed whistle' }));
    expect(await group().findByRole('button', { name: 'Reed whistle, cast' })).toBeTruthy();
    expect(group().queryByRole('button', { name: 'Cast Reed whistle' })).toBeNull();
    expect(play().spells_cast).toEqual({ '0:reed-whistle': 2 });

    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.castSpell')).ok).toBe(true);
    expect(await group().findByRole('button', { name: /^Reed whistle, 1 of 2 left today/ })).toBeTruthy();
  });

  // Purpose (magic loop review, finding 2): a glimmer pinned to the Player tab reads as the Magic tab reads it: ready, its uses a
  // day counted ("Ready, 2 of 2 left", never "Not ready today"); its Cast spends one, and with none left says why.
  it('a pinned glimmer on the Player tab: ready with its uses a day; Cast spends one', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Reed whistle'], usesPerDay: 2, pins: [{ kind: 'spell', key: 'reed-whistle' }] });
    await openTab(user, 'Player');
    const pinned = await screen.findByRole('region', { name: 'Pinned' });
    const block = () => within(pinned).getByRole('button', { name: /^Reed whistle/ }).closest('li')!;
    await waitFor(() => expect(block().textContent).toContain('Ready, 2 of 2 left'));
    await user.click(within(block()).getByRole('button', { name: 'Cast Reed whistle' }));
    await waitFor(() => expect(block().textContent).toContain('Ready, 1 of 2 left'));
    await user.click(within(block()).getByRole('button', { name: 'Cast Reed whistle' }));
    await waitFor(() => expect(block().textContent).toContain('Ready, 0 of 2 left'));
    expect(play().spells_cast).toEqual({ '0:reed-whistle': 2 });
    await user.click(within(block()).getByRole('button', { name: 'Cast Reed whistle' }));
    expect(await screen.findByRole('dialog', { name: "Can't cast Reed whistle" })).toBeTruthy();
    expect(play().spells_cast).toEqual({ '0:reed-whistle': 2 });
  });

  // Purpose (sitting C, M6): a glimmer pinned to the Player tab with no uses a day reads "At will", the tab's word, with no count
  // (never "Ready, 1 of 1 left"), and its Cast still casts, with no toast.
  it('a pinned glimmer with no uses a day reads "At will" on the Player tab, no count', async () => {
    const { user } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Reed whistle'], pins: [{ kind: 'spell', key: 'reed-whistle' }] });
    await openTab(user, 'Player');
    const pinned = await screen.findByRole('region', { name: 'Pinned' });
    const block = () => within(pinned).getByRole('button', { name: /^Reed whistle/ }).closest('li')!;
    await waitFor(() => expect(block().textContent).toContain('At will'));
    expect(block().textContent).not.toMatch(/left|Ready/);
    await user.click(within(block()).getByRole('button', { name: 'Cast Reed whistle' }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'character.castSpell')).toHaveLength(1));
    expect(screen.queryByText('Reed whistle cast')).toBeNull();
    await waitFor(() => expect(block().textContent).toContain('At will'));
    expect(block().textContent).not.toMatch(/left|Ready/);
  });

  it("the caster's rest fills the dots again (SB-4)", async () => {
    const { gm, me, campaign, wren } = await wrenOnTheMagicTab({ memorise: 'all', book: ['Reed whistle'], usesPerDay: 1, cast: { '0:reed-whistle': 1 } });
    expect(within(screen.getByRole('region', { name: 'Glimmers, 1 a day' })).getByRole('button', { name: 'Reed whistle, cast' })).toBeTruthy();

    // The GM's night rest, Wren on ✓ (as NightRest.test.tsx applies it).
    const registry = createAppRegistry();
    const ref = { id: wren, campaignId: campaign, ownerType: 'user' as const, ownerUserId: me, approval: 'approved' as const, archived: false };
    world.signInAs(gm);
    const done = await applyNightRest({
      resters: [{ ref, name: 'Wren', rest: { id: wren, slots: [2], powers: [], play: (await loadCharacterPlay(world.db, wren))! } }],
      marks: { [wren]: true },
      act: async (command, input) => {
        const result = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, command, input);
        return result.ok ? result.value : null;
      },
      fullRest: async () => true,
    });
    expect(done).toEqual({ done: true, notBack: [] });

    cleanup();
    await toTheMagicTab(me);
    expect(within(screen.getByRole('region', { name: 'Glimmers, 1 a day' })).getByRole('button', { name: /^Reed whistle, 1 of 1 left today/ })).toBeTruthy();
  });
});
