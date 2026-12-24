// Two magic things that one person holds on the same listed item (#2097): each is given by itself, and the eyes of each show
// its own rows, at the person and in the Pack it went to. The first line keeps the item's key, the second is named by its
// place in the list ("holds-2"), as coin is. Every name is invented.
import { expect } from 'vitest';
import { meetEncounter } from '../../modules/expedition/encounterPlay.ts';
import { encounterRowKey } from '../../modules/expedition/encounterTreasure.ts';
import { giveFind } from '../../modules/expedition/findSend.ts';
import { loadCarriedMagicEyes, showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { heldSendOf } from '../../modules/expedition/personGive.ts';
import { personHolds, personOf, type HeldThing, type HoldsEntry } from '../../modules/expedition/personHolds.ts';
import { attachPack, detachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { saveHomebrewEntry } from '../../modules/library/homebrew.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, everything, eyes, findsPack, FOG_HORN, GLOW, KEEN, LETTERS, loftPack, readsOf, type Loft } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'private.magic_key, private.tie_sent_magic in supabase/migrations/20261223120000_m2_1665_magic_rows_shown.sql and 20261226020716_scene_2097_which_of_two.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const GREEN = { words: 'A green glass key', real: 'Key of Nine Tides', row: KEEN };
const BONE = { words: 'A bone key', real: 'Bill of the Heron', row: GLOW };
const held = ({ words, real, row }: typeof GREEN): Row => ({ itemId: 'sl-rusty-key', text: words, magicItem: { name: real, properties: [row] } });

/** The loft's pack, where Marda holds these lines. */
function mardaHolds(holds: Row[], pack = loftPack()): ReadPack {
  return { ...pack, entries: pack.entries.map((e) => (e.packEntryId === 'sl-marda' ? { ...e, data: { ...e.data, holds } } : e)) };
}

/** The loft, where Marda holds both keys, and her two rows as her sheet reads them. */
async function withBothKeys(ctx: ScenarioContext): Promise<{ m: Loft; green: HeldThing; bone: HeldThing }> {
  const m = await atTheLoft(ctx, mardaHolds([held(GREEN), held(BONE)]));
  const entries = (await ctx.stored('library_entries', { pack_id: m.packId })).map((e): HoldsEntry => ({ packId: m.packId, kind: String(e.kind), packEntryId: String(e.pack_entry_id), name: String(e.name), data: e.data, entryId: String(e.id) }));
  const [green, bone] = personHolds(personOf(entries, 'sl-marda', [m.packId], null)!, entries, [m.packId])!.things;
  return { m, green: green!, bone: bone! };
}

const give = (ctx: ScenarioContext, m: Loft, things: HeldThing[]) => ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.wren.id, placeId: m.placeId, ...heldSendOf(things) });
const lineOf = async (ctx: ScenarioContext, m: Loft, name: string) => String((await ctx.stored('inventory_lines', { actor_id: m.wren.id, name }))[0]!.id);
const update = (ctx: ScenarioContext, m: Loft, pack: ReadPack) => ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack });
const itemOf = async (ctx: ScenarioContext, m: Loft, id: string) => String((await ctx.stored('library_entries', { pack_id: m.packId, pack_entry_id: id }))[0]!.id);

const stick = (words: string, real: string): Row => ({ itemId: 'sl-stick', text: words, magicItem: { name: real, properties: [GLOW] } });
const [GREY_STICK, BLACK_STICK] = [stick('A grey stick', 'Staff of the Ebb'), stick('A black stick', 'Rod of the Fen')];
/** Magic darts with no words of their own: a bundled item, whose line is called by the word for one. */
const BARBS: Row = { itemId: 'sl-dart', magicItem: { name: 'Barbs of the Weir', properties: [KEEN] } };
/** Two magic things on one item, twice in the loft and once on Marda. */
const UNLIKE = mardaHolds([GREY_STICK, BLACK_STICK], loftPack([held(GREEN), GREY_STICK, BARBS, held(BONE), BLACK_STICK]));
/** What is sent of them by its item alone: its key, its item, the name it arrives under and its real name. */
const UNLIKE_SENT = [
  ['0:thing', 'sl-rusty-key', 'Rusty key', GREEN.real],
  ['1:thing', 'sl-stick', 'A wet stick', 'Staff of the Ebb'],
  ['2:thing', 'sl-dart', 'dart', 'Barbs of the Weir'],
  ['held:sl-marda:sl-stick', 'sl-stick', 'A wet stick', 'Staff of the Ebb'],
  ['held:sl-marda:holds-2', 'sl-stick', 'A wet stick', 'Rod of the Fen'],
] as const;

