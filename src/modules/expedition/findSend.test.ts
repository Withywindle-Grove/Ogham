// K16b, the GM sends a find (pk-12, pk-1, pk-2, pu-9): the command and its Undo through the stand-in database (it
// mirrors supabase/migrations/20261115090000_dec_6_k16b_send_find.sql; the real rules are tested in
// supabase/tests/dec-6-k16b-send-find.test.ts), what a hoard's rows send, and "Sent to <Name>" read from the log.
// Invented coins (herons, bits), items and places only.
import { describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames, type LogEvent } from '../../core/events.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import type { HoardRow } from './hoard.ts';
import { giveFind, goneUnits, liveSends, MAX_SEND_PIECES, NOT_NAMED_WORDS, rowKey, sendOf, TOO_MANY_WORDS, undoFind } from './findSend.ts';
import { leftOf, type RowUnits } from './hoardUnits.ts';

const registry = createAppRegistry();

/** A campaign with the GM (Priya), Sam (Wren) and Tam (Ash), herons and bits for coin, a moon opal, and a place. */
function table() {
  const world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const samId = world.addPerson('sam@lantern.example', 'Sam');
  const tamId = world.addPerson('tam@lantern.example', 'Tam');
  const campaign = world.addCampaign('The Sunken Tithe', gmId);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: tamId });
  world.addMember(campaign, samId, 'player', wren);
  world.addMember(campaign, tamId, 'player', ash);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'Reed rules', version: '0.1', kind: 'setting' });
  world.tables.library_entries.push(
    { id: 'entry-rules', pack_id: 'pack-reed', kind: 'rulesSet', pack_entry_id: 'reed-rules', name: 'Reed rules', data: { currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }, { key: 'bit', label: 'bits', valueInBase: 10 }] } },
    { id: 'entry-opal', pack_id: 'pack-reed', kind: 'item', pack_entry_id: 'moon-opal', name: 'Moon opal', data: { id: 'moon-opal', name: 'Moon opal', category: 'gem', stack: 10 } },
  );
  world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: campaign, pack_id: 'pack-reed', priority: 1, option_choices: {} });
  world.tables.places.push({ id: 'place-stair', campaign_id: campaign, name: 'The Reed Stair', players_name: 'A stair', undone: false, version: 1 });
  const gm: CurrentUser = { id: gmId, roles: { [campaign]: 'gm' } };
  const sam: CurrentUser = { id: samId, roles: { [campaign]: 'player' } };
  const tam: CurrentUser = { id: tamId, roles: { [campaign]: 'player' } };
  return { world, campaign, gm, sam, tam, wren, ash };
}
type Table = ReturnType<typeof table>;
const linesOf = (t: Table, actorId: string) => t.world.tables.inventory_lines.filter((l) => l.actor_id === actorId).map((l) => [l.name, l.qty]);
const coinsOf = (t: Table, actorId: string) => t.world.tables.purses.find((p) => p.actor_id === actorId)?.coins ?? {};
const send = (t: Table, who: CurrentUser, to: string | null, coins: Record<string, number> = { heron: 40 }) => {
  t.world.signInAs(who.id);
  return runCommand(registry, t.world.db, who, giveFind, {
    campaignId: t.campaign, to, placeId: 'place-stair', things: [{ libraryEntryId: 'entry-opal', qty: 2 }, { name: 'A silver hook', qty: 1 }], coins, rows: ['0:coin', '1:thing', '2:thing'],
  });
};
/** The log as this person's device reads it, one line per action, in plain words. */
async function logLines(t: Table, user: CurrentUser): Promise<string[]> {
  t.world.signInAs(user.id);
  const log = await loadLog(t.world.db, t.campaign, { verbose: true });
  const names = { ...(await loadLogNames(t.world.db, t.campaign, user.id)), eventTypes: new Map(log!.events.map((e) => [e.id, e.type])) };
  return groupEntries(log!.events).map((entry) => describeEntry(entry, names, registry));
}

