// The players' reads of a place follow the GM's new eyes (#1924; docs/specs/scene-build.md, SB3, SB8, SB14; rgs-2, srp-9,
// pts-15, mc-51; hard rule 5). The first scenario is the leak: a player reads every read of the place and the whole Scene,
// and finds no word, id or count of what is not shown, no place not visited, no replaced encounter rule, nothing the GM
// keeps, nothing of the other group's. The rest: arrival, a row shown and hidden, a shared section, the encounter rule's
// case table (src/testing/encounterRuleCases.ts), a map's title, and the list of the places visited. A group's number used
// again: placeReadsGroups.scenario.ts. The world, all of it invented: heron.ts.
import { expect } from 'vitest';
import { setPlace } from '../../modules/expedition/placePlay.ts';
import { setRuleEye } from '../../modules/expedition/placeRules.ts';
import { detachPack } from '../../modules/library/campaignPacks.ts';
import { updatePack } from '../../modules/library/library.ts';
import { ENCOUNTER_RULE_CASES, encounterCaseEntry } from '../encounterRuleCases.ts';
import { apart, arrive, atTheHeron, cardKinds, everything, heron, heronPack, hide, KNOWLEDGE, mappedGate, mirrors, READS, type Reads, row, ruleNames, share, show } from './heron.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type Who } from './scenario.ts';

/** A row without these columns: the ones a scenario checks elsewhere. */
const told = (row: Row, without: string[]): Row => Object.fromEntries(Object.entries(row).filter(([column]) => !without.includes(column)));

/** What no player may find while it is not shown: names, words, and the pack's own ids. */
const SHRINE = ['Grey Fen', 'Drowned Shrine', 'sunken roof', '"fen"', '"shrine"'];
const GATE_ROWS = ['Two posts', 'knife', '"posts"', '"knife"'];
const RULES = ['Fen walkers', 'Fen fog', 'Shrine hush', 'Shrine count', 'Gate knocks', 'Gate mud', 'Gate toll', 'fen-', 'shrine-', 'gate-'];
const ELSEWHERE = ['Bell Cellar', 'cracked bell', 'Peal it', 'Salt Crypt', 'Salt crusts', '"cellar"', '"crypt"', '"gate"'];

