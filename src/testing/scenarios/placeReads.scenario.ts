// The players' reads of a place follow the GM's new eyes (#1924; docs/specs/scene-build.md, SB3, SB8, SB14; rgs-2, srp-9,
// pts-15, mc-51; hard rule 5). The first scenario is the leak: a player reads every read of the place and the whole Scene,
// and finds no word, id or count of what is not shown, no place not visited, no replaced encounter rule, nothing the GM
// keeps, nothing of the other group's. The rest: arrival, a row shown and hidden, a shared section, the encounter rule's
// case table (src/testing/encounterRuleCases.ts), and the list of the places visited. The pack is imported by the GM
// through the app; every name is invented.
import { expect } from 'vitest';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { setKnowledgeShare } from '../../modules/expedition/placeKnowledge.ts';
import { addPiece, setPlace, showPiece } from '../../modules/expedition/placePlay.ts';
import { setRuleEye } from '../../modules/expedition/placeRules.ts';
import { attachPack, detachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { ENCOUNTER_RULE_CASES, encounterCaseEntry } from '../encounterRuleCases.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223235000_reads_1924_new_eyes.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/reads-1924-new-eyes.test.ts' });

function heronPack(locations: Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'heron-stair', name: 'Heron stair', version: '1.0.0', kind: 'adventure' }, locations }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const check = (extra: Row = {}): Row => ({ replacesScheduled: true, chance: { die: 'd6', on: [1] }, ...extra });
const said = (id: string, name: string, extra: Row = {}): Row => ({ id, name, text: `${name}, told whole.`, ...extra });
const row = (id: string, p: string): Row => ({ id, p });

/** A fen with a shrine in it; the hut stands alone, with nothing in it to hide. */
const heron = (): Row[] => [
  { id: 'fen', name: 'The Grey Fen', type: 'region', rules: [said('fen-walkers', 'Fen walkers', { encounter: true }), said('fen-fog', 'Fen fog')] },
  { id: 'shrine', name: 'The Drowned Shrine', type: 'area', parentId: 'fen', playerView: { name: 'A sunken roof' }, gm: { sections: [{ heading: 'The old bell', text: 'It rang for the drowned.' }] }, rules: [said('shrine-hush', 'Shrine hush'), said('shrine-count', 'Shrine count', { gmOnly: true })] },
  {
    id: 'gate',
    name: 'The Reed Gate',
    type: 'location',
    key: '1',
    parentId: 'shrine',
    encounterCheck: check(),
    gm: { text: { blocks: [row('posts', 'Two posts lean together.'), row('knife', 'A knife is stuck in the mud.')] }, sections: [{ heading: 'The gate keeper', text: 'Nobody has kept it for years.' }] },
    rules: [said('gate-knocks', 'Gate knocks', { encounter: true }), said('gate-mud', 'Gate mud'), said('gate-toll', 'Gate toll')],
  },
  { id: 'cellar', name: 'The Bell Cellar', type: 'location', key: '2', parentId: 'shrine', gm: { text: { blocks: [row('bell', 'A cracked bell hangs low.')] } } },
  { id: 'crypt', name: 'The Salt Crypt', type: 'location', key: '3', parentId: 'shrine', gm: { text: { blocks: [row('salt', 'Salt crusts every lid.')] } } },
  { id: 'hut', name: 'The Eel Hut', type: 'location', key: '4', gm: { text: { blocks: [row('nets', 'Nets dry on a line.')] } } },
];

interface Heron {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  place(entryId: string, values?: { pack_key?: string }): Promise<PlaceHandle>;
}

/** A campaign with the pack, Wren (Player A's) and Ash (Player B's), both in the party. */
async function atTheHeron(ctx: ScenarioContext, locations: Row[] = heron()): Promise<Heron> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: heronPack(locations) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const place = (entryId: string, values = {}) => {
    const entry = locations.find((l) => l.id === entryId)!;
    return ctx.build.place(campaign, { name: String(entry.name), pack_id: packId, pack_entry_id: entryId, ...(entry.parentId ? { pack_parent_id: String(entry.parentId) } : {}), ...(entry.key ? { pack_key: String(entry.key) } : {}), ...values });
  };
  return { campaign, packId, wren, ash, place };
}

