// A send writes down which magic item each thing was (#2113), read by the database from the version of the pack the GM's
// sheet was read from; and a record finds its item again in a changed pack only when it surely is that one (#2112). Every
// name is invented.
import { expect } from 'vitest';
import { meetEncounter } from '../../modules/expedition/encounterPlay.ts';
import { encounterRowKey } from '../../modules/expedition/encounterTreasure.ts';
import { giveFind, readAt, type FindThing, type ReadFrom } from '../../modules/expedition/findSend.ts';
import { loadCarriedMagicEyes, showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { loadPackPlaceEntry } from '../../modules/expedition/placePlay.ts';
import { attachPack, detachPack, loadCampaignPacks } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, everything, eyes, GLOW, KEEN, keeperPack, LETTERS, loftPack, readsOf, type Loft } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'public.give_find, private.write_down_sent, private.magic_spot in supabase/migrations/20261226021638_scene_2113_sent_items_written_down.sql', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2113-sent-items.test.ts' };

const magic = (text: string | undefined, name: string, ...properties: Row[]): Row => ({ ...(text === undefined ? {} : { text }), itemId: 'sl-rusty-key', magicItem: { name, properties } });
const HERON = 'Key of the Grey Heron';
const TIDES = 'Key of Low Tides';
const GREEN = magic('A green key', HERON, KEEN);

/** The loft's pack with this treasure, where Marda holds these lines. */
const loftWith = (treasure: Row[], holds: Row[] = []): ReadPack => {
  const pack = loftPack(treasure);
  return { ...pack, entries: pack.entries.map((e) => (e.packEntryId === 'sl-marda' ? { ...e, data: { ...e.data, holds } } : e)) };
};
const update = (ctx: ScenarioContext, m: Loft, pack: ReadPack) => ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack });
/** Where the GM's sheet reads a pack now, as the campaign's setting says it. */
const readNow = async (ctx: ScenarioContext, m: Loft, pack = m.packId): Promise<ReadFrom> => {
  const packs = await ctx.read('gm', (db) => loadCampaignPacks(db, m.campaign.id));
  return { pack, rev: packs!.find((p) => p.packId === pack)!.contentRev! };
};
const keyOf = async (ctx: ScenarioContext, pack: string) => String((await ctx.stored('library_entries', { pack_id: pack, pack_entry_id: 'sl-rusty-key' }))[0]!.id);

/** The GM sends Wren things of these rows from a sheet read `from`; the line each became, and what the GM's line wrote down. */
async function send(ctx: ScenarioContext, m: Loft, from: ReadFrom, things: [row: string, thing: FindThing][]): Promise<{ lines: string[]; items: Row[] }> {
  const { eventId } = await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.wren.id, placeId: m.placeId, things: things.map(([row, thing]) => readAt(thing, row, from)), coins: {}, rows: things.map(([row]) => row) });
  const [first] = await ctx.stored('events', { id: eventId });
  const all = (await ctx.stored('events', { campaign_id: m.campaign.id, type: 'find.give', request_id: String(first!.request_id) })).sort((a, b) => Number(a.seq) - Number(b.seq));
  const gmLine = all.find((e) => e.target_table === 'places')!;
  expect(gmLine.audience, `the line with the items is the GM's (${ctx.side})`).toBe('gm');
  return { lines: all.filter((e) => e.target_table === 'inventory_lines').map((e) => String(e.target_id)), items: (gmLine.after as { items: Row[] }).items };
}
const carried = (ctx: ScenarioContext, m: Loft, line: string) => ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line));
const showName = (ctx: ScenarioContext, m: Loft, itemKey: string) => ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey, rowId: '' });
const nameRead = async (ctx: ScenarioContext, m: Loft, line: string) => (await readsOf(ctx, 'playerA', m, line))?.name;

