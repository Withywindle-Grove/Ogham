// The look a thing that starts unidentified arrives under (#2285; Francis, 2026-12-27): the place's own words for it, from
// its treasure, a table's row or a person's list, and its general name where those words would tell its secret (hard rule
// 5). Every name is invented.
import { expect } from 'vitest';
import { meetEncounter } from '../../modules/expedition/encounterPlay.ts';
import { encounterRowKey } from '../../modules/expedition/encounterTreasure.ts';
import { giveFind, readAt, settingThing, type FindThing, type ReadFrom } from '../../modules/expedition/findSend.ts';
import { editItemLook, moveItem, removeItem, tellItem, untellItem } from '../../modules/inventory/inventory.ts';
import { loadCampaignEntries, loadCampaignPacks } from '../../modules/library/campaignPacks.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, carrier, everything, KEEN, lineOf, loftPack, type Loft } from './magicLoft.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001570_items_2285_found_look.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** The stick's general name (`appearsAs`), its true name, and what the place says it looks like. */
const GENERAL = 'A wet stick';
const TRUE_NAME = 'Weeping stick';
const BROOCH = 'A tarnished heron brooch';
const BRANCH = 'A branch black with pitch';
/** A line of the cursed stick, with words and a worth of the GM's own beside its look (looked for as a whole number: a row's id can hold its digits). */
const found = (text?: string, more: Row = {}): Row => ({ ...(text === undefined ? {} : { text }), itemId: 'sl-stick', note: 'It hummed at dusk.', value: { gp: 7321 }, ...more });

/** The loft's pack with this treasure, what Marda holds, the mud's second find, and other facts for some of its entries. */
const loftWith = (treasure: Row[], holds: Row[] = [], mud: Row[] = [], more: Record<string, Row> = {}): ReadPack => {
  const pack = loftPack(treasure);
  const changed: Record<string, Row> = {
    'sl-marda': { holds },
    'sl-finds': { rows: [{ min: 1, max: 4, result: 'A find', treasure: mud }] },
    'sl-dart': { cursed: true, appearsAs: 'Some darts' },
    ...more,
  };
  return { ...pack, entries: pack.entries.map((e) => ({ ...e, name: String(changed[e.packEntryId]?.name ?? e.name), data: { ...e.data, ...changed[e.packEntryId] } })) };
};
const readNow = async (ctx: ScenarioContext, m: Loft): Promise<ReadFrom> => {
  const packs = await ctx.read('gm', (db) => loadCampaignPacks(db, m.campaign.id));
  return { pack: m.packId, rev: packs!.find((p) => p.packId === m.packId)!.contentRev! };
};
const entryId = async (ctx: ScenarioContext, m: Loft, item = 'sl-stick') => String((await ctx.stored('library_entries', { pack_id: m.packId, kind: 'item', pack_entry_id: item }))[0]!.id);

/** The GM sends things of these rows, as the sheets do; each one's line, in order. */
async function send(ctx: ScenarioContext, m: Loft, to: CharacterHandle, things: [row: string, thing: FindThing][], from: ReadFrom | null): Promise<string[]> {
  const { eventId } = await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: to.id, placeId: m.placeId, things: things.map(([row, thing]) => readAt(thing, row, from)), coins: {}, rows: things.map(([row]) => row) });
  const [first] = await ctx.stored('events', { id: eventId });
  const all = (await ctx.stored('events', { campaign_id: m.campaign.id, type: 'find.give', request_id: String(first!.request_id) })).sort((a, b) => Number(a.seq) - Number(b.seq));
  return all.filter((e) => e.target_table === 'inventory_lines').map((e) => String(e.target_id));
}
const facesOf = async (ctx: ScenarioContext, lines: readonly string[]) => Promise.all(lines.map(async (id) => (await ctx.stored('inventory_lines', { id })).map((l) => [l.name, l.appears_as, l.identified])[0]));
/** All a player's device gets of the find: the Pack, the log, the eyes' reads, the items it may read and what the party knows. */
const playerGets = async (ctx: ScenarioContext, who: Who, m: Loft) =>
  (await everything(ctx, who, m)) +
  readText(await ctx.read(who, async (db) => [await loadCampaignEntries(db, m.campaign.id, undefined, undefined, true), (await db.from('known_items').select('*').eq('campaign_id', m.campaign.id)).data]));

