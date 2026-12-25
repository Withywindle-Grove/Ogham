// The spells an unidentified scroll holds (#2139; specs/magic-tab.md, MGT1; hard rule 5): `items[].spells` is not on the
// list of what a face may hold (#2047), so no player reads it until nothing of the scroll is hidden. Both directions: the
// true name, the one thing hidden of this scroll, brings the spells; the Undo of that tell takes them back. The item is
// made with the app's `addItem` command, so the database's own copy rule runs.
import { expect } from 'vitest';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { addItem, loadInventory, moveItem, tellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { heldSpellsOf } from '../../modules/library/magicTabFields.ts';
import { HUSHED_MIRE_SCROLL, SECRETS, inventedPack } from './inventedPack.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.face_keys, private.late_parts, private.item_face_data, public.tell_item (supabase/migrations/20261226020620_fix_2047_face_parts.sql)',
  test: 'supabase/tests/magic-2139-scroll-spells.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

export const scenarios: Scenario[] = [
  {
    says: 'no player reads the spells of an unidentified scroll, split and given or not; its true name brings them, and the Undo of that tell takes them back',
    mirrors,
    async run(ctx: ScenarioContext) {
      const campaign = await ctx.build.campaign();
      const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
      const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
      const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: HUSHED_MIRE_SCROLL.id });
      if (!entry) throw new Error(`No entry ${HUSHED_MIRE_SCROLL.id} in the invented pack (${ctx.side})`);
      const carrier = (actorId: string, who: Who): CarrierRef => ({ campaignId: campaign.id, actorId, locationId: null, ownerUserId: ctx.who(who).userId, archived: false });
      const line = await ctx.as('gm', addItem, {
        carrier: carrier(wren.id, 'playerA'),
        item: { libraryEntryId: String(entry.id), name: HUSHED_MIRE_SCROLL.name, category: HUSHED_MIRE_SCROLL.category, weightCoin: null, slots: null, stack: 1 },
        qty: 3,
        howGot: 'found',
      });
      const ref = { id: line.id, carrier: carrier(wren.id, 'playerA') };
      await ctx.as('playerA', moveItem, { line: ref, to: carrier(ash.id, 'playerB'), qty: 1, of: 3 });

      const lines = async (who: Who) => (await ctx.read(who, (db) => loadInventory(db, campaign.id)))?.lines ?? [];
      const spells = async (who: Who) => heldSpellsOf((await lines(who)).find((l) => l.id === line.id)?.details ?? {});
      const hidden = async (when: string) => {
        for (const who of PLAYERS) {
          expect(await lines(who), `${who} reads both lines ${when} (${ctx.side})`).toHaveLength(2);
          const read = await ctx.read(who, async (db, user) => ({
            lines: await loadInventory(db, campaign.id),
            entries: await loadCampaignEntries(db, campaign.id),
            log: await loadLog(db, campaign.id, { verbose: true }),
            names: await loadLogNames(db, campaign.id, user.id),
          }));
          expect(leaksIn(readText(read), SECRETS.mireScroll), `${who} reads nothing of it ${when} (${ctx.side})`).toEqual([]);
        }
      };

      await hidden('before the tell');
      await ctx.as('gm', tellItem, { line: ref, fact: 'name' });
      for (const who of PLAYERS) expect(await spells(who), `${who} reads its spells (${ctx.side})`).toEqual(HUSHED_MIRE_SCROLL.spells);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'inventory_lines', id: line.id }, 'inventory.tell') });
      await hidden('after the Undo');
    },
  },
];
