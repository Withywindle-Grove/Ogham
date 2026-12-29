// A thing that the GM's place text only names, and that nobody at the place holds, given from its details (#2385): the send
// names no row of the place, so nothing there has less for it, and it can be given again. Every name is invented.
import { expect } from 'vitest';
import { giveFind, thingKey, thingsSent, undoFind } from '../../modules/expedition/findSend.ts';
import { atTheLoft, everything } from './magicLoft.ts';
import { leaksIn, logRead, readText, type Scenario } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    // Purpose: a cursed stick is given twice, to Wren and to the stash, with no row named. The GM reads two sends of that
    // item from the loft; each Undo takes back its own alone. The players read the stick as what it appears to be, and
    // their lines of the sends name no place.
    says: 'a thing that nobody holds is given twice with no row, each give undone by itself, and players read neither its true name nor the place',
    mirrors: { rule: 'public.give_find with no rows in supabase/migrations/20261226021638_scene_2113_sent_items_written_down.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const campaignId = m.campaign.id;
      const [entry] = await ctx.stored('library_entries', { pack_id: m.packId, kind: 'item', pack_entry_id: 'sl-stick' });
      const give = (to: string | null) => ctx.as('gm', giveFind, { campaignId, to, placeId: m.placeId, things: [{ libraryEntryId: String(entry!.id), qty: 1 }], coins: {}, rows: [] });
      const first = await give(m.wren.id);
      const second = await give(null);
      const lines = () => ctx.stored('inventory_lines', { campaign_id: campaignId, source_entry_id: 'sl-stick' });
      expect(await lines(), `two sticks (${ctx.side})`).toHaveLength(2);

      const sends = async () => thingsSent((await logRead(ctx, 'gm', campaignId)).events).map(({ eventId, to, placeId, rows, things }) => ({ eventId, to, placeId, rows, things: [...things] }));
      const things = [thingKey(m.packId, 'sl-stick')];
      expect(await sends(), `the GM's sends (${ctx.side})`).toEqual([
        { eventId: first.eventId, to: m.wren.id, placeId: m.placeId, rows: [], things },
        { eventId: second.eventId, to: null, placeId: m.placeId, rows: [], things },
      ]);

      for (const who of ['playerA', 'playerB'] as const) {
        const { events, all } = await logRead(ctx, who, campaignId);
        const given = readText(events.filter((e) => e.type === giveFind.name));
        expect(given, `${who} reads the send (${ctx.side})`).toContain('A wet stick');
        expect(leaksIn(given, [m.placeId, 'The Loft']), `${who}'s lines name no place (${ctx.side})`).toEqual([]);
        expect(leaksIn(all + (await everything(ctx, who, m)), ['Weeping stick']), `${who} never its true name (${ctx.side})`).toEqual([]);
      }

      await ctx.as('gm', undoFind, { campaignId, eventId: second.eventId });
      expect((await lines()).map((l) => l.actor_id), `Wren keeps hers (${ctx.side})`).toEqual([m.wren.id]);
      await ctx.as('gm', undoFind, { campaignId, eventId: first.eventId });
      expect(await lines(), `none left (${ctx.side})`).toEqual([]);
      expect(await sends(), `no send stands (${ctx.side})`).toEqual([]);
    },
  },
];