export const scenarios: Scenario[] = [
  {
    // Purpose (hard rule 5): the place's words hold the item's true name, a word of it, a word of the magic item's name, or
    // a conclusion. Each arrives under its general name, and those words are in nothing a player's device gets. So does
    // each whose words are not surely that line's own: read before the pack changed, not said where, or another part of
    // the book (a note), sent as a look or as a magic item's name.
    says: 'words that would tell what an unidentified item is never reach a player',
    mirrors: mirrors('private.look_tells, private.found_look, private.keep_book_name, public.give_find'),
    async run(ctx) {
      const plain = ['A carved qqa Weeping Stick', 'A qqb twig, still weeping', 'A cursed qqc twig', 'An enchanted qqd twig', 'A qqe twig, +1', 'A qqf twig (-2)', 'A MAGICAL qqg twig'];
      const [grief, twig] = ['A qqh twig full of grief', 'A qqi twig'];
      const magic = { magicItem: { name: 'Grief of the Weir', properties: [KEEN] } };
      // After the plain ones: a magic item whose words tell its name, one whose words do not, one with a name alone (which
      // the sheets send as an ordinary thing), and three of the second's words with no magic, for the sends that aren't sure.
      const rest = [found(grief, magic), found(twig, magic), found(grief, { magicItem: { name: 'Grief of the Weir' } }), ...Array.from({ length: 6 }, (_, i) => found(twig, i < 2 ? magic : {}))];
      const m = await atTheLoft(ctx, loftWith([...plain.map((text) => found(text)), ...rest]));
      const stick = await entryId(ctx, m);
      const asLook = (text: string) => settingThing(stick, null, 1, text);
      const asName = (text: string) => settingThing(stick, text, 1);
      const row = (n: number) => `${plain.length + n}:thing`;
      const from = await readNow(ctx, m);
      const old = { ...from, rev: from.rev + 1 };
      const lines = [
        ...(await send(ctx, m, m.wren, [...plain.map((text, i): [string, FindThing] => [`${i}:thing`, asLook(text)]), [row(0), asName(grief)], [row(2), asLook(grief)]], from)),
        // Not said where, and read before the pack changed.
        ...(await send(ctx, m, m.wren, [[row(1), asName(twig)], [row(5), asLook(twig)]], null)),
        ...(await send(ctx, m, m.wren, [[row(3), asName(twig)], [row(6), asLook(twig)]], old)),
        // Not the line's own words: its note, and words of no line.
        ...(await send(ctx, m, m.wren, [[row(7), asLook('It hummed at dusk.')], [row(8), asLook('A qqj twig')], [row(4), asName('A qqj twig')]], from)),
      ];
      expect(lines).toHaveLength(16);
      expect(await facesOf(ctx, lines), `each goes by its general name (${ctx.side})`).toEqual(lines.map(() => [GENERAL, GENERAL, false]));
      for (const who of ['playerA', 'playerB'] as const) expect(await playerGets(ctx, who, m), `${who} (${ctx.side})`).not.toMatch(/qq[a-j]|weeping|grief|hummed|(?<![\w.-])7321(?![\w-])/i);
    },
  },
  {
    // Purpose (hard rule 5): what counts as telling, in every form of it, the same in the database as in the app's own rule
    // (foundLook.ts): one and more, a hyphen or an apostrophe, wide letters, a letter nobody sees, the item's words for one
    // and for more, a name too short to compare by its words, each conclusion. A word that its general name says already
    // tells nothing, nor does one that only holds a short name inside it.
    says: 'a word of the true name tells in any form, and a word that players read of it anyway does not',
    mirrors: mirrors('private.read_letters, private.hint_words, private.spaced_words, private.look_tells'),
    async run(ctx) {
      const cases: [item: string, look: string, tells: boolean][] = [
        ['sl-stick', 'A split stick', false],
        ['sl-stick', 'A ｗｅｅｐｉｎｇ twig', true],
        ['sl-stick', 'A weep\u00ADing twig', true],
        ['sl-stick', 'A cur\u200Bsed twig', true],
        ['sl-stick', 'A sentient twig', true],
        ['sl-stick', 'A twig −3', true],
        ['sl-stick', 'A twig 2-3 inches long', false],
        ['sl-tin-horn', 'Tin with three herons', true],
        ['sl-tin-horn', 'Tin from a boghorn', true],
        ['sl-tin-horn', 'A tin pipe', true],
        ['sl-tin-horn', 'Tin and bone', true],
        ['sl-tin-horn', 'A tin tube, dented', false],
        ['sl-dart', 'The ox of brass', true],
        ['sl-dart', 'A brass oxbow', false],
      ];
      const facts = {
        'sl-tin-horn': { name: "Heron's Bog-horn", cursed: true, appearsAs: 'A dull tube', unitName: 'pipe', pluralName: 'bones' },
        'sl-dart': { name: 'Ox', cursed: true, appearsAs: 'A brass lump', bundle: 1, unitName: '', pluralName: '' },
      };
      const m = await atTheLoft(ctx, loftWith(cases.map(([itemId, text]) => ({ itemId, text })), [], [], facts));
      const ids = new Map<string, string>();
      for (const item of ['sl-stick', 'sl-tin-horn', 'sl-dart']) ids.set(item, await entryId(ctx, m, item));
      const lines = await send(ctx, m, m.wren, cases.map(([item, look], i) => [`${i}:thing`, settingThing(ids.get(item)!, null, 1, look)]), await readNow(ctx, m));
      const general: Record<string, string> = { 'sl-stick': GENERAL, 'sl-tin-horn': 'A dull tube', 'sl-dart': 'A brass lump' };
      expect((await facesOf(ctx, lines)).map((face) => face![0]), ctx.side).toEqual(cases.map(([item, look, tells]) => (tells ? general[item] : look)));
    },
  },
  {
    // Purpose: the same words, telling nothing, are the item's look wherever it was found: in the place, in the treasure of
    // an encounter's table, with a person, and as a magic item sent under its plain name. The Pack, the item and the log say
    // them; its true name, its real name, the note and the worth stay the GM's.
    says: "an unidentified item arrives under the place's own words, from a place, a table and a person",
    mirrors: mirrors('private.found_look, private.keep_book_name, public.give_find'),
    async run(ctx) {
      const SPIKE = 'A bent iron spike';
      const m = await atTheLoft(ctx, loftWith([found(BROOCH), found(SPIKE, { magicItem: { name: 'Grief of the Weir', properties: [KEEN] } })], [found(BRANCH)], [found('A [[item:sl-tin-horn|horn]] full of silt')]));
      const stick = await entryId(ctx, m);
      const from = await readNow(ctx, m);
      const met = await ctx.as('gm', meetEncounter, { campaignId: m.campaign.id, placeId: m.placeId, pieces: [{ npcId: 'sl-marda' }] });
      const lines = await send(ctx, m, m.wren, [
        ['0:thing', settingThing(stick, null, 1, BROOCH)],
        ['1:thing', settingThing(stick, SPIKE, 1)],
        ['held:sl-marda:sl-stick', settingThing(stick, null, 1, BRANCH)],
        [encounterRowKey(String(met.id), 'sl-finds', 0, 0, 'thing'), settingThing(stick, null, 1, 'A [[item:sl-tin-horn|horn]] full of silt')],
      ], from);
      const looks = [BROOCH, SPIKE, BRANCH, 'A horn full of silt'];
      expect(await facesOf(ctx, lines), `their looks (${ctx.side})`).toEqual(looks.map((look) => [look, look, false]));
      for (const [i, line] of lines.entries()) expect(await lineOf(ctx, 'playerA', m, line), `Wren's Pack (${ctx.side})`).toMatchObject({ name: looks[i], appearsAs: looks[i], identified: false, category: 'gear' });
      for (const who of ['playerA', 'playerB'] as const) {
        const all = await playerGets(ctx, who, m);
        expect(all, `${who} never reads the rest (${ctx.side})`).not.toMatch(/weeping|grief|hummed|(?<![\w.-])7321(?![\w-])|sl-keen/i);
        const log = (await logRead(ctx, who, m.campaign.id)).all;
        for (const look of looks) expect(log, `${who}'s log (${ctx.side})`).toContain(look);
      }
    },
  },
  {
    // Purpose: the look stays with the thing: on the part a player gives away, on a line dropped and put back, and once its
    // true name was told and hidden again; the GM's own words then take its place, as for any look.
    says: "the place's words stay through a split, a give, a drop taken back, and a true name told and hidden again",
    mirrors: mirrors('private.keep_book_name'),
    async run(ctx) {
      const QUILLS = 'Black-fletched quills';
      const m = await atTheLoft(ctx, loftWith([{ text: QUILLS, itemId: 'sl-dart', units: 6 }]));
      const [id] = (await send(ctx, m, m.wren, [['0:thing', settingThing(await entryId(ctx, m, 'sl-dart'), null, 6, QUILLS)]], await readNow(ctx, m))) as [string];
      const ref = async () => ({ id, carrier: carrier(m.wren), version: (await lineOf(ctx, 'gm', m, id)).version });
      await ctx.as('playerA', moveItem, { line: await ref(), to: carrier(m.ash), qty: 2, of: 6 });
      expect((await ctx.stored('inventory_lines', { actor_id: m.ash.id })).map((l) => [l.name, l.appears_as, l.qty]), `the part given (${ctx.side})`).toEqual([[QUILLS, QUILLS, 2]]);
      await ctx.as('playerA', removeItem, { line: await ref(), qty: 4, of: 4 });
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id }, 'inventory.remove') });
      expect(await facesOf(ctx, [id]), `put back (${ctx.side})`).toEqual([[QUILLS, QUILLS, false]]);
      await ctx.as('gm', tellItem, { line: await ref(), fact: 'everything' });
      expect((await lineOf(ctx, 'playerA', m, id)).identified, `told (${ctx.side})`).toBe(true);
      expect((await lineOf(ctx, 'playerA', m, id)).name, `its true name (${ctx.side})`).not.toBe(QUILLS);
      await ctx.as('gm', untellItem, { line: await ref(), fact: 'everything' });
      expect(await facesOf(ctx, [id]), `hidden again (${ctx.side})`).toEqual([[QUILLS, QUILLS, false]]);
      await ctx.as('gm', editItemLook, { line: await ref(), appearsAs: 'Oily quills', noticed: '' });
      expect(await facesOf(ctx, [id]), `the GM's words (${ctx.side})`).toEqual([['Oily quills', 'Oily quills', false]]);
    },
  },
  {
    // Purpose: two finds of one item under two looks are two things to the players, so they never join into one stack; two
    // under one look do.
    says: 'one item found under two looks does not stack',
    mirrors: mirrors('private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftWith(['Black quills', 'Black quills', 'Red quills'].map((text) => ({ text, itemId: 'sl-dart' }))));
      const from = await readNow(ctx, m);
      const darts = await entryId(ctx, m, 'sl-dart');
      const quills = (look: string, qty: number): FindThing => settingThing(darts, null, qty, look);
      await send(ctx, m, m.ash, [['0:thing', quills('Black quills', 2)]], from);
      const lines = await send(ctx, m, m.wren, [['1:thing', quills('Black quills', 3)], ['2:thing', quills('Red quills', 4)]], from);
      for (const id of lines) {
        const line = await lineOf(ctx, 'playerA', m, id);
        await ctx.as('playerA', moveItem, { line: { id, carrier: carrier(m.wren), version: line.version }, to: carrier(m.ash), qty: line.qty, of: line.qty });
      }
      const ashs = (await ctx.stored('inventory_lines', { actor_id: m.ash.id })).map((l) => `${String(l.name)} ${String(l.qty)}`).sort();
      expect(ashs, ctx.side).toEqual(['Black quills 5', 'Red quills 4']);
    },
  },
  {
    // Purpose: a line with no words of its own keeps the general name, as does a send of an app from before; an ordinary
    // item that is no secret keeps the setting's name, whatever the place calls it.
    says: 'a line with no words keeps the general name, and an ordinary item the name of the setting',
    mirrors: mirrors('private.found_look, private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftWith([found(), { text: 'A green key', itemId: 'sl-rusty-key' }]));
      const [stick, key] = [await entryId(ctx, m), await entryId(ctx, m, 'sl-rusty-key')];
      const lines = await send(ctx, m, m.wren, [['0:thing', settingThing(stick, null, 1, '')], ['1:thing', settingThing(key, null, 1, 'A green key')]], await readNow(ctx, m));
      expect(await facesOf(ctx, lines), ctx.side).toEqual([[GENERAL, GENERAL, false], ['Rusty key', '', true]]);
      expect(await playerGets(ctx, 'playerA', m), `the book's words for the key stay on the place (${ctx.side})`).not.toMatch(new RegExp(`green key|${TRUE_NAME}`, 'i'));
    },
  },
];
