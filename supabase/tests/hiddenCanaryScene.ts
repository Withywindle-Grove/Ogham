// The new Scene's secrets for the hidden-values canary (#1959; REVIEW.md, Rules pass; hidden-canary.test.ts). One steps
// function that ends with each secret kept, and one row a secret: what it is, who may read it, and where the GM finds it.
//
// A secret's mark is "Q7Z####", its number in SCENE_SECRETS, in the words or the id that must not travel. Three kinds of
// value can hold no such mark, and each has another that no chance makes:
//   * a value of a fixed list (a door's state, a region's switch, a way of exploring), or a row with no words: its id;
//   * the squares of a suggested path: squares of one column that nobody walks (SUGGESTED);
//   * how many of a treasure there are, a creature's hit points and how often a place's check falls due: a number of nine
//     digits, 99000 and the secret's own number (`numberMark`);
//   * what a drawn level hides (#1863): squares far from the edge that nothing else uses (hiddenCanaryDeep.ts).
// A level's read tells doors by where they stand, so S3 compares that answer as a whole. It tells no room (#2045): the
// number of a room entered is a mark of the fen's places ("Q7Y0015", hidden-canary.test.ts).
// Every name is invented.
import { showEntryPicture } from '../../src/app/showEntryPicture.ts';
import type { createAppRegistry } from '../../src/app/commandRegistry.ts';
import type { Command, CommandResult, CurrentUser } from '../../src/core/commands.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { loadBigMapLevels } from '../../src/modules/expedition/bigMap.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { addLevelGrid, placeParty, revealGrid, stepParty, type Square } from '../../src/modules/expedition/dungeonMaps.ts';
import { revealWay, setDoorState } from '../../src/modules/expedition/dungeonTurn.ts';
import { meetEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { chooseExploration } from '../../src/modules/expedition/exploration.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { endNight, startNight } from '../../src/modules/expedition/groupNights.ts';
import { destroyTreasure, giveOutside } from '../../src/modules/expedition/hoardUnits.ts';
import { doorsToSend, sendDoors } from '../../src/modules/expedition/levelDoors.ts';
import { hideMagicRow, showMagicRow } from '../../src/modules/expedition/magicItemRows.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { setPlace } from '../../src/modules/expedition/placePlay.ts';
import { loadScene } from '../../src/modules/expedition/play.ts';
import { putPictureAway } from '../../src/modules/expedition/pictureShows.ts';
import { setRegionSwitch } from '../../src/modules/expedition/placeRules.ts';
import { archiveHook, putNoticeAway } from '../../src/modules/expedition/playerMarks.ts';
import { writePlayerNotes } from '../../src/modules/expedition/playerNotes.ts';
import { hitByRule } from '../../src/modules/expedition/ruleHits.ts';
import { sendSceneSuggestion } from '../../src/modules/expedition/sceneSuggestions.ts';
import { sendHook } from '../../src/modules/library/callsToAdventure.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { addPackPicture } from '../../src/modules/library/packPictures.ts';
import { CISTERN_DOOR, HALL_AND_STORE, SIZE, STORE_DOOR, WALLS } from '../../src/testing/scenarios/gullTower.ts';
import { CREATION_SECRETS } from './hiddenCanaryCreation.ts';
import { DEEP_FIND, DEEP_SECRETS } from './hiddenCanaryDeep.ts';
import { checkEvery, LATER_SECRETS, numberMark } from './hiddenCanaryLater.ts';
import { must, type Person, type World } from './world.ts';

export type SceneReader = 'A' | 'B';
export interface SceneSecret {
  what: string;
  /** The players who may read it at the end; the GM reads every one. */
  told: readonly SceneReader[];
  /** The read that must tell it to each of them: the log may tell it too, and would hide that this one no longer does. */
  tells?: string;
  /** The only reads that may tell it to them; none named: any read. */
  by?: readonly string[];
  /** Reads that may not tell it to them, though others do. */
  never?: RegExp;
  /** One read of the GM's that holds it: proof that it is there to be found. */
  gm: string;
}

const mark = (n: number) => `Q7Z${String(n).padStart(4, '0')}`;
const idMark = (n: number) => mark(n).toLowerCase();

/** Each secret by its number, as it stands once the last step is done. */
export const SCENE_SECRETS: Record<number, SceneSecret> = {
  1: { what: 'the words of a book row never shown (#1657)', told: [], gm: 'table library_entries, column data' },
  2: { what: 'the words of a book row shown, then hidden (#1657)', told: [], gm: 'table place_row_shows, column words' },
  3: { what: 'the words of a book row whose show was undone (#1657)', told: [], gm: 'table place_row_shows, column words' },
  4: { what: "a magic item's real name, in a shown book row and on its item (#1657, #1665)", told: [], gm: 'table magic_items, column name' },
  5: { what: "a magic item's property never shown (#1665)", told: [], gm: 'function magic_item_rows' },
  6: { what: "a magic item's property shown, then hidden (#1665)", told: [], gm: 'table magic_row_shows, column words' },
  7: { what: 'whose picture was shown, by name (#1664)', told: [], gm: 'table picture_shows, column entry_name' },
  8: { what: 'whose picture was shown, by its id in the pack (#1664)', told: [], gm: 'table picture_shows, column entry_id' },
  9: { what: "a shown picture's path and title in the pack (#1664)", told: [], gm: 'function picture_eye' },
  10: { what: "the GM's way of exploring for a place (#1663)", told: [], gm: 'table exploration_choices, column id' },
  11: { what: 'a treasure destroyed (#1659)', told: [], gm: 'table place_units_gone, column name' },
  12: { what: 'who outside the party has a treasure (#1732)', told: [], gm: 'table place_units_gone, column given_to' },
  13: { what: 'a treasure given outside the party (#1732)', told: [], gm: 'table place_units_gone, column name' },
  14: { what: "the GM's own name of a place that has another for players, where a hook was sent (#1658)", told: [], gm: 'table places, column name' },
  15: { what: "player A's own Notes (#1658)", told: ['A'], tells: 'table player_notes', gm: 'table player_notes, column body' },
  16: { what: "player B's own Notes (#1658)", told: ['B'], tells: 'table player_notes', gm: 'table player_notes, column body' },
  17: { what: 'a hidden way, shown and hidden again, tied to its door (#1791)', told: [], gm: 'table level_door_ties, column ties' },
  18: { what: "a hidden way's words, shown and hidden again (#1791)", told: [], gm: 'table way_reveals, column label' },
  19: { what: "a blocked door's state and the state under the block (#1791)", told: [], gm: 'table door_states, column id' },
  20: { what: "a door's words in the GM's log (#1791)", told: [], gm: 'table door_states, column label' },
  21: { what: "the GM's words of a room shown on the map (#1791)", told: [], gm: 'table grid_reveals, column label' },
  22: { what: 'the number of a room not entered (#1791)', told: [], gm: 'table library_entries, column data' },
  23: { what: "the path player A suggested, with player B the caller (#1661)", told: ['A', 'B'], tells: 'function scene_suggestions_now', gm: 'table scene_suggestions, column path' },
  24: { what: 'the path player B, the caller, suggested (#1661)', told: ['B'], tells: 'function scene_suggestions_now', gm: 'table scene_suggestions, column path' },
  25: { what: "player A's suggestion, with player B the caller (#1661)", told: ['A', 'B'], tells: 'function scene_suggestions_now', gm: 'table scene_suggestions, column id' },
  26: { what: "player B the caller's suggestion (#1661)", told: ['B'], tells: 'function scene_suggestions_now', gm: 'table scene_suggestions, column id' },
  // A visited place's name shows on arrival (#1663, as ruled); that a hook was sent there does not (#1658).
  27: {
    what: 'the name for players of a visited place, told as where a hook was sent (#1658)',
    told: ['A', 'B'],
    tells: 'function visited_place_names',
    by: [
      ...['visited_place_names', 'place_card_for_players'].flatMap((read) => [`function ${read}`, `function scene_for_players, part ${read}`]),
      'function scene_now_for_players, part place_card_for_players', // The players' two small reads (#2318, #2336).
      'function scene_ways_for_players, part visited_place_names',
      'function places_to_suggest', // The same list, for a player's Suggest in a town (#2255).
    ],
    gm: 'table places, column players_name',
  },
  // The pack keeps for the GM which place the loft sits in; a rule of that place caught somebody there, once undone and
  // once not (#1957).
  28: { what: 'the id of a place that the pack keeps as the parent of this one (#1957)', told: [], gm: 'table rule_hits, column entry_id' },
  29: { what: 'the name of a place that the pack keeps as the parent of this one (#1957)', told: [], gm: 'table rule_hits, column place_name' },
  30: { what: 'the id of a rule of that parent, which caught somebody (#1957)', told: [], gm: 'table rule_hits, column rule_id' },
  31: { what: 'the name of a rule of that parent, which caught somebody (#1957)', told: [], gm: 'table rule_hits, column rule_name' },
  32: { what: 'the words of a book row shown and left shown (#1657)', told: ['A', 'B'], tells: 'function scene_place_rows', gm: 'table place_row_shows, column words' },
  33: { what: "a region's switch, encounters off (#1663)", told: [], gm: 'table place_rule_switches, column id' },
  34: { what: 'a notice player A put away (#1658)', told: ['A'], tells: 'table player_marks', gm: 'table player_marks, column about' },
  35: { what: 'a hook player A archived (#1658)', told: ['A'], tells: 'table player_marks', gm: 'table player_marks, column id' },
  36: { what: 'a picture player A put away (#1664)', told: ['A'], tells: 'table picture_put_aways', gm: 'table picture_put_aways, column id' },
  37: { what: 'how many of a treasure there are, a part of it given (#1659)', told: [], gm: 'table events, column after' },
  // Told to both players: proof that the reads of a picture and of a magic item's properties answer.
  38: { what: 'the words of a shown picture (#1664)', told: ['A', 'B'], tells: 'function shown_pictures', gm: 'table picture_shows, column alt' },
  // Told by the players' one read too (#1953).
  39: {
    what: "a magic item's property shown and left shown (#1665)",
    told: ['A', 'B'],
    tells: 'function magic_rows_shown',
    by: ['function magic_rows_shown', 'function scene_for_players, part magic_rows_shown'],
    gm: 'table magic_row_shows, column words',
  },
  40: { what: 'the hit points of a creature met at a place (#2010)', told: [], gm: 'table waiting_encounters, column pieces' },
  // 41 and up: the last tickets' secrets, with the steps that keep them (hiddenCanaryLater.ts).
  ...LATER_SECRETS,
  // 180 to 182: a character's coin, shopping and first spell book at creation (hiddenCanaryCreation.ts).
  ...CREATION_SECRETS,
};
/** How many feathers lie in the mill: nine digits, as a number can hold no mark (secret 37). */
const FEATHERS = numberMark(37);
/** A lurker's own hit points in the encounter met at the mill, a number too (secret 40). */
const LURKER_HP = numberMark(40);

/** Whether a reader may have a secret from a read. */
export const mayReadScene = (index: number, reader: string, where: string): boolean => {
  const secret = SCENE_SECRETS[index];
  return !!secret && secret.told.some((who) => reader.startsWith(`player ${who} `)) && (!secret.by || secret.by.includes(where)) && !secret.never?.test(where);
};

/** The squares of the two suggested paths: from the party's square on the plan's map, one up its column and one down. */
export const SUGGESTED: Record<'A' | 'B', Square[]> = { A: [[472, 305], [472, 304], [472, 303]], B: [[472, 307], [472, 308], [472, 309]] };
/** What finds a mark, a square of a suggested path, a number mark, or what is hidden on the drawn level (its secrets'
 *  numbers follow in `DEEP_SECRETS`); rows found by their id are in `SceneRun.rows`. */
const FIND = new RegExp(`Q7Z(\\d{4})|\\[472,30(?:([345])|([789]))\\]|(?<!\\d)99000(\\d{4})(?!\\d)|${DEEP_FIND}`, 'gi');

export interface SceneRun {
  /** The row ids that stand for a value of a fixed list, or for a whole row, each with its secret's number. */
  rows: Map<string, number>;
  /** The places with one book row left shown: the mill, the loft, then the byre and the hut (hiddenCanaryLater.ts). */
  places: string[];
  packId: string;
  gridId: string;
  /** The later secrets' pack and level, and the visit of their town ('' until then: hiddenCanaryLater.ts). */
  laterPackId: string;
  laterGridId: string;
  /** The level that the app draws ('' until then: hiddenCanaryDeep.ts). */
  deepGridId: string;
  town: string;
  /** Wren's thing with a table of its own ('' until then: hiddenCanaryLater.ts). */
  deck: string;
  /** The later secrets' town with a merchant in it (#2257; '' until then: hiddenCanaryLater.ts). */
  shopTown: string;
}

/** A whole row id, 8-4-4-4-12. */
const ROW_ID = /(?<![\da-f])[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}(?![\da-f])/gi;

/**
 * Each of the Scene's secrets that some text holds, with where in it. A number mark that lies inside a whole row id is
 * chance (an id that ended in "d990004410" failed S1 on 27 Dec 2026), so it is no hit; anywhere else it is one.
 */
export function sceneSecretsIn(text: string, run: Pick<SceneRun, 'rows'>): { index: number; at: number }[] {
  const marks = [...text.matchAll(FIND)];
  const ids = marks.some((m) => m[4]) ? [...text.matchAll(ROW_ID)].map((id) => ({ from: id.index, to: id.index + id[0].length })) : [];
  const byChance = (m: RegExpExecArray) => !!m[4] && ids.some(({ from, to }) => from <= m.index && m.index + m[0].length <= to);
  const found = marks.filter((m) => !byChance(m)).map((m) => ({ index: m[1] ? Number(m[1]) : m[2] ? 23 : m[3] ? 24 : m[4] ? Number(m[4]) : DEEP_SECRETS[m.slice(5).findIndex(Boolean)]!, at: m.index }));
  for (const [id, index] of run.rows) if (text.includes(id)) found.push({ index, at: text.indexOf(id) });
  return found;
}

/** What the canary's own file gives the steps: its world, its people, and a command that must succeed. */
export interface SceneTools {
  world: World;
  registry: ReturnType<typeof createAppRegistry>;
  userOf(person: Person): Promise<CurrentUser>;
  did<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O>;
  /** The same, for a command that may be refused. */
  as<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<CommandResult<O>>;
  /** Asks the players' functions while the party stands at a place: most send only the place a group is at now. */
  sweepHere(place: string): Promise<void>;
}
/** A secret condition of the canary's own (`statusWords`). */
export type SecretCondition = { id: string; name: string; notes: string };

const refOf = (person: Person, id: string, campaignId: string): CharacterRef => ({ id, campaignId, ownerType: 'user', ownerUserId: person.id, approval: 'approved', archived: false });

/** The creature whose picture is shown, as the GM's eye asks for it (`picture_eye`). */
export const LURKER = `lurker-${idMark(8)}`;
/** The loft's parent, whose rule catches somebody in the loft. */
const VAULT = {
  id: `cm-vault-${idMark(28)}`,
  name: `The Heron Vault ${mark(29)}`,
  type: 'area',
  mode: 'dungeon',
  rules: [{ id: `beam-${idMark(30)}`, name: `The low beam ${mark(31)}`, text: 'Save or duck.' }],
};

function scenePack(conditions: readonly SecretCondition[]) {
  const travel = { value: 1, unit: 'turn' };
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'canary-gull-mill', name: 'Canary Gull Mill', version: '1.0.0', kind: 'adventure' },
      conditions: conditions.map((c) => ({ ...c, appearsAs: 'Restless', gmOnly: ['name', 'notes'] })),
      statBlocks: [{ id: LURKER, name: `Mill lurker ${mark(7)}`, imageId: `art-${idMark(9)}` }],
      images: [{ id: `art-${idMark(9)}`, file: `art/${idMark(9)}.webp`, type: 'art', title: mark(9), alt: `A hunched shape under duckweed, ${mark(38)}.`, visibility: 'revealable' }],
      items: [{ id: 'cm-key', name: 'Brass key', category: 'gear' }],
      adventureHooks: [{ id: 'cm-bell', name: 'The mill bell', text: 'A bell rings under the mill.', pays: '' }],
      locations: [
        {
          id: 'cm-mill',
          name: 'The Gull Mill',
          type: 'location',
          rules: [{ id: 'cm-boards', name: 'Loose boards', text: 'Save or fall.' }],
          encounterCheck: checkEvery(67),
          gm: {
            text: {
              blocks: [
                { id: 'cm-shown', p: `The dagger ${mark(4)} lies in the straw of ${mark(32)}.` },
                { id: 'cm-never', p: `${mark(1)} waits under the floor.` },
                { id: 'cm-hidden', p: `${mark(2)} knocks on the wall.` },
                { id: 'cm-undone', p: `${mark(3)} sleeps in the sacks.` },
              ],
            },
          },
          treasure: [
            {
              text: 'A green glass dagger',
              magicItem: {
                name: mark(4),
                noticed: 'Cold to the touch.',
                properties: [
                  { id: 'cm-glow', lead: 'Glow', text: `It shines near the ${mark(39)} water.` },
                  { id: 'cm-cold', lead: 'Cold', text: `It remembers ${mark(5)}.` },
                  { id: 'cm-keen', lead: 'Keen', text: `It was made for ${mark(6)}.` },
                ],
              },
            },
            { text: 'Damp letters', qty: 5 },
            { text: 'Grey feathers', qty: FEATHERS },
          ],
        },
        VAULT,
        { id: 'cm-loft', name: 'The Moth Loft', type: 'location', parentId: VAULT.id, gmOnly: ['parentId'], gm: { text: { blocks: [{ id: 'cm-moths', p: `Moths of ${mark(32)}.` }] } } },
        { id: 'cm-moor', name: 'The moor', type: 'area' },
        { id: 'cm-tower', name: 'The Mill Tower', type: 'area' },
        { id: 'cm-ground', name: 'Ground floor', type: 'floor', parentId: 'cm-tower', vtt: { file: 'maps/ground.uvtt' } },
        { id: 'cm-hall', name: 'Gate hall', type: 'room', parentId: 'cm-ground', key: 'Q7Y0015' },
        { id: 'cm-store', name: 'Store', type: 'room', parentId: 'cm-ground', key: '2' },
        { id: 'cm-cistern', name: 'Cistern', type: 'room', parentId: 'cm-ground', key: mark(22) },
      ],
      routes: [
        { id: 'cm-road', from: 'cm-moor', to: 'cm-hall', type: 'road', toSquare: { x: 0, y: 0 }, travel },
        { id: 'cm-store-way', from: 'cm-hall', to: 'cm-store', type: 'door', door: { x: 3, y: 0.5 }, locked: { keyItemId: 'cm-key' }, travel },
        { id: `cm-way-${idMark(17)}`, from: 'cm-store', to: 'cm-cistern', type: 'secret', hidden: true, door: { x: 6, y: 0.5 }, travel },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/**
 * The secrets that need the party to be somewhere: a mill, an unshown place, a level with a hidden door. The last steps
 * a secret can take before it is kept again are taken: shown then hidden, shown then undone. `caught` is put on by a
 * rule, `woken` by a bad night.
 */
export async function keepSceneSecrets({ world, registry, userOf, did, sweepHere }: SceneTools, run: SceneRun, caught: SecretCondition, woken: SecretCondition): Promise<void> {
  const campaignId = world.campaignId;
  const db = world.gm.db as unknown as Db;
  const { rows } = run;
  const packId = (await did(world.gm, importPack, { pack: scenePack([caught, woken]) })) as string;
  run.packId = packId;
  await did(world.gm, attachPack, { campaignId, packId });
  const undoLast = async (type: string, table: 'place_row_shows' | 'rule_hits', id: string) =>
    did(world.gm, undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, type, world.gm.id, { table, id })), authorUserId: world.gm.id });
  const placeRow = async (values: Record<string, unknown>) => must(await world.admin.from('places').insert({ campaign_id: campaignId, ...values }).select('id').single()).id as string;

  // The mill: rows of its text (M1), a magic item handed to Wren (M2), its treasure (M5, #1732) and its switch (M4).
  const data = must(await world.admin.from('library_entries').select('data').eq('pack_id', packId).eq('pack_entry_id', 'cm-mill').single()).data as Record<string, unknown>;
  const mill = (await did(world.gm, placeFromPack, { campaignId, entry: { packId, packEntryId: 'cm-mill', name: 'The Gull Mill', data } })).id;
  run.places.push(mill);
  await did(world.gm, setPlace, { campaignId, group: 1, name: 'The Gull Mill', placeId: mill });
  const row = (rowId: string) => ({ campaignId, placeId: mill, group: 1, rowId });
  await did(world.gm, showBookRow, row('cm-shown'));
  await did(world.gm, showBookRow, row('cm-hidden'));
  await did(world.gm, hideBookRow, row('cm-hidden'));
  await undoLast('place.showRow', 'place_row_shows', (await did(world.gm, showBookRow, row('cm-undone')))!);
  // The dagger says where it was read, so the send copies its real name onto the GM's line (`after.items`, #2113).
  const { content_rev: rev } = must(await world.admin.from('packs').select('content_rev').eq('id', packId).single());
  const from = { row: '0:thing', pack: packId, rev };
  await did(world.gm, giveFind, { campaignId, to: world.wrenId, placeId: mill, things: [{ name: 'A green glass dagger', qty: 1, from }], coins: {}, rows: [{ key: '0:thing', qty: 1, of: 1 }] });
  const written = must(await world.admin.from('events').select('after').eq('campaign_id', campaignId).eq('type', 'find.give').eq('target_id', mill).order('seq', { ascending: false }).limit(1));
  if (!JSON.stringify(written).includes(mark(4))) throw new Error("the send did not write down the dagger's real name");
  const dagger = { campaignId, placeId: mill, itemKey: '0:thing' };
  await did(world.gm, showMagicRow, { ...dagger, rowId: 'cm-glow' });
  await did(world.gm, showMagicRow, { ...dagger, rowId: 'cm-keen' });
  await did(world.gm, hideMagicRow, { ...dagger, rowId: 'cm-keen' });
  const letters = { key: '1:thing', qty: 1, of: 5 };
  await did(world.gm, destroyTreasure, { campaignId, placeId: mill, units: letters, name: `Letters ${mark(11)}` });
  await did(world.gm, giveOutside, { campaignId, placeId: mill, to: `The reeve ${mark(12)}`, units: [letters], name: `Letters ${mark(13)}` });
  await did(world.gm, giveFind, { campaignId, to: world.ashId, placeId: mill, things: [{ name: 'Grey feather', qty: 1 }], coins: {}, rows: [{ key: '2:thing', qty: 1, of: FEATHERS }] });
  rows.set((await did(world.gm, chooseExploration, { place: { id: mill, campaignId }, way: 'wilderness' }))!, 10);
  rows.set((await did(world.gm, setRegionSwitch, { campaignId, packId, entryId: 'cm-mill', which: 'encounters', on: false }))!, 33);

  // Lurkers met at the mill, each with hit points of its own (#2010).
  await did(world.gm, meetEncounter, { campaignId, placeId: mill, pieces: [{ statBlockId: LURKER, count: 1, hp: [LURKER_HP] }] });

  // A creature's picture shown to the party (M3), as the GM's eye does it.
  await did(world.gm, addPackPicture, { packId, ownerUserId: world.gm.id, type: 'art', mapId: `art-${idMark(9)}`, image: new Blob(['the lurker'], { type: 'image/png' }) });
  const eye = await showEntryPicture(registry, db, await userOf(world.gm), { campaignId, group: 1, entry: { packId, kind: 'statBlock', entryId: LURKER } });
  if (!eye.ok || !eye.value) throw new Error(`the picture was not shown: ${eye.ok ? 'shown already' : eye.message}`);

  // A secret condition put on by the mill's rule (#1911), and one by a bad night there (#1804).
  await did(world.gm, hitByRule, { campaignId, group: 1, placeId: mill, entryId: 'cm-mill', ruleId: 'cm-boards', people: [{ characterId: world.wrenId, damage: 1 }], condition: { id: caught.id } });
  const clock = async () => (await loadScene(db, campaignId))!.clock!;
  const night = await did(world.gm, startNight, { campaignId, group: 1, endsAt: (await clock()).seconds + 28_800 });
  const sore = { name: woken.name, conditionId: woken.id, icon: null, stacks: false, levels: null, note: woken.notes };
  await did(world.gm, endNight, { campaignId, nightId: night.id, clock: await clock(), results: [{ characterId: world.wrenId, well: false, conditions: [sore] }] });

  await sweepHere('the mill');

  // Player A's own marks (M7, M3): a picture and a notice put away, and below the hook archived.
  const copy = must(await world.admin.from('picture_shows').select('asset_id').eq('id', eye.value).single()).asset_id as string;
  rows.set(await did(world.playerA, putPictureAway, { campaignId, copyId: copy }), 36);
  await did(world.playerA, putNoticeAway, { campaignId, kind: 'ask', about: idMark(34) });

  // The loft, whose parent the pack keeps for the GM: a rule of that parent catches Wren twice, the first undone.
  const loft = await placeRow({ name: 'The Moth Loft', pack_id: packId, pack_entry_id: 'cm-loft', pack_parent_id: VAULT.id });
  run.places.push(loft);
  await did(world.gm, setPlace, { campaignId, group: 1, name: 'The Moth Loft', placeId: loft });
  await did(world.gm, showBookRow, { campaignId, placeId: loft, group: 1, rowId: 'cm-moths' });
  const beam = { campaignId, group: 1, placeId: loft, entryId: VAULT.id, ruleId: VAULT.rules[0]!.id, people: [{ characterId: world.wrenId, damage: 1 }], condition: null };
  await undoLast('rule.hit', 'rule_hits', (await did(world.gm, hitByRule, beam)).id);
  await did(world.gm, hitByRule, beam);
  await sweepHere('the loft');

  // A hook sent where the party is, at a place the GM showed nothing of (M7).
  const pit = await placeRow({ name: `The ${mark(14)} pit`, players_name: `The ${mark(27)} hollow` });
  await did(world.gm, setPlace, { campaignId, group: 1, name: '', placeId: pit });
  const bell = await did(world.gm, sendHook, { campaignId, packId, hookId: 'cm-bell', actorId: null, body: 'A bell rings under the mill.', pays: '' });
  rows.set(await did(world.playerA, archiveHook, { send: { id: bell.id, campaignId, actorId: null, playerUserId: null } }), 35);
  await sweepHere('the pit');

  // A level (M11): a plain door blocked over its lock, and a hidden one that the GM showed and hid again.
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The ground floor, a plan', visibility: 'gm' }).select('id').single()).id as string;
  const ground = await placeRow({ name: 'Ground floor', pack_id: packId, pack_entry_id: 'cm-ground', map_asset_id: map });
  await did(world.gm, setPlace, { campaignId, group: 1, name: 'Ground floor', placeId: ground });
  const gridId = (await did(world.gm, addLevelGrid, { campaignId, placeId: ground, assetId: map, ...SIZE, walls: WALLS, doors: [STORE_DOOR, CISTERN_DOOR] })).id;
  const dungeon = await loadBigMapLevels(db, campaignId, { pack: { packId, entryId: 'cm-ground' } });
  if (!dungeon || dungeon === 'none') throw new Error("the level's doors were not read");
  for (const doors of doorsToSend(campaignId, dungeon)) await did(world.gm, sendDoors, doors);
  await did(world.gm, placeParty, { campaignId, group: 1, gridId, at: [0, 0] });
  const sight = { doors: [0, 1], rooms: [{ number: 'Q7Y0015', at: [1, 1] as Square }, { number: '2', at: [4, 0] as Square }] };
  await did(world.gm, stepParty, { campaignId, group: 1, gridId, path: HALL_AND_STORE, sight });
  const door = await did(world.gm, setDoorState, { campaignId, packId, route: 'cm-store-way', label: `The ${mark(20)} door`, seen: 'locked', state: 'blocked' });
  rows.set(door.id, 19);
  const way = { campaignId, packId, route: `cm-way-${idMark(17)}`, label: `The ${mark(18)} way` };
  await did(world.gm, revealWay, { ...way, shown: true });
  await did(world.gm, revealWay, { ...way, shown: false });
  await did(world.gm, revealGrid, { campaignId, gridId, label: `The ${mark(21)} store`, squares: [[3, 1], [4, 1]] });

  // The players' own Notes (M7): each their writer's and the GM's.
  await did(world.playerA, writePlayerNotes, { campaignId, body: `I saw ${mark(15)}.`, version: null });
  await did(world.playerB, writePlayerNotes, { campaignId, body: `I heard ${mark(16)}.`, version: null });
  run.gridId = gridId;
  await sweepHere('the level');
}

/**
 * Two suggested paths on the plan's map, with player B the caller (M8, part 2): A's is read by A, B and the GM, B's by B
 * and the GM. Last of all, as a move of the clock ends them.
 */
export async function suggestPaths({ world, did }: SceneTools, run: SceneRun, grid: string): Promise<void> {
  const campaignId = world.campaignId;
  const settings = must(await world.admin.from('campaigns').select('settings').eq('id', campaignId).single()).settings as Record<string, unknown> | null;
  must(await world.admin.from('campaigns').update({ settings: { ...settings, caller: world.ashId } }).eq('id', campaignId).select('id'));
  for (const [who, person, actor, row] of [['A', world.playerA, world.wrenId, 25], ['B', world.playerB, world.ashId, 26]] as const) {
    const id = await did(person, sendSceneSuggestion, { character: refOf(person, actor, campaignId), what: { kind: 'travel', path: { grid, path: SUGGESTED[who].map(([x, y]): [number, number] => [x, y]), doors: [] } } });
    run.rows.set(id, row);
  }
}