/** A group comes to a place, each arrival a second after the one before: the reads take the newest. */
let arrivals = 0;
const arrive = (ctx: ScenarioContext, place: PlaceHandle, values: { group_number?: number } = {}) => ctx.build.visit(place, { created_at: new Date(Date.UTC(2026, 10, 1) + ++arrivals * 1000).toISOString(), ...values });
const apart = (ctx: ScenarioContext, h: Heron) => ctx.as('playerB', chooseGroup, { character: { id: h.ash.id, campaignId: h.ash.campaignId, ownerUserId: h.ash.ownerId }, group: null });
const rowOf = (h: Heron, place: PlaceHandle, rowId: string, group = 1) => ({ campaignId: h.campaign.id, placeId: place.id, group, rowId });
const show = (ctx: ScenarioContext, h: Heron, place: PlaceHandle, rowId: string, group = 1) => ctx.as('gm', showBookRow, rowOf(h, place, rowId, group));
const share = (ctx: ScenarioContext, h: Heron, entryId: string, on = true, group = 1) => ctx.as('gm', setKnowledgeShare, { campaignId: h.campaign.id, group, packId: h.packId, entryId, sectionAt: 0, share: on });

const READS = ['place_card_for_players', 'knowledge_for_players', 'place_rules_for_players', 'visited_place_names', 'scene_place_rows', 'encounter_check_for_players', 'map_for_players'] as const;
type Reads = Record<(typeof READS)[number], Row[]>;

/** Every read of a place as this person gets it, each on its own, and the whole Scene. */
async function everything(ctx: ScenarioContext, who: Who, h: Heron, asPlayer?: Who): Promise<Reads & { scene: { parts?: Record<string, unknown> }; all: string }> {
  const args = { campaign: h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) };
  return ctx.read(who, async (db) => {
    const reads: Partial<Reads> = {};
    for (const name of READS) reads[name] = ((await db.rpc(name, args)).data ?? []) as Row[];
    const scene = (await db.rpc('scene_for_players', args)).data as { parts?: Record<string, unknown> };
    return { ...(reads as Reads), scene, all: readText([reads, scene]) };
  });
}
const cardKinds = (reads: Reads) => reads.place_card_for_players.map((r) => [r.kind, r.name]);
/** A row without these columns: the ones a scenario checks elsewhere. */
const told = (row: Row, without: string[]): Row => Object.fromEntries(Object.entries(row).filter(([column]) => !without.includes(column)));
const ruleNames = (reads: Reads) => reads.place_rules_for_players.map((r) => r.name);

/** What no player may find while it is not shown: names, words, and the pack's own ids. */
const SHRINE = ['Grey Fen', 'Drowned Shrine', 'sunken roof', '"fen"', '"shrine"'];
const GATE_ROWS = ['Two posts', 'knife', '"posts"', '"knife"'];
const RULES = ['Fen walkers', 'Fen fog', 'Shrine hush', 'Shrine count', 'Gate knocks', 'Gate mud', 'Gate toll', 'fen-', 'shrine-', 'gate-'];
const KNOWLEDGE = ['old bell', 'rang for', 'gate keeper', 'kept it for years'];
const ELSEWHERE = ['Bell Cellar', 'cracked bell', 'Salt Crypt', 'Salt crusts', '"cellar"', '"crypt"', '"gate"'];