describe('what a hoard sends (K16a rows to K16b)', () => {
  const rows: HoardRow[] = [
    { kind: 'coin', entry: 0, text: '40 herons', amounts: [{ key: 'heron', amount: 40, words: '40 herons' }], coins: { heron: 40 }, readAs: null, notCoins: [] },
    { kind: 'coin', entry: 1, text: '200 hn.', amounts: [{ key: 'heron', amount: 200, words: '200 herons' }], coins: { heron: 200 }, readAs: { printed: 'hn.', note: 'Read as herons.' }, notCoins: [] },
    { kind: 'thing', entry: 2, text: 'Two moon opals', itemId: 'moon-opal', worth: { heron: 30 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null },
    { kind: 'thing', entry: 3, text: 'A silver hook', itemId: null, worth: { heron: 5 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null },
  ];

  // Purpose: the rows chosen become one send: a known item by its library entry with the book's words for its look
  // (#2285), a one-off by its words, every coin row's coins added together (an odd coin word sends the coin it is read as), and each row named by its key with all
  // of its units (M5 of the Scene build).
  it('turns chosen rows into things, coins and rows with their units', () => {
    expect(sendOf(rows, new Map([['moon-opal', 'entry-opal']]))).toEqual({
      things: [{ libraryEntryId: 'entry-opal', look: 'Two moon opals', qty: 1 }, { name: 'A silver hook', qty: 1 }],
      coins: { heron: 240 },
      rows: [{ key: '0:coin', coin: 'heron', qty: 40, of: 40 }, { key: '1:coin', coin: 'heron', qty: 200, of: 200 }, { key: '2:thing', qty: 1, of: 1 }, { key: '3:thing', qty: 1, of: 1 }],
    });
    expect(rows.map(rowKey)).toEqual(['0:coin', '1:coin', '2:thing', '3:thing']);
  });

  // Purpose (#2075): a magic item that is one of the setting's goes with the plain name the book gives it, cut to what a
  // line holds, and never its real name; an ordinary one goes by its item, the book's words beside it as its look, cut the
  // same way (#2285: its own words where the row says the item's name, none when it has none), and one the setting lacks
  // by its words.
  it('sends a magic item of the setting under the book’s plain name, and any other with its look', () => {
    const opals = rows[2] as Extract<HoardRow, { kind: 'thing' }>;
    const things = (text: string, items = new Map([['moon-opal', 'entry-opal']])) => sendOf([{ ...opals, text, magic: 'Tears of the Ebb' }, { ...opals, entry: 5 }], items).things;
    expect(things('Two milky stones')).toEqual([{ libraryEntryId: 'entry-opal', name: 'Two milky stones', qty: 1 }, { libraryEntryId: 'entry-opal', look: 'Two moon opals', qty: 1 }]);
    const looks = (more: Partial<typeof opals>) => sendOf([{ ...opals, ...more }], new Map([['moon-opal', 'entry-opal']])).things;
    expect(looks({ text: 'm'.repeat(999) })).toEqual([{ libraryEntryId: 'entry-opal', look: 'm'.repeat(200), qty: 1 }]);
    expect(looks({ look: 'Pale beads' })).toEqual([{ libraryEntryId: 'entry-opal', look: 'Pale beads', qty: 1 }]);
    expect(looks({ look: '' })).toEqual([{ libraryEntryId: 'entry-opal', qty: 1 }]);
    expect(things('m'.repeat(999))[0]).toEqual({ libraryEntryId: 'entry-opal', name: 'm'.repeat(200), qty: 1 });
    expect(things('Two milky stones', new Map())[0]).toEqual({ name: 'Two milky stones', qty: 1 });
  });

  // Purpose (#1659): a part of a stack sends that many and says of how many; never more than the row has; a row none of
  // which goes is left out; a coin row that holds no coin is named by its key alone.
  it('sends a part of each row', () => {
    const arrows: HoardRow = { ...(rows[3] as Extract<HoardRow, { kind: 'thing' }>), entry: 4, text: 'Reed arrows', qty: 12 };
    const part = (n: number) => sendOf([arrows, rows[0]!], new Map(), () => n);
    expect(part(5)).toEqual({
      things: [{ name: 'Reed arrows', qty: 5 }], coins: { heron: 5 },
      rows: [{ key: '4:thing', qty: 5, of: 12 }, { key: '0:coin', coin: 'heron', qty: 5, of: 40 }],
    });
    expect(part(999)).toMatchObject({ things: [{ qty: 12 }], coins: { heron: 40 } });
    expect(part(0)).toEqual({ things: [], coins: {}, rows: [] });
    expect(sendOf([{ ...(rows[0] as Extract<HoardRow, { kind: 'coin' }>), coins: {} }], new Map()).rows).toEqual(['0:coin']);
  });

  // Purpose: a known item whose library entry isn't on this device goes as a one-off by its words, never dropped.
  it('sends an item it cannot place as a one-off by its words', () => {
    expect(sendOf([rows[2]!], new Map()).things).toEqual([{ name: 'Two moon opals', qty: 1 }]);
  });
});

describe('"Sent to <Name>", read from the log', () => {
  const event = (id: string, request: string, reason: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent => ({
    id, seq: Number(id.replace(/\D/g, '')), type: 'find.give', level: 'simple', actorUserId: 'gm', targetTable: 'inventory_lines', targetId: `line-${id}`, before: null, after: {}, fiat: false,
    reason: reason ? JSON.stringify(reason) : null, revertsEventId: null, requestId: request, createdAt: '2026-11-15T10:00:00Z', ...extra,
  });

  // Purpose: each send still in force is read once, oldest first, with whom it went to (or the stash), the place it was
  // made at and the rows it named; a send that was undone and a line of another kind are left out. Each carries its place
  // in the log (`seq`), for the turn it was sent in (sf-8, TR1).
  it('reads each send with its place and its rows, oldest first, an undone send left out', () => {
    const events = [
      event('e1', 'r1', { find: { to: 'wren', placeId: 'stair', rows: ['0:coin', '2:thing'] } }),
      event('e2', 'r2', { find: { to: null, placeId: 'stair', rows: ['3:thing'] } }),
      event('e3', 'r3', { find: { to: 'ash', placeId: 'stair', rows: ['2:thing'] } }),
      event('e4', 'r4', { find: { to: 'ash', placeId: 'weir', rows: ['0:coin'] } }),
      event('e5', 'r5', { find: { to: 'ash', placeId: 'stair', rows: ['1:coin'] } }),
      event('e6', 'r6', null, { type: 'find.undo', revertsEventId: 'e5', after: null }),
      event('e7', 'r7', { find: { to: 'wren', placeId: 'stair' } }, { type: 'purse.add' }),
    ];
    expect(liveSends(events)).toEqual([
      { to: 'wren', placeId: 'stair', rows: ['0:coin', '2:thing'], units: [], eventId: 'e1', seq: 1 },
      { to: null, placeId: 'stair', rows: ['3:thing'], units: [], eventId: 'e2', seq: 2 },
      { to: 'ash', placeId: 'stair', rows: ['2:thing'], units: [], eventId: 'e3', seq: 3 },
      { to: 'ash', placeId: 'weir', rows: ['0:coin'], units: [], eventId: 'e4', seq: 4 },
    ]);
    expect(liveSends([])).toEqual([]);
  });

  // Purpose (#1659, #1732): what is left of a row is what it has, less the live sends' units and the units destroyed here
  // or given from here to someone outside the party, coin by coin; an undone send and another place's rows count for nothing, a held thing counts wherever it was sent from, a row sent
  // before counts were kept is all gone, and a count lowered by a pack update never reads below 0.
  it('reads what is left of each row', () => {
    const gm = (id: string, request: string, placeId: string, units: RowUnits[], rows = units.map((u) => u.key)) =>
      event(id, request, { find: { to: 'wren', placeId } }, { targetTable: 'places', after: { learned: [], rows, units } });
    const gone = goneUnits(
      [
        gm('e1', 'r1', 'stair', [{ key: '2:thing', qty: 5, of: 12 }, { key: '0:coin', coin: 'heron', qty: 10, of: 40 }]),
        gm('e2', 'r2', 'stair', [{ key: '2:thing', qty: 4, of: 12 }]),
        event('e3', 'r3', null, { type: 'find.undo', revertsEventId: 'e2', after: null }),
        gm('e4', 'r4', 'weir', [{ key: '2:thing', qty: 6, of: 12 }, { key: 'held:sedge:oil', qty: 1, of: 3 }]),
        event('e5', 'r5', { find: { to: 'wren', placeId: 'stair', rows: ['7:thing'] } }),
      ],
      [{ placeId: 'stair', key: '2:thing', qty: 1 }, { placeId: 'weir', key: '3:thing', qty: 1 }, { placeId: 'stair', key: '0:coin', coin: 'heron', qty: 5 }, { placeId: 'stair', key: '0:coin', coin: 'gull', qty: 3 }],
      'stair',
    );
    const left = (key: string, of: number, coin?: string) => leftOf(gone)({ key, qty: of, of, ...(coin ? { coin } : {}) });
    expect([left('2:thing', 12), left('0:coin', 40, 'heron'), left('0:coin', 40, 'bit'), left('0:coin', 8, 'gull'), left('held:sedge:oil', 3), left('3:thing', 2)]).toEqual([6, 25, 40, 5, 2, 2]);
    expect([left('7:thing', 9), left('2:thing', 4)]).toEqual([0, 0]);
  });
});

describe('the GM sends a find, through the stand-in database (pk-12)', () => {
  // Purpose: one action puts the things and the coin on the character, and the log reads it as one find, the amount
  // for the receiver's player and "coin" for another player, who reads no purse line.
  it('sends things and coin as one action, the amount only for those who read the purse', async () => {
    const t = table();
    const sent = await send(t, t.gm, t.wren);
    expect(sent.ok).toBe(true);
    expect(linesOf(t, t.wren)).toEqual([['Moon opal', 2], ['A silver hook', 1]]);
    expect(coinsOf(t, t.wren)).toEqual({ heron: 40 });
    const requests = new Set(t.world.tables.events.filter((e) => e.type === 'find.give').map((e) => e.request_id));
    expect(requests.size).toBe(1);
    // The place isn't shown to Sam's group, so the line names no place (K28).
    expect((await logLines(t, t.sam))[0]).toMatch(/^Your GM gave Wren .*Moon opal.*, A silver hook, 40 heron.*\.$/);
  });

  // Purpose: what another player reads of the send carries no amount, in its words or its stored lines.
  it("another player reads 'coin' and no amount", async () => {
    const t = table();
    await send(t, t.gm, t.wren, { heron: 77 });
    t.world.signInAs(t.tam.id);
    const log = await loadLog(t.world.db, t.campaign, { verbose: true });
    const mine = log!.events.filter((e) => e.type === 'find.give');
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.some((e) => e.targetTable === 'purses')).toBe(false);
    expect(JSON.stringify(mine)).not.toContain('"coins"');
    const line = (await logLines(t, t.tam))[0]!;
    expect(line).toContain('coin');
    expect(line).not.toContain('77');
  });

  // Purpose (rp-4): no player reads where a find was made or which hoard rows went; the GM reads both, and the log
  // names the place for the GM only.
  it("names the place and the rows on the GM's line alone", async () => {
    const t = table();
    await send(t, t.gm, t.wren);
    for (const player of [t.sam, t.tam]) {
      t.world.signInAs(player.id);
      const read = JSON.stringify((await loadLog(t.world.db, t.campaign, { verbose: true }))!.events);
      expect(read).not.toContain('place-stair');
      expect(read).not.toContain('"rows"');
      expect((await logLines(t, player))[0]).not.toContain('Reed Stair');
    }
    t.world.signInAs(t.gm.id);
    const gmEvents = (await loadLog(t.world.db, t.campaign, { verbose: true }))!.events;
    expect(liveSends(gmEvents)).toMatchObject([{ to: t.wren, placeId: 'place-stair', rows: expect.arrayContaining(['1:thing']) }]);
    expect((await logLines(t, t.gm))[0]).toMatch(/, at The Reed Stair\.$/);
  });

  // Purpose: the GM sends to the party stash.
  it('sends to the party stash', async () => {
    const t = table();
    expect((await send(t, t.gm, null, { bit: 3 })).ok).toBe(true);
    expect(t.world.tables.inventory_lines.filter((l) => l.location_id !== null).map((l) => l.name)).toEqual(['Moon opal', 'A silver hook']);
    expect(t.world.tables.purses.find((p) => p.location_id !== null)?.coins).toEqual({ bit: 3 });
  });

  // Purpose: a player can't send, and nothing is written.
  it("a player can't send", async () => {
    const t = table();
    const sent = await send(t, t.sam, t.wren);
    expect(sent.ok).toBe(false);
    expect(linesOf(t, t.wren)).toEqual([]);
  });

  // Purpose (the reviews of #1101): when the send worked but its magic item couldn't be named, the send still answers
  // ok with its log line (so the toast keeps its Undo) and says so, with plain words and no database message; a send
  // with nothing to name says nothing of it.
  it('answers ok with a warning when the item could not be named', async () => {
    const t = table();
    const plain = await send(t, t.gm, t.wren);
    expect(plain.ok && plain.value.notNamed).toBe(false);
    t.world.signInAs(t.gm.id);
    const sent = await runCommand(registry, t.world.db, t.gm, giveFind, {
      campaignId: t.campaign, to: t.wren, placeId: 'place-stair', things: [{ name: 'A silver hook', qty: 1 }], coins: {}, rows: ['2:thing'],
      named: [{ piece: 'piece-gone', thing: 0 }],
    });
    if (!sent.ok) throw new Error(sent.message);
    expect(sent.value.notNamed).toBe(true);
    expect(typeof sent.value.eventId).toBe('string');
    expect(linesOf(t, t.wren)).toContainEqual(['A silver hook', 1]);
    expect(NOT_NAMED_WORDS).toBe('The magic item arrived under its plain name. Tap its eye again.');
  });

  // Purpose (the local review of #10): a thing sent after its magic item's piece was revealed arrives named, even when
  // the piece was shown only to another group and hidden since, and the send shows the piece to nobody new; a thing
  // whose piece was never shown arrives plain, and the send says so.
  it('names a thing sent after the reveal, from any card, and shows nothing', async () => {
    const t = table();
    const piece = (id: string, lead: string) => ({ id, campaign_id: t.campaign, place_id: 'place-stair', kind: 'other', lead, body: 'It hums under water.', position: 9, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
    t.world.tables.place_pieces.push(piece('piece-hook', 'Hook of the Deep'), piece('piece-net', 'Net of the Shallows'));
    // Shown to group 2 once, then hidden: revealed.
    t.world.tables.piece_shows.push({ id: 'show-hook', campaign_id: t.campaign, group_place_id: 'visit-group-2', piece_id: 'piece-hook', group_number: 2, shown: false, shown_at: '2026-11-21T10:00:00Z', undone: false });
    t.world.signInAs(t.gm.id);
    const sendNamed = (name: string, pieceId: string) =>
      runCommand(registry, t.world.db, t.gm, giveFind, { campaignId: t.campaign, to: t.wren, placeId: 'place-stair', things: [{ name, qty: 1 }], coins: {}, rows: ['2:thing'], named: [{ piece: pieceId, thing: 0 }] });
    const hook = await sendNamed('A silver hook', 'piece-hook');
    expect(hook.ok && hook.value.notNamed).toBe(false);
    const line = t.world.tables.inventory_lines.find((l) => l.actor_id === t.wren && l.name === 'A silver hook')!;
    expect((line.item_data as Record<string, unknown>).truthPiece).toBe('piece-hook');
    expect(t.world.tables.piece_shows.map((s) => [s.id, s.shown])).toEqual([['show-hook', false]]);
    const net = await sendNamed('A torn net', 'piece-net');
    expect(net.ok && net.value.notNamed).toBe(true);
    const plain = t.world.tables.inventory_lines.find((l) => l.actor_id === t.wren && l.name === 'A torn net')!;
    expect(((plain.item_data ?? {}) as Record<string, unknown>).truthPiece).toBeUndefined();
  });

  // Purpose: the GM's Undo takes the things and the coin back in one step, its lines reversals of the send's.
  it("the GM's Undo takes both back in one step", async () => {
    const t = table();
    const sent = await send(t, t.gm, t.wren);
    if (!sent.ok) throw new Error(sent.message);
    t.world.signInAs(t.gm.id);
    const undone = await runCommand(registry, t.world.db, t.gm, undoFind, { campaignId: t.campaign, eventId: sent.value.eventId });
    expect(undone.ok).toBe(true);
    expect(linesOf(t, t.wren)).toEqual([]);
    expect(coinsOf(t, t.wren)).toEqual({});
    const reversals = t.world.tables.events.filter((e) => e.type === 'find.undo');
    expect(reversals.length).toBe(3);
    expect(reversals.every((e) => typeof e.reverts_event_id === 'string')).toBe(true);
    // The log keeps each removed line whole.
    expect(reversals.filter((e) => e.target_table === 'inventory_lines').map((e) => (e.before as { name: string }).name)).toEqual(['Moon opal', 'A silver hook']);
    // The log reads the Undo as one line, newest first: what was taken back; the amount only for a reader of the purse.
    const gmLines = await logLines(t, t.gm);
    expect(gmLines[0]).toBe('You took back Moon opal ×2, A silver hook, 40 heron.');
    const tamLines = await logLines(t, t.tam);
    expect(tamLines[0]).toMatch(/^Your GM took back /);
    expect(tamLines[0]).not.toContain('40');
  });

  // Purpose: that Undo is refused, nothing changed, once a sent thing changed or the sent coin was spent; a player can't.
  it('is refused once a thing changed or the coin was spent, and for a player', async () => {
    const t = table();
    const sent = await send(t, t.gm, t.wren);
    if (!sent.ok) throw new Error(sent.message);
    t.world.signInAs(t.sam.id);
    expect((await runCommand(registry, t.world.db, t.sam, undoFind, { campaignId: t.campaign, eventId: sent.value.eventId })).ok).toBe(false);
    t.world.tables.purses.find((p) => p.actor_id === t.wren)!.coins = { heron: 10 };
    t.world.signInAs(t.gm.id);
    const spent = await runCommand(registry, t.world.db, t.gm, undoFind, { campaignId: t.campaign, eventId: sent.value.eventId });
    expect(spent).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
    expect(linesOf(t, t.wren)).toHaveLength(2);
  });

  // Purpose: as the database, every check comes first: a send the purse can't take (it would hold too much) adds no
  // thing either, and writes no line.
  it('refuses a send the purse cannot hold, adding nothing at all', async () => {
    const t = table();
    t.world.signInAs(t.gm.id);
    await send(t, t.gm, t.wren, {});
    const before = t.world.tables.events.length;
    const lines = linesOf(t, t.wren).length;
    t.world.tables.purses.find((p) => p.actor_id === t.wren)!.coins = { heron: 999_999_999 };
    const sent = await send(t, t.gm, t.wren, { heron: 1 });
    expect(sent.ok).toBe(false);
    expect(linesOf(t, t.wren)).toHaveLength(lines);
    expect(t.world.tables.events.length).toBe(before);
  });

  // Purpose: a send of more single pieces of a thing than one send can carry (a bundle counted out, KG-6) says plainly
  // that it is too many and how many one send carries (Francis, sitting C, 12 Dec 2026, #966), and never asks the
  // database: no request, no line, nothing added.
  it('says a send over the cap is too many, and sends nothing', async () => {
    const t = table();
    t.world.signInAs(t.gm.id);
    const rpc = vi.spyOn(t.world.db, 'rpc');
    const before = t.world.tables.events.length;
    const sent = await runCommand(registry, t.world.db, t.gm, giveFind, {
      campaignId: t.campaign, to: t.wren, placeId: 'place-stair', things: [{ name: 'A silver hook', qty: 1 }, { libraryEntryId: 'entry-opal', qty: MAX_SEND_PIECES + 1 }], coins: { heron: 40 }, rows: ['0:coin', '1:thing', '2:thing'],
    });
    expect(sent).toMatchObject({ ok: false, reason: 'failed', message: TOO_MANY_WORDS });
    expect(TOO_MANY_WORDS).toBe('Too many to send: one send carries at most 100,000 of each thing.');
    expect(rpc).not.toHaveBeenCalled();
    expect(linesOf(t, t.wren)).toEqual([]);
    expect(t.world.tables.events.length).toBe(before);
  });

  // Purpose: exactly as many pieces as one send can carry still go, as one send.
  it('sends a thing of exactly the cap', async () => {
    const t = table();
    t.world.signInAs(t.gm.id);
    const sent = await runCommand(registry, t.world.db, t.gm, giveFind, {
      campaignId: t.campaign, to: t.wren, placeId: 'place-stair', things: [{ name: 'A silver hook', qty: MAX_SEND_PIECES }], coins: {}, rows: ['3:thing'],
    });
    expect(sent.ok).toBe(true);
    expect(linesOf(t, t.wren)).toEqual([['A silver hook', 100_000]]);
  });

  // Purpose: the cap is the database's own (give_find refuses a thing of more than 100,000), so the app's words never
  // promise a send the database would refuse.
  it("keeps the database's cap", () => {
    expect(MAX_SEND_PIECES).toBe(100_000);
  });

  // Purpose: a database refusal that isn't about the cap keeps its own words; only the app's own check says "Too many".
  it("leaves the database's other refusals in their own words", async () => {
    const t = table();
    t.world.signInAs(t.gm.id);
    const sent = await runCommand(registry, t.world.db, t.gm, giveFind, {
      campaignId: t.campaign, to: t.wren, placeId: 'place-stair', things: [{ name: 'A silver hook', qty: 0 }], coins: {}, rows: ['3:thing'],
    });
    expect(sent).toMatchObject({ ok: false, reason: 'failed', message: 'How many must be a whole number, 1 or more.' });
  });

  // Purpose: a player's own things never fall out of a found bag being taken back: the Undo refuses, nothing changed.
  it('is refused while something has been put inside a sent thing', async () => {
    const t = table();
    const sent = await send(t, t.gm, t.wren);
    if (!sent.ok) throw new Error(sent.message);
    const bag = t.world.tables.inventory_lines.find((l) => l.name === 'A silver hook')!;
    t.world.tables.inventory_lines.push({ ...structuredClone(bag), id: 'line-jerky', name: 'Eel jerky', how_got: 'bought', container_line_id: bag.id });
    t.world.signInAs(t.gm.id);
    const undone = await runCommand(registry, t.world.db, t.gm, undoFind, { campaignId: t.campaign, eventId: sent.value.eventId });
    expect(undone).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
    expect(linesOf(t, t.wren)).toHaveLength(3);
    expect(coinsOf(t, t.wren)).toEqual({ heron: 40 });
  });
});
