// What a player adds counts at once, and the GM's note on it (PLT10; ptb-26; #1825, migration PM2; hard rule 5). The first
// scenario is the leak: a player is never told that there was a note, nor what the GM did with it. The rest: what makes
// a note and what doesn't, its ✕ and Undo, and the note's own Undo, which takes back what is left. Every name is invented.
import { expect } from 'vitest';
import { deleteCharacter, reviewCharacter, type Approval, type CharacterRef } from '../../modules/characters/commands.ts';
import { loadAddedNotes, putAddedAway, takeBackAdded, type AddedNote } from '../../modules/inventory/addedNotes.ts';
import { addItem, approveItem, giveAway, moveItem, removeItem, takeBackItem, useItem, type CarrierRef, type HowGot, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { addCoin, giveCoin, spendCoin, type PurseRef } from '../../modules/inventory/purse.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261229000060_plt10_1825_players_add_coin_and_items.sql';
/** The fix round of the tab's review (PR 2201): what is made on a character not approved yet. */
const FIXES = 'supabase/migrations/20261230000120_ptb_2201_review_fixes.sql';
/** The note follows what is taken back (#2690). */
export const TAKE_BACK = 'supabase/migrations/20270102001360_note_2690_take_back.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/plt10-1825-added-notes.test.ts' });

interface Camp {
  campaign: CampaignHandle;
  wren: CharacterHandle;
  ash: CharacterHandle;
  /** The setting's Reed arrow, which stacks. */
  arrow: string;
}

/** A campaign that counts its coin in herons, with an arrow that stacks: Wren (Player A's) and Ash (Player B's). */
export async function atCamp(ctx: ScenarioContext): Promise<Camp> {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'reed-rules', name: 'Reed rules', version: '1.0.0', kind: 'adventure' }, adventureHooks: [{ id: 'mill', name: 'The mill', text: 'The wheel turns.', pays: 'Nothing' }] }));
  if (!read.ok) throw new Error(read.message);
  read.pack.entries.push(
    { kind: 'rulesSet', packEntryId: 'reed-rules', name: 'Reed rules', data: { id: 'reed-rules', name: 'Reed rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] } },
    { kind: 'item', packEntryId: 'reed-arrow', name: 'Reed arrow', data: { id: 'reed-arrow', name: 'Reed arrow', category: 'gear', stack: 20 } },
  );
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [arrow] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: 'reed-arrow' });
  return { campaign, wren, ash, arrow: String(arrow!.id) };
}

export const on = (c: CharacterHandle): CarrierRef => ({ campaignId: c.campaignId, actorId: c.id, locationId: null, ownerUserId: c.ownerId, archived: false });
const purse = (c: CharacterHandle): PurseRef => ({ ...on(c), approval: 'approved' }) as PurseRef;
export const add = (ctx: ScenarioContext, who: Who, carrier: CarrierRef, name: string, { qty = 1, howGot = 'found', arrow = null, into = null }: { qty?: number; howGot?: HowGot; arrow?: string | null; into?: string | null } = {}) =>
  ctx.as(who, addItem, { carrier, item: { libraryEntryId: arrow, name, category: 'gear', weightCoin: 5, slots: null, stack: arrow ? 20 : 1 }, qty, howGot, containerLineId: into });
const coin = (ctx: ScenarioContext, who: Who, to: CharacterHandle, heron: number) => ctx.as(who, addCoin, { to: purse(to), coins: { heron } });