export const scenarios: Scenario[] = [
  {
    says: "a player's reads of a place hold its name and number on arrival and nothing that tells of rows, rules or places above it; then only what is shown to their own group, never a replaced encounter rule, a rule the GM keeps or shut, or a place not visited",
    mirrors: mirrors('public.place_card_for_players, public.knowledge_for_players, public.place_rules_for_players, public.visited_place_names, public.scene_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const gate = await h.place('gate');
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
      expect(leaksIn(a.all, ['Drowned Shrine', 'Fen walkers', 'Shrine count', 'Gate toll', 'knife', ...KNOWLEDGE, ...ELSEWHERE, 'fen-', 'shrine-', 'gate-', '"posts"', '"fen"', '"shrine"', cellar.id, crypt.id]), `nothing not shown (${ctx.side})`).toEqual([]);
      const parts = a.scene.parts!;
      for (const name of READS) expect(parts[name], `the Scene's part ${name} is the read itself (${ctx.side})`).toEqual(a[name]);

      // The other group and an outsider get nothing of it; the GM as a player gets that player's; a player as another, none.
      expect(leaksIn((await everything(ctx, 'playerB', h)).all, ['Two posts', 'Reed Gate', ...RULES, ...SHRINE, gate.id]), `Player B still (${ctx.side})`).toEqual([]);
      const viewed = await everything(ctx, 'gm', h, 'playerA');
      for (const name of READS) expect(viewed[name], `the GM as Player A, ${name} (${ctx.side})`).toEqual(a[name]);
      const asked = await everything(ctx, 'playerB', h, 'playerA');
      for (const name of READS) expect(asked[name], `Player B as Player A, ${name} (${ctx.side})`).toEqual([]);
      const outside = await everything(ctx, 'outsider', h);
      for (const name of READS) expect(outside[name], `an outsider, ${name} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'one row shown brings the rules, the trail and the check with no old piece shown; hidden again they go, and an arrival undone takes the name too',
    mirrors: mirrors('private.place_shown, public.place_card_for_players, public.place_rules_for_players, public.encounter_check_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const gate = await h.place('gate');
      await arrive(ctx, gate);
      const now = async () => {
        const reads = await everything(ctx, 'playerA', h);
        return { trail: cardKinds(reads).filter(([kind]) => kind === 'trail').length, rules: ruleNames(reads).length, check: reads.encounter_check_for_players.length, here: cardKinds(reads).filter(([kind]) => kind === 'here').length };
      };
      const bare = { trail: 0, rules: 0, check: 0, here: 1 };
      expect(await now(), `nothing shown (${ctx.side})`).toEqual(bare);
      const id = await show(ctx, h, gate, 'posts');
      const open = { trail: 2, rules: 5, check: 1, here: 1 };
      expect(await now(), `one row shown (${ctx.side})`).toEqual(open);

      // A second visit to a place already shown: it stays shown.
      await arrive(ctx, gate);
      expect(await now(), `the group comes back (${ctx.side})`).toEqual(open);

      await ctx.as('gm', hideBookRow, rowOf(h, gate, 'posts'));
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
    says: 'what an earlier group of the same number was shown at a place, a row or an old piece, opens nothing of it for the group that has the number now',
    mirrors: mirrors('private.place_shown, public.place_card_for_players, public.place_rules_for_players, public.visited_place_names'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const gate = await h.place('gate');
      const hut = await h.place('hut');
      const now = async () => {
        const b = await everything(ctx, 'playerB', h);
        return [cardKinds(b).map(([kind]) => kind), ruleNames(b).length, b.encounter_check_for_players.length, b.visited_place_names.find((r) => r.place_id === gate.id)?.above];
      };

      // Ash's group sees a row and an old piece of the gate, leaves for the hut, and is gone: Ash is back in the party.
      const first = await arrive(ctx, gate, { group_number: other });
      const lamp = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind: 'description', text: 'A lamp swings on a nail.' });
      expect(await now(), `nothing shown yet (${ctx.side})`).toEqual([['here'], 0, 0, []]);
      await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: first.id }, piece: { id: lamp } });
      expect((await now()).slice(1, 3), `the old piece alone (${ctx.side})`).toEqual([5, 1]);
      await show(ctx, h, gate, 'posts', other);
      expect((await now()).slice(1, 3), `both shown (${ctx.side})`).toEqual([5, 1]);
      await arrive(ctx, hut, { group_number: other });
      await ctx.as('gm', joinUp, { campaignId: h.campaign.id, together: true, from: other, into: 1 });

      // A new group takes the number, and comes to the gate for the first time. (The encounter check of the last place
      // shown still goes by the number's older visits, as before #1924: not asked here.)
      // The split itself writes a visit to nowhere, dated now, so this arrival is dated after it.
      expect(await apart(ctx, h), `the same number (${ctx.side})`).toBe(other);
      await ctx.build.visit(gate, { group_number: other, created_at: new Date(Date.now() + 60_000).toISOString() });
      const [kinds, rules, , above] = await now();
      expect([kinds, rules, above], `the new group at the gate (${ctx.side})`).toEqual([['here'], 0, []]);
    },
  },
  {
    says: "a section the GM shares comes as soon as the group is there, with no row shown and under the place's own name; taken back it goes, and the other group never reads it",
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
      expect(leaksIn((await everything(ctx, 'playerB', h)).all, KNOWLEDGE), `the other group (${ctx.side})`).toEqual([]);
      await share(ctx, h, 'shrine', false);
      expect(leaksIn((await everything(ctx, 'playerA', h)).all, KNOWLEDGE), `taken back (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "of the encounter rules up a place's chain players read the narrowest level's alone, whoever that level's rule or check is kept for, and nothing says that a wider one was replaced",
    mirrors: mirrors('public.place_rules_for_players, private.encounter_marks'),
    async run(ctx) {
      const idOf = (at: number, depth: number) => `case-${at}-${depth}`;
      const locations = ENCOUNTER_RULE_CASES.flatMap(({ chain }, at) =>
        chain.map((place, depth): Row => ({ id: idOf(at, depth), name: `Reach ${at} level ${depth}`, type: 'location', ...(depth + 1 < chain.length ? { parentId: idOf(at, depth + 1) } : {}), ...(depth === 0 ? { gm: { text: { blocks: [row('mark', 'A mark on the wall.')] } } } : {}), ...encounterCaseEntry(place) })),
      );
      const h = await atTheHeron(ctx, locations);
      const every = [...new Set(ENCOUNTER_RULE_CASES.flatMap((c) => c.chain.flatMap((p) => (p.rules ?? []).map((r) => r.name).filter(Boolean))))];
      for (const [at, { what, open }] of ENCOUNTER_RULE_CASES.entries()) {
        const place = await h.place(idOf(at, 0));
        await arrive(ctx, place);
        await show(ctx, h, place, 'mark');
        const rules = await ctx.read('playerA', async (db) => (await db.rpc('place_rules_for_players', { campaign: h.campaign.id })).data);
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
      expect(withArea[0]!.above, `the Area's own number (${ctx.side})`).toMatchObject([{ at: 6, name: 'The Grey Fen' }, { at: 5 }]);

      // The other group visited the cellar alone, with nothing shown to it: no sign of what the first group knows.
      await arrive(ctx, cellar, { group_number: other });
      expect(await list('playerB'), `the other group (${ctx.side})`).toEqual([{ ...cellarRow, at: 1, above: [] }]);
    },
  },
  {
    says: "a renamed place keeps its place in every read, a number the pack keeps for the GM is never sent, and a pack no longer attached sends a visited place's name alone",
    mirrors: mirrors('public.visited_place_names, public.place_card_for_players, private.place_number'),
    async run(ctx) {
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'cellar' ? { ...l, gmOnly: ['key'] } : l)));
      const [gate, cellar] = [await h.place('gate'), await h.place('cellar')];
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      const before = await everything(ctx, 'playerA', h);
      const renamed = heron().map((l) => (l.id === 'gate' ? { ...l, id: 'reed-gate', replaces: ['gate'] } : l.id === 'shrine' ? { ...l, id: 'sunk-shrine', replaces: ['shrine'] } : l.id === 'cellar' ? { ...l, gmOnly: ['key'] } : l));
      await ctx.as('gm', updatePack, { packId: h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(renamed) });
      const after = await everything(ctx, 'playerA', h);
      for (const name of ['place_card_for_players', 'place_rules_for_players', 'visited_place_names'] as const) expect(after[name], `${name} after a rename (${ctx.side})`).toEqual(before[name]);

      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      const hidden = await everything(ctx, 'playerA', h);
      expect(hidden.place_card_for_players.find((r) => r.kind === 'here'), `no number on the card (${ctx.side})`).toMatchObject({ name: 'The Bell Cellar', key: '' });
      expect(hidden.visited_place_names.map((r) => [r.place_name, r.place_number]), `nor in the list (${ctx.side})`).toEqual([['The Reed Gate', '1'], ['The Bell Cellar', null]]);

      const [link] = await ctx.stored('campaign_packs', { campaign_id: h.campaign.id, pack_id: h.packId });
      await ctx.as('gm', detachPack, { campaignId: h.campaign.id, campaignPackId: String(link!.id) });
      const gone = await everything(ctx, 'playerA', h);
      expect(gone.visited_place_names.map((r) => told(r, ['place_id'])), `the pack detached (${ctx.side})`).toEqual([
        { group_number: 1, at: 1, place_name: 'The Reed Gate', place_number: null, kind: null, above: [] },
        { group_number: 1, at: 2, place_name: 'The Bell Cellar', place_number: null, kind: null, above: [] },
      ]);
      expect([gone.place_card_for_players, gone.place_rules_for_players, gone.knowledge_for_players], `and nothing else of it (${ctx.side})`).toEqual([[], [], []]);
    },
  },
];
