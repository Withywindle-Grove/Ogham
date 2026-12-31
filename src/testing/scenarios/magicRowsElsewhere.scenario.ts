// Every magic item's real name stays covered in every shown row, by one rule (#2027; hard rule 5): a property of another
// item, and a place's book text that names a thing which is somewhere else. And a line that names its thing by `itemRef`
// alone goes by that thing's plain name (#2028). An item's own name is in magicRowsNamed.scenario.ts, the rows
// themselves in magicRows.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { showItemTruth } from '../../modules/expedition/itemTruth.ts';
import { hideMagicRow, showMagicRow, tableKey, type MagicItemRef } from '../../modules/expedition/magicItemRows.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, bookWords, everything, eyes, FACE, KEEN, loftPack, readsOf, SLIVER, type Loft } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20261226021608_fix_2027_names_in_shown_rows.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-2027-names-in-shown-rows.test.ts' });
const update = (ctx: ScenarioContext, m: Loft, pack: ReadPack) => ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack });

const BEAD: Row = { text: 'A dull bead', magicItem: { name: 'Bead of the Mere', properties: [KEEN] } };
/** A property that names a thing Marda holds, a thing of a table, and the loft's other thing, whose name ends as its own does. */
const KIN = { id: 'sl-kin', lead: 'Kin to the key  of NINE tides', text: 'It wakes for the Flute of the Fen, the Bead of the Mere and the Sliver of the Slate Mere. No key fits it.' };
const dagger = (properties: Row[]): Row => ({ text: FACE, magicItem: { name: SLIVER, properties } });
const KEY = 'held:sl-marda:sl-rusty-key';
const FLUTE = tableKey('sl-finds', 1, 1);
const NAMES = ['Nine Tides', 'NINE', 'Flute of', 'Bead of', 'Sliver of', 'others'];

