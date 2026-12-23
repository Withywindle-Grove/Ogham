// A note follows the line it is on when it is read (#1585, #1632; hard rule 5): some lines are stored as everyone's and
// hidden only when read, and a note copies the stored audience. While its line is hidden, a player reads neither the
// note nor the note's own log lines, nor a note on one of those; when the line opens again, both players read them all.
// The hidden line is a tell the GM hides again, on an item made with the app's `addItem` command after the GM imports
// and attaches the invented pack, so the database's own copy rule runs.
import { expect } from 'vitest';
import { addNote, editNote, loadNotes, type Note } from '../../core/notes.ts';
import { addItem, tellItem, untellItem, type CarrierRef, type LineRef } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { STILLED_HERON_RING, inventedPack } from './inventedPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.note_line_readable, read by the policies "notes: read what you may see" and "events: read what you may see" (supabase/migrations/20261222122000_fix_1585_note_follows_line.sql)',
  test: 'supabase/tests/fix-1585-note-follows-line.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** The words of the notes below: the GM's first, as written and as reworded, a player's, and the GM's on the first's own log line. */
const FIRST = 'The miller lost it in the weir.';
const REWORDED = 'The miller hid it under the weir.';
const PLAYERS_OWN = 'So that is what hums at dusk.';
const ON_THE_NOTE = 'The weir is the one by the ford.';

interface Told {
  campaignId: string;
  line: LineRef;
  /** The log line of the tell. */
  tell: string;
}

/** A campaign using the invented pack, with Player A's character in it, carrying the stilled heron ring, and the GM's tell of its name. */
async function toldRing(ctx: ScenarioContext): Promise<Told> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: inventedPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: STILLED_HERON_RING.id });
  if (!entry) throw new Error(`No entry ${STILLED_HERON_RING.id} in the invented pack (${ctx.side})`);
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: wren.ownerId, archived: false };
  const ring = await ctx.as('gm', addItem, {
    carrier,
    item: { libraryEntryId: String(entry.id), name: STILLED_HERON_RING.name, category: STILLED_HERON_RING.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  const line: LineRef = { id: ring.id, carrier };
  await ctx.as('gm', tellItem, { line, fact: 'name' });
  return { campaignId: campaign.id, line, tell: await newestLine(ctx, { campaignId: campaign.id, table: 'inventory_lines', id: ring.id }, 'inventory.tell') };
}

const noteOn = (ctx: ScenarioContext, who: Who, campaignId: string, line: string, text: string): Promise<Note> => ctx.as(who, addNote, { campaignId, text, annotatesEventId: line });

/** What a person reads of the notes: the words of each note, and which of the words their log holds. */
async function notesRead(ctx: ScenarioContext, who: Who, campaignId: string) {
  const notes = await ctx.read(who, (db) => loadNotes(db, campaignId));
  const { events } = await logRead(ctx, who, campaignId);
  const lines = JSON.stringify(events.filter((e) => e.targetTable === 'notes'));
  return { notes: (notes ?? []).map((n) => n.text).sort(), inLog: leaksIn(lines, [FIRST, REWORDED, PLAYERS_OWN, ON_THE_NOTE]) };
}

const EVERYTHING = { notes: [REWORDED, PLAYERS_OWN, ON_THE_NOTE].sort(), inLog: [FIRST, REWORDED, PLAYERS_OWN, ON_THE_NOTE] };
const NOTHING = { notes: [], inLog: [] };

export const scenarios: Scenario[] = [
  {
    says: "while a line is hidden, no player reads a note on it, the note's own log lines or a note on one of those, their own note included; the GM reads them all, and once the line opens again both players do",
    mirrors,
    async run(ctx) {
      const { campaignId, line, tell } = await toldRing(ctx);
      const first = await noteOn(ctx, 'gm', campaignId, tell, FIRST);
      await ctx.as('gm', editNote, { note: first, text: REWORDED });
      await noteOn(ctx, 'playerA', campaignId, tell, PLAYERS_OWN);
      await noteOn(ctx, 'gm', campaignId, await newestLine(ctx, { campaignId, table: 'notes', id: first.id }, 'note.add'), ON_THE_NOTE);
      for (const who of [...PLAYERS, 'gm'] as Who[]) expect(await notesRead(ctx, who, campaignId), `${who}, while the tell stands (${ctx.side})`).toEqual(EVERYTHING);

      await ctx.as('gm', untellItem, { line, fact: 'name' });
      for (const who of PLAYERS) expect(await notesRead(ctx, who, campaignId), `${who}, after the hide (${ctx.side})`).toEqual(NOTHING);
      expect(await notesRead(ctx, 'gm', campaignId), `the GM, after the hide (${ctx.side})`).toEqual(EVERYTHING);

      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'inventory_lines', id: line.id }, 'inventory.untell') });
      for (const who of PLAYERS) expect(await notesRead(ctx, who, campaignId), `${who}, once the hide is undone (${ctx.side})`).toEqual(EVERYTHING);
    },
  },
  {
    says: "a player can't add a note to a line hidden from them, nor to a note's own log line on it, and the GM can",
    mirrors,
    async run(ctx) {
      const { campaignId, line, tell } = await toldRing(ctx);
      const first = await noteOn(ctx, 'gm', campaignId, tell, FIRST);
      const itsLine = await newestLine(ctx, { campaignId, table: 'notes', id: first.id }, 'note.add');
      await ctx.as('gm', untellItem, { line, fact: 'name' });
      for (const hidden of [tell, itsLine]) await ctx.refused('playerA', addNote, { campaignId, text: PLAYERS_OWN, annotatesEventId: hidden });
      expect(await ctx.stored('notes', { campaign_id: campaignId, text: PLAYERS_OWN }), `nothing written (${ctx.side})`).toEqual([]);
      await noteOn(ctx, 'gm', campaignId, itsLine, ON_THE_NOTE);
      expect((await notesRead(ctx, 'gm', campaignId)).notes, `the GM's notes (${ctx.side})`).toEqual([FIRST, ON_THE_NOTE].sort());
    },
  },
];