export const scenarios: Scenario[] = [
  {
    // Purpose: the GM's line of a send says which magic item each thing was, and no player gets a word of it. After an
    // update that puts another line above both, each thing, under its item's own name or its row's words, still has its own
    // eyes, and the name shown of each is on it alone.
    says: 'a send writes down its magic items for the GM alone, and a thing keeps its own eyes after the pack changed around it',
    mirrors,
    async run(ctx) {
      const plain = magic(undefined, TIDES, GLOW);
      const m = await atTheLoft(ctx, loftWith([GREEN, LETTERS], [plain]));
      // The place's sheet reads its entry with the pack's version in one request.
      const entry = await ctx.read('gm', (db) => loadPackPlaceEntry(db, m.packId, 'loft'));
      expect(entry?.from, `the version read with the entry (${ctx.side})`).toEqual(await readNow(ctx, m));
      const libraryEntryId = await keyOf(ctx, m.packId);
      const held = 'held:sl-marda:sl-rusty-key';
      const { lines, items } = await send(ctx, m, entry!.from!, [['0:thing', { libraryEntryId, name: 'A green key', qty: 1 }], ['1:thing', { name: 'Damp letters', qty: 3 }], [held, { libraryEntryId, qty: 1 }]]);
      expect(items, `what is written down (${ctx.side})`).toMatchObject([
        { row: '0:thing', line: lines[0], pack: m.packId, name: HERON, properties: [KEEN.id] },
        { row: held, line: lines[2], pack: m.packId, name: TIDES, properties: [GLOW.id] },
      ]);
      expect(await everything(ctx, 'playerA', m), `a player (${ctx.side})`).not.toMatch(/Grey Heron|Low Tides|sl-keen|sl-glow/);
      expect(await readsOf(ctx, 'playerA', m, lines[0]!), `nothing is shown yet (${ctx.side})`).toBeUndefined();

      await update(ctx, m, loftWith([LETTERS, GREEN], [{ itemId: 'sl-tin-horn' }, plain]));
      expect(await carried(ctx, m, lines[0]!), `the green key (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: HERON }, {}] } });
      expect(await carried(ctx, m, lines[1]!), `the letters are no magic item (${ctx.side})`).toBe('none');
      expect(await carried(ctx, m, lines[2]!), `the plain key (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: TIDES }, {}] } });
      await showName(ctx, m, held);
      expect([await nameRead(ctx, m, lines[0]!), await nameRead(ctx, m, lines[2]!)], `shown from her sheet (${ctx.side})`).toEqual([undefined, TIDES]);
      await showName(ctx, m, '1:thing');
      expect(await nameRead(ctx, m, lines[0]!), `shown from the place (${ctx.side})`).toBe(HERON);
    },
  },
  {
    // Purpose: a sheet read before an update names the old place in the list. The thing goes by its item's own name, so
    // nothing but the version tells: it is written down as nothing, has no eyes, and the name of the item that stands there
    // now is not on it. Read again, the sheet's next send is written down.
    says: 'a send from a sheet read before an update is tied to nothing',
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftWith([], [magic(undefined, HERON, KEEN)]));
      const old = await readNow(ctx, m);
      const libraryEntryId = await keyOf(ctx, m.packId);
      const held = 'held:sl-marda:sl-rusty-key';
      await update(ctx, m, loftWith([], [magic(undefined, TIDES, KEEN)]));
      const stale = await send(ctx, m, old, [[held, { libraryEntryId, qty: 1 }]]);
      expect(stale.items, `nothing sure (${ctx.side})`).toEqual([]);
      await showName(ctx, m, held);
      expect(await carried(ctx, m, stale.lines[0]!), `its eyes (${ctx.side})`).toBe('none');
      expect(await nameRead(ctx, m, stale.lines[0]!), `what Wren reads (${ctx.side})`).toBeUndefined();
      const fresh = await send(ctx, m, await readNow(ctx, m), [[held, { libraryEntryId, qty: 1 }]]);
      expect(await nameRead(ctx, m, fresh.lines[0]!), `sent from a sheet read again (${ctx.side})`).toBe(TIDES);
    },
  },
  {
    // Purpose: a sheet can lay another pack's changes over a list, so its row may not be the pack's own at that place. The
    // words it sends the thing under are not that line's, or its item isn't where the line has no words: nothing is tied.
    says: "a thing that is not the pack's own line at its row is tied to nothing",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftWith([GREEN], [magic(undefined, TIDES, GLOW)]));
      const from = await readNow(ctx, m);
      const { lines, items } = await send(ctx, m, from, [['0:thing', { name: 'A bone key', qty: 1 }], ['held:sl-marda:sl-rusty-key', { name: 'A bone key', qty: 1 }]]);
      expect(items, `nothing sure (${ctx.side})`).toEqual([]);
      for (const key of ['0:thing', 'held:sl-marda:sl-rusty-key']) await showName(ctx, m, key);
      for (const line of lines) expect(await nameRead(ctx, m, line), `what Wren reads (${ctx.side})`).toBeUndefined();
      // Nor when its row isn't one the send names, or the pack is not the place's.
      const other = await ctx.as('gm', importPack, { pack: keeperPack([]) });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId: other });
      expect((await send(ctx, m, await readNow(ctx, m, other), [['0:thing', { name: 'A green key', qty: 1 }]])).items, `another pack (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: two packs have the person, and give her keys with the same words and other magic. Which one the GM gave can't
    // be said, and it stays so when her first pack goes: the other's name is not on the thing.
    says: "a thing of a person two packs give different magic things is never the other pack's, though its words are the same",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftWith([], [GREEN]));
      const other = await ctx.as('gm', importPack, { pack: keeperPack([magic('A green key', TIDES, GLOW)]) });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId: other });
      const held = 'held:sl-marda:sl-rusty-key';
      const { lines, items } = await send(ctx, m, await readNow(ctx, m, other), [[held, { libraryEntryId: await keyOf(ctx, other), name: 'A green key', qty: 1 }]]);
      expect(items, `nothing sure (${ctx.side})`).toEqual([]);
      const [link] = await ctx.stored('campaign_packs', { campaign_id: m.campaign.id, pack_id: other });
      await ctx.as('gm', detachPack, { campaignId: m.campaign.id, campaignPackId: String(link!.id) });
      await showName(ctx, m, held);
      expect(await nameRead(ctx, m, lines[0]!), `what Wren reads (${ctx.side})`).toBeUndefined();
    },
  },
  {
    // Purpose: two magic things read alike, and an update removes one. The one given is not the one left, whose name, shown
    // then, is not on it; also where both have the same properties, where another line keeps the list as long as it was,
    // and where the other was given too, which then keeps its own record.
    says: 'of two magic things that read alike, the one an update removed is never the one that stayed',
    mirrors,
    async run(ctx) {
      for (const [first, second, ...more] of [[KEEN, GLOW], [KEEN, KEEN], [KEEN, KEEN, LETTERS]] as Row[][]) {
        for (const both of [false, true]) {
          const which = `${more.length} more, ${both ? 'both' : 'one'} given (${ctx.side})`;
          const [gone, left] = [magic('A murky key', HERON, first!), magic('A murky key', TIDES, second!)];
          const m = await atTheLoft(ctx, loftWith([gone, left]));
          const things = ['0:thing', '1:thing'].slice(0, both ? 2 : 1).map((row): [string, FindThing] => [row, { name: 'A murky key', qty: 1 }]);
          const { lines, items } = await send(ctx, m, await readNow(ctx, m), things);
          expect(items.map((i) => i.name), `written down: ${which}`).toEqual([HERON, TIDES].slice(0, things.length));
          await update(ctx, m, loftWith([left, ...more]));
          await showName(ctx, m, '0:thing');
          expect(await nameRead(ctx, m, lines[0]!), `what Wren reads: ${which}`).toBeUndefined();
          expect(await carried(ctx, m, lines[0]!), `its eyes, the book has it no more: ${which}`).toBe('none');
          if (both) expect(await nameRead(ctx, m, lines[1]!), `the one that stayed: ${which}`).toBe(TIDES);
        }
      }
    },
  },
  {
    // Purpose: what an encounter's table gives is written down under the encounter's own key, from the table's pack; said
    // to be read in another pack of the campaign, whose version says nothing of that table, it is not.
    says: "a magic thing of an encounter's table is written down, and only from the pack that has the table",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const other = await ctx.as('gm', importPack, { pack: keeperPack([]) });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId: other });
      const met = await ctx.as('gm', meetEncounter, { campaignId: m.campaign.id, placeId: m.placeId, pieces: [{ npcId: 'sl-marda' }] });
      const row = encounterRowKey(String(met.id), 'sl-finds', 1, 1, 'thing');
      const flute = (from: ReadFrom) => send(ctx, m, from, [[row, { name: 'A reed flute', qty: 1 }]]);
      expect((await flute(await readNow(ctx, m, other))).items, `another pack (${ctx.side})`).toEqual([]);
      const { lines, items } = await flute(await readNow(ctx, m));
      expect(items, `the table's pack (${ctx.side})`).toMatchObject([{ row, line: lines[0], pack: m.packId, name: 'Flute of the Fen' }]);
    },
  },
  {
    // Purpose (#2112): what was shown of an item is not said of another that stands in its place with one property id in
    // common, whether name and words both differ, or one of them and a property, or the list is a line shorter. The line
    // given before keeps the name shown of it, and the other line of the book has nothing shown.
    says: 'a record never moves to a line of the book that agrees with it only in part',
    mirrors,
    async run(ctx) {
      const others: [string, Row[]][] = [
        ['name and words', [magic('A bone key', TIDES, KEEN), LETTERS]],
        ['name and a property', [magic('A green key', TIDES, KEEN, GLOW), LETTERS]],
        ['words and a property', [magic('A bone key', HERON, KEEN, GLOW), LETTERS]],
        ['name, in a shorter list', [magic('A green key', TIDES, KEEN)]],
        ['name, at another place', [LETTERS, magic('A green key', TIDES, KEEN)]],
      ];
      const m = await atTheLoft(ctx, loftWith([GREEN, LETTERS]));
      for (const [what, treasure] of others) {
        await update(ctx, m, loftWith([GREEN, LETTERS]));
        await showName(ctx, m, '0:thing');
        const { lines } = await send(ctx, m, await readNow(ctx, m), [['0:thing', { name: 'A green key', qty: 1 }]]);
        await update(ctx, m, loftWith(treasure));
        const itemKey = `${treasure.findIndex((t) => t !== LETTERS)}:thing`;
        const other = (await eyes(ctx, m, { ...m.dagger, itemKey })) as { rows: { shown: boolean }[] };
        expect(other.rows.map((r) => r.shown), `${what}: the other line (${ctx.side})`).not.toContain(true);
        expect(await nameRead(ctx, m, lines[0]!), `${what}: the one given (${ctx.side})`).toBe(HERON);
      }
    },
  },
  {
    // Purpose (#2112): an update that changes only an item's name, only its words, only its properties or only the order
    // keeps its record: what was shown is still shown, on the thing given too.
    says: "an update that changes one thing of a magic item keeps what was shown of it",
    mirrors,
    async run(ctx) {
      const changes: [string, Row[]][] = [
        ['its name', [magic('A green key', TIDES, KEEN), LETTERS]],
        ['its words', [magic('A jade key', HERON, KEEN), LETTERS]],
        ['its properties', [magic('A green key', HERON, KEEN, GLOW), LETTERS]],
        ['the order', [LETTERS, GREEN]],
        ['the lines around it', [LETTERS, LETTERS, GREEN]],
      ];
      for (const [what, treasure] of changes) {
        const m = await atTheLoft(ctx, loftWith([GREEN, LETTERS]));
        const { lines } = await send(ctx, m, await readNow(ctx, m), [['0:thing', { name: 'A green key', qty: 1 }]]);
        await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
        await update(ctx, m, loftWith(treasure));
        const itemKey = `${treasure.findIndex((t) => t !== LETTERS)}:thing`;
        const now = (await eyes(ctx, m, { ...m.dagger, itemKey })) as { rows: { id: string; shown: boolean }[] };
        expect(now.rows.find((r) => r.id === KEEN.id)?.shown, `${what}: still shown (${ctx.side})`).toBe(true);
        await showName(ctx, m, itemKey);
        expect(await nameRead(ctx, m, lines[0]!), `${what}: on the thing given (${ctx.side})`).toBe((treasure.find((t) => t !== LETTERS)!.magicItem as Row).name);
      }
    },
  },
];