const everyPack = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001520_names_from_every_pack.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-2027-names-in-shown-rows.test.ts' });
const thing = (text: string, name: string): Row => ({ text, magicItem: { name, properties: [KEEN] } });
/** Another pack, with these parts. */
function otherPack(id: string, parts: Row): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id, name: `The pack ${id}`, version: '1.0.0', kind: 'adventure' }, ...parts }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
/** Another pack that the campaign plays too; its id. */
async function alsoPlays(ctx: ScenarioContext, m: Loft, id: string, parts: Row): Promise<string> {
  const packId = await ctx.as('gm', importPack, { pack: otherPack(id, parts) });
  await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId });
  return packId;
}

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A property names other magic items: one a person holds, one in a table, one beside it. Players
    // read each by its own plain name, and the names are nowhere on their device. The GM's eyes keep the pack's words.
    // Each name reads as written once it is shown, or its whole item is, and no sooner; hidden again, it is covered.
    says: "a shown property that names other magic items reads with each one's plain name, until that one's name is shown",
    mirrors: mirrors('private.keep_other_names, public.magic_rows_shown'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([dagger([KIN]), BEAD]));
      const line = (await ctx.build.item(m.wren, { name: FACE })).id;
      const show = (item: Partial<MagicItemRef>, rowId: string) => ctx.as('gm', showMagicRow, { ...m.dagger, ...item, rowId });
      const said = async (who: 'playerA' | 'playerB' = 'playerA') => (await readsOf(ctx, who, m, line))?.properties;
      const text = (key: string, flute: string, bead: string) => [{ lead: `Kin to the ${key}`, text: `It wakes for the ${flute}, the ${bead} and the ${FACE}. No key fits it.` }];

      await show({ lineId: line }, KIN.id);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await said(who), `${who}: no name (${ctx.side})`).toEqual(text('Rusty key', 'A reed flute', 'A dull bead'));
        expect(leaksIn(await everything(ctx, who, m), NAMES), `nowhere for ${who} (${ctx.side})`).toEqual([]);
      }
      expect(await eyes(ctx, m), `the GM reads it as written (${ctx.side})`).toMatchObject({ rows: [{ text: SLIVER }, { lead: KIN.lead, text: KIN.text, shown: true }] });

      await show({ itemKey: KEY }, '');
      expect(await said(), `the key named (${ctx.side})`).toEqual(text('key  of NINE tides', 'A reed flute', 'A dull bead'));
      await show({ itemKey: FLUTE }, '');
      expect(await said(), `the flute named (${ctx.side})`).toEqual(text('key  of NINE tides', 'Flute of the Fen', 'A dull bead'));
      await ctx.as('gm', hideMagicRow, { ...m.dagger, itemKey: KEY, rowId: '' });
      expect(await said(), `the key's name hidden again (${ctx.side})`).toEqual(text('Rusty key', 'Flute of the Fen', 'A dull bead'));
      const [truth] = await ctx.stored('place_pieces', { place_id: m.placeId, lead: 'Bead of the Mere' });
      await ctx.as('gm', showItemTruth, { campaignId: m.campaign.id, row: { id: m.visitId }, piece: { id: String(truth!.id) }, lines: [] });
      expect(await said(), `the bead shown whole (${ctx.side})`).toEqual(text('Rusty key', 'Flute of the Fen', 'Bead of the Mere'));
      await show({}, '');
      expect(await said(), `its own name shown (${ctx.side})`).toEqual([{ lead: 'Kin to the Rusty key', text: KIN.text }]);
    },
  },
  {
    // Purpose: the same rule in a place's book text, for a thing that is not there: it reads by its plain name, whatever
    // an update renames it to afterwards, and marks no row. A name inside a longer word is no name, and stays.
    says: "a shown row of a place's book text that names a magic item from somewhere else reads with its plain name, until that name is shown",
    mirrors: mirrors('private.keep_names_in_place_row, private.place_words_read'),
    async run(ctx) {
      const blocks = [{ id: 'song', p: 'She hums for the Flute of the Fen. The Flute of the Fenmen is a song.' }];
      const m = await atTheLoft(ctx, loftPack([], blocks));
      const shown = (name: string) => `She hums for the ${name}. The Flute of the Fenmen is a song.`;
      await ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: 'song' });
      expect(await bookWords(ctx, 'playerA', m), `the plain name (${ctx.side})`).toContain(shown('A reed flute'));
      expect(leaksIn(await everything(ctx, 'playerB', m), ['Flute of the Fen.']), `nowhere (${ctx.side})`).toEqual([]);
      expect(await ctx.stored('magic_items', { campaign_id: m.campaign.id }), `nothing on record (${ctx.side})`).toEqual([]);
      await update(ctx, m, loftPack([], [{ id: 'song', p: 'She hums.' }]));
      expect(await bookWords(ctx, 'playerA', m), `after an update (${ctx.side})`).toContain(shown('A reed flute'));
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: FLUTE, rowId: '' });
      const read = await bookWords(ctx, 'playerA', m);
      expect(read, `the name shown (${ctx.side})`).toContain(shown('Flute of the Fen'));
      expect(leaksIn(read, ['spark']), `no mark on the row (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: a line with `itemRef` alone and no words of its own is a plain thing players have a name for: the item's
    // name in the line's own pack, or in the pack it names. An item whose name is the GM's goes by its look, so that name
    // never comes out this way; one no pack beside this one has is "an item".
    says: 'a magic item whose line has an itemRef alone reads by the plain name of the item it names, never by a name kept for the GM',
    mirrors: mirrors('private.magic_face'),
    async run(ctx) {
      const rules = readPackJson(
        JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 2,
          meta: { id: 'heronmere-rules', name: 'The Heronmere Rules', version: '1.0.0', kind: 'setting' },
          items: [
            { id: 'sl-cap', name: 'Reed cap', category: 'gear' },
            { id: 'sl-band', name: 'Band of the Low Bridge', category: 'gear', startsUnidentified: true, appearsAs: 'A plain band' },
          ],
        }),
      );
      if (!rules.ok) throw new Error(rules.message);
      const by = (itemRef: string, name: string): Row => ({ itemRef, magicItem: { name, properties: [{ id: 'sl-says', text: `The ${name} wakes at dusk.` }] } });
      const m = await atTheLoft(ctx, loftPack([by('heronmere-loft:sl-tin-horn', 'Horn of the Ebb'), by('heronmere-rules:sl-cap', 'Cap of Reeds'), by('heronmere-rules:sl-band', 'Ring of Two Banks'), by('far-rules:sl-cap', 'Cap of the Far Bank')]));
      const packId = await ctx.as('gm', importPack, { pack: rules.pack });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId });
      const faces = ['Tin horn', 'Reed cap', 'A plain band', 'an item'];
      for (const [at, face] of faces.entries()) {
        const line = (await ctx.build.item(m.wren, { name: `Thing ${at}` })).id;
        await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: `${at}:thing`, lineId: line, rowId: 'sl-says' });
        expect(await readsOf(ctx, 'playerA', m, line), `${face} (${ctx.side})`).toEqual({ name: null, properties: [{ lead: '', text: `The ${face} wakes at dusk.` }] });
      }
      expect(leaksIn(await everything(ctx, 'playerB', m), ['Low Bridge', 'Two Banks']), `no real name (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: names from every pack the campaign plays: in a line of a place's book text, in a row of a
    // table that is another pack's, and in a property. Each reads as written once that thing's name is shown. A pack
    // the campaign does not play gives no names.
    says: 'names from every pack of the campaign are kept until each is shown',
    mirrors: everyPack('private.magic_names_in'),
    async run(ctx) {
      const blocks = [{ id: 'mud', tableRef: 'far-finds' }, { id: 'talk', p: 'They speak of the Horn of Quiet Rain and the Drum of the Far Bank.' }];
      const m = await atTheLoft(ctx, loftPack([dagger([{ id: 'sl-far', text: 'It wakes for the horn of quiet  rain.' }])], blocks));
      const finds = { id: 'far-finds', name: 'Far finds', die: '1d2', rows: [{ min: 1, max: 1, result: 'The Horn of Quiet Rain', treasure: [thing('A grey horn', 'Horn of Quiet Rain')] }, { min: 2, max: 2, result: 'Mud' }] };
      await alsoPlays(ctx, m, 'far-finds', { tables: [finds] });
      await ctx.as('gm', importPack, { pack: otherPack('far-bank', { npcs: [{ id: 'fb-una', name: 'Una', holds: [thing('A reed drum', 'Drum of the Far Bank')] }] }) });
      const line = (await ctx.build.item(m.wren, { name: FACE })).id;
      const row = { campaignId: m.campaign.id, placeId: m.placeId, group: 1 };
      await ctx.as('gm', showBookRow, { ...row, rowId: 'mud', tableRow: 0 });
      await ctx.as('gm', showBookRow, { ...row, rowId: 'talk' });
      await ctx.as('gm', showMagicRow, { ...m.dagger, lineId: line, rowId: 'sl-far' });
      const talk = (name: string) => `They speak of the ${name} and the Drum of the Far Bank.`;
      const book = await bookWords(ctx, 'playerA', m);
      expect(book, `the line (${ctx.side})`).toContain(talk('A grey horn'));
      expect(book, `the table's row (${ctx.side})`).toContain('The A grey horn');
      expect((await readsOf(ctx, 'playerA', m, line))?.properties, `the property (${ctx.side})`).toEqual([{ lead: '', text: 'It wakes for the A grey horn.' }]);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await everything(ctx, who, m), ['Quiet Rain', 'quiet  rain']), `nowhere for ${who} (${ctx.side})`).toEqual([]);

      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: tableKey('far-finds', 0, 0), rowId: '' });
      const named = await bookWords(ctx, 'playerA', m);
      expect(named, `the line, named (${ctx.side})`).toContain(talk('Horn of Quiet Rain'));
      expect(named, `the table's row, named (${ctx.side})`).toContain('The Horn of Quiet Rain');
      expect((await readsOf(ctx, 'playerA', m, line))?.properties, `the property, named (${ctx.side})`).toEqual([{ lead: '', text: 'It wakes for the horn of quiet  rain.' }]);
    },
  },
  {
    // Purpose: one name in more than one pack, in any capitals. A thing whose plain name says the name does not open it for
    // a thing of another pack that keeps it. Of two that keep it, the place's own pack answers, though
    // its priority is the lowest, and opens it when shown: players know the name then. Without one there, the pack with the
    // highest priority answers.
    says: 'a name that more than one pack has is answered by its own pack first, then by the first pack in order, and never by a thing whose plain name says it',
    mirrors: everyPack('private.magic_names_in'),
    async run(ctx) {
      const holds = [thing('The old Flute of the Weir', 'Flute of the Weir')];
      const m = await atTheLoft(ctx, loftPack(holds, [{ id: 'talk', p: 'A Flute of the Weir, a Flute of the Fen, a Bell of the Reeds.' }]));
      const others = [
        await alsoPlays(ctx, m, 'far-one', { npcs: [{ id: 'fo-una', name: 'Una', holds: [thing('A bone flute', 'FLUTE of the Weir'), thing('A clay flute', 'Flute of the FEN'), thing('Bell of the first pack', 'Bell of the Reeds')] }] }),
        await alsoPlays(ctx, m, 'far-two', { npcs: [{ id: 'ft-una', name: 'Una', holds: [thing('Bell of the second pack', 'Bell of the reeds')] }] }),
      ];
      const [first] = (await ctx.stored('campaign_packs', { campaign_id: m.campaign.id })).filter((c) => others.includes(String(c.pack_id))).sort((a, b) => Number(b.priority) - Number(a.priority));
      const bell = first!.pack_id === others[0] ? 'Bell of the first pack' : 'Bell of the second pack';
      const read = async () => bookWords(ctx, 'playerA', m);
      await ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: 'talk' });
      expect(await read(), `each kept (${ctx.side})`).toContain(`A A bone flute, a A reed flute, a ${bell}.`);
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: FLUTE, rowId: '' });
      expect(await read(), `its own pack's flute named (${ctx.side})`).toContain(`A A bone flute, a Flute of the Fen, a ${bell}.`);
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: '0:thing', rowId: '' });
      expect(await read(), `the open flute's name shown (${ctx.side})`).toContain(`A A bone flute, a Flute of the Fen, a ${bell}.`);
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: 'held:fo-una:holds-1', rowId: '' });
      expect(await read(), `the kept flute's name shown (${ctx.side})`).toContain(`A Flute of the Weir, a Flute of the Fen, a ${bell}.`);
    },
  },
];
