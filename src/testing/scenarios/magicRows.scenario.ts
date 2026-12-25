// A magic item shown row by row (M2 of the Scene build, #1665; docs/specs/scene-build.md, SB4, "Magic item"; hard rule 5).
// The first scenario is the leak: before the name row is shown no player finds the real name, nor the words or the lead
// of a property not shown, nor a sign that other rows exist. The rest: nothing else opens by itself; words kept past a
// pack update; an item shown in full; an item of an older pack; repeats, refusals, and each Undo. Where an item can be,
// and its name in a place's book text, are in magicRowsWhere.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { undoFind } from '../../modules/expedition/findSend.ts';
import { showItemTruth } from '../../modules/expedition/itemTruth.ts';
import { hideMagicRow, loadMagicItemEyes, showMagicRow, type MagicItemRef } from '../../modules/expedition/magicItemRows.ts';
import { updatePack } from '../../modules/library/library.ts';
import { atTheLoft, COLD, everything, eyes, FACE, GLOW, hand, KEEN, LETTERS, lineOf, linesOf, loftPack, mirrors, reads, readsOf, SLIVER, undoLast } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, type Scenario } from './scenario.ts';

/** The words a player may never find before each is shown: the dagger's name, its properties, and signs of more rows. */
const NAMES = ['Sliver', 'Slate Mere'];
const ROWS = ['Keen', 'edge never dulls', 'Glow', 'still water', 'warmth of a hand'];
const SIGNS = ['sl-keen', 'sl-glow', 'sl-cold', 'inFull', 'property_ids', 'magic_item'];

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A dagger is handed to Wren, its box in the book text is shown, one property is shown, another is
    // shown and hidden, a third shown and undone, the name never: no player finds the name, those words, their leads, or
    // any sign that there are more rows. Then the name is shown, and everyone reads it.
    says: "before the name row is shown no player finds a magic item's real name, nor a hidden property's words, nor a sign that other rows exist, in the Pack, the place's text, the stores or the log",
    mirrors: mirrors('public.magic_rows_shown, public.scene_place_rows, the policies of public.magic_items and public.magic_row_shows'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      await ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: 'dagger-box' });
      const [line] = await linesOf(ctx, m, FACE);
      const all = [...NAMES, ...ROWS, ...SIGNS];
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await everything(ctx, who, m), all), `${who}, nothing shown (${ctx.side})`).toEqual([]);

      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: GLOW.id });
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
      await ctx.as('gm', hideMagicRow, { ...m.dagger, rowId: KEEN.id });
      const cold = await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: COLD.id });
      await undoLast(ctx, m, cold, 'item.showRow');

      for (const who of ['playerA', 'playerB'] as const) {
        const read = await everything(ctx, who, m);
        expect(leaksIn(read, all), `${who} holds the shown property alone (${ctx.side})`).toEqual(['Glow', 'still water']);
        expect(read, `${who} reads the face name (${ctx.side})`).toContain(FACE);
        expect(await readsOf(ctx, who, m, line!), `${who}'s read says nothing of the rest (${ctx.side})`).toEqual({ name: null, properties: [{ lead: 'Glow', text: GLOW.text }] });
        const raw = await ctx.read(who, async (db) => (await db.rpc('magic_rows_shown', { campaign: m.campaign.id })).data);
        expect(raw, `as sent: no id, no count (${ctx.side})`).toEqual([{ line_id: line, name: null, properties: [{ lead: 'Glow', text: GLOW.text }] }]);
        expect((await logRead(ctx, who, m.campaign.id)).events.filter((e) => e.type.startsWith('item.')), `${who} reads no line of a show (${ctx.side})`).toEqual([]);
      }
      expect((await logRead(ctx, 'gm', m.campaign.id)).events.filter((e) => e.type === 'item.showRow').length, `the GM does (${ctx.side})`).toBeGreaterThanOrEqual(3);
      expect(leaksIn(await everything(ctx, 'outsider', m), [...all, FACE]), `someone outside the campaign (${ctx.side})`).toEqual([]);

      // A player neither shows nor hides, and the refusal is the same for a real row and a guess.
      await ctx.refused('playerA', showMagicRow, { ...m.dagger, rowId: '' });
      await ctx.refused('playerB', hideMagicRow, { ...m.dagger, rowId: GLOW.id });
      const direct = await ctx.read('playerA', async (db) => db.rpc('show_magic_row', { campaign: m.campaign.id, magic_row: '', show_it: true, the_place: m.placeId, item_key: '0:thing' }));
      const guess = await ctx.read('playerA', async (db) => db.rpc('show_magic_row', { campaign: m.campaign.id, magic_row: 'no-such-row', show_it: true, the_place: m.placeId, item_key: '9:thing' }));
      expect([direct.error?.message, guess.error?.message], `asked of the database directly (${ctx.side})`).toEqual(Array(2).fill("You don't have permission to do that."));

      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      for (const who of ['playerA', 'playerB'] as const) expect((await readsOf(ctx, who, m, line!))?.name, `the name, to everyone (${ctx.side})`).toBe(SLIVER);
      expect(leaksIn(await everything(ctx, 'playerB', m), [...ROWS, ...SIGNS]), `and nothing else opened (${ctx.side})`).toEqual(['Glow', 'still water']);
    },
  },
  {
    // Purpose: showing the last property opens nothing by itself: the name stays hidden, for the players and in the GM's
    // eyes. The properties read in the pack's order, however they were tapped.
    says: "when every property is shown and the name is not, the name stays hidden, and the properties read in the book's order",
    mirrors: mirrors('public.show_magic_row, public.magic_rows_shown'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      const [line] = await linesOf(ctx, m, FACE);
      for (const row of [COLD, KEEN, GLOW]) await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: row.id });
      expect(await readsOf(ctx, 'playerB', m, line!), `three properties, no name (${ctx.side})`).toEqual({ name: null, properties: [{ lead: 'Keen', text: KEEN.text }, { lead: 'Glow', text: GLOW.text }, { lead: '', text: COLD.text }] });
      expect(leaksIn(await everything(ctx, 'playerA', m), NAMES)).toEqual([]);
      expect(await eyes(ctx, m), `the GM's eyes (${ctx.side})`).toEqual({
        face: FACE,
        inFull: false,
        rows: [
          { id: '', lead: '', text: SLIVER, shown: false },
          { ...KEEN, shown: true },
          { ...GLOW, shown: true },
          { id: COLD.id, lead: '', text: COLD.text, shown: true },
        ],
      });
      expect(await ctx.read('playerA', (db) => loadMagicItemEyes(db, m.dagger)), `a player has no eyes on it (${ctx.side})`).toBe('none');
    },
  },
  {
    // Purpose: what is shown keeps its words when the pack changes: the item moved down the list, another item in its old
    // place with rows of all the same ids (more than the item itself has left, so its name must count before them), a
    // property reworded, one gone. Hidden and shown again a row takes the new words, a gone one can be hidden and not
    // shown again, and the other item shows nothing of this one's.
    says: 'a shown row keeps its words when the pack changes, wherever the item moved in the list, and takes the new words when hidden and shown again',
    mirrors: mirrors('private.magic_spot, private.keep_magic_item, public.show_magic_row'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      const [line] = await linesOf(ctx, m, FACE);
      for (const rowId of [KEEN.id, GLOW.id]) await ctx.as('gm', showMagicRow, { ...m.dagger, rowId });
      const was = await readsOf(ctx, 'playerA', m, line!);
      const newcomer: Row = { text: 'A black glass dagger', magicItem: { name: 'Tooth of the Weir', properties: [{ id: KEEN.id, text: 'It bites its owner.' }, GLOW, COLD] } };
      const later: Row = { text: FACE, magicItem: { name: SLIVER, properties: [{ ...KEEN, text: 'Its edge sings.' }, COLD] } };
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: loftPack([newcomer, LETTERS, later]) });
      expect(await readsOf(ctx, 'playerA', m, line!), `nothing shown changes (${ctx.side})`).toEqual(was);

      const now: MagicItemRef = { ...m.dagger, itemKey: '2:thing' };
      expect(await eyes(ctx, m, now), `the same item, two places down, its gone row last (${ctx.side})`).toEqual({
        face: FACE,
        inFull: false,
        rows: [
          { id: '', lead: '', text: SLIVER, shown: false },
          { ...KEEN, shown: true },
          { id: COLD.id, lead: '', text: COLD.text, shown: false },
          { ...GLOW, shown: true },
        ],
      });
      const other = await eyes(ctx, m);
      expect(other !== 'none' && other?.rows.map((r) => r.shown), `the item in its old place has nothing shown (${ctx.side})`).toEqual([false, false, false, false]);

      await ctx.as('gm', hideMagicRow, { ...now, rowId: KEEN.id });
      await ctx.as('gm', showMagicRow, { ...now, rowId: KEEN.id });
      expect((await readsOf(ctx, 'playerA', m, line!))?.properties.map((p) => p.text), `the new words (${ctx.side})`).toContain('Its edge sings.');
      // By its line, for an item in a Pack.
      const held: MagicItemRef = { campaignId: m.campaign.id, lineId: line! };
      await ctx.as('gm', hideMagicRow, { ...held, rowId: GLOW.id });
      await expect(ctx.as('gm', showMagicRow, { ...held, rowId: GLOW.id }), `a row the book lost (${ctx.side})`).rejects.toThrow("That row isn't in the book any more.");
      // The other item shown: none of its words on the dagger.
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
      expect((await readsOf(ctx, 'playerA', m, line!))?.properties).toEqual([{ lead: 'Keen', text: 'Its edge sings.' }]);
    },
  },
  {
    // Purpose: an item shown in full stays in full: its rows are neither hidden nor shown one by one, the GM's read says
    // so, and players go on reading its name and words. An older pack's item has no rows, and today's eye works for it.
    // The full show undone, the rows work again and what was shown of them stands.
    says: 'an item shown in full stays in full and its rows are refused; an item with no properties has no rows and is shown whole as before',
    mirrors: mirrors('private.magic_in_full, private.magic_rows'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      await hand(ctx, m, m.wren, 2);
      const [dagger] = await linesOf(ctx, m, FACE);
      const [ring] = await linesOf(ctx, m, 'A bone ring');
      const truth = async (lead: string, line: string) => {
        const [piece] = await ctx.stored('place_pieces', { place_id: m.placeId, lead });
        return (await ctx.as('gm', showItemTruth, { campaignId: m.campaign.id, row: { id: m.visitId }, piece: { id: String(piece!.id) }, lines: [line] })).row;
      };
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
      const full = await truth(SLIVER, dagger!);
      expect((await lineOf(ctx, 'playerB', m, dagger!)).name, `shown in full (${ctx.side})`).toBe(SLIVER);
      for (const command of [showMagicRow, hideMagicRow])
        for (const rowId of ['', KEEN.id]) await expect(ctx.as('gm', command, { ...m.dagger, rowId }), `${command.name} ${rowId} (${ctx.side})`).rejects.toThrow('Players already know all of this item.');
      expect((await lineOf(ctx, 'playerB', m, dagger!)).name).toBe(SLIVER);
      expect(await eyes(ctx, m)).toMatchObject({ inFull: true });

      const old: MagicItemRef = { ...m.dagger, itemKey: '2:thing' };
      expect(await eyes(ctx, m, old), `an older pack's item (${ctx.side})`).toBe('none');
      await expect(ctx.as('gm', showMagicRow, { ...old, rowId: '' })).rejects.toThrow("That row isn't in the book any more.");
      await truth('Ring of the Heron Keeper', ring!);
      expect((await lineOf(ctx, 'playerA', m, ring!)).name, `today's eye (${ctx.side})`).toBe('Ring of the Heron Keeper');

      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'piece_shows', id: String(full) }, 'place.showItemTruth') });
      expect((await lineOf(ctx, 'playerB', m, dagger!)).name, `the full show undone (${ctx.side})`).toBe(FACE);
      expect(await readsOf(ctx, 'playerB', m, dagger!)).toEqual({ name: null, properties: [{ lead: 'Keen', text: KEEN.text }] });
      await ctx.as('gm', hideMagicRow, { ...m.dagger, rowId: KEEN.id });
      expect(await readsOf(ctx, 'playerB', m, dagger!)).toBeUndefined();
    },
  },
  {
    // Purpose: a repeat changes nothing, a hide keeps the record, and each Undo leaves the state before it: a first show
    // undone was never shown, a hide undone shows again, a show after a hide undone is hidden again. A send undone takes
    // its line, and the item sent again reads what is shown.
    says: 'showing a shown row or hiding a hidden one changes nothing, and Undo of a show, a hide and a send each leave what was there before',
    mirrors: mirrors('public.show_magic_row, private.magic_row_show_rules'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const sent = await hand(ctx, m, m.wren, 0);
      const row = { ...m.dagger, rowId: KEEN.id };
      const records = () => ctx.stored('magic_row_shows', { campaign_id: m.campaign.id });
      const logged = async () => (await ctx.stored('events', { campaign_id: m.campaign.id, target_table: 'magic_row_shows' })).length;
      expect(await ctx.as('gm', hideMagicRow, row), `hidden, never shown (${ctx.side})`).toBeNull();
      expect([await records(), await logged()]).toEqual([[], 0]);
      const first = await ctx.as('gm', showMagicRow, row);
      expect(await ctx.as('gm', showMagicRow, row), `shown twice: the same record (${ctx.side})`).toBe(first);
      expect(await logged(), `and one line (${ctx.side})`).toBe(1);
      await undoLast(ctx, m, first, 'item.showRow');
      expect(await records()).toMatchObject([{ id: first, undone: true }]);
      expect((await reads(ctx, 'playerA', m))!.size, `the show undone (${ctx.side})`).toBe(0);

      const second = await ctx.as('gm', showMagicRow, row);
      expect(second).not.toBe(first);
      await ctx.as('gm', hideMagicRow, row);
      await ctx.as('gm', hideMagicRow, row);
      expect(await logged(), `hidden twice: one line (${ctx.side})`).toBe(4);
      await undoLast(ctx, m, second, 'item.hideRow');
      expect((await reads(ctx, 'playerA', m))!.size, `the hide undone (${ctx.side})`).toBe(1);
      await ctx.as('gm', hideMagicRow, row);
      expect(await ctx.as('gm', showMagicRow, row)).toBe(second);
      await undoLast(ctx, m, second, 'item.showRow');
      expect((await reads(ctx, 'playerA', m))!.size, `the show after a hide undone: hidden (${ctx.side})`).toBe(0);
      await expect(ctx.as('gm', showMagicRow, { ...m.dagger, rowId: 'sl-nothing' })).rejects.toThrow("That row isn't in the book any more.");

      await ctx.as('gm', showMagicRow, row);
      await ctx.as('gm', undoFind, { campaignId: m.campaign.id, eventId: sent });
      expect((await reads(ctx, 'playerA', m))!.size, `the send undone (${ctx.side})`).toBe(0);
      await hand(ctx, m, m.ash, 0);
      const [again] = await linesOf(ctx, m, FACE);
      expect(await readsOf(ctx, 'playerA', m, again!), `sent again (${ctx.side})`).toEqual({ name: null, properties: [{ lead: 'Keen', text: KEEN.text }] });
    },
  },
];
