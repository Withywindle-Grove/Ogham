// A magic item shown row by row (#1665), wherever it is: followed through a send, a give, a split stack and a drop taken
// back; told from things that look alike; read by who may read the item; every place an item can sit; and its name in a
// place's book text. The rows themselves, the leak first, are in magicRows.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { giveFind } from '../../modules/expedition/findSend.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { showItemTruth } from '../../modules/expedition/itemTruth.ts';
import { hideMagicRow, showMagicRow, tableKey, type MagicItemRef } from '../../modules/expedition/magicItemRows.ts';
import { moveItem, removeItem } from '../../modules/inventory/inventory.ts';
import { updatePack } from '../../modules/library/library.ts';
import { atTheLoft, bookWords, carrier, everything, eyes, FACE, hand, KEEN, LETTERS, lineOf, linesOf, loftPack, mirrors, reads, readsOf, RING, SLIVER } from './magicLoft.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type Who } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    // Purpose: what is shown follows the item: shown before it is sent and after, given on by a player, part of a stack
    // split off before the show and after it, into the stash, dropped and put back. Everyone reads it, whoever holds it.
    // The other treasure handed to the same character, and a thing a player typed under the same name, read nothing.
    says: 'what is shown follows the item through a send, a give, a split stack and a drop taken back, and no other line reads it',
    mirrors: mirrors('private.tie_sent_magic, private.tie_magic_line, private.tie_magic_split'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const arrows: MagicItemRef = { ...m.dagger, itemKey: '3:thing' };
      const shown = { name: null, properties: [{ lead: '', text: 'They fly under water.' }] };
      const move = async (who: Who, id: string, to: CharacterHandle, qty: number) => {
        const line = await lineOf(ctx, who, m, id);
        const from = [m.wren, m.ash].find((c) => c.id === line.actorId)!;
        await ctx.as(who, moveItem, { line: { id, carrier: carrier(from), version: line.version }, to: carrier(to), qty, of: line.qty });
      };
      await hand(ctx, m, m.wren, 3, 8, 12);
      await hand(ctx, m, m.wren, 1, 3);
      const typed = (await ctx.build.item(m.ash, { name: 'Reed arrows' })).id;
      const [first] = (await ctx.stored('inventory_lines', { actor_id: m.wren.id, name: 'Reed arrows' })).map((l) => String(l.id));
      // Split before the show.
      await move('playerA', first!, m.ash, 2);
      await ctx.as('gm', showMagicRow, { ...arrows, rowId: 'sl-keen' });
      // Split after it, given whole, and the rest sent after it.
      await move('playerA', first!, m.ash, 3);
      await move('playerA', first!, m.ash, 3);
      await hand(ctx, m, null, 3, 4, 12);
      const all = (await linesOf(ctx, m, 'Reed arrows')).filter((id) => id !== typed);
      expect(all, `one line each (${ctx.side})`).toHaveLength(4);
      for (const who of ['gm', 'playerA', 'playerB'] as const) {
        const read = await reads(ctx, who, m);
        expect([...read!.keys()].sort(), `${who}: these lines and no other (${ctx.side})`).toEqual([...all].sort());
        for (const id of all) expect(read!.get(id)).toEqual(shown);
      }
      // Dropped, and the drop taken back.
      const line = await lineOf(ctx, 'playerB', m, first!);
      await ctx.as('playerB', removeItem, { line: { id: first!, carrier: carrier(m.ash), version: line.version }, qty: line.qty, of: line.qty });
      expect((await reads(ctx, 'playerB', m))!.size, `dropped (${ctx.side})`).toBe(3);
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id: first! }, 'inventory.remove') });
      expect(await readsOf(ctx, 'playerB', m, first!), `put back (${ctx.side})`).toEqual(shown);
    },
  },
  {
    // Purpose: three things that look alike, two of them magic with different names. Sent together or one at a time each
    // line reads its own item's rows and no line two items'. When the send made more lines of the thing than it names
    // rows, which is which would be a guess, so none reads anything until the GM names the line.
    says: 'of things that look alike each line reads its own item, and none reads anything when which is which would be a guess',
    mirrors: mirrors('private.tie_sent_magic'),
    async run(ctx) {
      const alike = (name: string, text: string): Row => ({ text: 'A tin ring', magicItem: { name, properties: [{ id: 'sl-keen', text }] } });
      const m = await atTheLoft(ctx, loftPack([alike('Ring of Low Water', 'It ebbs.'), { text: 'A tin ring' }, alike('Ring of High Water', 'It floods.')]));
      const send = (to: CharacterHandle, things: number, keys: number[]) =>
        ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: to.id, placeId: m.placeId, things: Array.from({ length: things }, () => ({ name: 'A tin ring', qty: 1 })), coins: {}, rows: keys.map((k) => `${k}:thing`) });
      const held = async (c: CharacterHandle) =>
        (await ctx.stored('events', { campaign_id: m.campaign.id, type: 'find.give', target_table: 'inventory_lines' })).filter((e) => (e.after as Row).actor_id === c.id).sort((a, b) => Number(a.seq) - Number(b.seq)).map((e) => String(e.target_id));
      const show = (at: number, more: Partial<MagicItemRef> = {}) => ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: `${at}:thing`, ...more, rowId: '' });

      // More lines than rows: a guess.
      await send(m.ash, 2, [0]);
      await show(0);
      expect((await reads(ctx, 'playerA', m))!.size, `nothing is guessed (${ctx.side})`).toBe(0);
      const [first] = await held(m.ash);
      await show(0, { lineId: first! });
      expect([...(await reads(ctx, 'playerA', m))!.entries()], `the line the GM named (${ctx.side})`).toEqual([[first, { name: 'Ring of Low Water', properties: [] }]]);

      // All three at once, the first of them dropped since, and then one alone.
      await send(m.wren, 3, [0, 1, 2]);
      const [low, , high] = await held(m.wren);
      const dropped = await lineOf(ctx, 'playerA', m, low!);
      await ctx.as('playerA', removeItem, { line: { id: low!, carrier: carrier(m.wren), version: dropped.version }, qty: 1, of: 1 });
      await show(2);
      await send(m.wren, 1, [2]);
      const alone = (await held(m.wren))[3];
      const names = Object.fromEntries([...(await reads(ctx, 'playerB', m))!.entries()].map(([id, r]) => [id, r.name]));
      expect(names, `each its own (${ctx.side})`).toEqual({ [first!]: 'Ring of Low Water', [high!]: 'Ring of High Water', [alone!]: 'Ring of High Water' });
    },
  },
  {
    // Purpose: who may read a line does not change. An item on a character Player B is still making is read by its player,
    // not by Player A. A party split or not, everyone reads an item in the party. A part split off a line that was dropped
    // before the first show is still the item.
    says: 'a player reads what is shown of the items they may read and of no other, with the party split or together',
    mirrors: mirrors('public.magic_rows_shown, private.tie_magic_line'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const draft = await ctx.build.character(m.campaign, { owner: 'playerB', name: 'Sedge', approval: 'draft' });
      const theirs = await ctx.build.item(draft, { name: FACE });
      await hand(ctx, m, m.wren, 3, 4, 12);
      const [arrows] = await linesOf(ctx, m, 'Reed arrows');
      const line = await lineOf(ctx, 'playerA', m, arrows!);
      await ctx.as('playerA', moveItem, { line: { id: arrows!, carrier: carrier(m.wren), version: line.version }, to: carrier(m.ash), qty: 1, of: 4 });
      const rest = await lineOf(ctx, 'playerA', m, arrows!);
      await ctx.as('playerA', removeItem, { line: { id: arrows!, carrier: carrier(m.wren), version: rest.version }, qty: 3, of: 3 });
      const [part] = await linesOf(ctx, m, 'Reed arrows');

      await ctx.as('gm', chooseGroup, { character: { id: m.ash.id, campaignId: m.campaign.id, ownerUserId: m.ash.ownerId }, group: null });
      await ctx.as('gm', showMagicRow, { ...m.dagger, lineId: theirs.id, rowId: '' });
      await ctx.as('gm', showMagicRow, { ...m.dagger, itemKey: '3:thing', rowId: '' });
      const lines = async (who: Who) => [...(await reads(ctx, who, m))!.keys()].sort();
      expect(await lines('playerA'), `Player A, in the other group (${ctx.side})`).toEqual([part]);
      expect(leaksIn(await everything(ctx, 'playerA', m), ['Sliver', 'Slate Mere']), `and not a word of the other's (${ctx.side})`).toEqual([]);
      expect(await lines('playerB'), `its player (${ctx.side})`).toEqual([part, theirs.id].sort());
    },
  },
  {
    // Purpose: every place a magic item can sit has its rows: a person's held thing, given out by the held key; a table
    // row's treasure, which nothing sends yet, tied by naming the line it became. A key that points at nothing, or at a
    // thing that is no magic item, is refused; so is a line that is another magic item.
    says: "a person's held thing and a table row's treasure are shown row by row too, and a line handed out some other way is tied by the show",
    mirrors: mirrors('private.magic_key, private.magic_list, private.tie_magic_line'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const [item] = await ctx.stored('library_entries', { pack_id: m.packId, pack_entry_id: 'sl-rusty-key' });
      const key: MagicItemRef = { ...m.dagger, itemKey: 'held:sl-marda:sl-rusty-key' };
      await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.ash.id, placeId: m.placeId, things: [{ libraryEntryId: String(item!.id), qty: 1 }], coins: {}, rows: ['held:sl-marda:sl-rusty-key'] });
      expect(await eyes(ctx, m, key), `her key (${ctx.side})`).toMatchObject({ face: 'Rusty key', rows: [{ text: 'Key of Nine Tides' }, { id: 'sl-turn' }] });
      await ctx.as('gm', showMagicRow, { ...key, rowId: '' });
      const [rusty] = await linesOf(ctx, m, 'Rusty key');
      expect(await readsOf(ctx, 'playerA', m, rusty!), `the held thing's name (${ctx.side})`).toEqual({ name: 'Key of Nine Tides', properties: [] });
      // The same line of hers by its place in her list.
      expect(await eyes(ctx, m, { ...m.dagger, itemKey: 'held:sl-marda:holds-2' })).toEqual(await eyes(ctx, m, key));

      const flute: MagicItemRef = { campaignId: m.campaign.id, itemKey: tableKey('sl-finds', 1, 1) };
      const made = await ctx.build.item(m.wren, { name: 'A reed flute' });
      await ctx.as('gm', showMagicRow, { ...flute, lineId: made.id, rowId: 'sl-calm' });
      expect(await readsOf(ctx, 'playerB', m, made.id), `the table row's flute (${ctx.side})`).toEqual({ name: null, properties: [{ lead: '', text: 'It calms a beast.' }] });
      await ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, lineId: made.id, rowId: '' });
      expect((await readsOf(ctx, 'playerB', m, made.id))?.name, `by its line from then on (${ctx.side})`).toBe('Flute of the Fen');

      await expect(ctx.as('gm', showMagicRow, { ...flute, lineId: rusty!, rowId: 'sl-calm' })).rejects.toThrow('That thing is another magic item.');
      for (const itemKey of ['1:thing', '9:thing', tableKey('sl-finds', 0, 1), tableKey('sl-finds', 7, 0), 'held:sl-marda:holds-1', 'held:sl-nobody:sl-rusty-key', 'anything'])
        await expect(ctx.as('gm', showMagicRow, { ...m.dagger, itemKey, rowId: '' }), `${itemKey} (${ctx.side})`).rejects.toThrow("That magic item isn't in the book any more.");
      const plain = await ctx.build.item(m.wren, { name: 'Coil of rope' });
      await expect(ctx.as('gm', showMagicRow, { campaignId: m.campaign.id, lineId: plain.id, rowId: '' })).rejects.toThrow("The book doesn't say what that thing is. Show it from the place it was found.");
    },
  },
  {
    // Purpose: a magic item's box in a place's book text gives its words with the face name for the real one, in any case
    // and spacing and never inside a longer word, until the name row is shown; hidden again, the face name is back. A
    // property shown gives the spark and not the name. The name as it was then stays covered after a pack update. An older
    // pack's item is named once shown in full. The GM's own record keeps the words as the book has them.
    says: "a magic item's name in a place's book text reads as its face name until the name is shown",
    mirrors: mirrors('private.keep_names_in_place_row, private.place_words_read'),
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const box = { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: 'dagger-box' };
      await ctx.as('gm', showBookRow, box);
      const masked = await bookWords(ctx, 'playerA', m);
      expect(leaksIn(masked, ['liver of', 'SLIVER', 'Slate', 'spark', 'magic']), `the box (${ctx.side})`).toEqual([]);
      expect(masked, `its words, with the face name (${ctx.side})`).toContain(`The ${FACE} lies in the straw. No slivers of glass near it.`);
      const [kept] = await ctx.stored('place_row_shows', { campaign_id: m.campaign.id, row_id: 'dagger-box' });
      expect(readText(kept!.words), `the GM's record (${ctx.side})`).toContain(SLIVER);

      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
      expect(leaksIn(await bookWords(ctx, 'playerA', m), ['Slate', '"spark":true']), `a property shown: the spark (${ctx.side})`).toEqual(['"spark":true']);
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: loftPack([{ text: FACE, magicItem: { name: 'Shard of the Low Mere', properties: [KEEN] } }, LETTERS, RING]) });
      expect(leaksIn(await bookWords(ctx, 'playerA', m), ['Slate', 'Shard']), `the pack renamed it (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      expect(await bookWords(ctx, 'playerB', m), `the name shown (${ctx.side})`).toContain('The SLIVER of the  Slate Mere lies in the straw.');
      await ctx.as('gm', hideMagicRow, { ...m.dagger, rowId: '' });
      expect(leaksIn(await bookWords(ctx, 'playerB', m), ['Slate', 'SLIVER']), `hidden again (${ctx.side})`).toEqual([]);

      await ctx.as('gm', hideBookRow, box);
      await ctx.as('gm', showBookRow, { ...box, rowId: 'ring-box' });
      expect(await bookWords(ctx, 'playerA', m), `an older pack's item (${ctx.side})`).toContain('The A bone ring hangs on a nail.');
      const [piece] = await ctx.stored('place_pieces', { place_id: m.placeId, lead: 'Ring of the Heron Keeper' });
      await ctx.as('gm', showItemTruth, { campaignId: m.campaign.id, row: { id: m.visitId }, piece: { id: String(piece!.id) }, lines: [] });
      expect(await bookWords(ctx, 'playerA', m), `shown in full (${ctx.side})`).toContain('The Ring of the Heron Keeper hangs on a nail.');
    },
  },
  {
    // Purpose: a name with signs a search would read as its own (brackets, a dollar, a plus, a hyphen, an apostrophe of
    // either kind), a name inside another's, a face name with a backslash and a dollar, a person's held item, and an item
    // with a blank name: each row is shown, and the names stay covered.
    says: "a magic item's name is covered in a place's book text whatever signs it has, and a blank name covers nothing",
    mirrors: mirrors('private.name_pattern, private.words_masked'),
    async run(ctx) {
      const odd = "(Old) Weir-Warden's $1 [Blade] +2?";
      const treasure: Row[] = [
        { text: 'A \\1 $& knife', magicItem: { name: odd, properties: [KEEN] } },
        { text: 'A cap', magicItem: { name: 'Blade', properties: [KEEN] } },
        { text: 'A blank thing', magicItem: { name: '  ', properties: [KEEN] } },
      ];
      const blocks: Row[] = [
        { id: 'odd', p: `Here: ${odd.replace("'", '’')}! A Blade too, and Bladework.` },
        { id: 'held', p: 'She guards the Key of Nine Tides.' },
        { id: 'plain', p: 'Rain on slate.' },
      ];
      const m = await atTheLoft(ctx, loftPack(treasure, blocks));
      for (const { id } of blocks) await ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: String(id) });
      const { data } = await ctx.read('playerA', async (db) => db.rpc('scene_place_rows', { campaign: m.campaign.id }));
      const said = (data as unknown as { words: { blocks: { p: string }[] } }[]).map((r) => r.words.blocks[0]!.p);
      expect(said, ctx.side).toEqual(['Here: A \\1 $& knife! A A cap too, and Bladework.', 'She guards the Rusty key.', 'Rain on slate.']);
    },
  },
];
