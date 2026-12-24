// A magic item's real name stays covered (#1960; the early review of the Scene build, A3, A4, B4; hard rule 5): in the
// words of its own properties, wherever the item is written and whatever a pack update renames; in the book text of a
// place an update renamed; and a line that names its item by `itemRef` alone is that item. The rows themselves are in
// magicRows.scenario.ts, where an item can be in magicRowsWhere.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { giveFind } from '../../modules/expedition/findSend.ts';
import { showItemTruth } from '../../modules/expedition/itemTruth.ts';
import { hideMagicRow, showMagicRow, tableKey, type MagicItemRef } from '../../modules/expedition/magicItemRows.ts';
import { updatePack } from '../../modules/library/library.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, bookWords, everything, eyes, FACE, hand, HORN, KEEN, linesOf, loftPack, NAMED_DAGGER, OWN_NAME, readsOf, SLIVER, undoLast, type Loft } from './magicLoft.ts';
import { leaksIn, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20261226000105_fix_1960_magic_item_names.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-1960-magic-names.test.ts' });
const update = (ctx: ScenarioContext, m: Loft, pack: ReadPack) => ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack });
/** What no player may find while the name is covered: the name as the pack writes it anywhere, and the GM's record of the item. */
const NAMES = ['liver of', 'liver  of', 'Slate', 'SLATE', 'property_ids'];
/** The property that names its item, as players read it before the name is shown: under the thing's plain name. */
const covered = (face: string) => ({ lead: `${face} by water`, text: `The ${face} glows near still water. No slivers of ice do.` });
const asWritten = { lead: OWN_NAME.lead, text: OWN_NAME.text };

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A property says its item's name, in its lead and in its words, in another case and spacing. Shown
    // before the name, players read the plain name there, for a place's treasure, a person's held thing and a table's
    // treasure, and the name is nowhere on their device. The GM's eyes keep the pack's words. The name shown, they read
    // the property as written; hidden again, or its show undone, the plain name is back.
    says: "a shown property that says its item's name reads with the plain name until the name is shown, for a place's treasure, a person's held thing and a table's treasure",
    mirrors: mirrors('public.magic_rows_shown'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([NAMED_DAGGER]));
      const items: [MagicItemRef, string][] = [
        [m.dagger, FACE],
        [{ ...m.dagger, itemKey: 'held:sl-odo:holds-1' }, 'A grey splinter'],
        [{ campaignId: m.campaign.id, itemKey: tableKey('sl-shelf', 0, 0) }, 'A chipped blade'],
      ];
      for (const [item, face] of items) {
        const line = (await ctx.build.item(m.wren, { name: face })).id;
        const shown = await ctx.as('gm', showMagicRow, { ...item, lineId: line, rowId: OWN_NAME.id });
        for (const who of ['playerA', 'playerB'] as const) {
          expect(await readsOf(ctx, who, m, line), `${face}, ${who} (${ctx.side})`).toEqual({ name: null, properties: [covered(face)] });
          expect(leaksIn(await everything(ctx, who, m), NAMES), `${face}: the name is nowhere for ${who} (${ctx.side})`).toEqual([]);
          const kept = await ctx.read(who, async (db) => (await db.from('magic_items').select('names')).data);
          expect(kept, `nor the names the GM's record keeps (${ctx.side})`).toEqual([]);
        }
        const [record] = (await ctx.stored('magic_items', { campaign_id: m.campaign.id, face })).map((i) => i.names);
        expect(record, `the GM's record (${ctx.side})`).toEqual([SLIVER]);
        expect(await eyes(ctx, m, item), `the GM reads it as written (${ctx.side})`).toMatchObject({ rows: [{ text: SLIVER, shown: false }, { ...asWritten, shown: true }] });

        const name = await ctx.as('gm', showMagicRow, { ...item, rowId: '' });
        expect(await readsOf(ctx, 'playerB', m, line), `${face}: the name shown (${ctx.side})`).toEqual({ name: SLIVER, properties: [asWritten] });
        await ctx.as('gm', hideMagicRow, { ...item, rowId: '' });
        expect(await readsOf(ctx, 'playerB', m, line), `${face}: hidden again (${ctx.side})`).toEqual({ name: null, properties: [covered(face)] });
        await undoLast(ctx, m, name, 'item.hideRow');
        expect((await readsOf(ctx, 'playerB', m, line))?.properties, `${face}: the hide undone (${ctx.side})`).toEqual([asWritten]);
        await undoLast(ctx, m, name, 'item.showRow');
        expect(await readsOf(ctx, 'playerB', m, line), `${face}: the name's show undone (${ctx.side})`).toEqual({ name: null, properties: [covered(face)] });
        await undoLast(ctx, m, shown, 'item.showRow');
        expect(await readsOf(ctx, 'playerB', m, line), `${face}: the property's show undone (${ctx.side})`).toBeUndefined();
      }
    },
  },
  {
    // Purpose: a property's words are a copy, so an update that renames the item can't uncover the old name in them, nor
    // the new one in a row shown afterwards by its line, nor either after a second rename. Of two names, one inside the
    // other, the longer is covered whole. An Undo after a rename adds no name to those kept. Shown in full, the item
    // reads as written. A name that is part of the thing's plain name is no secret, and is left as it is.
    says: 'a pack update that renames a magic item uncovers neither its old name nor its new one in a shown property, and an item shown in full reads as written',
    mirrors: mirrors('private.keep_magic_names, public.magic_rows_shown'),
    async run(ctx) {
      // The same two properties throughout: an update that changes the name and them is not the same item for sure (#2112).
      const m = await atTheLoft(ctx, loftPack([{ text: FACE, magicItem: { name: SLIVER, properties: [OWN_NAME, KEEN] } }]));
      await hand(ctx, m, m.wren, 0);
      const [line] = await linesOf(ctx, m, FACE);
      const renamed =(name: string, text: string) => loftPack([{ text: FACE, magicItem: { name, properties: [OWN_NAME, { ...KEEN, text }] } }]);
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: OWN_NAME.id });
      await update(ctx, m, renamed('Shard of the Low Mere', 'The Shard of the Low Mere never dulls.'));
      // By its line, which leaves the item's record under the old name; the pack renames it again after.
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, lineId: line!, rowId: KEEN.id });
      const both = { name: null, properties: [covered(FACE), { lead: 'Keen', text: `The ${FACE} never dulls.` }] };
      expect(await readsOf(ctx, 'playerA', m, line!), `both names covered (${ctx.side})`).toEqual(both);
      await update(ctx, m, renamed('Tooth of the Weir', 'It bites.'));
      await ctx.as('gm', hideMagicRow, { ...m.dagger, rowId: OWN_NAME.id });
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: OWN_NAME.id });
      expect(await readsOf(ctx, 'playerA', m, line!), `and after a second rename (${ctx.side})`).toEqual(both);
      expect(leaksIn(await everything(ctx, 'playerB', m), [...NAMES, 'Shard', 'Low Mere', 'Tooth'])).toEqual([]);

      // One name inside the other, the short one kept first: the whole of the longer is covered.
      const grown = await atTheLoft(ctx, loftPack([{ text: FACE, magicItem: { name: 'Sliver', properties: [OWN_NAME, KEEN] } }]));
      await hand(ctx, grown, grown.wren, 0);
      const [longer] = await linesOf(ctx, grown, FACE);
      const own = await ctx.as('gm', showMagicRow, { ...grown.dagger, rowId: OWN_NAME.id });
      await ctx.as('gm', hideMagicRow, { ...grown.dagger, rowId: OWN_NAME.id });
      await update(ctx, grown, renamed(SLIVER, KEEN.text));
      await undoLast(ctx, grown, own, 'item.hideRow');
      const kept = (await ctx.stored('magic_items', { campaign_id: grown.campaign.id, face: FACE })).map((i) => i.names);
      expect(kept, `an Undo puts back words copied before, and adds no name (${ctx.side})`).toEqual([['Sliver']]);
      await ctx.as('gm', showMagicRow, { ...grown.dagger, rowId: KEEN.id });
      expect((await readsOf(ctx, 'playerA', grown, longer!))?.properties, `one name in another (${ctx.side})`).toEqual([covered(FACE), { lead: 'Keen', text: KEEN.text }]);

      const whole = await atTheLoft(ctx, loftPack([NAMED_DAGGER, { text: 'Glass blade of the fen', magicItem: { name: 'Glass blade', properties: [{ id: 'sl-hum', text: 'The glass blade hums.' }] } }]));
      await hand(ctx, whole, whole.wren, 0);
      const [dagger] = await linesOf(ctx, whole, FACE);
      await ctx.as('gm', showMagicRow, { ...whole.dagger, rowId: OWN_NAME.id });
      const [truth] = await ctx.stored('place_pieces', { place_id: whole.placeId, lead: SLIVER });
      await ctx.as('gm', showItemTruth, { campaignId: whole.campaign.id, row: { id: whole.visitId }, piece: { id: String(truth!.id) }, lines: [dagger!] });
      expect((await readsOf(ctx, 'playerA', whole, dagger!))?.properties, `shown in full (${ctx.side})`).toEqual([asWritten]);

      const blade = (await ctx.build.item(whole.ash, { name: 'Glass blade of the fen' })).id;
      await ctx.as('gm', showMagicRow, { ...whole.dagger, itemKey: '1:thing', lineId: blade, rowId: 'sl-hum' });
      expect(await readsOf(ctx, 'playerA', whole, blade), `a name in the plain name (${ctx.side})`).toEqual({ name: null, properties: [{ lead: '', text: 'The glass blade hums.' }] });
    },
  },
  {
    // Purpose: an update gives a place a new id (`replaces` holds the ids it had). A person written with the new id, and
    // one still written with an id older than the campaign's place, are both there: the real names of what they hold read
    // as their plain names in the place's book text shown from then on. The name shown, it is read.
    says: 'after a pack update renames a place, the names of the magic items its people hold stay covered in its book text, whichever id the people are written with',
    mirrors: mirrors('private.keep_names_in_place_row'),
    async run(ctx) {
      const blocks = [
        { id: 'key', p: 'She guards the Key of Nine Tides.' },
        { id: 'splinter', p: `He hides the ${SLIVER}.` },
      ];
      const m = await atTheLoft(ctx, loftPack([], blocks));
      await update(ctx, m, loftPack([], blocks, { id: 'upper-loft', replaces: ['old-loft', 'loft'], marda: 'upper-loft', odo: 'old-loft' }));
      for (const { id } of blocks) await ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: id });
      const read = await bookWords(ctx, 'playerA', m);
      expect(leaksIn(read, ['Nine Tides', ...NAMES]), `neither real name (${ctx.side})`).toEqual([]);
      for (const plain of ['She guards the Rusty key.', 'He hides the A grey splinter.']) expect(read, `the plain names (${ctx.side})`).toContain(plain);
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: 'held:sl-marda:sl-rusty-key', rowId: '' });
      expect(await bookWords(ctx, 'playerB', m), `the name shown (${ctx.side})`).toContain('She guards the Key of Nine Tides.');
    },
  },
  {
    // Purpose: a treasure line and a held line that name their item by `itemRef` alone (`<pack>:<item id>`) are that item:
    // sent before the show or after it, the holder reads what the GM shows.
    says: 'a line that names its item by itemRef alone is tied to it, so its holder reads what the GM shows, sent before the show or after it',
    mirrors: mirrors('private.tie_sent_magic'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([HORN]));
      const [horn] = await ctx.stored('library_entries', { pack_id: m.packId, pack_entry_id: 'sl-tin-horn' });
      const shown = { name: null, properties: [{ lead: '', text: 'It calls the ebb.' }] };
      for (const itemKey of ['0:thing', 'held:sl-odo:sl-tin-horn']) {
        const send = async () => {
          const before = await linesOf(ctx, m, 'Tin horn');
          await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.ash.id, placeId: m.placeId, things: [{ libraryEntryId: String(horn!.id), qty: 1 }], coins: {}, rows: [itemKey] });
          return (await linesOf(ctx, m, 'Tin horn')).find((id) => !before.includes(id))!;
        };
        const first = await send();
        await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey, rowId: 'sl-ebb' });
        expect(await readsOf(ctx, 'playerB', m, first), `${itemKey}: sent before the show (${ctx.side})`).toEqual(shown);
        expect(await readsOf(ctx, 'playerB', m, await send()), `${itemKey}: sent after it (${ctx.side})`).toEqual(shown);
      }
    },
  },
];
