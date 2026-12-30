// Where a hook or a rumour was given, as players may know it (#1969; docs/specs/scene-build.md, SB3, SB13; hard rule 5):
// the place's name follows the same record as every other read of a place, and the place directly above it is named only
// for a group that has been there and may know it (frame 97-P11 lists the rumours by area). The first scenario is the
// leak: an arrival undone, with the row's own record still saying shown. The sends themselves: playerMarks.scenario.ts.
// The world, all of it invented: heron.ts.
import { expect } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { addPiece, setPlace, showPiece } from '../../modules/expedition/placePlay.ts';
import { loadSendPlaces, type SendPlace } from '../../modules/expedition/playerMarks.ts';
import { loadPlayerCalls } from '../../modules/library/callCards.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { attachPack, detachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { apart, arrive, atTheHeron, heron, heronPack, type Heron, join, moveOn, show } from './heron.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = { rule: 'public.send_places in supabase/migrations/20261226021611_reads_1969_send_places.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** Every name of the shrine and of what it stands in, the players' own name of it too. */
const SHRINE = ['Drowned Shrine', 'sunken roof', 'Grey Fen'];

/** The hooks to send, each once: the party has a hook it was sent. */
const HOOKS = ['lanterns', 'bell', 'rope'] as const;
/** A second pack in the campaign, with the hooks. */
async function withHooks(ctx: ScenarioContext, h: Heron): Promise<string> {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'reed-calls', name: 'Reed calls', version: '1.0.0', kind: 'adventure' }, adventureHooks: HOOKS.map((id) => ({ id, name: `The ${id}`, text: 'Three lanterns went dark.', pays: '' })) }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: h.campaign.id, packId });
  return packId;
}
const send = async (ctx: ScenarioContext, h: Heron, packId: string, hookId: (typeof HOOKS)[number] = 'lanterns') => (await ctx.as('gm', sendHook, { campaignId: h.campaign.id, packId, hookId, actorId: null, body: 'Three lanterns went dark.', pays: '' })).id;
const where = async (ctx: ScenarioContext, who: Who, h: Heron, id: string, asPlayer?: Who): Promise<Pick<SendPlace, 'placeName' | 'areaName'> | null> => {
  const at = (await ctx.read(who, (db) => loadSendPlaces(db, h.campaign.id, asPlayer && ctx.who(asPlayer).userId)))?.get(id);
  return at ? { placeName: at.placeName, areaName: at.areaName } : null;
};
/** All a person's device can get of the sends. */
const sends = (ctx: ScenarioContext, who: Who, h: Heron) =>
  ctx.read(who, async (db: Db, user: CurrentUser) =>
    readText([(await db.from('hook_sends').select('*').eq('campaign_id', h.campaign.id)).data, (await db.from('hook_send_places').select('*').eq('campaign_id', h.campaign.id)).data, (await db.rpc('send_places', { campaign: h.campaign.id })).data, await loadPlayerCalls(db, h.campaign.id, user.id)]),
  );
const NOWHERE = { placeName: null, areaName: null };

