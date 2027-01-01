// The name a magic item arrives under (#2075; Francis, 2026-12-23: "The book's name"): a find that the pack ties to one of
// the setting's items is handed out under the plain name the book gives it, as the place's card says it, and keeps the
// setting item's facts. An item that starts unidentified keeps its safe name. Every name is invented.
import { expect } from 'vitest';
import { giveFind } from '../../modules/expedition/findSend.ts';
import { destroyTreasure, giveOutside } from '../../modules/expedition/hoardUnits.ts';
import { showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { moveItem, removeItem } from '../../modules/inventory/inventory.ts';
import { countWords } from '../../modules/inventory/packView.ts';
import { atTheLoft, carrier, everything, KEEN, lineOf, loftPack, readsOf, type Loft } from './magicLoft.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20261226021619_scene_2075_book_name.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const REAL = 'Key of Nine Tides';
const PLAIN = 'A crooked green key';
const QUILLS = 'Black-fletched quills';
/** The place's treasure: a magic item that is the setting's rusty key, under the book's own name, and two plain keys. */
const TREASURE: Row[] = [
  { text: PLAIN, itemId: 'sl-rusty-key', qty: 4, magicItem: { name: REAL, properties: [KEEN] } },
  { text: 'Keys on a nail', itemId: 'sl-rusty-key', qty: 2 },
];

const entryId = async (ctx: ScenarioContext, m: Loft, item: string) => String((await ctx.stored('library_entries', { pack_id: m.packId, kind: 'item', pack_entry_id: item }))[0]!.id);

/** The GM hands one thing of the setting to a character, under `name` when it is a magic item; answers its line's id. */
async function send(ctx: ScenarioContext, m: Loft, to: CharacterHandle, item: string, name: string | null, at = 0, qty = 1, of = qty): Promise<string> {
  const held = new Set((await ctx.stored('inventory_lines', { actor_id: to.id })).map((l) => String(l.id)));
  const libraryEntryId = await entryId(ctx, m, item);
  await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: to.id, placeId: m.placeId, things: [{ libraryEntryId, qty, ...(name === null ? {} : { name }) }], coins: {}, rows: [{ key: `${at}:thing`, qty, of }] });
  return String((await ctx.stored('inventory_lines', { actor_id: to.id })).find((l) => !held.has(String(l.id)))!.id);
}