export const scenarios: Scenario[] = [
  {
    says: "a player's reads of a place hold its name and number on arrival and nothing that tells of rows, rules or places above it; then only what is shown to their own group, never a replaced encounter rule, a rule the GM keeps or shut, or a place not visited",
    mirrors: mirrors('public.place_card_for_players, public.knowledge_for_players, public.place_rules_for_players, public.visited_place_names, public.scene_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const gate = await mappedGate(ctx, h);
      const cellar = await h.place('cellar');
      const crypt = await h.place('crypt');
      const hut = await h.place('hut');
      await arrive(ctx, gate);
      await arrive(ctx, cellar, { group_number: other });
      await ctx.as('gm', setRuleEye, { campaignId: h.campaign.id, packId: h.packId, entryId: 'gate', ruleId: 'gate-toll', open: false });

      // Arrival: the gate, with rows, rules, a check, sections and places above it, reads as the hut would, which has none.
      const arrived = await everything(ctx, 'playerA', h);
      expect(cardKinds(arrived), `the name alone (${ctx.side})`).toEqual([['here', 'The Reed Gate']]);
      expect(arrived.place_card_for_players[0], `with its number (${ctx.side})`).toMatchObject({ place_id: gate.id, key: '1' });
      expect(arrived.map_for_players, `its shared map waits too (${ctx.side})`).toEqual([]);
      expect(leaksIn(arrived.all, [...SHRINE, ...GATE_ROWS, ...RULES, ...KNOWLEDGE, ...ELSEWHERE, cellar.id, crypt.id, hut.id]), `nothing else on arrival (${ctx.side})`).toEqual([]);
      const b = await everything(ctx, 'playerB', h);
      expect(cardKinds(b), `Player B's own place (${ctx.side})`).toEqual([['here', 'The Bell Cellar']]);
      expect(leaksIn(b.all, [...SHRINE, ...RULES, 'Reed Gate', 'cracked bell', gate.id]), `Player B (${ctx.side})`).toEqual([]);

      const gateId = gate.id;
      await arrive(ctx, hut);
      const atHut = await everything(ctx, 'playerA', h);
      const shape = (reads: Reads, placeId: string) =>
        READS.filter((name) => name !== 'visited_place_names')
          .map((name) => readText(reads[name]))
          .concat(readText(reads.visited_place_names.filter((r) => r.place_id === placeId).map((r) => ({ ...r, at: 0 }))))
          .join('\n');
      expect(shape(atHut, hut.id).replaceAll(hut.id, gateId).replaceAll('The Eel Hut', 'The Reed Gate').replaceAll('"4"', '"1"'), `a place with nothing to hide reads the same (${ctx.side})`).toBe(shape(arrived, gateId));

      // One row shown at the gate, the party back there: what counts as shown comes, and no more.
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      const a = await everything(ctx, 'playerA', h);
      expect(cardKinds(a), `the trail and the Area (${ctx.side})`).toEqual([['area', 'A sunken roof'], ['here', 'The Reed Gate'], ['trail', 'The Grey Fen'], ['trail', 'A sunken roof']]);
      expect(ruleNames(a), `the open rules, no replaced one (${ctx.side})`).toEqual(['Gate knocks', 'Gate mud', 'Shrine hush', 'Fen fog']);
      expect(a.map_for_players, `its map (${ctx.side})`).toHaveLength(1);
      expect(leaksIn(a.all, ['Drowned Shrine', 'Fen walkers', 'Shrine count', 'Gate toll', 'knife', ...KNOWLEDGE, ...ELSEWHERE, 'fen-', 'shrine-', 'gate-', '"posts"', '"fen"', '"shrine"', cellar.id, crypt.id]), `nothing not shown (${ctx.side})`).toEqual([]);
      const parts = a.scene.parts!;
      for (const name of READS) expect(parts[name], `the Scene's part ${name} is the read itself (${ctx.side})`).toEqual(a[name]);

      // The other group and an outsider get nothing of it; the GM as a player gets that player's; a player as another, none.
      const still = await everything(ctx, 'playerB', h);
      expect(leaksIn(still.all, ['Two posts', 'Reed Gate', ...RULES, ...SHRINE, gate.id]), `Player B still (${ctx.side})`).toEqual([]);
      expect(still.map_for_players, `nor the map (${ctx.side})`).toEqual([]);
      const viewed = await everything(ctx, 'gm', h, 'playerA');
      for (const name of READS) {
        expect(viewed[name], `the GM as Player A, ${name} (${ctx.side})`).toEqual(a[name]);
        expect(viewed.scene.parts![name], `the GM as Player A, the Scene's part ${name} (${ctx.side})`).toEqual(a[name]);
      }
      const asked = await everything(ctx, 'playerB', h, 'playerA');
      for (const name of READS) expect(asked[name], `Player B as Player A, ${name} (${ctx.side})`).toEqual([]);
      const nobody = await everything(ctx, 'gm', h, 'outsider');
      for (const name of READS) expect(nobody[name], `the GM as someone outside the campaign, ${name} (${ctx.side})`).toEqual([]);
      const outside = await everything(ctx, 'outsider', h);
      for (const name of READS) expect(outside[name], `an outsider, ${name} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'one row shown brings the rules, the trail, the check and the shared map with no old piece shown; hidden again they go, and an arrival undone takes the name too',
    mirrors: mirrors('private.place_shown, public.place_card_for_players, public.place_rules_for_players, public.encounter_check_for_players, public.map_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const gate = await mappedGate(ctx, h);
      await arrive(ctx, gate);
      const now = async () => {
        const reads = await everything(ctx, 'playerA', h);
        return { trail: cardKinds(reads).filter(([kind]) => kind === 'trail').length, rules: ruleNames(reads).length, check: reads.encounter_check_for_players.length, map: reads.map_for_players.length, here: cardKinds(reads).filter(([kind]) => kind === 'here').length };
      };
      const bare = { trail: 0, rules: 0, check: 0, map: 0, here: 1 };
      expect(await now(), `nothing shown (${ctx.side})`).toEqual(bare);
      const id = await show(ctx, h, gate, 'posts');
      const open = { trail: 2, rules: 5, check: 1, map: 1, here: 1 };
      expect(await now(), `one row shown (${ctx.side})`).toEqual(open);

      // A second visit to a place already shown: it stays shown.
      await arrive(ctx, gate);
      expect(await now(), `the group comes back (${ctx.side})`).toEqual(open);

      await hide(ctx, h, gate, 'posts');
      expect(await now(), `the row hidden (${ctx.side})`).toEqual(bare);
      await show(ctx, h, gate, 'posts');
      expect(await now(), `shown again (${ctx.side})`).toEqual(open);
      const lineOf = (type: string) => newestLine(ctx, { campaignId: h.campaign.id, table: 'place_row_shows', id: String(id) }, type);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await lineOf('place.showRow') });
      expect(await now(), `the show undone (${ctx.side})`).toEqual(bare);

      // An arrival by the GM's own command, a row shown there, then the arrival undone: nothing of the place is left in
      // any read, though the row's record still says shown.
      const back = await atTheHeron(ctx);
      const [hut, taken] = [await back.place('hut'), await back.place('gate')];
      await arrive(ctx, hut);
      const moved = await ctx.as('gm', setPlace, { campaignId: back.campaign.id, group: 1, name: '', placeId: taken.id });
      await show(ctx, back, taken, 'posts');
      expect((await everything(ctx, 'playerA', back)).all, `there (${ctx.side})`).toContain('Gate knocks');
      await ctx.undo('gm', { campaignId: back.campaign.id, eventId: await newestLine(ctx, { campaignId: back.campaign.id, table: 'group_places', id: moved.id }, 'place.set') });
      expect((await ctx.stored('place_row_shows', { campaign_id: back.campaign.id })).map((s) => s.shown), `the record stands (${ctx.side})`).toEqual([true]);
      const none = await everything(ctx, 'playerA', back);
      expect(leaksIn(none.all, ['Reed Gate', taken.id, ...GATE_ROWS, ...RULES, ...SHRINE]), `the arrival undone (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a section the GM shares comes as soon as the group is there, with no row shown and under the place's own name, for another group there as well; taken back it goes",
    mirrors: mirrors('public.knowledge_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const gate = await h.place('gate');
      await share(ctx, h, 'shrine');
      expect((await everything(ctx, 'playerA', h)).knowledge_for_players, `shared before the group is there (${ctx.side})`).toEqual([]);
      await arrive(ctx, gate);
      await arrive(ctx, gate, { group_number: other });
      const a = await everything(ctx, 'playerA', h);
      expect(a.knowledge_for_players.map((r) => [r.place_name, r.heading, r.body]), `on arrival (${ctx.side})`).toEqual([['The Reed Gate', 'The old bell', 'It rang for the drowned.']]);
      expect(leaksIn(a.all, [...SHRINE, ...RULES, ...GATE_ROWS, 'gate keeper']), `and nothing else with it (${ctx.side})`).toEqual([]);
      const b = await everything(ctx, 'playerB', h);
      expect(b.knowledge_for_players.map((r) => [r.place_name, r.heading, r.body]), `the other group there (${ctx.side})`).toEqual([['The Reed Gate', 'The old bell', 'It rang for the drowned.']]);
      expect(leaksIn(b.all, [...SHRINE, ...RULES, ...GATE_ROWS, 'gate keeper']), `and nothing else with it for them (${ctx.side})`).toEqual([]);
      await share(ctx, h, 'shrine', false);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await everything(ctx, who, h)).all, KNOWLEDGE), `taken back, ${who} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a shared map's title is told as players read the place: what they call it where the title holds the name the GM keeps for it, or the name of another place with the same map that they were not shown; and only the words of a link",
    mirrors: mirrors('public.map_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const map = async (name: string) => (await ctx.build.file(h.campaign, { visibility: 'all', kind: 'map', name })).id;
      const hut = await h.place('hut', { name: "The eel thief's den", players_name: 'An old hut', map_asset_id: await map("The eel thief's den") });
      const gate = await h.place('gate', { players_name: 'A gate of reeds', map_asset_id: await map('Below [[location:heron-secret-stair|the reeds]]') });
      // One map for two places, named after the crypt, which the party never sees.
      const both = await map("Under the liar's crypt, level 2");
      await h.place('crypt', { name: "The Liar's Crypt", map_asset_id: both });
      await h.place('shrine', { name: "the liar's crypt", map_asset_id: both });
      const cellar = await h.place('cellar', { map_asset_id: both });
      const titles = async () => {
        const reads = await everything(ctx, 'playerA', h);
        expect(leaksIn(reads.all, ['eel thief', 'heron-secret-stair', '[[', 'liar']), `neither the GM's name nor a link's code (${ctx.side})`).toEqual([]);
        return reads.map_for_players.map((r) => r.title);
      };
      await arrive(ctx, hut);
      await show(ctx, h, hut, 'nets');
      expect(await titles(), `titled with the place's own name (${ctx.side})`).toEqual(['An old hut']);
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      expect(await titles(), `a title of its own (${ctx.side})`).toEqual(['Below the reeds']);
      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      expect(await titles(), `named after a place not shown (${ctx.side})`).toEqual(['The Bell Cellar']);
    },
  },
  {
    says: "of the encounter rules and checks up a place's chain players read the narrowest level's alone, whoever that level's rule or check is kept for, and nothing says that a wider one was replaced",
    mirrors: { ...mirrors('public.place_rules_for_players, private.encounter_marks'), rule: `${mirrors('public.place_rules_for_players, private.encounter_marks').rule}; public.encounter_check_for_players in supabase/migrations/20261226010214_reads_1970_players_check.sql` },
    async run(ctx) {
      const idOf = (at: number, depth: number) => `case-${at}-${depth}`;
      const locations = ENCOUNTER_RULE_CASES.flatMap(({ chain }, at) =>
        chain.map((place, depth): Row => ({ id: idOf(at, depth), name: `Reach ${at} level ${depth}`, type: 'location', ...(depth + 1 < chain.length ? { parentId: idOf(at, depth + 1) } : {}), ...(depth === 0 ? { gm: { text: { blocks: [row('mark', 'A mark on the wall.')] } } } : {}), ...encounterCaseEntry(place) })),
      );
      const h = await atTheHeron(ctx, locations);
      const every = [...new Set(ENCOUNTER_RULE_CASES.flatMap((c) => c.chain.flatMap((p) => (p.rules ?? []).map((r) => r.name).filter(Boolean))))];
      for (const [at, { what, open, check }] of ENCOUNTER_RULE_CASES.entries()) {
        const place = await h.place(idOf(at, 0));
        await arrive(ctx, place);
        await show(ctx, h, place, 'mark');
        const [rules, checks] = await ctx.read('playerA', async (db) => [(await db.rpc('place_rules_for_players', { campaign: h.campaign.id })).data, (await db.rpc('encounter_check_for_players', { campaign: h.campaign.id })).data]);
        // The place shown gives its own name to a wider place's check: nothing says whose it is.
        const read = check === 'none' ? { none: true } : { chance: { die: 'd6', on: [check] } };
        expect(checks, `${what}: the check (${ctx.side})`).toEqual(check === null ? [] : [{ group_number: 1, place_name: `Reach ${at} level 0`, checked: read }]);
        expect((rules as Row[]).map((r) => r.name), `${what} (${ctx.side})`).toEqual(open);
        expect(leaksIn(readText(rules), every).sort(), `${what}: no word of another (${ctx.side})`).toEqual([...open].sort());
        expect(Object.keys((rules as Row[])[0]!).sort(), `${what}: no mark of it (${ctx.side})`).toEqual(['body', 'button', 'group_number', 'name', 'place_name']);
      }
    },
  },
  {
    says: "a narrower encounter rule the GM shut still replaces the wider one: players read neither",
    mirrors: mirrors('public.place_rules_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const gate = await h.place('gate');
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      await ctx.as('gm', setRuleEye, { campaignId: h.campaign.id, packId: h.packId, entryId: 'gate', ruleId: 'gate-knocks', open: false });
      expect(ruleNames(await everything(ctx, 'playerA', h)), `(${ctx.side})`).toEqual(['Gate mud', 'Gate toll', 'Shrine hush', 'Fen fog']);
    },
  },
  {
    says: "the places visited come with their number, kind and the places above them whose names players may know, tied by the answer's own numbers; an unknown place above is not told in any way",
    mirrors: mirrors('public.visited_place_names, private.place_number'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, cellar, hut] = [await h.place('gate'), await h.place('cellar'), await h.place('hut')];
      const typed = await ctx.build.place(h.campaign, { name: 'A ferry step' });
      for (const place of [gate, hut, cellar, typed]) await arrive(ctx, place);
      const list = async (who: Who = 'playerA') => (await everything(ctx, who, h)).visited_place_names.map((r) => told(r, ['group_number', 'place_id']));
      const gateRow = { at: 1, place_name: 'The Reed Gate', place_number: '1', kind: 'location' };
      const hutRow = { at: 2, place_name: 'The Eel Hut', place_number: '4', kind: 'location', above: [] };
      const cellarRow = { at: 3, place_name: 'The Bell Cellar', place_number: '2', kind: 'location' };
      const typedRow = { at: 4, place_name: 'A ferry step', place_number: null, kind: null, above: [] };
      expect(await list(), `nothing shown (${ctx.side})`).toEqual([{ ...gateRow, above: [] }, hutRow, { ...cellarRow, above: [] }, typedRow]);

      // The gate shown: the places above it are known, and the cellar sits in the same ones.
      await show(ctx, h, gate, 'posts');
      const above = [{ at: 5, name: 'The Grey Fen', kind: 'region' }, { at: 6, name: 'A sunken roof', kind: 'area' }];
      expect(await list(), `the gate shown (${ctx.side})`).toEqual([{ ...gateRow, above }, hutRow, { ...cellarRow, above }, typedRow]);

      // The Area visited itself is the same number in both places; a second visit adds no row.
      const shrine = await h.place('shrine');
      await arrive(ctx, shrine);
      await arrive(ctx, gate);
      const withArea = await list();
      expect(withArea.map((r) => [r.at, r.place_name]), `each once, in the order first visited (${ctx.side})`).toEqual([[1, 'The Reed Gate'], [2, 'The Eel Hut'], [3, 'The Bell Cellar'], [4, 'A ferry step'], [5, 'The Drowned Shrine']]);
      expect(withArea[0]!.above, `the Area's own number (${ctx.side})`).toMatchObject([{ at: 6, name: 'The Grey Fen' }, { at: 5, name: 'A sunken roof' }]);

      // The other group visited the cellar alone, with nothing shown to it: no sign of what the first group knows.
      await arrive(ctx, cellar, { group_number: other });
      expect(await list('playerB'), `the other group (${ctx.side})`).toEqual([{ ...cellarRow, at: 1, above: [] }]);

      // The cellar's card holds back its own activities and the known gate beside it until something of it is shown.
      await arrive(ctx, cellar);
      const kinds = async () => cardKinds(await everything(ctx, 'playerA', h)).map(([kind]) => kind);
      expect(await kinds(), `at the cellar (${ctx.side})`).toEqual(['here']);
      await show(ctx, h, cellar, 'bell');
      expect(await kinds(), `the cellar shown (${ctx.side})`).toEqual(['activities', 'area', 'here', 'known', 'trail', 'trail']);
    },
  },
  {
    says: "a renamed place keeps its place in every read, a number the pack keeps for the GM is never sent, and a pack no longer attached sends a visited place's name, the rows already shown and the shared map alone",
    mirrors: mirrors('public.visited_place_names, public.place_card_for_players, private.place_number'),
    async run(ctx) {
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'cellar' ? { ...l, gmOnly: ['key'] } : l)));
      const [gate, cellar] = [await mappedGate(ctx, h), await h.place('cellar')];
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      for (const entryId of ['gate', 'shrine']) await share(ctx, h, entryId);
      const before = await everything(ctx, 'playerA', h);
      const renamed = heron().map((l) => (l.id === 'gate' ? { ...l, id: 'reed-gate', replaces: ['gate'] } : l.id === 'shrine' ? { ...l, id: 'sunk-shrine', replaces: ['shrine'] } : l.id === 'cellar' ? { ...l, gmOnly: ['key'] } : l));
      await ctx.as('gm', updatePack, { packId: h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(renamed) });
      const after = await everything(ctx, 'playerA', h);
      for (const name of READS) {
        expect(before[name].length, `${name} says something (${ctx.side})`).toBeGreaterThan(0);
        expect(after[name], `${name} after a rename (${ctx.side})`).toEqual(before[name]);
      }

      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      const hidden = await everything(ctx, 'playerA', h);
      expect(hidden.place_card_for_players.find((r) => r.kind === 'here'), `no number on the card (${ctx.side})`).toMatchObject({ name: 'The Bell Cellar', key: '' });
      expect(hidden.visited_place_names.map((r) => [r.place_name, r.place_number]), `nor in the list (${ctx.side})`).toEqual([['The Reed Gate', '1'], ['The Bell Cellar', null]]);
      await arrive(ctx, gate);
      const beside = await everything(ctx, 'playerA', h);
      expect(beside.place_card_for_players.find((r) => r.kind === 'known'), `nor beside the gate (${ctx.side})`).toMatchObject({ name: 'The Bell Cellar', key: '' });
      for (const name of READS) expect(beside[name].length, `${name} before the pack goes (${ctx.side})`).toBeGreaterThan(0);

      const [link] = await ctx.stored('campaign_packs', { campaign_id: h.campaign.id, pack_id: h.packId });
      await ctx.as('gm', detachPack, { campaignId: h.campaign.id, campaignPackId: String(link!.id) });
      const gone = await everything(ctx, 'playerA', h);
      expect(gone.visited_place_names.map((r) => told(r, ['place_id'])), `the pack detached (${ctx.side})`).toEqual([
        { group_number: 1, at: 1, place_name: 'The Reed Gate', place_number: null, kind: null, above: [] },
        { group_number: 1, at: 2, place_name: 'The Bell Cellar', place_number: null, kind: null, above: [] },
      ]);
      // What is the campaign's own stays: the words the group was shown (its own copy, #1657) and the map the GM shared.
      for (const name of ['scene_place_rows', 'map_for_players'] as const) expect(gone[name], `the campaign's own, ${name} (${ctx.side})`).toEqual(beside[name]);
      for (const name of ['place_card_for_players', 'knowledge_for_players', 'place_rules_for_players', 'encounter_check_for_players'] as const) expect(gone[name], `and nothing else of it, ${name} (${ctx.side})`).toEqual([]);
    },
  },
];
