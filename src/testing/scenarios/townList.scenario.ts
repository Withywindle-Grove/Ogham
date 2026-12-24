// What the players' list of a town and the pieces shown to players may say (#2042; hard rule 5; tsn-6), beside the place
// reads of #1924. Every name is invented.
import { expect } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { addPiece, PIECE_KINDS } from '../../modules/expedition/placePlay.ts';
import { arrive, atTheHeron, everything, heron, moveOn, share, show, showPieceThere, type Heron } from './heron.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';

const mirrors = (rule: string) => ({ rule: `${rule} (the migration of #2042)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Reedmouth, a town of four places: two with a number for everyone, two with one the pack keeps for the GM. */
const TOWN: Row[] = [
  { id: 'reedmouth', name: 'Reedmouth', type: 'settlement' },
  { id: 'chapel', name: 'The Lantern Chapel', type: 'building', parentId: 'reedmouth', key: '1' },
  { id: 'dock', name: 'The Eel Dock', type: 'building', parentId: 'reedmouth', key: '2' },
  { id: 'mill', name: 'The Silent Mill', type: 'building', parentId: 'reedmouth', key: 'Under-7', gmOnly: ['key'] },
  { id: 'kiln', name: 'The Cold Kiln', type: 'building', parentId: 'reedmouth', key: 'Under-8', gmOnly: ['key'] },
];
const listed = (id: string) => [`place:${id}`, { name: String(TOWN.find((l) => l.id === id)!.name), kind: 'other', shown: true, open: true }] as const;

/** A piece of the place, written by the GM and shown to the party there. */
async function shownPiece(ctx: ScenarioContext, h: Heron, place: PlaceHandle, kind: (typeof PIECE_KINDS)[number], text: string): Promise<void> {
  const id = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: place.id, kind, text });
  await showPieceThere(ctx, h, id);
}
const rowsOf = (ctx: ScenarioContext, h: Heron, who: Who, read: 'scene_town' | 'scene_pieces' | 'known_places_campaign', asPlayer?: Who) =>
  ctx.read(who, async (db: Db) => ((await db.rpc(read, { campaign: h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) } as never)).data ?? []) as Row[]);

export const scenarios: Scenario[] = [
  {
    says: "a place above the party's that they were not shown is told by the players' name the GM gave it in the campaign, also under a renamed id; with none given, by the pack's name for players, else its own",
    mirrors: mirrors('private.known_entry_name'),
    async run(ctx) {
      const locations = heron().map((l) => (l.id === 'fen' ? { ...l, replaces: ['old-fen'] } : l));
      const h = await atTheHeron(ctx, locations);
      const gate = await h.place('gate');
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      await share(ctx, h, 'shrine');
      const told = async (who: Who, asPlayer?: Who) => {
        const reads = await everything(ctx, who, h, asPlayer);
        const above = (reads.visited_place_names[0]!.above as Row[]).map((r) => r.name).sort();
        return { above, knowledge: reads.knowledge_for_players.map((r) => r.place_name), all: reads.all };
      };
      // No place of the campaign is made from either: the pack's name for players, and the fen's own.
      expect((await told('playerA')).above, `none made (${ctx.side})`).toEqual(['A sunken roof', 'The Grey Fen']);
      // The GM makes both, with a players' name for each; the fen under the id it had before the pack renamed it.
      await h.place('shrine', { players_name: 'The wet hollow' });
      await ctx.build.place(h.campaign, { name: 'The Grey Fen', players_name: 'The wide marsh', pack_id: h.packId, pack_entry_id: 'old-fen' });
      for (const [who, asPlayer] of [['playerA', undefined], ['gm', 'playerA']] as const) {
        const now = await told(who, asPlayer);
        expect(now.above, `${who} (${ctx.side})`).toEqual(['The wet hollow', 'The wide marsh']);
        expect(now.knowledge, `the shared section, ${who} (${ctx.side})`).toEqual(['The wet hollow']);
        expect(now.all, `every read of a place, ${who} (${ctx.side})`).not.toMatch(/Grey Fen|sunken roof/i);
        expect(now.all, `every read of a place, ${who} (${ctx.side})`).toMatch(/wide marsh/i);
      }
    },
  },
  {
    says: "the players' list of a town tells each place's number, whether or not the GM has made the place, but for one the pack keeps for the GM",
    mirrors: mirrors('public.scene_town'),
    async run(ctx) {
      const h = await atTheHeron(ctx, TOWN);
      const town = await h.place('reedmouth', { safety: 'safe', town: Object.fromEntries(['chapel', 'dock', 'mill', 'kiln'].map(listed)) } as never);
      // The chapel and the mill are made by the GM, their numbers copied from the whole entry; the dock and the kiln are not.
      await h.place('chapel');
      await h.place('mill');
      await arrive(ctx, town);
      await shownPiece(ctx, h, town, 'description', 'Smoke over low roofs.');
      const numbers = async (who: Who, asPlayer?: Who) => (await rowsOf(ctx, h, who, 'scene_town', asPlayer)).map((r) => [r.name, r.map_number]);
      const open = [['The Cold Kiln', null], ['The Eel Dock', '2'], ['The Lantern Chapel', '1'], ['The Silent Mill', null]];
      expect(await numbers('playerA'), `Player A (${ctx.side})`).toEqual(open);
      expect(await numbers('gm', 'playerA'), `the GM as Player A (${ctx.side})`).toEqual(open);
      const scene = await ctx.read('playerA', async (db) => (await db.rpc('scene_for_players', { campaign: h.campaign.id })).data);
      expect(readText(scene), `the whole Scene (${ctx.side})`).not.toContain('Under-');
      expect(await numbers('outsider'), `an outsider (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a piece shown to players comes with its words, and never with what kind of thing the GM filed it under: only that it is the description',
    mirrors: mirrors('private.told_piece_kind, public.scene_pieces, public.known_places_campaign'),
    async run(ctx) {
      // The hazard's words are the look of one the pack has at the hut: the one piece of words players read while there (#2019).
      const wordsOf = (kind: (typeof PIECE_KINDS)[number]) => `Words filed as number ${PIECE_KINDS.indexOf(kind)}.`;
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'hut' ? { ...l, hazards: [{ name: 'Wet net', appearance: wordsOf('hazard') }] } : l)));
      const hut = await h.place('hut');
      await arrive(ctx, hut);
      for (const kind of PIECE_KINDS) await shownPiece(ctx, h, hut, kind, wordsOf(kind));
      const piecesOf = async (read: Parameters<typeof rowsOf>[3], who: Who, asPlayer?: Who) => (await rowsOf(ctx, h, who, read, asPlayer)).map((r) => [r.body, r.kind]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      const there = [[wordsOf('hazard'), 'other']];
      expect(await piecesOf('scene_pieces', 'playerA'), `at the hut (${ctx.side})`).toEqual(there);
      expect(await piecesOf('scene_pieces', 'gm', 'playerA'), `at the hut, the GM as Player A (${ctx.side})`).toEqual(there);
      // Gone on: What we know has every piece of the hut.
      await moveOn(ctx, h, await h.place('gate'), 1);
      const told = PIECE_KINDS.map((kind) => [wordsOf(kind), kind === 'description' ? 'description' : 'other']).sort((a, b) => a[0]!.localeCompare(b[0]!));
      expect(await piecesOf('known_places_campaign', 'playerA'), `What we know (${ctx.side})`).toEqual(told);
      expect(await piecesOf('known_places_campaign', 'gm', 'playerA'), `What we know, the GM as Player A (${ctx.side})`).toEqual(told);
      // The GM's own pieces keep their kinds.
      expect((await ctx.stored('place_pieces', { place_id: hut.id })).map((p) => p.kind).sort(), `as stored (${ctx.side})`).toEqual([...PIECE_KINDS].sort());
    },
  },
];
