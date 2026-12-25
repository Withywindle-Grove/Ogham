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
];