export const notes = async (ctx: ScenarioContext, m: Camp, who: Who = 'gm') => (await ctx.read(who, (db) => loadAddedNotes(db, m.campaign.id)))!;
/** The GM's note on Player A. */
const note = async (ctx: ScenarioContext, m: Camp): Promise<AddedNote> => {
  const mine = (await notes(ctx, m)).find((n) => n.playerUserId === ctx.who('playerA').userId);
  if (!mine) throw new Error(`No note on Player A (${ctx.side})`);
  return mine;
};
export const said = (list: readonly AddedNote[]) => list.map((n) => n.things.map((t) => [t.kind, t.what, t.qty]));
export const at = async (ctx: ScenarioContext, m: Camp) => ({ campaignId: m.campaign.id, playerUserId: ctx.who('playerA').userId, through: (await note(ctx, m)).through });
export const holds = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('inventory_lines', { actor_id: c.id })).map((l) => [l.name, l.qty]).sort();
const herons = async (ctx: ScenarioContext, c: CharacterHandle) => ((await ctx.stored('purses', { actor_id: c.id }))[0]?.coins as Record<string, number> | undefined)?.heron ?? 0;
export const undoLine = async (ctx: ScenarioContext, m: Camp, who: Who, table: string, id: string, type: string) => ctx.undo(who, { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table, id }, type) });
const moved = (line: InventoryLine, from: CarrierRef, to: CarrierRef, qty: number) => ({ line: { id: line.id, carrier: from }, to, qty, of: line.qty });
/** The minus of Add item: `qty` of the line's `of`. */
export const less = (ctx: ScenarioContext, who: Who, line: InventoryLine, carrier: CarrierRef, qty: number, of: number) => ctx.as(who, takeBackItem, { line: { id: line.id, carrier }, qty, of });
/** Moss, another character of Player A's, that waits for the GM. */
const newcomer = (ctx: ScenarioContext, m: Camp) => ctx.build.character(m.campaign, { owner: 'playerA', name: 'Moss of the Eel Weir', approval: 'pending' });
const refOf = (c: CharacterHandle, approval: Approval): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval, archived: false });
const approve = (ctx: ScenarioContext, c: CharacterHandle) => ctx.as('gm', reviewCharacter, { character: refOf(c, 'pending'), decision: 'approved' });
const stashOf = async (ctx: ScenarioContext, m: Camp): Promise<CarrierRef> => {
  const [stash] = await ctx.stored('locations', { campaign_id: m.campaign.id, kind: 'stash' });
  return { campaignId: m.campaign.id, actorId: null, locationId: String(stash!.id), ownerUserId: null, archived: false };
};

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. The player who added, another player and an outsider read no note, no mark that one was put
    // away, and no line of the log about it; the GM reads all three.
    says: "the note on what a player added, and that it was put away, are the GM's alone",
    mirrors: mirrors('public.added_notes; policy "added note marks: the GM reads"; private.log_audience_added_note_marks'),
    async run(ctx) {
      const m = await atCamp(ctx);
      await coin(ctx, 'playerA', m.wren, 30);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await coin(ctx, 'playerA', m.wren, 5);
      const reads = async (who: Who) => [
        (await notes(ctx, m, who)).length,
        (await ctx.read(who, async (db) => (await db.from('added_note_marks').select('id').eq('campaign_id', m.campaign.id)).data ?? [])).length,
        (await logRead(ctx, who, m.campaign.id)).events.filter((e) => e.type === 'added.putAway').length,
      ];
      expect([await reads('playerA'), await reads('playerB'), await reads('outsider'), await reads('gm')], `(${ctx.side})`).toEqual([[0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 1]]);
      for (const who of ['playerA', 'playerB'] as const) {
        await ctx.refused(who, putAddedAway, await at(ctx, m));
        await ctx.refused(who, takeBackAdded, await at(ctx, m));
      }
    },
  },
  {
    // Purpose: a player's coin and items count at once and make one note a player: twenty quick adds of one thing are one
    // row with a count. An add the player undid leaves the note.
    says: 'what a player adds counts at once, and is one note with each thing summed',
    mirrors: mirrors('public.purse_add, private.guard_lines_from_players, private.player_adds'),
    async run(ctx) {
      const m = await atCamp(ctx);
      await coin(ctx, 'playerA', m.wren, 30);
      const lantern = await add(ctx, 'playerA', on(m.wren), 'Horn lantern');
      expect(lantern.approval, `counts at once (${ctx.side})`).toBe('approved');
      await coin(ctx, 'playerA', m.wren, 12);
      for (let n = 0; n < 20; n++) await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { arrow: m.arrow });
      await add(ctx, 'playerB', on(m.ash), 'Damp map');
      expect(await herons(ctx, m.wren)).toBe(42);
      expect(said(await notes(ctx, m)), `one a player (${ctx.side})`).toEqual([[['coin', 'heron', 42], ['item', 'Horn lantern', 1], ['item', 'Reed arrow', 20]], [['item', 'Damp map', 1]]]);
      expect((await note(ctx, m)).things.map((t) => t.actorId)).toEqual([m.wren.id, m.wren.id, m.wren.id]);

      const [arrows] = await ctx.stored('inventory_lines', { actor_id: m.wren.id, name: 'Reed arrow' });
      await undoLine(ctx, m, 'playerA', 'inventory_lines', String(arrows!.id), 'inventory.add');
      expect((await note(ctx, m)).things.at(-1), `one arrow undone (${ctx.side})`).toMatchObject({ what: 'Reed arrow', qty: 19 });
    },
  },
  {
    // Purpose: ✕ closes what the GM read, no more. An add the GM had not read yet stays open; a new add opens a new note
    // with the new thing alone; Undo of ✕ opens the old one again; ✕ twice is one mark.
    says: 'a note put away stays away; what is added later is a new note, and Undo opens the old one again',
    mirrors: mirrors('public.put_added_away, private.close_added_note'),
    async run(ctx) {
      const m = await atCamp(ctx);
      await add(ctx, 'playerA', on(m.wren), 'Horn lantern');
      const seen = await at(ctx, m);
      await coin(ctx, 'playerA', m.wren, 8);
      const mark = await ctx.as('gm', putAddedAway, seen);
      expect(said(await notes(ctx, m)), `the coin came after the read (${ctx.side})`).toEqual([[['coin', 'heron', 8]]]);
      expect(await ctx.as('gm', putAddedAway, seen), `twice is once (${ctx.side})`).toBe(mark);
      expect(await ctx.stored('added_note_marks', { campaign_id: m.campaign.id })).toHaveLength(1);
      await undoLine(ctx, m, 'gm', 'added_note_marks', mark, 'added.putAway');
      expect(said(await notes(ctx, m)), `opened again (${ctx.side})`).toEqual([[['item', 'Horn lantern', 1], ['coin', 'heron', 8]]]);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      expect(await notes(ctx, m)).toEqual([]);
    },
  },
  {
    // Purpose: the note's Undo takes what is left, up to what was added: spent coin and a thing passed on stay as they
    // are, coin held before the add stays, and what lay in a bag that goes stays, loose. The note is put away with it.
    says: "the note's Undo takes back what is left of what the player added, and leaves the rest",
    mirrors: mirrors('public.take_back_added'),
    async run(ctx) {
      const m = await atCamp(ctx);
      const bag = await add(ctx, 'playerA', on(m.wren), 'Eelskin bag');
      const gift = await add(ctx, 'playerA', on(m.wren), 'Horn lantern');
      const rope = await ctx.build.item(m.wren, { name: 'Reed rope', container_line_id: bag.id });
      await coin(ctx, 'playerA', m.wren, 30);
      await ctx.as('playerA', spendCoin, { from: purse(m.wren), coins: { heron: 10 } });
      await ctx.as('playerA', moveItem, moved(gift, on(m.wren), on(m.ash), 1));
      const asked = await at(ctx, m);
      expect(await ctx.as('gm', takeBackAdded, asked), `(${ctx.side})`).toEqual([
        { kind: 'item', what: 'Eelskin bag', added: 1, back: 1 },
        { kind: 'item', what: 'Horn lantern', added: 1, back: 0 },
        { kind: 'coin', what: 'heron', added: 30, back: 20 },
      ]);
      expect([await herons(ctx, m.wren), await holds(ctx, m.wren), await holds(ctx, m.ash)], `(${ctx.side})`).toEqual([0, [['Reed rope', 1]], [['Horn lantern', 1]]]);
      expect((await ctx.stored('inventory_lines', { id: rope.id }))[0]!.container_line_id).toBeNull();
      expect(await notes(ctx, m)).toEqual([]);
      await expect(ctx.as('gm', takeBackAdded, asked), `a second tap (${ctx.side})`).rejects.toThrow('That note is already put away.');

      // Coin held before the add is not the note's.
      await coin(ctx, 'gm', m.wren, 50);
      await coin(ctx, 'playerA', m.wren, 6);
      await ctx.as('playerA', giveCoin, { from: purse(m.wren), to: purse(m.ash), coins: { heron: 2 } });
      expect(await ctx.as('gm', takeBackAdded, await at(ctx, m))).toEqual([{ kind: 'coin', what: 'heron', added: 6, back: 6 }]);
      expect([await herons(ctx, m.wren), await herons(ctx, m.ash)]).toEqual([48, 2]);
    },
  },
  {
    // Purpose: a stack. Arrows joined to a stack come off it down to what it held before; a part the player split off
    // into a bag of the same pack goes too, a part given to another stays.
    says: "the note's Undo takes a stack's added part, also from a part split off in the same pack",
    mirrors: mirrors('public.take_back_added, private.line_and_its_parts'),
    async run(ctx) {
      const m = await atCamp(ctx);
      const stack = await add(ctx, 'gm', on(m.wren), 'Reed arrow', { qty: 5, arrow: m.arrow });
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 4, arrow: m.arrow });
      expect(await ctx.as('gm', takeBackAdded, await at(ctx, m)), `joined (${ctx.side})`).toEqual([{ kind: 'item', what: 'Reed arrow', added: 4, back: 4 }]);
      expect(await holds(ctx, m.wren)).toEqual([['Reed arrow', 5]]);

      const bag = await ctx.build.item(m.wren, { name: 'Eelskin bag' });
      const candles = await add(ctx, 'playerA', on(m.wren), 'Tallow candle', { qty: 10 });
      const first = moved(candles, on(m.wren), on(m.wren), 4);
      await ctx.as('playerA', moveItem, { ...first, containerLineId: bag.id });
      await ctx.as('playerA', moveItem, { ...moved(candles, on(m.wren), on(m.ash), 3), of: 6 });
      expect(await ctx.as('gm', takeBackAdded, await at(ctx, m)), `split (${ctx.side})`).toEqual([{ kind: 'item', what: 'Tallow candle', added: 10, back: 7 }]);
      expect([await holds(ctx, m.wren), await holds(ctx, m.ash)]).toEqual([[['Eelskin bag', 1], ['Reed arrow', 5]], [['Tallow candle', 3]]]);
      expect(stack.qty).toBe(5);
    },
  },
  {
    // Purpose: the note follows what its player takes back (#2690): three added and one taken back are two, all taken back
    // is no note, and the take-back's Undo brings the count back. No player reads any of it, at any step.
    says: "what a player takes back leaves the GM's note, its Undo puts it back, and no player reads the note at any step",
    mirrors: { rule: `private.player_adds in ${TAKE_BACK}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const reads = async () => {
        for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(await notes(ctx, m, who), `${who} (${ctx.side})`).toEqual([]);
        return said(await notes(ctx, m));
      };
      const candles = await add(ctx, 'playerA', on(m.wren), 'Tallow candle', { qty: 3 });
      expect(await reads(), `(${ctx.side})`).toEqual([[['item', 'Tallow candle', 3]]]);
      await less(ctx, 'playerA', candles, on(m.wren), 1, 3);
      expect(await reads(), `one back (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      await less(ctx, 'playerA', candles, on(m.wren), 2, 2);
      expect(await reads(), `all back (${ctx.side})`).toEqual([]);
      await undoLine(ctx, m, 'playerA', 'inventory_lines', candles.id, 'inventory.takeBack');
      expect(await reads(), `the last one undone (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      expect(await holds(ctx, m.wren)).toEqual([['Tallow candle', 2]]);
    },
  },
  {
    // Purpose: only the player's own take-back changes the count (#2690). A thing used, dropped or given away stays
    // counted; so does what an app from before this change took back as a drop, and what the GM took off.
    says: 'what is used, dropped, given away or taken off by the GM stays in the note',
    mirrors: { rule: `private.player_adds in ${TAKE_BACK}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const candles = await add(ctx, 'playerA', on(m.wren), 'Tallow candle', { qty: 9 });
      const line = { id: candles.id, carrier: on(m.wren) };
      await ctx.as('playerA', useItem, { line, of: 9, verb: 'Use' });
      await ctx.as('playerA', removeItem, { line, qty: 2, of: 8 });
      await ctx.as('playerA', giveAway, { line, qty: 1, of: 6, to: 'The ferryman' });
      await less(ctx, 'gm', candles, on(m.wren), 1, 5);
      expect(said(await notes(ctx, m)), `(${ctx.side})`).toEqual([[['item', 'Tallow candle', 9]]]);
      await less(ctx, 'playerA', candles, on(m.wren), 1, 4);
      expect(said(await notes(ctx, m)), `then one back (${ctx.side})`).toEqual([[['item', 'Tallow candle', 8]]]);
    },
  },
  {
    // Purpose: a take-back is of the newest add before it (#2690), so a note put away is not counted again: two added after
    // the ✕ and three taken back leave no note, and what is added next counts whole. An add undone from the log takes only
    // its own rest with it.
    says: 'a take-back counts against the newest adds, never against what is added later',
    mirrors: { rule: `private.player_adds in ${TAKE_BACK}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const arrows = await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 3, arrow: m.arrow });
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 2, arrow: m.arrow });
      await less(ctx, 'playerA', arrows, on(m.wren), 3, 5);
      expect(said(await notes(ctx, m)), `(${ctx.side})`).toEqual([]);
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 4, arrow: m.arrow });
      expect(said(await notes(ctx, m)), `added next (${ctx.side})`).toEqual([[['item', 'Reed arrow', 4]]]);

      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 2, arrow: m.arrow });
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 8);
      await undoLine(ctx, m, 'playerA', 'inventory_lines', arrows.id, 'inventory.add');
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `the add undone (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 4]]], [['Reed arrow', 6]]]);
    },
  },
  {
    // Purpose: the note's Undo takes what is left after a take-back, and no more (#2690): of a stack that held five, what
    // it held stays; also when the player took one back after the GM read the note, or added more since.
    says: "after a take-back the note's Undo takes only what is left of the adds, and the stack keeps what it held",
    mirrors: { rule: `private.player_adds in ${TAKE_BACK}; public.take_back_added`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const arrows = await add(ctx, 'gm', on(m.wren), 'Reed arrow', { qty: 5, arrow: m.arrow });
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 4, arrow: m.arrow });
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 9);
      const read = await at(ctx, m);
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 8);
      expect(await ctx.as('gm', takeBackAdded, read), `(${ctx.side})`).toEqual([{ kind: 'item', what: 'Reed arrow', added: 2, back: 2 }]);
      expect(await holds(ctx, m.wren)).toEqual([['Reed arrow', 5]]);

      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 2, arrow: m.arrow });
      const older = await at(ctx, m);
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 3, arrow: m.arrow });
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 10);
      expect(await ctx.as('gm', takeBackAdded, older), `added since (${ctx.side})`).toEqual([{ kind: 'item', what: 'Reed arrow', added: 2, back: 2 }]);
      expect(said(await notes(ctx, m)), `the newer add stays (${ctx.side})`).toEqual([[['item', 'Reed arrow', 2]]]);
      expect(await holds(ctx, m.wren)).toEqual([['Reed arrow', 7]]);
    },
  },
  {
    // Purpose: only a player's own finds make a note: not what they bought, not the GM's adds or gifts, not coin passed
    // between purses, not what went on a character before the GM approved it.
    says: 'what was bought, what the GM adds or gives, coin passed on, and what came in with a new character make no note',
    mirrors: mirrors('private.player_adds'),
    async run(ctx) {
      const m = await atCamp(ctx);
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 2, howGot: 'bought', arrow: m.arrow });
      await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty: 2, howGot: 'bought', arrow: m.arrow });
      await add(ctx, 'gm', on(m.wren), 'Moth lamp', { howGot: 'given' });
      await add(ctx, 'gm', on(m.wren), 'Horn lantern');
      await coin(ctx, 'gm', m.ash, 9);
      await ctx.as('playerB', giveCoin, { from: purse(m.ash), to: purse(m.wren), coins: { heron: 3 } });
      const moss = await newcomer(ctx, m);
      expect((await add(ctx, 'playerA', on(moss), 'Carved whistle')).approval).toBe('approved');
      await approve(ctx, moss);
      expect(await notes(ctx, m), `(${ctx.side})`).toEqual([]);
      expect(await holds(ctx, m.wren)).toContainEqual(['Reed arrow', 4]);
    },
  },
  {
    // Purpose: a one-off made on a character the GM has not approved counts at once when its player moves it into play, so
    // the GM reads it then, where it landed: whole on another character or in the stash, or only the part that moved. A
    // move undone, and a move by the GM, leave no note. A thing of the setting's is not named (see the ruling).
    says: 'a one-off made on a character not approved yet is in the note once its player moves it into play',
    mirrors: { rule: `private.player_adds in ${FIXES}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const moss = await newcomer(ctx, m);
      const whistle = await add(ctx, 'playerA', on(moss), 'Carved whistle');
      const candles = await add(ctx, 'playerA', on(moss), 'Tallow candle', { qty: 5 });
      const lamp = await add(ctx, 'gm', on(moss), 'Moth lamp');
      const idol = await add(ctx, 'playerA', on(moss), 'Mossy idol');
      expect(await notes(ctx, m), `still with the newcomer (${ctx.side})`).toEqual([]);

      const stash = await stashOf(ctx, m);
      await ctx.as('playerA', moveItem, moved(whistle, on(moss), on(m.wren), 1));
      await ctx.as('playerA', moveItem, moved(candles, on(moss), stash, 2));
      await ctx.as('playerA', moveItem, moved(lamp, on(moss), on(m.wren), 1));
      await ctx.as('gm', moveItem, moved(idol, on(moss), on(m.wren), 1));
      const [mine] = await notes(ctx, m);
      expect(mine!.things.map((t) => [t.what, t.qty, t.actorId, t.locationId]), `(${ctx.side})`).toEqual([['Carved whistle', 1, m.wren.id, null], ['Tallow candle', 2, null, stash.locationId]]);

      await undoLine(ctx, m, 'playerA', 'inventory_lines', whistle.id, 'inventory.move');
      expect(said(await notes(ctx, m)), `the move undone (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      // What stays on the newcomer comes in with the approval; what left before it stays in the note.
      await approve(ctx, moss);
      expect(said(await notes(ctx, m)), `approved since (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      await ctx.as('playerA', moveItem, moved(whistle, on(moss), on(m.wren), 1));
      expect(said(await notes(ctx, m)), `moved after the approval (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
    },
  },
  {
    // Purpose: the ✕ and the note's Undo are right for such a thing. A note put away between the add and the move does not
    // hide it; the Undo takes it from where it landed, also once the character it was made on is deleted.
    says: "a one-off moved into play is in a new note after ✕, and the note's Undo takes it back from where it landed",
    mirrors: { rule: `private.player_adds in ${FIXES}; public.take_back_added in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atCamp(ctx);
      const moss = await newcomer(ctx, m);
      const candles = await add(ctx, 'playerA', on(moss), 'Tallow candle', { qty: 5 });
      await coin(ctx, 'playerA', m.wren, 3);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await ctx.as('playerA', moveItem, moved(candles, on(moss), on(m.wren), 2));
      await ctx.as('playerA', deleteCharacter, { character: refOf(moss, 'pending') });
      expect(said(await notes(ctx, m)), `(${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      expect(await ctx.as('gm', takeBackAdded, await at(ctx, m)), `(${ctx.side})`).toEqual([{ kind: 'item', what: 'Tallow candle', added: 2, back: 2 }]);
      expect([await holds(ctx, m.wren), await notes(ctx, m), await herons(ctx, m.wren)], `(${ctx.side})`).toEqual([[], [], 3]);
    },
  },
  {
    // Purpose: a one-off that waited for the GM before this rule keeps waiting: only the GM approves it, and it is in no
    // note, before or after.
    says: 'a one-off that waited before still waits for the GM, and makes no note',
    mirrors: mirrors('private.guard_lines_from_players'),
    async run(ctx) {
      const m = await atCamp(ctx);
      const idol = await ctx.build.item(m.wren, { name: 'Mossy idol', approval: 'pending' });
      const approve = { line: { id: idol.id, carrier: on(m.wren) } };
      await ctx.refused('playerA', approveItem, approve);
      await add(ctx, 'playerA', on(m.wren), 'Horn lantern');
      expect((await ctx.stored('inventory_lines', { id: idol.id }))[0]!.approval, `(${ctx.side})`).toBe('pending');
      await ctx.as('gm', approveItem, approve);
      expect(said(await notes(ctx, m))).toEqual([[['item', 'Horn lantern', 1]]]);
    },
  },
];