/** The GM sends Wren one thing of a row, as `thing` names it; the line it made. */
async function send(ctx: ScenarioContext, m: Loft, itemKey: string, thing: { libraryEntryId: string; name?: string } | { name: string }): Promise<string> {
  const lines = async () => (await ctx.stored('inventory_lines', { actor_id: m.wren.id })).map((l) => String(l.id));
  const before = await lines();
  await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.wren.id, placeId: m.placeId, things: [{ ...thing, qty: 1 }], coins: {}, rows: [itemKey] });
  return (await lines()).find((id) => !before.includes(id))!;
}

/** The line has no eyes in the Pack, and the name shown of what its key names now is not on it. */
async function expectNothingOf(ctx: ScenarioContext, m: Loft, line: string, itemKey: string): Promise<void> {
  expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `${itemKey}: its eyes in the Pack (${ctx.side})`).toBe('none');
  await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey, rowId: '' });
  expect(await readsOf(ctx, 'playerA', m, line), `${itemKey}: what Wren reads (${ctx.side})`).toBeUndefined();
}

export const scenarios: Scenario[] = [
  {
    // Purpose: the bone key is given alone, and its eyes in Wren's Pack are its own, read through the send before anything
    // of it was shown; a row shown there is the bone key's, and neither real name nor the green key reaches a player.
    says: 'the second of two magic things a person holds on one item is given by itself, with its own eyes',
    mirrors,
    async run(ctx) {
      const { m, green, bone } = await withBothKeys(ctx);
      for (const [thing, of] of [[green, GREEN], [bone, BONE]] as const) {
        const read = await eyes(ctx, m, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: thing.key });
        expect(read, `the eyes of ${of.words} with Marda (${ctx.side})`).toMatchObject({ face: of.words, rows: [{ text: of.real }, { text: of.row.text }] });
      }

      await give(ctx, m, [bone]);
      const line = await lineOf(ctx, m, BONE.words);
      const carried = await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line));
      if (!carried || carried === 'none') throw new Error(`No eyes on the bone key in the Pack (${ctx.side})`);
      expect(carried.eyes, `its eyes in the Pack (${ctx.side})`).toMatchObject({ face: BONE.words, rows: [{ text: BONE.real }, { text: BONE.row.text }] });
      await ctx.as('gm', showMagicRow, { ...carried.item, rowId: BONE.row.id });
      expect(await readsOf(ctx, 'playerA', m, line), `what Wren reads (${ctx.side})`).toEqual({ name: null, properties: [{ lead: BONE.row.lead, text: BONE.row.text }] });
      for (const who of ['playerA', 'playerB'] as const) expect(await everything(ctx, who, m), `${who} (${ctx.side})`).not.toMatch(/Nine Tides|of the Heron\b|green glass key/);
    },
  },
  {
    // Purpose: both go in one send, and each line is tied to its own magic item: the name shown for the green key names
    // that line alone, and the bone key keeps its plain name.
    says: 'two magic things a person holds on one item go in one send, each with its own name',
    mirrors,
    async run(ctx) {
      const { m, green, bone } = await withBothKeys(ctx);
      await give(ctx, m, [green, bone]);
      const [greenLine, boneLine] = [await lineOf(ctx, m, GREEN.words), await lineOf(ctx, m, BONE.words)];
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: green.key, rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, greenLine))?.name, `the green key (${ctx.side})`).toBe(GREEN.real);
      expect(await readsOf(ctx, 'playerA', m, boneLine), `the bone key (${ctx.side})`).toBeUndefined();
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: bone.key, rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, boneLine))?.name, `the bone key, shown (${ctx.side})`).toBe(BONE.real);
    },
  },
  ...[false, true].map((together): Scenario => ({
    // Purpose: a pack update puts another line above both, so the bone key's place in the list is now the green key's. The
    // green key's name, shown then, is on the green key alone: the bone key reads nothing, and has no eyes in the Pack,
    // for the pack no longer says which line it was.
    says: `a line added above two magic things on one item never gives one the other's name, given ${together ? 'in one send' : 'each by itself'}`,
    mirrors,
    async run(ctx) {
      const { m, green, bone } = await withBothKeys(ctx);
      if (together) await give(ctx, m, [green, bone]);
      else for (const thing of [green, bone]) await give(ctx, m, [thing]);
      const [greenLine, boneLine] = [await lineOf(ctx, m, GREEN.words), await lineOf(ctx, m, BONE.words)];
      const eyesOf = (line: string) => ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line));
      // A change that leaves both where they were leaves them known, by their words.
      await update(ctx, m, mardaHolds([held(GREEN), held(BONE), { itemId: 'sl-tin-horn' }]));
      for (const [line, thing, real] of [[greenLine, green, GREEN.real], [boneLine, bone, BONE.real]] as const) {
        expect(await eyesOf(line), `${real}: its eyes after a change below it (${ctx.side})`).toMatchObject({ item: { itemKey: thing.key }, eyes: { rows: [{ text: real }, {}] } });
      }

      await update(ctx, m, mardaHolds([{ itemId: 'sl-tin-horn' }, held(GREEN), held(BONE)]));
      expect(await eyesOf(greenLine), `the green key's eyes in the Pack (${ctx.side})`).toMatchObject({ item: { itemKey: green.key } });
      expect(await eyesOf(boneLine), `the bone key's eyes in the Pack (${ctx.side})`).toBe('none');
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: green.key, rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, greenLine))?.name, `the green key (${ctx.side})`).toBe(GREEN.real);
      expect(await readsOf(ctx, 'playerA', m, boneLine), `the bone key (${ctx.side})`).toBeUndefined();
    },
  })),
  {
    // Purpose: the first line's key names the item alone, so when the pack loses that line the key finds the other one. The
    // green key was given; the bone key's name, shown then, is not the green key's.
    says: 'when the pack loses the first of two magic things on one item, the one given does not take the name of the other',
    mirrors,
    async run(ctx) {
      const { m, green } = await withBothKeys(ctx);
      await give(ctx, m, [green]);
      const line = await lineOf(ctx, m, GREEN.words);
      await update(ctx, m, mardaHolds([held(BONE)]));
      await expectNothingOf(ctx, m, line, green.key);
    },
  },
  {
    // Purpose: a place's treasure is named by its place in the list too: two magic things there on one item, and a line
    // added above them, never give one the other's name.
    says: "a line added above two magic things of a place's treasure on one item never gives one the other's name",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([held(GREEN), held(BONE)]));
      const line = await send(ctx, m, '1:thing', { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key'), name: BONE.words });
      await update(ctx, m, loftPack([held(GREEN), held(BONE), LETTERS]));
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `its eyes after a change below it (${ctx.side})`).toMatchObject({ item: { itemKey: '1:thing' }, eyes: { rows: [{ text: BONE.real }, {}] } });
      await update(ctx, m, loftPack([LETTERS, held(GREEN), held(BONE)]));
      await expectNothingOf(ctx, m, line, '1:thing');
    },
  },
  {
    // Purpose: while the pack is as it was, the key alone says which line a thing is, whatever name it arrived under: its
    // item's own (sent before the book's name went with it), its look (it starts unidentified) or the word for one of a
    // bundle; with a second line on the same item there too, in a place's treasure and on a person alike.
    says: "a thing under its item's own name or look is the line the GM gave while the pack stays as it was",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, UNLIKE);
      for (const [itemKey, id, arrives, real] of UNLIKE_SENT) {
        const line = await send(ctx, m, itemKey, { libraryEntryId: await itemOf(ctx, m, id) });
        expect((await ctx.stored('inventory_lines', { id: line }))[0]?.name, `${itemKey}: its name (${ctx.side})`).toBe(arrives);
        const carried = await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line));
        expect(carried, `${itemKey}: its eyes (${ctx.side})`).toMatchObject({ item: { itemKey }, eyes: { rows: [{ text: real }, {}] } });
        await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey, rowId: '' });
        expect((await readsOf(ctx, 'playerA', m, line))?.name, `${itemKey}: shown (${ctx.side})`).toBe(real);
      }
    },
  },
  {
    // Purpose: once the pack changed, such a name no longer says which line it was: nothing is shown on it, even where one
    // line alone names the item now, for that can be the other one, and even where that line goes by the item's name.
    says: "a thing under its item's own name or look is no line of the book once the pack changed",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, UNLIKE);
      const lines: [string, string][] = [];
      for (const [itemKey, id] of UNLIKE_SENT) lines.push([itemKey, await send(ctx, m, itemKey, { libraryEntryId: await itemOf(ctx, m, id) })]);
      await update(ctx, m, mardaHolds([BLACK_STICK], loftPack([{ ...held(BONE), text: undefined }, BLACK_STICK, BARBS])));
      for (const [itemKey, line] of lines) await expectNothingOf(ctx, m, line, itemKey === 'held:sl-marda:holds-2' ? 'held:sl-marda:sl-stick' : itemKey);
    },
  },
  ...(
    [
      ['itemId', 'itemId', 'detached', 'Rusty key'],
      ['itemRef', 'itemRef', 'detached', 'Rusty key'],
      ['itemRef', 'itemId', 'detached', 'Rusty key'],
      ['itemId', 'itemId', 'updated', 'Rusty key'],
      ['itemRef', 'itemRef', 'updated', 'Rusty key'],
      ['itemRef', 'itemId', 'updated', 'Rusty key'],
      ['itemId', 'itemId', 'updated', GREEN.words],
      ['itemRef', 'itemId', 'updated, a homebrew one', 'Rusty key'],
    ] as const
  ).map(([by, othersBy, how, name]): Scenario => ({
    // Purpose: two packs have a person and give her different things, so her key finds nothing (#2090). Once one of them has
    // her no more, the key finds the other's thing: the one given before is not it, whether each pack names the item as its
    // own (`itemId`) or as another pack's (`itemRef`).
    says: `a thing "${name}" a person gave from one pack (${by}) is no line of another pack that has her (${othersBy}), once her pack is ${how}`,
    mirrors,
    async run(ctx) {
      const all = loftPack();
      const m = await atTheLoft(ctx, { ...all, entries: all.entries.filter((e) => e.packEntryId !== 'sl-marda') });
      // Both packs' keys have the green key's words, so that no word tells them apart.
      const itemRef = `${othersBy === 'itemId' ? 'weir-ledger' : 'heronmere-loft'}:sl-rusty-key`;
      const packOf = (id: string, key: typeof GREEN, names: 'itemId' | 'itemRef', hasHer = true): ReadPack => {
        const own = mardaHolds([{ ...held({ ...key, words: GREEN.words }), ...(names === 'itemRef' ? { itemId: undefined, itemRef } : {}) }]);
        const has = [...(hasHer ? ['sl-marda'] : ['sl-tin-horn']), ...(names === 'itemId' ? ['sl-rusty-key'] : [])];
        // A pack file may call itself homebrew and still have people; it is not the campaign's own homebrew.
        const kind = how === 'updated, a homebrew one' && id === 'weir-rolls' ? 'homebrew' : own.meta.kind;
        return { ...own, meta: { ...own.meta, kind, name: `The ${id}`, extra: { ...own.meta.extra, id } }, entries: own.entries.filter((e) => has.includes(e.packEntryId)) };
      };
      const add = async (pack: ReadPack) => {
        const packId = await ctx.as('gm', importPack, { pack });
        await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId });
        return packId;
      };
      const ledger = await add(packOf('weir-ledger', BONE, othersBy));
      const rolls = await add(packOf('weir-rolls', GREEN, by));

      const itemKey = 'held:sl-marda:sl-rusty-key';
      const itsPack = by === 'itemId' ? rolls : othersBy === 'itemId' ? ledger : m.packId;
      const libraryEntryId = await itemOf(ctx, { ...m, packId: itsPack }, 'sl-rusty-key');
      const line = await send(ctx, m, itemKey, name === GREEN.words ? { libraryEntryId, name } : { libraryEntryId });
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `while both packs have her (${ctx.side})`).toBe('none');

      const [link] = await ctx.stored('campaign_packs', { campaign_id: m.campaign.id, pack_id: rolls });
      if (how === 'detached') await ctx.as('gm', detachPack, { campaignId: m.campaign.id, campaignPackId: String(link!.id) });
      else await ctx.as('gm', updatePack, { packId: rolls, ownerUserId: ctx.who('gm').userId, pack: packOf('weir-rolls', GREEN, by, false) });
      expect(await eyes(ctx, m, { campaignId: m.campaign.id, placeId: m.placeId, itemKey }), `the ledger alone has her now (${ctx.side})`).toMatchObject({ rows: [{ text: BONE.real }, {}] });
      await expectNothingOf(ctx, m, line, itemKey);
    },
  })),
  ...['Rusty key', null].map((item): Scenario => ({
    // Purpose: two magic things that read alike (the same item and words, or the same words alone) are told apart by their
    // place in the list alone: each has its own eyes while the pack is as it was, and none once a line stands above them.
    says: `of two magic things that read alike (${item ?? 'words alone'}), each is its own while the pack stays as it was, and neither once it changed`,
    mirrors,
    async run(ctx) {
      const alike = [GREEN, BONE].map((key): Row => ({ ...held({ ...key, words: 'A murky key' }), ...(item ? {} : { itemId: undefined }) }));
      const m = await atTheLoft(ctx, loftPack(alike));
      const thing = item ? { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key'), name: 'A murky key' } : { name: 'A murky key' };
      const second = await send(ctx, m, '1:thing', thing);
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, second)), `before the update (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: BONE.real }, {}] } });
      await update(ctx, m, loftPack([LETTERS, ...alike]));
      expect(await eyes(ctx, m, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: '1:thing' }), `the green key stands there now (${ctx.side})`).toMatchObject({ rows: [{ text: GREEN.real }, {}] });
      await expectNothingOf(ctx, m, second, '1:thing');
    },
  })),
  {
    // Purpose: a place's treasure is of the place's own pack, so what happens to another pack of the campaign says nothing
    // of it: a thing under its item's own name keeps its eyes, and the GM's show reaches it.
    says: "a place's thing under its item's own name reads what the GM shows of it after another pack came and changed",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([held(GREEN)]));
      const line = await send(ctx, m, '0:thing', { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key') });
      const packId = await ctx.as('gm', importPack, { pack: findsPack(FOG_HORN) });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId });
      await ctx.as('gm', updatePack, { packId, ownerUserId: ctx.who('gm').userId, pack: findsPack(LETTERS) });
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `its eyes in the Pack (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: GREEN.real }, {}] } });
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: '0:thing', rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, line))?.name, `the green key (${ctx.side})`).toBe(GREEN.real);
    },
  },
  {
    // Purpose: an encounter gives its table's row (#2090). Under its item's own name it has its eyes while the pack is as it
    // was; once another magic horn stands in that row, it is not that one.
    says: "a thing an encounter gave under its item's own name is not another magic thing its table's row gives after an update",
    mirrors,
    async run(ctx) {
      const pack = loftPack();
      const m = await atTheLoft(ctx, pack);
      const met = await ctx.as('gm', meetEncounter, { campaignId: m.campaign.id, placeId: m.placeId, pieces: [{ npcId: 'sl-marda' }] });
      const itemKey = encounterRowKey(String(met.id), 'sl-finds', 1, 2, 'thing');
      const line = await send(ctx, m, itemKey, { libraryEntryId: await itemOf(ctx, m, 'sl-tin-horn') });
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `its eyes before the update (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: 'Horn of the Long Fog' }, {}] } });
      const now = JSON.parse(JSON.stringify(pack).replaceAll('Horn of the Long Fog', 'Horn of the Low Tide')) as ReadPack;
      await update(ctx, m, now);
      expect(await eyes(ctx, m, { campaignId: m.campaign.id, placeId: m.placeId, itemKey }), `the row gives another horn now (${ctx.side})`).toMatchObject({ rows: [{ text: 'Horn of the Low Tide' }, {}] });
      await expectNothingOf(ctx, m, line, itemKey);
    },
  },
  {
    // Purpose: a choice of a pack's option and the campaign's first homebrew entry change no line of the book, so a thing
    // under its item's own name is still told by its key: it has its eyes, and the GM's show reaches it.
    says: "a thing a person gave under its item's own name reads what the GM shows of it after a change of an option and a homebrew entry",
    mirrors,
    async run(ctx) {
      const { m, bone } = await withBothKeys(ctx);
      const line = await send(ctx, m, bone.key, { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key') });
      const [link] = await ctx.stored('campaign_packs', { campaign_id: m.campaign.id, pack_id: m.packId });
      await ctx.as('gm', setPackOptions, { campaignId: m.campaign.id, campaignPackId: String(link!.id), optionChoices: { 'high-water': 'on' } });
      await ctx.as('gm', saveHomebrewEntry, { campaignId: m.campaign.id, campaignName: 'The Weir', kind: 'item', data: { id: 'oar', name: 'Oar' } });
      expect(await ctx.read('gm', (db) => loadCarriedMagicEyes(db, m.campaign.id, line)), `its eyes in the Pack (${ctx.side})`).toMatchObject({ eyes: { rows: [{ text: BONE.real }, {}] } });
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: bone.key, rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, line))?.name, `the bone key (${ctx.side})`).toBe(BONE.real);
    },
  },
  {
    // Purpose: a sheet read before an update still sends the old place in the list, after it: the line has the bone key's
    // words, so it is not the green key that stands there now.
    says: "a thing sent from a sheet read before an update is not the other thing in its old place",
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([LETTERS, held(GREEN), held(BONE)]));
      const line = await send(ctx, m, '1:thing', { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key'), name: BONE.words });
      await expectNothingOf(ctx, m, line, '1:thing');
    },
  },
  {
    // Purpose: two things of different items may have the same words: after a change the item counts beside the words.
    says: 'after the pack changed, a thing with the same words but another item is not the one the GM gave',
    mirrors,
    async run(ctx) {
      const horn: Row = { ...held(GREEN), itemId: 'sl-tin-horn' };
      const m = await atTheLoft(ctx, loftPack([horn, { ...held(BONE), text: GREEN.words }]));
      const line = await send(ctx, m, '1:thing', { libraryEntryId: await itemOf(ctx, m, 'sl-rusty-key'), name: GREEN.words });
      await update(ctx, m, loftPack([LETTERS, horn, { ...held(BONE), text: GREEN.words }]));
      await expectNothingOf(ctx, m, line, '1:thing');
    },
  },
  {
    // Purpose (found in the review of #2073): a long line in words alone, cut just after a space, arrives without that
    // space; it is still that line, sent before the show or after it.
    says: 'a long thing in words alone, cut after a space, reads what the GM shows of it',
    mirrors,
    async run(ctx) {
      // 199 letters, so the cut at 200 is just after the space.
      const long = `${'A very lo'.padEnd(184, 'o')}ng lock of hair`;
      expect(long).toHaveLength(199);
      const m = await atTheLoft(ctx, loftPack([{ text: `${long} from the weir`, magicItem: { name: 'Lock of the Low Tide', properties: [KEEN] } }]));
      const before = await send(ctx, m, '0:thing', { name: long });
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, placeId: m.placeId, itemKey: '0:thing', rowId: '' });
      for (const line of [before, await send(ctx, m, '0:thing', { name: long })]) expect((await readsOf(ctx, 'playerA', m, line))?.name, `the lock (${ctx.side})`).toBe('Lock of the Low Tide');
    },
  },
];