export const scenarios: Scenario[] = [
  {
    // Purpose: a magic item tied to the setting's rusty key arrives as "A crooked green key", with the rusty key's weight
    // and tie, and the log says that name; its real name comes only with its own eye. A plain find of the same item, and
    // one a later send makes, keep the setting's name.
    says: 'a magic item of the setting arrives under the book’s plain name, and an ordinary one under its own',
    mirrors: mirrors('public.give_find, private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack(TREASURE));
      const magic = await send(ctx, m, m.wren, 'sl-rusty-key', PLAIN, 0, 1, 4);
      const plain = await send(ctx, m, m.wren, 'sl-rusty-key', null, 1, 2);
      const [line] = await ctx.stored('inventory_lines', { id: magic });
      expect(line, `the book's name, the item's facts (${ctx.side})`).toMatchObject({ name: PLAIN, weight_coin: 1, category: 'gear', source_entry_id: 'sl-rusty-key', identified: true });
      expect((await lineOf(ctx, 'playerA', m, plain)).name, `an ordinary one (${ctx.side})`).toBe('Rusty key');
      for (const who of ['playerA', 'playerB'] as const) {
        const all = await everything(ctx, who, m);
        expect(all, `${who} reads the plain name (${ctx.side})`).toContain(PLAIN);
        expect(all, `${who} never the real one (${ctx.side})`).not.toContain(REAL);
      }
      const at = { campaignId: m.campaign.id, placeId: m.placeId, itemKey: '0:thing' };
      await ctx.as('gm', showMagicRow, { ...at, rowId: KEEN.id });
      expect(await readsOf(ctx, 'playerA', m, magic), `one property shown (${ctx.side})`).toEqual({ name: null, properties: [{ lead: KEEN.lead, text: KEEN.text }] });
      await ctx.as('gm', showMagicRow, { ...at, rowId: '' });
      expect((await readsOf(ctx, 'playerA', m, magic))?.name, `named (${ctx.side})`).toBe(REAL);
    },
  },
  {
    // Purpose: the name stays with the thing: on the part a player gives away, and on a line dropped and put back.
    says: 'the book’s name stays through a split, a give and a drop taken back',
    mirrors: mirrors('private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack(TREASURE));
      const id = await send(ctx, m, m.wren, 'sl-rusty-key', PLAIN, 0, 3, 4);
      const line = await lineOf(ctx, 'playerA', m, id);
      await ctx.as('playerA', moveItem, { line: { id, carrier: carrier(m.wren), version: line.version }, to: carrier(m.ash), qty: 1, of: 3 });
      expect((await ctx.stored('inventory_lines', { actor_id: m.ash.id })).map((l) => [l.name, l.qty]), `the part given (${ctx.side})`).toEqual([[PLAIN, 1]]);
      const rest = await lineOf(ctx, 'playerA', m, id);
      await ctx.as('playerA', removeItem, { line: { id, carrier: carrier(m.wren), version: rest.version }, qty: 2, of: 2 });
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id }, 'inventory.remove') });
      expect((await ctx.stored('inventory_lines', { id })).map((l) => [l.name, l.qty]), `put back (${ctx.side})`).toEqual([[PLAIN, 2]]);
    },
  },
  {
    // Purpose: darts of the setting are counted in words of their own ("10 darts"), which the Pack and the log say before
    // a name; under the book's name they are counted by that name, and the plain darts of the same send by their own
    // words. A whole stack merged into another, then taken back, is still the book's.
    says: 'a stack under the book’s name is counted by that name, also once it leaves another stack again',
    mirrors: mirrors('public.give_find, private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([{ text: QUILLS, itemId: 'sl-dart', qty: 10, magicItem: { name: 'Quills of the Weir', properties: [KEEN] } }, { text: 'Darts', itemId: 'sl-dart', qty: 6 }]));
      const libraryEntryId = await entryId(ctx, m, 'sl-dart');
      const things = [{ libraryEntryId, name: QUILLS, qty: 10 }, { libraryEntryId, qty: 6 }];
      await ctx.as('gm', giveFind, { campaignId: m.campaign.id, to: m.wren.id, placeId: m.placeId, things, coins: {}, rows: [{ key: '0:thing', qty: 10, of: 10 }, { key: '1:thing', qty: 6, of: 6 }] });
      const id = String((await ctx.stored('inventory_lines', { actor_id: m.wren.id, qty: 10 }))[0]!.id);
      const plain = String((await ctx.stored('inventory_lines', { actor_id: m.wren.id, qty: 6 }))[0]!.id);
      const counted = async (line: string, n: number) => countWords(await lineOf(ctx, 'playerA', m, line), n);
      expect([await counted(id, 10), await counted(id, 1)], `the book's (${ctx.side})`).toEqual([`${QUILLS} ×10`, QUILLS]);
      expect(await counted(plain, 6), `the plain ones (${ctx.side})`).toBe('6 darts');
      const [sent] = await ctx.stored('events', { campaign_id: m.campaign.id, target_id: id, type: 'find.give' });
      expect((sent!.after as Row).item_data, `what the log counts by (${ctx.side})`).not.toHaveProperty('unitName');
      expect((sent!.after as Row).item_data, `what the log counts by (${ctx.side})`).not.toHaveProperty('pluralName');

      const move = async (qty: number, of: number) => {
        const { version } = await lineOf(ctx, 'playerA', m, id);
        await ctx.as('playerA', moveItem, { line: { id, carrier: carrier(m.wren), version }, to: carrier(m.ash), qty, of });
      };
      const ashs = async () => (await ctx.stored('inventory_lines', { actor_id: m.ash.id })).map((l) => [l.name, l.qty]);
      await move(3, 10);
      await move(7, 7);
      expect(await ashs(), `one stack (${ctx.side})`).toEqual([[QUILLS, 10]]);
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id }, 'inventory.move') });
      expect(await ashs(), `Ash keeps three (${ctx.side})`).toEqual([[QUILLS, 3]]);
      expect(await counted(id, 7), `seven back with Wren (${ctx.side})`).toBe(`${QUILLS} ×7`);
    },
  },
  {
    // Purpose: a cursed stick starts unidentified, and the name the book gives it here holds its true one, so it arrives as
    // what it appears to be (words that tell nothing are its look: foundLook.scenario.ts, #2285); the book's name is the
    // GM's, in no read of a player's and in no line of the log, also once it was dropped and put back.
    says: 'an item that starts unidentified keeps its safe name when the send calls it by its true one',
    mirrors: mirrors('private.keep_book_name'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack([{ text: 'Weeping stick of the drowned', itemId: 'sl-stick', magicItem: { name: 'Grief of the Weir', properties: [KEEN] } }]));
      const id = await send(ctx, m, m.wren, 'sl-stick', 'Weeping stick of the drowned');
      const face = [{ name: 'A wet stick', identified: false }];
      expect(await ctx.stored('inventory_lines', { id }), `its look (${ctx.side})`).toMatchObject(face);
      const { version } = await lineOf(ctx, 'playerA', m, id);
      await ctx.as('playerA', removeItem, { line: { id, carrier: carrier(m.wren), version }, qty: 1, of: 1 });
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id }, 'inventory.remove') });
      expect(await ctx.stored('inventory_lines', { id }), `put back (${ctx.side})`).toMatchObject(face);
      for (const who of ['playerA', 'playerB'] as const) expect(await everything(ctx, who, m), `${who} (${ctx.side})`).not.toMatch(/weeping|drowned|Grief/i);
    },
  },
  {
    // Purpose: the book's words for a thing can be longer than a name may be; given to someone outside the party or
    // destroyed, it still goes, and the GM's record keeps as much of the words as fits.
    says: 'a thing with very long words can be given outside the party and destroyed',
    mirrors: { rule: 'public.give_treasure_outside, public.destroy_treasure', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack(TREASURE));
      const at = { campaignId: m.campaign.id, placeId: m.placeId, name: 'k'.repeat(999) };
      await ctx.as('gm', giveOutside, { ...at, to: 'Old Marrow', units: [{ key: '0:thing', qty: 1, of: 4 }] });
      await ctx.as('gm', destroyTreasure, { ...at, units: { key: '0:thing', qty: 1, of: 4 } });
      expect((await ctx.stored('place_units_gone', { campaign_id: m.campaign.id })).map((g) => String(g.name).length), ctx.side).toEqual([200, 200]);
    },
  },
  {
    // Purpose: a name that is no name is refused before anything is written: only blanks, too long, or not words.
    says: 'a send refuses a name that is empty or too long, and hands out nothing',
    mirrors: mirrors('public.give_find'),
    async run(ctx) {
      const m = await atTheLoft(ctx, loftPack(TREASURE));
      const libraryEntryId = await entryId(ctx, m, 'sl-rusty-key');
      for (const name of [' \u00a0 ', 'k'.repeat(201), 7]) {
        const { error } = await ctx.read('gm', async (db) => db.rpc('give_find', { campaign: m.campaign.id, to_actor: m.wren.id, place: m.placeId, things: [{ libraryEntryId, name, qty: 1 }], coins: {}, rows: [] }));
        expect(error?.message, `${JSON.stringify(name).slice(0, 20)} (${ctx.side})`).toBe('A thing needs its words or its item.');
      }
      expect(await ctx.stored('inventory_lines', { actor_id: m.wren.id })).toEqual([]);
    },
  },
];
