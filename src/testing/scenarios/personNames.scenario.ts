// A person of a pack whose printed name is a secret (#2058, spb-2; docs/07-content-packs.md §5, `playerView.name`; hard
// rule 5): what players read when the GM shows them as a mentor, and when the party meets them. The person's box is in
// bookRowShows.scenario.ts (bookRowCases.ts), a hook's giver in sentHooks.scenario.ts. Names invented.
import { expect } from 'vitest';
import { loadCampaignPacksAndEntries } from '../../app/campaignSetting.ts';
import { metCardParts } from '../../app/placeMeet.ts';
import { addToPartyXp } from '../../modules/characters/partyXp.ts';
import { hideMentor, markMentor, showMentor } from '../../modules/characters/levelUpData.ts';
import { loadShownMentors } from '../../modules/characters/trainingData.ts';
import { loadShownBookRows, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { meetEncounter, type MeetPiece } from '../../modules/expedition/encounterPlay.ts';
import { otherSideName } from '../../modules/expedition/encounterSequence.ts';
import { answerSurprise } from '../../modules/expedition/encounterSteps.ts';
import { attachPack, moveSettingRules } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021621_scene_2058_person_box.sql';
/** `private.encounter_players_name` as #2164 has it since. */
const MET_NAME = 'private.encounter_players_name (in supabase/migrations/20261226021640_scene_2164_met_name.sql)';
const mirrors = (rule: string) => ({ rule: `${rule}, private.pack_being, private.players_alias, private.person_shown_name in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/hidden-canary.test.ts' });

/** The printed name, which no player may read. */
const SECRET = 'Isolde the drowned queen';
const VEILED = 'The veiled traveller';

const ISOLDE = { id: 'npc-isolde', name: SECRET, shortName: 'Isolde', replaces: ['npc-isolde-old'], playerView: { name: VEILED, description: 'She never lifts her veil.' } };
const PELL = { id: 'npc-pell', name: 'Pell Rushcutter', playerView: { description: 'Wet to the knees.' } };
const PEOPLE = [
  ISOLDE,
  { id: 'npc-odd', name: 'Isolde by number', playerView: { name: 7 } },
  { id: 'npc-whole', name: 'Isolde kept whole', gmOnly: true },
  { id: 'npc-nameless', name: 'Isolde unnamed', gmOnly: ['name'] },
  PELL,
];

const CREATURES = [
  { id: 'sb-king', name: 'Isolde’s drowned king', shortName: 'The king of Isolde', playerView: { name: 'A pale rider' }, hp: '9d8', fields: { Armour: '3' } },
  { id: 'sb-prince', name: 'Isolde’s prince', playerView: { name: ['A rider'] }, hp: '3d8', fields: { Armour: '5' } },
  { id: 'sb-hound', name: 'Weir hound', shortName: 'Weir hounds', hp: '2d8', fields: { Armour: '7' } },
  { id: 'sb-kept', name: 'Isolde’s bell (cracked), the second', shortName: 'The bell of Isolde', gmOnly: ['shortName'], playerView: { name: 'A \\1 shape' }, hp: '1d8', fields: { Armour: '9' } },
  { id: 'sb-short', name: 'Isol', playerView: { name: 'A grey shape in the reeds' }, hp: '1d8', fields: { Armour: '9' } },
  { id: 'sb-nameless', name: 'Isolde’s shade', gmOnly: ['name'], hp: '1d8', fields: { Armour: '9' } },
];
/** The creatures of the other pack in play. */
const FAR_CREATURES = [
  { id: 'sb-far', name: 'Isolde’s swan', playerView: { name: 'A white bird' }, hp: '1d8', fields: { Armour: '8' } },
  { id: 'sb-hound', name: 'Isolde’s other hound', playerView: { name: 'Another hound' }, hp: '1d8', fields: { Armour: '8' } },
];
const boxOf = (id: string, title: string, statBlockId: string) => ({ id, title, box: [{ p: 'It waits.' }, { statLine: 'Armour 8', statBlockId }] });
const BOXES = [boxOf('swan', 'Isolde’s swan', 'sb-far'), boxOf('hound', 'Weir hound', 'sb-hound'), boxOf('shade', 'Isolde’s shade', 'sb-nameless')];

function packOf(id: string, version: string, npcs: readonly Record<string, unknown>[]): ReadPack {
  const read = readPackJson(
    JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id, name: `The pack ${id}`, version, kind: 'adventure' }, npcs, statBlocks: id === 'the-sluice' ? CREATURES : id === 'the-weir' ? FAR_CREATURES : [{ id: 'sb-white', name: 'Grey swan', replaces: ['sb-far'], hp: '1d8', fields: { Armour: '8' } }], locations: [{ id: 'sluice', name: 'The Sluice House', type: 'location', gm: { text: { blocks: BOXES } } }] }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with the pack in play, Wren (Player A's), and the party at the sluice. */
async function atTheSluice(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign();
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: packOf('the-sluice', '1.0.0', PEOPLE) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const sluice = await ctx.build.place(campaign, { name: 'The Sluice House', pack_id: packId, pack_entry_id: 'sluice' });
  await ctx.build.visit(sluice);
  const mentors = async () => ((await ctx.read('playerA', (db) => loadShownMentors(db, campaign.id))) ?? []).map((m) => m.name).sort();
  return { campaign, packId, sluice, mentors };
}

export const scenarios: Scenario[] = [
  {
    // Purpose: the GM's device sends the printed name; the row, and so every player's read, holds the name for players,
    // by an old id and when shown again too. A person without one keeps the name sent. One whose name players can't be
    // given is refused, as their box is. An Undo puts back a mentor as they were, whatever the pack says since.
    says: "a mentor whose printed name is a secret is shown under the pack's name for players, and one whose name players can't be given is not shown at all",
    mirrors: mirrors('private.mentor_players_name'),
    async run(ctx) {
      const { campaign, packId, mentors } = await atTheSluice(ctx);
      const show = (entryId: string, name: string) => ctx.as('gm', showMentor, { campaignId: campaign.id, person: { packId, entryId }, words: { name, classes: 'any', level: 5, trainsTo: null, place: '' } });

      await ctx.as('gm', hideMentor, { mentor: await show('npc-isolde', SECRET) });
      const again = await show('npc-isolde', SECRET);
      expect(again.name, `the mentor's row, shown again (${ctx.side})`).toBe(VEILED);
      await show('npc-isolde-old', SECRET);
      await show('npc-pell', PELL.name);
      for (const id of ['npc-odd', 'npc-whole', 'npc-nameless']) {
        await expect(show(id, `Isolde, ${id}`), `${id} (${ctx.side})`).rejects.toThrow("The pack keeps this person's name from players.");
      }
      expect(await mentors(), `what Player A reads (${ctx.side})`).toEqual([PELL.name, VEILED, VEILED]);

      // Marking is the GM's alone: one whose name players can't be given may be marked, and stays unseen.
      const words = { name: 'Isolde kept whole', classes: 'any' as const, level: 5, trainsTo: null, place: '' };
      await ctx.as('gm', markMentor, { campaignId: campaign.id, person: { packId, entryId: 'npc-whole' }, words });
      expect(await mentors(), `one marked (${ctx.side})`).toEqual([PELL.name, VEILED, VEILED]);

      // The pack's next version has another name for players: shown again, the row takes it. The one after has a name that
      // can't be read, and the Undo of that show still puts back the name the row had.
      const next = (version: string, name: unknown) => ctx.as('gm', updatePack, { packId, ownerUserId: ctx.who('gm').userId, pack: packOf('the-sluice', version, [{ ...ISOLDE, playerView: { name } }, PELL]) });
      await next('1.1.0', 'A grey traveller');
      expect((await show('npc-isolde', SECRET)).name, `shown again, renamed (${ctx.side})`).toBe('A grey traveller');
      await next('1.2.0', 7);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'mentors', id: again.id }, 'mentor.show') });
      expect(await mentors(), `that show undone (${ctx.side})`).toEqual([PELL.name, VEILED, VEILED]);
      expect(leaksIn((await logRead(ctx, 'playerA', campaign.id)).all, ['Isolde']), `Player A's log (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: players read an encounter's surprise, distance and initiative with the other side's name in them (docs/03,
    // "An encounter's lines"). One person or one creature alone: the name for players, whatever the GM's device sent; "The
    // others" where players can't be given one. Two kinds, or one with no such name: the words sent. The place's own pack
    // is asked first: another pack's person of the same id, with a name for players, changes nothing. A card that doesn't
    // say who is met: whoever goes by the name sent.
    says: "a player reads an encounter's line with the name for players of the person or creature in it, never the printed name",
    mirrors: mirrors(MET_NAME),
    async run(ctx) {
      const { campaign, sluice } = await atTheSluice(ctx);
      const weir = packOf('the-weir', '1.0.0', [
        { id: 'npc-pell', name: 'Another Pell', playerView: { name: 'A stranger' } },
        { id: 'npc-far', name: 'Isolde from afar', playerView: { name: 'A far traveller' } },
      ]);
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: weir }) });
      const met: Array<[why: string, pieces: MeetPiece[], sent: string, reads: string]> = [
        ['the person alone', [{ npcId: 'npc-isolde' }], 'Isolde', VEILED],
        ['the person twice', [{ npcId: 'npc-isolde' }, { npcId: ' npc-isolde ' }], 'Isolde', VEILED],
        ['the person by an old id', [{ npcId: 'npc-isolde-old' }], 'Isolde', VEILED],
        ["another pack's person", [{ npcId: 'npc-far' }], 'Isolde from afar', 'A far traveller'],
        ["a person whose name for players isn't words", [{ npcId: 'npc-odd' }], 'Isolde by number', 'The others'],
        ['a person the pack keeps whole for the GM', [{ npcId: 'npc-whole' }], 'Isolde kept whole', 'The others'],
        ['a person whose name the pack keeps for the GM', [{ npcId: 'npc-nameless' }], 'Isolde unnamed', 'The others'],
        ['a person with no name for players', [{ npcId: 'npc-pell' }], PELL.name, PELL.name],
        ['two people', [{ npcId: 'npc-isolde' }, { npcId: 'npc-pell' }], 'The others', 'The others'],
        ['a person and a creature', [{ npcId: 'npc-isolde' }, { statBlockId: 'sb-hound' }], 'The others', 'The others'],
        ['a creature with a name for players', [{ statBlockId: 'sb-king', count: 1 }], 'Isolde’s king', 'A pale rider'],
        ["a creature whose name for players isn't words", [{ statBlockId: 'sb-prince' }], 'Isolde’s prince', 'The others'],
        ['a creature whose name the pack keeps for the GM', [{ statBlockId: 'sb-nameless' }], 'Isolde’s shade', 'The others'],
        ['a creature with no name for players', [{ statBlockId: 'sb-hound' }], 'Weir hounds', 'Weir hounds'],
        // The GM's device leaves out whom it doesn't find, and names the one left.
        ['a person, and a creature no pack has', [{ npcId: 'npc-isolde' }, { statBlockId: 'bog-lurker' }], ' isolde ', VEILED],
        ['a creature by its short name, with one no pack has', [{ statBlockId: 'sb-king' }, { npcId: 'npc-gone' }], 'The King of Isolde', 'A pale rider'],
        ['a creature by a short name the pack keeps for the GM', [{ statBlockId: 'sb-kept' }, { npcId: 'npc-gone' }], 'The bell of Isolde', 'A \\1 shape'],
      ];
      for (const [why, pieces, otherName, reads] of met) {
        const card = await ctx.as('gm', meetEncounter, { campaignId: campaign.id, placeId: sluice.id, pieces });
        await ctx.as('gm', answerSurprise, { campaignId: campaign.id, encounterId: String(card.id), run: 1, otherName, answer: 'others' });
        const [answer] = await ctx.stored('encounter_answers', { encounter_id: card.id });
        expect(answer!.other_name, `${why} (${ctx.side})`).toBe(reads);
      }
      const { all, events } = await logRead(ctx, 'playerA', campaign.id);
      expect(events.filter((e) => e.type === 'encounter.surprise'), `Player A reads the lines (${ctx.side})`).toHaveLength(met.length);
      expect(leaksIn(all, ['Isolde', 'isolde', VEILED, 'A stranger']), `Player A's log (${ctx.side})`).toEqual([VEILED]);
    },
  },
  {
    // Purpose (#2164): an adventure and the setting under it, or above it, may each have a creature with one id, and one may
    // stand for an old id of the other's. The GM's device names the creature its card shows, by the packs' order, and the
    // answer holds the name for players of that same creature, whichever pack stands first. Of two that go by one printed
    // name, the one with a name for players counts. A name that none of them goes by any more (the pack was updated) is
    // read by the id; an id may name its pack (#2126); a short name kept for the GM gives the plain name.
    says: "an encounter's line names the creature the GM met where two packs have one id, in both orders of the packs",
    mirrors: { rule: 'private.encounter_players_name, private.goes_by in supabase/migrations/20261226021640_scene_2164_met_name.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
      const attach = async (id: string, statBlocks: Record<string, unknown>[], locations: Record<string, unknown>[] = []) => {
        const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id, name: `The pack ${id}`, version: '1.0.0', kind: 'adventure' }, statBlocks: statBlocks.map((s) => ({ hp: '1d8', fields: { Armour: '8' }, ...s })), locations }));
        if (!read.ok) throw new Error(read.message);
        const packId = await ctx.as('gm', importPack, { pack: read.pack });
        await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
        return packId;
      };
      const road = await attach(
        'reed-road',
        [
          { id: 'sb-heron', name: 'Bank heron' },
          { id: 'sb-marsh', name: 'Marsh gull', replaces: ['sb-gull'] },
          { id: 'sb-lord', name: 'Isolde’s heron lord', playerView: { name: 'A tall shape' } },
          { id: 'sb-wolf', name: 'Isolde’s wolf' },
          { id: 'sb-twin', name: 'Isolde’s gull' },
          { id: 'sb-hound', name: 'Weir hound', shortName: 'Isolde’s pack', gmOnly: ['shortName'] },
        ],
        [{ id: 'the-weir', name: 'The Weir', type: 'location' }],
      );
      await attach('fen-rules', [
        { id: 'sb-heron', name: 'Isolde’s heron', shortName: 'Isolde’s herons', playerView: { name: 'White birds' } },
        { id: 'sb-gull', name: 'Isolde’s gull', playerView: { name: 'A grey bird' } },
        { id: 'sb-lord', name: 'Heron lord' },
        { id: 'sb-wolf', name: 'Isolde’s wolf', playerView: { name: 'A lean shadow' } },
      ]);
      const weir = await ctx.build.place(campaign, { name: 'The Weir', pack_id: road, pack_entry_id: 'the-weir' });
      await ctx.build.visit(weir);
      const answered = async (id: string, otherName: string) => {
        const card = await ctx.as('gm', meetEncounter, { campaignId: campaign.id, placeId: weir.id, pieces: [{ statBlockId: id }] });
        await ctx.as('gm', answerSurprise, { campaignId: campaign.id, encounterId: String(card.id), run: 1, otherName, answer: 'others' });
        return (await ctx.stored('encounter_answers', { encounter_id: card.id }))[0]!.other_name;
      };
      const ids = ['sb-heron', 'sb-gull', 'sb-lord', 'sb-wolf'];
      const names = async () => {
        const read = (await ctx.read('gm', (db) => loadCampaignPacksAndEntries(db, null, campaign.id)))!;
        const out: unknown[] = [];
        for (const id of ids) out.push(await answered(id, otherSideName(metCardParts([{ statBlockId: id }], read).others)));
        return { first: read.packs[0]!.packId === road ? 'road' : 'rules', names: out };
      };
      const before = await names();
      const links = await ctx.stored('campaign_packs', { campaign_id: campaign.id });
      await ctx.as('gm', moveSettingRules, { campaignId: campaign.id, campaignPackId: String(links.find((l) => (l.pack_id === road) === (before.first !== 'road'))!.id), direction: 'up' });
      const orders = [before, await names()].sort((a, b) => a.first.localeCompare(b.first));
      expect(orders, ctx.side).toEqual([
        { first: 'road', names: ['Bank heron', 'A grey bird', 'A tall shape', 'A lean shadow'] },
        { first: 'rules', names: ['White birds', 'A grey bird', 'Heron lord', 'A lean shadow'] },
      ]);
      const others: Array<[why: string, id: string, sent: string, reads: string]> = [
        ['an old name of the one in the place’s pack', 'sb-lord', 'Isolde’s old name', 'A tall shape'],
        ['an old name of the one in the other pack', 'sb-heron', 'Isolde’s old name', 'White birds'],
        ['an id with its pack', 'fen-rules:sb-heron', 'Isolde’s herons', 'White birds'],
        ['an id with its pack, and an old name', 'fen-rules:sb-heron', 'Isolde’s old name', 'White birds'],
        ['an id with its pack, of a plain creature', 'reed-road:sb-heron', 'Bank heron', 'Bank heron'],
        ['a plain creature with the name of another that has one for players', 'reed-road:sb-twin', 'Isolde’s gull', 'Isolde’s gull'],
        ['another creature’s name, before the one with the id', 'sb-heron', 'Isolde’s gull', 'A grey bird'],
        ['a short name kept for the GM', 'sb-hound', 'Isolde’s pack', 'Weir hound'],
        ['the plain name of one with a kept short name', 'sb-hound', 'Weir hound', 'Weir hound'],
        ['a kept short name, on a card that names nobody the packs have', 'sb-none', 'Isolde’s pack', 'Weir hound'],
      ];
      for (const [why, id, sent, reads] of others) expect(await answered(id, sent), `${why} (${ctx.side})`).toBe(reads);
      const { all } = await logRead(ctx, 'playerA', campaign.id);
      expect(leaksIn(all, ['Isolde’s heron', 'Isolde’s wolf', 'Isolde’s old name', 'Isolde’s pack']), `Player A's log (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: a creature's box may name a stat block of another pack in play; its name for players is the title there
    // too. The place's own pack is asked first, so another pack's creature of the same id changes nothing. Of the others,
    // the one with that id stands before one that only replaced it in a pack above it, here and in an encounter. One whose
    // name the pack keeps for the GM gives no title.
    says: "a shown creature's box is titled with the name for players of a creature from another pack too",
    mirrors: mirrors(`private.place_row_words, ${MET_NAME}`),
    async run(ctx) {
      const { campaign, sluice } = await atTheSluice(ctx);
      for (const id of ['the-weir', 'the-mere']) await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: packOf(id, '1.0.0', []) }) });
      const card = await ctx.as('gm', meetEncounter, { campaignId: campaign.id, placeId: sluice.id, pieces: [{ statBlockId: 'sb-far' }] });
      await ctx.as('gm', answerSurprise, { campaignId: campaign.id, encounterId: String(card.id), run: 1, otherName: 'Isolde’s swan', answer: 'others' });
      const [answer] = await ctx.stored('encounter_answers', { encounter_id: card.id });
      expect(answer!.other_name, `the swan met (${ctx.side})`).toBe('A white bird');
      for (const rowId of ['swan', 'hound', 'shade']) await ctx.as('gm', showBookRow, { campaignId: campaign.id, placeId: sluice.id, group: 1, rowId });
      const [place] = (await ctx.read('playerA', (db) => loadShownBookRows(db, campaign.id))) ?? [];
      expect(place!.rows.map((r) => ('title' in r.block ? r.block.title : r.block)).sort(), `the titles Player A reads (${ctx.side})`).toEqual(['A white bird', 'Weir hound', null].sort());
    },
  },
  {
    // Purpose: every member reads a line of foes' XP, in the row and in the log, and the GM's device words it by the
    // printed names. A creature with a name for players stands there under that one: whole names only, more than one kind,
    // a name with marks in it, a name the device cut short at the line's limit. The other names, and a line from another
    // source, stay as sent.
    says: "the party's XP line for beaten foes gives a creature's name for players, never the printed one",
    mirrors: mirrors('private.foes_players_names'),
    async run(ctx) {
      const { campaign } = await atTheSluice(ctx);
      const filler = `${'Bog lurker, '.repeat(15)}Fen toad`;
      const lines: Array<[why: string, source: string, what: string, reads: string]> = [
        ['one', 'foes', 'Isolde’s drowned king', 'A pale rider'],
        ['more kinds, with counts', 'foes', 'Weir hound ×2, Isolde’s drowned king ×3, Isolde’s bell (cracked), the second', 'Weir hound ×2, A pale rider ×3, A \\1 shape'],
        ["one whose name for players isn't words", 'foes', 'Isolde’s prince ×2', 'The others ×2'],
        ['a longer name with the printed one in it', 'foes', 'Weir hound of Isolde’s drowned kingdom', 'Weir hound of Isolde’s drowned kingdom'],
        ['one whose name the pack keeps for the GM', 'foes', 'Isolde’s shade, Fen toad', 'The others, Fen toad'],
        ['cut short', 'foes', `${filler}, Isolde’s…`, `${filler}, …`],
        ['cut just after the name’s comma', 'foes', 'Fen toad, Isolde’s drowned king,…', 'Fen toad, A pale rider,…'],
        ['longer with the name for players than the line’s limit', 'foes', `${filler}, Isol`, `${filler}, A grey sh…`],
        ['the GM’s own words', 'gm', 'Isol', 'Isol'],
      ];
      for (const [why, source, what, reads] of lines) {
        const line = await ctx.as('gm', addToPartyXp, { campaignId: campaign.id, source, amount: 5, what });
        expect(line.what, `${why} (${ctx.side})`).toBe(reads);
      }
      const { all } = await logRead(ctx, 'playerA', campaign.id);
      expect(leaksIn(all, ['Isolde’s drowned king ', 'Isolde’s drowned king"', 'Isolde’s prince', 'Isolde’s drowned king,', 'Isolde’s bell', 'Isolde’s shade', 'Isolde’s…', 'A pale rider']), `Player A's log (${ctx.side})`).toEqual(['A pale rider']);
    },
  },
];