export const scenarios: Scenario[] = [
  {
    says: "an arrival undone takes the place's name and the area's from the sends a player reads, though a row there still says shown; the GM reads both",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const pack = await withHooks(ctx, h);
      const [hut, gate] = [await h.place('hut'), await h.place('gate')];
      await arrive(ctx, hut);
      const moved = await ctx.as('gm', setPlace, { campaignId: h.campaign.id, group: 1, name: '', placeId: gate.id });
      const call = await send(ctx, h, pack);
      await show(ctx, h, gate, 'posts');
      expect(await where(ctx, 'playerA', h, call), `there (${ctx.side})`).toEqual({ placeName: 'The Reed Gate', areaName: 'A sunken roof' });

      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'group_places', id: moved.id }, 'place.set') });
      expect((await ctx.stored('place_row_shows', { campaign_id: h.campaign.id })).map((s) => [s.shown, s.undone]), `the record stands (${ctx.side})`).toEqual([[true, false]]);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await where(ctx, who, h, call), `${who}, the arrival undone (${ctx.side})`).toEqual(NOWHERE);
        expect(leaksIn(await sends(ctx, who, h), ['Reed Gate', gate.id, ...SHRINE]), `${who}, everything of the sends (${ctx.side})`).toEqual([]);
      }
      expect(await where(ctx, 'gm', h, call), `the GM (${ctx.side})`).toEqual({ placeName: 'The Reed Gate', areaName: 'The Drowned Shrine' });
      expect(await where(ctx, 'gm', h, call, 'playerA'), `the GM's view as Player A (${ctx.side})`).toEqual(NOWHERE);
    },
  },
  {
    says: "a send names the area above its place for a player only when their own group has been to the place and may know the area, by the area's players' name; the GM reads the GM's own name of it",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const pack = await withHooks(ctx, h);
      const [gate, cellar, crypt, hut] = [await h.place('gate'), await h.place('cellar'), await h.place('crypt'), await h.place('hut')];

      // The gate, nothing shown: neither name, under any of its words.
      await arrive(ctx, gate);
      const call = await send(ctx, h, pack);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await where(ctx, who, h, call), `${who}, on arrival (${ctx.side})`).toEqual(NOWHERE);
        expect(leaksIn(await sends(ctx, who, h), ['Reed Gate', ...SHRINE]), `${who}, everything of the sends (${ctx.side})`).toEqual([]);
      }

      // Something of the cellar, in the same shrine, is shown: the party knows the area now, and still not the gate.
      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      expect(await where(ctx, 'playerA', h, call), `the area alone (${ctx.side})`).toEqual({ placeName: null, areaName: 'A sunken roof' });
      expect(await where(ctx, 'gm', h, call, 'playerA'), `the GM's view as Player A (${ctx.side})`).toEqual({ placeName: null, areaName: 'A sunken roof' });
      expect(leaksIn(await sends(ctx, 'playerA', h), ['Reed Gate', 'Drowned Shrine', 'Grey Fen']), `never the GM's name, nor what the area stands in (${ctx.side})`).toEqual([]);

      // Ash sets off alone. Her new group has not been to the gate: knowing the shrine from the crypt names nothing there.
      const other = await apart(ctx, h);
      await arrive(ctx, crypt, { group_number: other });
      expect(await where(ctx, 'playerB', h, call), `a new group (${ctx.side})`).toEqual(NOWHERE);
      await show(ctx, h, crypt, 'salt', other);
      expect(await where(ctx, 'playerB', h, call), `it knows the shrine, and was never at the gate (${ctx.side})`).toEqual(NOWHERE);
      expect(leaksIn(await sends(ctx, 'playerB', h), ['Reed Gate', ...SHRINE]), `Player B, everything of the sends (${ctx.side})`).toEqual([]);
      await moveOn(ctx, h, gate, other);
      expect(await where(ctx, 'playerB', h, call), `at the gate now (${ctx.side})`).toEqual({ placeName: null, areaName: 'A sunken roof' });
      expect(await where(ctx, 'playerB', h, call, 'playerA'), `a player naming another (${ctx.side})`).toBeNull();
      expect(await where(ctx, 'outsider', h, call)).toBeNull();
      await join(ctx, h, other, 1);

      // The GM's own name of the shrine and the one for players, once the campaign has a place of it, and after the pack
      // gives the shrine a new id.
      expect(await where(ctx, 'gm', h, call), `the pack's name (${ctx.side})`).toEqual({ placeName: 'The Reed Gate', areaName: 'The Drowned Shrine' });
      await h.place('shrine', { name: 'The Shrine of Eels', players_name: 'The eel house' });
      expect((await where(ctx, 'gm', h, call))?.areaName, `the campaign's own (${ctx.side})`).toBe('The Shrine of Eels');
      expect((await where(ctx, 'playerA', h, call))?.areaName, `the players' name the GM gave it, before the pack's (#2042) (${ctx.side})`).toBe('The eel house');
      const renamed = heron().map((l) => (l.id === 'shrine' ? { ...l, id: 'sunk-shrine', replaces: ['shrine'] } : l.parentId === 'shrine' ? { ...l, parentId: 'sunk-shrine' } : l));
      await ctx.as('gm', updatePack, { packId: h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(renamed) });
      expect((await where(ctx, 'gm', h, call))?.areaName, `after a new id (${ctx.side})`).toBe('The Shrine of Eels');
      expect((await where(ctx, 'playerA', h, call))?.areaName, `after a new id, a player (${ctx.side})`).toBe('The eel house');

      // A place with nothing above it, and a typed one.
      await arrive(ctx, hut);
      await show(ctx, h, hut, 'nets');
      const atHut = await send(ctx, h, pack, 'bell');
      const typed = await ctx.build.place(h.campaign, { name: 'The Heron Mill' });
      await arrive(ctx, typed);
      const atMill = await send(ctx, h, pack, 'rope');
      for (const who of ['gm', 'playerA'] as const) expect(await where(ctx, who, h, atHut), `nothing above the hut, ${who} (${ctx.side})`).toEqual({ placeName: 'The Eel Hut', areaName: null });
      expect(await where(ctx, 'gm', h, atMill), `a typed place (${ctx.side})`).toEqual({ placeName: 'The Heron Mill', areaName: null });

      // The pack detached: no area for anyone.
      const [link] = await ctx.stored('campaign_packs', { campaign_id: h.campaign.id, pack_id: h.packId });
      await ctx.as('gm', detachPack, { campaignId: h.campaign.id, campaignPackId: String(link!.id) });
      for (const who of ['gm', 'playerA'] as const) expect((await where(ctx, who, h, call))?.areaName, `the pack detached, ${who} (${ctx.side})`).toBeNull();
    },
  },
  {
    says: "a send says nothing of an area the pack keeps the place's link to for the GM, though the player knows both names; the GM reads it",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'gate' ? { ...l, gmOnly: ['parentId'] } : l)));
      const pack = await withHooks(ctx, h);
      const [cellar, gate] = [await h.place('cellar'), await h.place('gate')];
      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      const atCellar = await send(ctx, h, pack);
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      const atGate = await send(ctx, h, pack, 'bell');
      expect(await where(ctx, 'playerA', h, atCellar), `the open link (${ctx.side})`).toEqual({ placeName: 'The Bell Cellar', areaName: 'A sunken roof' });
      expect(await where(ctx, 'playerA', h, atGate), `the link kept for the GM (${ctx.side})`).toEqual({ placeName: 'The Reed Gate', areaName: null });
      expect(await where(ctx, 'gm', h, atGate), `the GM (${ctx.side})`).toEqual({ placeName: 'The Reed Gate', areaName: 'The Drowned Shrine' });
    },
  },
  {
    says: "a group that takes a number used before reads the names of a send's place and area as that number had them, but a row an earlier group was shown does not name its place",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const pack = await withHooks(ctx, h);
      const [gate, crypt, hut] = [await h.place('gate'), await h.place('crypt'), await h.place('hut')];

      // The party at the gate, and Ash's own group there too: a piece shown to hers, then a row of the crypt.
      const other = await apart(ctx, h);
      await arrive(ctx, gate);
      const visit = await arrive(ctx, gate, { group_number: other });
      const atGate = await send(ctx, h, pack);
      const lamp = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind: 'description', text: 'A lamp swings on a nail.' });
      await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: visit.id }, piece: { id: lamp } });
      await arrive(ctx, crypt);
      await arrive(ctx, crypt, { group_number: other });
      const atCrypt = await send(ctx, h, pack, 'bell');
      await show(ctx, h, crypt, 'salt', other);
      const named = { placeName: 'The Reed Gate', areaName: 'A sunken roof' };
      expect(await where(ctx, 'playerB', h, atGate), `Ash's group (${ctx.side})`).toEqual(named);
      expect((await where(ctx, 'playerB', h, atCrypt))?.placeName, `Ash's group, the crypt (${ctx.side})`).toBe('The Salt Crypt');
      for (const id of [atGate, atCrypt]) expect(await where(ctx, 'playerA', h, id), `the party, shown nothing (${ctx.side})`).toEqual(NOWHERE);

      // Ash joins the party; Wren sets off and has the number now.
      await join(ctx, h, other, 1);
      await arrive(ctx, hut);
      expect(await apart(ctx, h, 'wren'), `the same number (${ctx.side})`).toBe(other);
      expect(await where(ctx, 'playerA', h, atGate), `as the number had it (${ctx.side})`).toEqual(named);
      // The crypt's row was the earlier group's own; the shrine is still known, from the gate's old piece.
      expect(await where(ctx, 'playerA', h, atCrypt), `the crypt (${ctx.side})`).toEqual({ placeName: null, areaName: 'A sunken roof' });
      expect(await where(ctx, 'playerB', h, atGate), `Ash, in the party again (${ctx.side})`).toEqual(NOWHERE);
    },
  },
];
