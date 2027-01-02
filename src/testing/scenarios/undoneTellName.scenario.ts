// The name of an unidentified item with no "appears as" after an Undo (#2721; hard rule 5): the word of what it shows, as
// after a hide. A ring of a magic category, and a thing of a magic category with attack numbers, which shows as a weapon
// (#2669). Invented names only.
import { expect } from 'vitest';
import { addItem, editItemLook, loadInventory, tellItem, untellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const RING = { id: 'ring-21', name: 'Ring of the still weir', category: 'magic-ring', startsUnidentified: true };
const PIKE = { id: 'pike-21', name: 'Pike of the still weir', category: 'magic-misc', weapon: { damage: '1d8' }, startsUnidentified: true };
const PLAYERS: Who[] = ['playerA', 'playerB'];

const mirrors = {
  rule: 'private.check_face (supabase/migrations/20270102002250_gaps_2721_undone_tell_name.sql)',
  test: 'supabase/tests/gaps-2721-undone-tell-name.test.ts N1 to N4',
};

/** A campaign whose Player A carries the item, with what the steps need. */
async function carried(ctx: ScenarioContext, item: typeof RING | typeof PIKE) {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Weir finds', version: '1' }, items: [RING, PIKE] }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  const made = await ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(entry!.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
  const line = { id: made.id, carrier };
  return {
    tell: (fact: 'magic' | 'name') => ctx.as('gm', tellItem, { line, fact }),
    hide: (fact: 'magic') => ctx.as('gm', untellItem, { line, fact }),
    look: (appearsAs: string, noticed: string) => ctx.as('gm', editItemLook, { line, appearsAs, noticed }),
    async undoLast(type: string) {
      const events = (await ctx.stored('events', { campaign_id: campaign.id, type })).sort((a, b) => Number(b.seq) - Number(a.seq));
      await ctx.undo('gm', { campaignId: campaign.id, eventId: String(events[0]!.id) });
    },
    async names() {
      const names = new Set<string | undefined>();
      for (const who of PLAYERS) names.add((await ctx.read(who, (db) => loadInventory(db, campaign.id)))?.lines.find((l) => l.id === made.id)?.name);
      return [...names];
    },
  };
}

export const scenarios: Scenario[] = [
  {
    says: "an Undo of a tell of an item's magic names it by the word of what it shows, also after an edit of its look since",
    mirrors,
    async run(ctx) {
      for (const [item, shown, told] of [[RING, 'Ring', 'Magic ring'], [PIKE, 'Weapon', 'Magic misc']] as const) {
        const it = await carried(ctx, item);
        expect(await it.names(), `${item.id} before (${ctx.side})`).toEqual([shown]);
        await it.tell('magic');
        await it.look('', 'It hums by running water.');
        expect(await it.names(), `${item.id} once its magic is told (${ctx.side})`).toEqual([told]);
        await it.undoLast('inventory.tell');
        expect(await it.names(), `${item.id} after the Undo (${ctx.side})`).toEqual([shown]);
      }
    },
  },
  {
    says: 'an Undo of an edit of the look that brings back the word of a magic since hidden names the item by the word of what it shows',
    mirrors,
    async run(ctx) {
      const it = await carried(ctx, RING);
      await it.tell('magic');
      await it.look('', 'It hums by running water.');
      await it.look('Wet band', 'It hums by running water.');
      await it.hide('magic');
      expect(await it.names(), `the look (${ctx.side})`).toEqual(['Wet band']);
      await it.undoLast('inventory.editLook');
      expect(await it.names(), `after the Undo (${ctx.side})`).toEqual(['Ring']);
    },
  },
  {
    says: "an Undo leaves a look the GM gave, and the word of a magic that stays told, as they are",
    mirrors,
    async run(ctx) {
      const looked = await carried(ctx, RING);
      await looked.tell('magic');
      await looked.look('Magic ring', '');
      await looked.undoLast('inventory.tell');
      expect(await looked.names(), `the GM's own words (${ctx.side})`).toEqual(['Magic ring']);
      const told = await carried(ctx, RING);
      await told.tell('magic');
      await told.look('', 'It hums by running water.');
      await told.tell('name');
      await told.undoLast('inventory.tell');
      expect(await told.names(), `its magic still told (${ctx.side})`).toEqual(['Magic ring']);
    },
  },
];
