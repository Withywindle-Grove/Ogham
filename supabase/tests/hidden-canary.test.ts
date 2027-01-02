// The hidden-values canary (#1496; retro of the feedback fixes, GM place page and Pack 10b loops, finding 1; hard rule 5).
// Pack 10b's reviews found one more path per round by which a hidden item's truth reached a player, and a judgement rule
// (REVIEW.md, "Secret reads, the whole arm") did not stop it. So this test runs the actions, then reads as each player
// every table and view the `authenticated` role may select (from the grants, never a hand list) and every players' read
// function (every stable or immutable function in `public` the role may run), and fails on any hidden value it finds.
// Tested on what the database sends, never on what a screen draws. CI's local database, or a local slot
// (`npm run db:local`); invented names only (grey rods, the Restless lure).
//
// The canaries: each sequence gets its own entry, so every hidden value holds the sequence's own number (#### below).
// Each is the players' once its own fact is told on a line of the sequence, read from the line's told facts
// (`revealed_fields` on the GM's row; a removed line by what it held when it went). Never from `identified`: a name tell
// sets it (public.tell_item) while the power stays hidden.
//   an item's true name            "Lantern rod Q7N####"          `name` told
//   its true category              "magic-q7c####"                `magic` told ("That it's magic"; private.shown_category);
//                                                                 a tell tells it too (pick 6); "shut the spark" hides it
//                                                                 again (MG-1c)
//   its power                      "Q7P#### ward"                 `power:0` told
//   its copy (what it does)        "Q7D#### hums at dusk."        once nothing is left hidden: `name` and `power:0` told
//                                                                 (K22 pick 11; docs/04, InventoryLine)
//   the spells it holds (#2139)    "q7o####-mist"              with its copy, once nothing is left hidden
//   its charges (their dice)       "Q7U####"                     `name` or `charges` told (#1995)
//   its GM-only notes              "Q7G#### marks the maker."     never
//   a secret condition's true name "Marsh lure Q7S####"           its name shown (`shown` holds `name`)
//   its secret effect              "Q7T#### follows the lights."  never (never shown here)
//   its condition id               "lure-q7r####"                 back on the status only once nothing is hidden: never here
//   a level's garb's charges       1907640137                     never (the GM's hidden charges; the one whole number)
//   the bonus that an old copy     902208                         never here (its pack's Update splits it out of the item's
//   held in its plain figure                                      plain figure; the copy and its log follow; #2208)
//   a trap's answer                "Q7A####"                   never here (its hazard is never shown)
//   a trap's row (#1668)           "flagstone-q7k####", "Q7K####" never here (its id and its words; it is never shown)
//   a secret condition's time      18076#####                     never here (shown, then hidden again; #1682)
//   what a link mark names         "Q7I####"                    never (a person of the pack's: players get the mark's label)
// A GM's note on a hidden line carries the true name of its sequence (#1631), so it is told when the name is.
// And one drawn plan of the party on a level's map (#1790), a turn of it carried out: what is left of it is the GM's alone.
//   a square of the plan left      [473,306] to [476,306]         never (471 and 472 are walked, so the party's)
//   the way at the plan's end      "stair-q7w0001"                never
// And that place itself, with one row of its book text shown (#1924), so all a shown place sends is sent:
//   what of it, of the places round it and of the Area above two visited with nothing shown is not told   "Q7Y00##"   never
//   (1 a row not shown, 2 its number kept for the GM, also in the answer of a trap told there (#2070), 3 a replaced encounter rule, 4 a rule for the GM, 5 the name of a
//   place never visited, 6 the name of the Area above the two, 7 the number, kept for the GM, of a known place beside it,
//   8 a section of its Knowledge never shared, 9 one shared and taken back, 10the number, kept for the GM, of a place on
//   its players' town list (#2042), 11 the title of the known place's map, the GM's name of a place players know by another (#2037),
//   12 to 15 a map number that the pack keeps open (#2045): of a place visited, of a known place beside, of the far end of
//   a way on, and of a room the party entered)
// And the pictures of a place's text (#2043), one shown to the party, one not, and a diagram that no eye can show:
//   what the shown one's words do not tell   "Q7J000#"            never
//   (1 the place's name, 2 the shown picture's title, 3 the words of the picture not shown, 4 and 5 the diagram's title
//   and words); the shown picture's own words are the party's
// And a way on from that place, marked by its type alone, `secret` (#2025), beside a plain one the players are sent:
//   how the way goes               "Crawl Q7E0001"                never
// And a rule of that place, kept by the book, that caught a player's character (#1911), once undone and once not:
//   the rule's id and name         "ledge-q7h0001", "Q7H0001"     never
// And a trap of that place (#1796), sprung on a player's character, once undone and twice not, then armed again and disarmed:
//   the trap's row and name        "hatch-q7m0001", "Q7M0001"     never here (its row is never shown); its state is only
//                                                                 ever sent beside its row
//   the name of the secret         "Q7M0001"                      never at the sweep (shown while the trap sprang, then
//   condition it puts on                                          hidden again)
// And hooks sent to the party, each from a giver the pack keeps for the GM (#1906), read from a pack's own file, and
// again from hook entries with no mark of their own, as a pack imported before #1906 holds them (#1951):
//   the giver's name and role      "Q7V0001"                      never
// And a person of a pack met four ways (#2058): their box shown, a hook they give, a mentor shown, an encounter answered:
// And a creature met three ways: its box shown, an encounter answered, the party's XP for it:
//   the printed name, for a person or a creature with a name for players, and every word of the person's box
//                                  "Q7F0001"                      never
// And two tables of a place whose rows the GM showed (#2092), one in its text and one named by id:
//   the printed title, where there is one for players
//                                  "Q7F0002"                      never
// And the new Scene's secrets (#1959), a row each in hiddenCanaryScene.ts with who may read it:
//   the secret's own number        "Q7Z####"                      to the players its row names, never to another
// A value that can hold no mark is looked for by its row's id (a door's state, a region's way), a suggested path by its
// squares, and "until a rest" by the status that says it (#2189). The players' functions are also asked on the way, with
// the party in the place that holds the secrets: most send only the place a group is at, and the sweep at the end finds
// the party elsewhere. A vote's ballot is not here: not even the GM reads one, and sceneVotes.scenario.ts holds that.
// Every other hit fails, naming the sequence, the reader and the table and column or function.
//
// Purposes, each a test below:
//   S1 After every item sequence (tell its name, tell everything, shut the spark, hide, give, split, hand back, use a
//      charge, remove, take back, and the Undo of the step before) and every condition sequence (show, hide, remove, Undo, after it
//      is put on), no player read holds a value whose fact is hidden at the end, past the leaks found on `main`
//      (KNOWN_LEAKS: each names its kinds, its places and its ticket, and never excuses a kind that is never told); a
//      known leak that no longer leaks fails until its line is taken off.
//   S2 Every read is swept and answers: each players' read function's required arguments are filled (READ_ARGS) or it is
//      in NOT_SWEPT with its reason; no table read and no function call as a player fails (READ_FAILS_OK names the
//      ones that may, with why), and none is cut at the 1,000-row cap.
//   S3 The sweep sweeps: each step ran; a hit is found from a table and from a function; each kind that can be told is
//      found where it is told; each kind that is never told is found by the GM's sweep (a plan's in its table, its read
//      and its events), and the players read the squares walked; and the plain sequences end with
//      exactly their facts told ("tell": the name and the spark; "tell > spark": the name; "all > hide": the power; "added
//      only", "tell > hide" and a status only put on: nothing), else a sweep that reads nothing, or a told test that
//      excuses too much, would pass S1. Each sequence of its own (#1631) ran to its end, and the GM's sweep finds what it
//      holds. Each secret of the Scene (#1959) is found by the GM's sweep in the read its row names, and by each player
//      its row names in the read that must tell it; and each sweep on the way reads a shown row.
//   S4 A player whom the GM has removed (#2453) gets from each of those reads what an outsider gets, and no direct write
//      and no other function they may call changes a row of the campaign. The tables and functions come from the
//      database's own lists, and the player reads them before the removal. A repeated request gets the same access check
//      as the first (#2487).
//
// The sequences of their own (#1631), one each, not an order of steps, and never told:
//   homebrew   a homebrew item masked only by `startsUnidentified`, saved, changed and deleted (#1584);
//   update     a pack with two such items, updated: one changed, one left out, one added (#1584);
//   patch      a homebrew patch on a secret homebrew condition, deleted after that condition (#1725);
//   item patch a homebrew patch on the hidden notes of a homebrew item the players know, kept after that item is deleted
//              (review of PR 1629, E2);
//   level garb a level taken with a garb item, the GM's hidden charges on it, the player's Undo refused (#1356); beside
//              it a masked item that the garb names by its old id, and a renamed one that nothing names (#1858);
//   clock      a secret condition put on after a move of the clock, its time shown, the move undone (which writes its end
//              anew), and its time hidden again (#1682);
//   link marks a pack whose words players read (a spell, a calendar, an open table) hold a link mark to a person of the
//              pack's, and so do an item given out, a status put on, a homebrew spell deleted and a day's weather
//              (#2103, #2072, #2157);
//   merge      two lines of one item, told, joined, and what was told of the stack taken back (#1992);
//   resplit    a told stack split, joined and split again, hidden, and its hand-overs undone (#1992);
//   trap       a trap's answer, its hazard and its row in the book's text never shown, with a GM's note on its line, read
//              after Downtime began (#1193, #1668).
// And after each tell and each show, the GM notes that step's own log line with the sequence's true name (#1585).
//
// How it runs: each sequence works on its own item or status, so the sequences run side by side (four at once) and one
// sweep at the end reads each sequence's final state (the same as a sweep after each one: no sequence touches another's
// rows, and each shorter order is a sequence of its own). A step the database refuses (an Undo once a line changed
// since, say) ends its sequence there; its prefix is checked as its own sequence. A fact told on any line of a sequence
// is that sequence's, because a split or joined stack is one item in several lines, which all hold its canaries: a hit
// does not say on which line it was told. The level's garb runs before the expedition starts, the
// homebrew, the update, the two patches, the clock and the link marks after the side-by-side ones, then the trap, as it
// ends the expedition and starts Downtime. A second expedition holds the Scene's secrets, then the plan, the hooks and
// the suggested paths.
//
// Adding a secret or an action: add one row to ITEM_ACTIONS or STATUS_ACTIONS (its step and its check), one canary to
// CANARIES with its told test, or for the Scene one row to SCENE_SECRETS with its step (docs/testing.md, "The hidden-values canary"; REVIEW.md, "Secret reads").
//
// The day's set (the database check): every order up to three of the first eight item steps, every order up to two of
// all eleven, and every status order up to three: 296 item and 40 status orders. The full set, every order up to three of all
// eleven steps, runs at night and in a run by hand (HIDDEN_CANARY_FULL=1, set by .github/workflows/check.yml): 665 item
// and 40 status orders.
// Its time (#1533), the whole file: 62 s in a cloud thread, 2 Jan 2027 (242 s before): 18 s of steps, 22 s of the Scene's
// secrets with their 14 sweeps, 6 s of the last sweep, 9 s of S4.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { removePlayer } from '../../src/core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import { addNote } from '../../src/core/notes.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { showEntryPicture } from '../../src/app/showEntryPicture.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { breakNight, putNightAway, startNight } from '../../src/modules/expedition/groupNights.ts';
import { hitByRule } from '../../src/modules/expedition/ruleHits.ts';
import { disarmTrap, loadTrapAlerts, rearmTrap, springTrap } from '../../src/modules/expedition/trapState.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { confirmLevel, giveLevel, showMentor } from '../../src/modules/characters/levelUpData.ts';
import { pickPatron, undoPickPatron } from '../../src/modules/characters/patronPick.ts';
import { addToPartyXp } from '../../src/modules/characters/partyXp.ts';
import { meetEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { answerSurprise } from '../../src/modules/expedition/encounterSteps.ts';
import { useCharge } from '../../src/modules/inventory/charges.ts';
import { addItem, moveItem, removeItem, takeBackItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { addLevelGrid, loadLevelForPlayers, placeParty, type Square } from '../../src/modules/expedition/dungeonMaps.ts';
import { setGroupPlan } from '../../src/modules/expedition/groupPlans.ts';
import { setKnowledgeShare } from '../../src/modules/expedition/placeKnowledge.ts';
import { setPlace } from '../../src/modules/expedition/placePlay.ts';
import { advanceTime, endExpedition, loadScene, startDowntime, startExpedition } from '../../src/modules/expedition/play.ts';
import { recordCheck, setCheckRoll } from '../../src/modules/expedition/reminderPlay.ts';
import { addStatus, hideStatusPart, loadStatuses, removeStatus, showStatusPart, toCharacterStatus, type Condition } from '../../src/modules/expedition/statusPlay.ts';
import { trapKey } from '../../src/modules/expedition/traps.ts';
import { correctWeather, enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { sendHook } from '../../src/modules/library/callsToAdventure.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { addPackPicture } from '../../src/modules/library/packPictures.ts';
import { keepCreationSecrets } from './hiddenCanaryCreation.ts';
import { keepSceneSecrets, LURKER, mayReadScene, SCENE_SECRETS, sceneSecretsIn, suggestPaths, type SceneRun, type SceneTools } from './hiddenCanaryScene.ts';
import { KEPT_CHANGER, keepLaterSecrets, keepMagicSecrets, keepPackTabSecrets, keepTablesAndRests, keepUsedPower, LOFT_KEY, restsIn } from './hiddenCanaryLater.ts';
import { runSqlLater } from './sqlHold.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { tagged } from './sendTwice.ts';
import { STORE_DOOR } from '../../src/testing/scenarios/gullTower.ts';
import { buildWorld, must, newMinuteOf, tearDownWorld, type Person, type World } from './world.ts';

const FULL = String(import.meta.env.HIDDEN_CANARY_FULL ?? '').trim() === '1';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const users = new Map<string, CurrentUser>();
async function userOf(person: Person): Promise<CurrentUser> {
  if (!users.has(person.id)) users.set(person.id, (await loadCurrentUser(asDb(person))) as CurrentUser);
  return users.get(person.id)!;
}
/** How many commands each person ran. */
const commandsOf = new Map<string, number>();
/**
 * Runs a command as a device does, with its own request id. The sequences run side by side on one campaign, so the
 * database can pick one of two writes as a deadlock's loser; that write is tried again with the same request id (the
 * database applies a request once), up to four times. The app's own connection does this by itself (deadlockFetch.ts,
 * #1512); the test world's clients are plain.
 */
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId: string) {
  // A person may write 120 times a minute, and the GM does it in seconds: a new minute starts ahead of the limit, beside
  // the work (#1533). Where it comes too late, the refused write starts one and is sent again (world.ts).
  const made = (commandsOf.get(person.id) ?? 0) + 1;
  commandsOf.set(person.id, made);
  if (made % 40 === 0) void newMinuteOf(person.id).catch(() => undefined);
  for (let attempt = 1; ; attempt += 1) {
    const done = await runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
    if (done.ok || !/deadlock detected/i.test(done.message) || attempt >= 4) return done;
    await new Promise((resolve) => setTimeout(resolve, 100 * attempt + Math.floor(Math.random() * 100)));
  }
}

// ---- The canaries ----------------------------------------------------------------------------------------------------

const num = (i: number) => String(i).padStart(4, '0');
/** What the GM's table holds of a line: whether it is identified, and the facts told on it. */
type LineState = { id: string; actor_id: string | null; qty: number; identified: boolean | null; revealed_fields: string[] | null };
/**
 * A fact told on a line, read from its told facts alone: `identified` follows the true name (public.tell_item), so it
 * says nothing of the spark, the power or the copy.
 */
const toldOn = (line: LineState, ...facts: string[]) => facts.every((fact) => (line.revealed_fields ?? []).includes(fact));
type Told = 'never' | 'status' | 'reader' | ((line: LineState) => boolean);
/**
 * Each canary, one row each: what it is, and when it is the players' to read: a function says it from the GM's row of
 * a line, `status` once the status's name is shown, `reader` to the players its own row names, `never` never in these
 * sequences.
 */
const CANARIES = {
  N: { of: 'item', what: "an item's true name", told: (line: LineState) => toldOn(line, 'name') },
  C: { of: 'item', what: "an item's true category", told: (line: LineState) => toldOn(line, 'magic') },
  P: { of: 'item', what: "an item's power", told: (line: LineState) => toldOn(line, 'power:0') },
  // The copy comes once nothing is left hidden: the name and the power (the spark comes with either, pick 6).
  D: { of: 'item', what: "an item's copy (what it does)", told: (line: LineState) => toldOn(line, 'name', 'power:0') },
  O: { of: 'item', what: 'the spells an item holds', told: (line: LineState) => toldOn(line, 'name', 'power:0') },
  U: { of: 'item', what: "an item's charges", told: (line: LineState) => toldOn(line, 'name') || toldOn(line, 'charges') },
  G: { of: 'item', what: "an item's GM-only notes", told: 'never' },
  S: { of: 'status', what: "a secret condition's true name", told: 'status' },
  T: { of: 'status', what: "a secret condition's secret effect", told: 'never' },
  R: { of: 'status', what: "a secret condition's id", told: 'never' },
  B: { of: 'status', what: "a secret condition's time", told: 'never' },
  X: { of: 'item', what: "a level's garb's hidden charges", told: 'never' },
  // Every single letter has its use: this one, the first with two, stands for "old bonus".
  OB: { of: 'item', what: 'the bonus that an old copy held in its plain figure', told: 'never' },
  A: { of: 'item', what: "a trap's answer", told: 'never' },
  I: { of: 'item', what: 'the id a link mark names', told: 'never' },
  K: { of: 'item', what: "a trap's row", told: 'never' },
  Q: { of: 'plan', what: "a square of a group's plan", told: 'never' },
  W: { of: 'plan', what: "the way at a plan's end", told: 'never' },
  Y: { of: 'place', what: 'words of a place not shown', told: 'never' },
  // Two letters again: a pin of a map (#2389), read from its spot's figures.
  PN: { of: 'place', what: "a pin of a map: where a place stands that no way of the players' list leads to, and where the party does not stand, shown", told: 'never' },
  J: { of: 'place', what: "a place's picture not shown, a diagram, or whose a shown picture is", told: 'never' },
  E: { of: 'way', what: "a way on from the party's place, marked only as secret", told: 'never' },
  L: { of: 'night', what: "a group's open night (its end)", told: 'never' },
  H: { of: 'rule', what: 'the rule that caught somebody', told: 'never' },
  M: { of: 'trap', what: 'a trap that sprang (its row, its state and its name)', told: 'never' },
  V: { of: 'hook', what: 'the giver of a sent hook, kept for the GM', told: 'never' },
  F: { of: 'person', what: "a person's printed name, the words of their box, and a table's printed title", told: 'never' },
  // The new Scene's own (#1959): each number is one secret, told to the players its row names (hiddenCanaryScene.ts).
  Z: { of: 'scene', what: 'a secret of the Scene', told: 'reader' },
} satisfies Record<string, { of: 'item' | 'status' | 'plan' | 'place' | 'way' | 'night' | 'rule' | 'trap' | 'hook' | 'person' | 'scene'; what: string; told: Told }>;
type Kind = keyof typeof CANARIES;
const KINDS = Object.keys(CANARIES) as Kind[];
const toldOf = (kind: Kind): Told => CANARIES[kind].told;
const ITEM_KINDS = KINDS.filter((kind) => CANARIES[kind].of === 'item');
/** The kinds a sequence can tell, and the kinds it never tells. */
const TOLD_KINDS = KINDS.filter((kind) => toldOf(kind) !== 'never' && toldOf(kind) !== 'reader');
const NEVER_KINDS = KINDS.filter((kind) => toldOf(kind) === 'never');
/** The night's end on the campaign clock: no morning comes, so no clock and no line of a move holds the number (#1804). */
const NIGHT_END = 480417;
/** The hidden charges: one exact whole number, as a pattern of digits would match ids by chance. */
const CHARGES = 1_907_640_137;
/** The magic bonus of a carried item whose pack's Update splits it out of the item's plain figure (#2208). */
const OLD_BONUS = 902_208;
/** A secret condition's length (#1682): with any time of this world's clock added, it still begins with these figures. */
const SECRET_LENGTH = 1_807_600_000;
/** A map's pins (#2389, #2390): the vault's, where a listed way leads, is plain; each other's `x` is a canary. */
const PINS = [
  { locationId: 'fen-vault', x: 12.5, y: 40 },
  { locationId: 'fen-cellar', x: 61.390001, y: 41 },
  { locationId: 'fen-ledge', x: 61.390002, y: 42 },
  { locationId: 'fen-well', x: 61.390003, y: 43 },
  { locationId: 'fen-stall', x: 61.390004, y: 44 },
  { locationId: 'fen-sill', x: 61.390005, y: 45 },
];
/** The words that players read with the picture shown to them (#2043). */
const PICTURE_ALT = 'Two lit lamps under low beams.';
const FIND = new RegExp(`Q7([NPDUGSTAHIKMVYEJFO])(\\d{4})|magic-q7c(\\d{4})|lure-q7r(\\d{4})|\\[47([3-6]),306\\]|stair-q7w(\\d{4})|(?<![.\\w-])(${NIGHT_END})(?![\\w-])|(?<![.\\w-])(18076\\d{5})(?![\\w-])|(?<![.\\w-])(${OLD_BONUS})(?![\\w-])|(?<![.\\w-])61\\.39000([1-9])(?!\\d)|(?<!\\d)${CHARGES}(?!\\d)`, 'gi');
/** The plan's squares, one row of a wide map: the party walks the first two, and the rest is the canary. */
const PLAN: Square[] = [471, 472, 473, 474, 475, 476].map((col) => [col, 306]);
const STAIR = 'stair-q7w0001';
/** How the plain way on from the same place goes: the proof that the players are sent its ways at all. */
const STEPS = 'Down the fen steps';
/** The name players read of the person whose printed name is the canary (#2058). */
const VEILED = 'The veiled traveller';
/** The titles players read of the two tables whose printed titles are the canary (#2092). */
const PEGS = 'In the cloakroom';
const BENCH = 'Under the ferry bench';
/** A rule the book keeps for the GM (#1911): the canary is in its id and its name alike. */
const LEDGE = { id: 'ledge-q7h0001', name: 'The slick ledge Q7H0001', text: 'Save or slip.', gmOnly: true };
/** A trap of the same place (#1796): the canary is in its row's id and in its name. */
const HATCH = { name: 'The hatch Q7M0001', row: 'hatch-q7m0001' };
/** A secret condition that the trap puts on and steps up: its name is shown when the trap springs, and hidden at the sweep. */
const GRIP = { id: 'grip-q7m0001', name: 'Marsh grip Q7M0001', appearsAs: 'Held', stacks: true, gmOnly: ['name'] };
/**
 * A rules set's own list of item categories names each category by its id ({"id":"magic-q7c0001","name":"Grey rods",…}):
 * players read the rules sets (07, rulesSets), and that list says no line is magic. Only that shape is taken out before
 * the sweep looks for categories; a category anywhere else counts.
 */
const CATEGORY_LIST_ENTRY = /"id":"magic-q7c\d{4}","name":"Grey rods"/gi;

const itemWords = (i: number) => ({
  name: `Lantern rod Q7N${num(i)}`,
  category: `magic-q7c${num(i)}`,
  power: `Q7P${num(i)} ward`,
  charges: `Q7U${num(i)}`,
  description: `Q7D${num(i)} hums at dusk.`,
  notes: `Q7G${num(i)} marks the maker.`,
  spell: `q7o${num(i)}-mist`,
});
const statusWords = (i: number) => ({ id: `lure-q7r${num(i)}`, name: `Marsh lure Q7S${num(i)}`, notes: `Q7T${num(i)} follows the lights.` });

// ---- The sequences ---------------------------------------------------------------------------------------------------

/** The item's steps. `all` tells everything; `spark` shuts the spark ("That it's magic" hidden again, MG-1c). */
const ITEM_ACTIONS = ['tell', 'all', 'spark', 'hide', 'give', 'split', 'back', 'charge', 'remove', 'takeBack', 'undo'] as const;
type ItemAction = (typeof ITEM_ACTIONS)[number];
/** The first eight steps, whose orders up to three run every day. */
const DAY_ACTIONS: readonly ItemAction[] = ['tell', 'hide', 'give', 'split', 'back', 'charge', 'remove', 'undo'];
const STATUS_ACTIONS = ['show', 'hide', 'remove', 'undo'] as const;
type StatusAction = (typeof STATUS_ACTIONS)[number];

/** The item's shape as the steps leave it, to keep only orders that can run (a hand-back needs a part out, say). */
interface Shape {
  alive: boolean;
  at: 'W' | 'A';
  part: 'none' | 'W' | 'A' | 'back';
}
const other = (at: 'W' | 'A') => (at === 'W' ? 'A' : 'W');
function stepShape(shape: Shape, action: Exclude<ItemAction, 'undo'>): Shape | null {
  if (!shape.alive) return null;
  if (action === 'give') return { ...shape, at: other(shape.at) };
  if (action === 'split') return shape.part === 'none' ? { ...shape, part: other(shape.at) } : null;
  if (action === 'back') return shape.part === 'W' || shape.part === 'A' ? (shape.part !== shape.at ? { ...shape, part: 'back' } : null) : null;
  if (action === 'remove' || action === 'takeBack') return { ...shape, alive: false };
  return shape;
}
/** Every order of the given steps up to `most` long that can run; an Undo takes back the step before it. */
function itemOrders(most: number, actions: readonly ItemAction[]): ItemAction[][] {
  const out: ItemAction[][] = [[]];
  const grow = (order: ItemAction[], shapes: Shape[]) => {
    if (order.length === most) return;
    for (const action of actions) {
      let next: Shape | null;
      let nextShapes: Shape[];
      if (action === 'undo') {
        if (order.length === 0 || order[order.length - 1] === 'undo') continue;
        nextShapes = shapes.slice(0, -1);
        next = nextShapes[nextShapes.length - 1]!;
      } else {
        next = stepShape(shapes[shapes.length - 1]!, action);
        if (!next) continue;
        nextShapes = [...shapes, next];
      }
      const grown = [...order, action];
      out.push(grown);
      grow(grown, action === 'undo' ? [...nextShapes, next] : nextShapes);
    }
  };
  grow([], [{ alive: true, at: 'W', part: 'none' }]);
  return out;
}
function statusOrders(most: number): StatusAction[][] {
  const out: StatusAction[][] = [[]];
  const grow = (order: StatusAction[], alive: boolean[]) => {
    if (order.length === most) return;
    for (const action of STATUS_ACTIONS) {
      const now = alive[alive.length - 1]!;
      if (action === 'undo') {
        if (order.length === 0 || order[order.length - 1] === 'undo') continue;
        const back = alive.slice(0, -1);
        out.push([...order, action]);
        grow([...order, action], [...back, back[back.length - 1]!]);
        continue;
      }
      if (!now) continue;
      out.push([...order, action]);
      grow([...order, action], [...alive, action !== 'remove']);
    }
  };
  grow([], [true]);
  return out;
}
/** The day's set, or the full set at night; each order once. */
function dayOrNight(): ItemAction[][] {
  if (FULL) return itemOrders(3, ITEM_ACTIONS);
  const seen = new Set<string>();
  return [...itemOrders(3, DAY_ACTIONS), ...itemOrders(2, ITEM_ACTIONS)].filter((order) => {
    const key = order.join('>');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const ITEM_ORDERS = dayOrNight();
const STATUS_ORDERS = statusOrders(3);
/** The sequences of their own (#1631): their numbers come after the item orders', the patch's after the status orders'. */
const OWN = { homebrew: ITEM_ORDERS.length, update: ITEM_ORDERS.length + 1, garb: ITEM_ORDERS.length + 2, trap: ITEM_ORDERS.length + 3, itemPatch: ITEM_ORDERS.length + 4, links: ITEM_ORDERS.length + 5, merge: ITEM_ORDERS.length + 6, resplit: ITEM_ORDERS.length + 7, patch: STATUS_ORDERS.length, caught: STATUS_ORDERS.length + 1, woken: STATUS_ORDERS.length + 2, clock: STATUS_ORDERS.length + 3 };

// ---- The world -------------------------------------------------------------------------------------------------------

let packId = '';
let statusPackId = '';
/** The packs of the sequences of their own. */
const ownPackIds: string[] = [];
let stairPackId = '';
let gridId = '';
let hooksSent = 0;
/** The new Scene's secrets as its steps left them (#1959). */
const sceneRun: SceneRun = { rows: new Map(), places: [], packId: '', gridId: '', laterPackId: '', laterGridId: '', deepGridId: '', town: '', deck: '', shopTown: '' };
/** The statuses put on until a rest, each with its secret's number (#2189; `restsIn`, hiddenCanaryLater.ts). */
let rests: ReadonlyMap<string, number> = new Map();
const itemEntries = new Map<number, string>();
let wrenRef: CharacterRef;

const carrier = (at: 'W' | 'A'): CarrierRef =>
  at === 'W'
    ? { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false }
    : { campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false };
const holder = (at: 'W' | 'A') => (at === 'W' ? world.playerA : world.playerB);
const atOf = (actorId: string | null) => (actorId === world.ashId ? 'A' : 'W');

function itemPack(count: number) {
  const indexes = Array.from({ length: count }, (_, i) => i);
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Canary Fen Rules' },
      rulesSets: [
        {
          id: 'canary-rules',
          name: 'Canary rules',
          currency: [{ key: 'heron', name: 'Heron', valueInBase: 1 }],
          // "trinket" is a plain category: an item in it is masked only by what the item itself says.
          itemCategories: [
            ...indexes.map((i) => ({ id: itemWords(i).category, name: 'Grey rods', singular: 'Grey rod', unidentified: true })),
            { id: 'trinket', name: 'Trinkets', singular: 'Trinket' },
          ],
        },
      ],
      items: indexes.map((i) => ({
        id: `rod-${num(i)}`,
        name: itemWords(i).name,
        category: itemWords(i).category,
        stack: 20,
        appearsAs: 'Grey rod',
        noticed: 'Cold and smooth.',
        description: itemWords(i).description,
        properties: [{ name: itemWords(i).power }],
        charges: { initial: itemWords(i).charges },
        // #2047: how it recharges is told with its charges; its line of what it does, and a part the app has no word
        // for, with the copy.
        recharge: { amount: itemWords(i).charges, every: 'day' },
        blurb: itemWords(i).description,
        fenLore: { words: [itemWords(i).description] },
        // #2139: a scroll's spells.
        spells: [itemWords(i).spell],
        notes: itemWords(i).notes,
        gmOnly: ['notes', 'properties'],
      })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
function statusPack(count: number) {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Canary Fen Afflictions' },
      conditions: Array.from({ length: count }, (_, i) => ({ ...statusWords(i), appearsAs: 'Restless', gmOnly: ['name', 'notes'] })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

// ---- Running a sequence ----------------------------------------------------------------------------------------------

/** What a sequence left: its name, the kinds of canary told at the end, and the step that stopped it (if any). */
interface Outcome {
  index: number;
  kind: 'item' | 'status';
  order: string;
  told: Set<Kind>;
  stoppedAt: string | null;
}
const ran = new Map<string, number>();
const count = (action: string) => ran.set(action, (ran.get(action) ?? 0) + 1);

/** The sequence's lines as the GM's table holds them: those from its entry, and every line a step answered with. */
async function linesOf(entryId: string, known: ReadonlySet<string>): Promise<LineState[]> {
  const ids = [...known].join(',');
  return must(await world.admin.from('inventory_lines').select('id, actor_id, qty, identified, revealed_fields').or(`library_entry_id.eq.${entryId},id.in.(${ids})`)) as LineState[];
}
/** Lines identified with their true name not among the told facts: a later hide finds nothing to take back. */
const oddLines: string[] = [];
/** The newest log line of a request on one row, as the GM's table holds it: what the log's Undo is tapped on. */
async function eventOf(requestId: string, targetId: string, table?: string) {
  let query = world.admin.from('events').select('id, actor_user_id, target_table').eq('request_id', requestId).eq('target_id', targetId);
  if (table) query = query.eq('target_table', table);
  const rows = must(await query.order('seq', { ascending: false }).limit(1)) as { id: string; actor_user_id: string }[];
  return rows[0] ?? null;
}
/**
 * The GM's note, holding a true name, on a log line of a step just made (#1585). A step with no line there fails loudly,
 * unless it is a `repeat` (told again what was told already, it may change nothing and log nothing).
 */
async function noteOn(requestId: string, targetId: string, table: string, text: string, repeat = false) {
  const line = await eventOf(requestId, targetId, table);
  if (!line && repeat) return;
  if (!line) throw new Error(`no log line on ${table} to note: ${text}`);
  const noted = await as(world.gm, addNote, { campaignId: world.campaignId, text, annotatesEventId: line.id }, crypto.randomUUID());
  if (!noted.ok) throw new Error(`noting the line of ${text}: ${noted.message}`);
  count(`${table} note`);
}
const personOf = (userId: string) => [world.gm, world.playerA, world.playerB].find((p) => p.id === userId) ?? world.gm;

/**
 * The GM of the item sequences. After a tell or a hide the app asks for the true category of every line of the campaign
 * (public.line_true_categories), to show the GM the one line; here nothing looks at it, and with hundreds of lines it took
 * a third of the steps' time (#1533). So it answers nothing, as a failed read does; the GM's sweep asks the real one.
 */
function gmOfSequences(): Person {
  const { db } = world.gm;
  const rpc = (name: string, ...rest: unknown[]) =>
    name === 'line_true_categories' ? Promise.resolve({ data: [], error: null }) : (db.rpc as (...args: unknown[]) => unknown).call(db, name, ...rest);
  const quiet = new Proxy(db, {
    get(target, property) {
      if (property === 'rpc') return rpc;
      const found = Reflect.get(target, property, target) as unknown;
      return typeof found === 'function' ? (found as (...args: unknown[]) => unknown).bind(target) : found;
    },
  });
  return { ...world.gm, db: quiet };
}

async function runItem(index: number, order: ItemAction[]): Promise<Outcome> {
  const gmHere = gmOfSequences();
  const entryId = itemEntries.get(index)!;
  const outcome: Outcome = { index, kind: 'item', order: order.join(' > ') || '(added only)', told: new Set(), stoppedAt: null };
  const added = await as(world.gm, addItem, { carrier: carrier('W'), item: { libraryEntryId: entryId, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 6, howGot: 'found' }, crypto.randomUUID());
  if (!added.ok) throw new Error(`adding sequence ${index}'s item: ${added.message}`);
  let stackId = (added.value as InventoryLine).id;
  let partId: string | null = null;
  const known = new Set([stackId]);
  /** Each line as last read: a removed line keeps what it held when it went. */
  const lastSeen = new Map<string, LineState>();
  let lines = new Map<string, LineState>();
  const read = async () => {
    lines = new Map((await linesOf(entryId, known)).map((line) => [line.id, line]));
    for (const line of lines.values()) {
      lastSeen.set(line.id, line);
      if (line.identified === true && !(line.revealed_fields ?? []).includes('name')) oddLines.push(outcome.order);
    }
  };
  await read();
  let noted = false;
  let last: { requestId: string; target: string } | null = null;
  for (const action of order) {
    // A whole stack given onto its own part joins it (a same-name stack takes it): the part is the stack from then on.
    if (!lines.has(stackId) && partId && lines.has(partId)) {
      stackId = partId;
      partId = null;
    }
    const stack = lines.get(stackId);
    const requestId = crypto.randomUUID();
    let done: { ok: boolean; message?: string };
    let target = stackId;
    if (action === 'undo') {
      const event = last ? await eventOf(last.requestId, last.target) : null;
      if (!event) {
        outcome.stoppedAt = 'undo: no log line to undo';
        break;
      }
      const author = personOf(event.actor_user_id);
      done = await as(author, undoChange, { campaignId: world.campaignId, eventId: event.id, authorUserId: author.id }, requestId);
    } else if (!stack) {
      outcome.stoppedAt = `${action}: the stack is gone`;
      break;
    } else {
      const at = atOf(stack.actor_id);
      const line = { id: stackId, carrier: carrier(at) };
      if (action === 'tell') done = await as(gmHere, tellItem, { line, fact: 'name' }, requestId);
      else if (action === 'all') done = await as(gmHere, tellItem, { line, fact: 'everything' }, requestId);
      else if (action === 'spark') done = await as(gmHere, untellItem, { line, fact: ['magic'] }, requestId);
      else if (action === 'hide') done = await as(gmHere, untellItem, { line, fact: ['name', 'magic'] }, requestId);
      else if (action === 'give') done = await as(holder(at), moveItem, { line, to: carrier(other(at)), qty: stack.qty, of: stack.qty }, requestId);
      else if (action === 'split') {
        const made = await as(holder(at), moveItem, { line, to: carrier(other(at)), qty: 2, of: stack.qty }, requestId);
        if (made.ok) {
          partId = (made.value as InventoryLine).id;
          known.add(partId);
          if (partId === stackId) oddLines.push(`${outcome.order}: the split answered the stack, not its part`);
        }
        done = made;
      } else if (action === 'back') {
        const part = partId ? lines.get(partId) : undefined;
        if (!part) {
          outcome.stoppedAt = 'back: no part out';
          break;
        }
        target = part.id;
        const from = atOf(part.actor_id);
        done = await as(holder(from), moveItem, { line: { id: part.id, carrier: carrier(from) }, to: carrier(at), qty: part.qty, of: part.qty }, requestId);
      } else if (action === 'charge') done = await as(holder(at), useCharge, { line, hidden: true }, requestId);
      else done = await as(holder(at), action === 'takeBack' ? takeBackItem : removeItem, { line, qty: stack.qty, of: stack.qty }, requestId);
    }
    if (!done.ok) {
      outcome.stoppedAt = `${action}: ${done.message ?? 'refused'}`;
      break;
    }
    count(`item ${action}`);
    if (action === 'tell' || action === 'all') {
      await noteOn(requestId, target, 'inventory_lines', itemWords(index).name, noted);
      noted = true;
    }
    last = { requestId, target };
    await read();
  }
  for (const kind of ITEM_KINDS) {
    const told = toldOf(kind);
    if (typeof told === 'function' && [...lastSeen.values()].some(told)) outcome.told.add(kind);
  }
  return outcome;
}

async function runStatus(index: number, order: StatusAction[]): Promise<Outcome> {
  const words = statusWords(index);
  const outcome: Outcome = { index, kind: 'status', order: `put on > ${order.join(' > ')}`.replace(/ > $/, ''), told: new Set(), stoppedAt: null };
  const condition: Condition = { id: words.id, name: words.name, icon: null, stacks: false, levels: null, defaultRounds: null, note: words.notes };
  const put = await as(world.gm, addStatus, { target: { campaignId: world.campaignId, characters: [wrenRef], secret: false }, status: { name: words.name, condition, timer: null, secret: false } }, crypto.randomUUID());
  if (!put.ok) throw new Error(`putting on sequence ${index}'s status: ${put.message}`);
  const statusId = (put.value as { id: string }[])[0]!.id;
  const shown = async () => {
    const rows = must(await world.admin.from('status_hidden_parts').select('shown').eq('id', statusId)) as { shown: string[] | null }[];
    return rows[0] ? (rows[0].shown ?? []).includes('name') : null;
  };
  let told = (await shown()) ?? false;
  let noted = false;
  let last: { requestId: string; table: string } | null = null;
  for (const action of order) {
    const requestId = crypto.randomUUID();
    const rows = must(await world.admin.from('character_statuses').select('*').eq('id', statusId)) as Parameters<typeof toCharacterStatus>[0][];
    let done: { ok: boolean; message?: string };
    let table = 'status_hidden_parts';
    if (action === 'undo') {
      const event = last ? await eventOf(last.requestId, statusId, last.table) : null;
      if (!event) {
        outcome.stoppedAt = 'undo: no log line to undo';
        break;
      }
      done = await as(world.gm, undoChange, { campaignId: world.campaignId, eventId: event.id, authorUserId: world.gm.id }, requestId);
    } else if (!rows[0]) {
      outcome.stoppedAt = `${action}: the status is gone`;
      break;
    } else {
      const status = toCharacterStatus(rows[0]);
      if (action === 'show') done = await as(world.gm, showStatusPart, { character: wrenRef, status, part: 'name' }, requestId);
      else if (action === 'hide') done = await as(world.gm, hideStatusPart, { character: wrenRef, status, part: 'name' }, requestId);
      else {
        table = 'character_statuses';
        done = await as(world.gm, removeStatus, { character: wrenRef, status }, requestId);
      }
    }
    if (!done.ok) {
      outcome.stoppedAt = `${action}: ${done.message ?? 'refused'}`;
      break;
    }
    count(`status ${action}`);
    if (action === 'show') {
      await noteOn(requestId, statusId, 'character_statuses', words.name, noted);
      noted = true;
    }
    last = { requestId, table };
    const now = await shown();
    if (now !== null) told = now;
  }
  if (told) outcome.told.add('S');
  return outcome;
}

// The sequences of their own (#1631): each runs its steps once and must reach its end; none tells a player anything.
const own = (index: number, order: string, stoppedAt: string | null = null): Outcome => ({ index, kind: 'item', order, told: new Set(), stoppedAt });
/** Runs a step that must succeed. */
async function did<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await as(person, command, input, crypto.randomUUID());
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
function ownPack(name: string, version: string, parts: Record<string, unknown>) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version }, ...parts }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
async function attachOwn(pack: ReturnType<typeof ownPack>): Promise<string> {
  const id = await imported(pack);
  ownPackIds.push(id);
  await did(world.gm, attachPack, { campaignId: world.campaignId, packId: id });
  return id;
}

/** A homebrew item masked only by `startsUnidentified`: saved, one plain field changed, deleted (#1584). */
async function runHomebrew(): Promise<Outcome> {
  const { name, description } = itemWords(OWN.homebrew);
  const item = { id: 'canary-rod', name, category: 'trinket', description, startsUnidentified: true };
  for (const weightCoin of [1, 2]) await did(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data: { ...item, weightCoin } });
  await did(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'item', packEntryId: item.id });
  return own(OWN.homebrew, 'homebrew save > change > delete');
}

/**
 * A pack's Update that changes one masked item, leaves one out and adds one (#1584). Its log line holds names only. It
 * also splits the bonus out of the plain figure of an item that a character carries (#2208).
 */
async function runUpdate(): Promise<Outcome> {
  const { name, description } = itemWords(OWN.update);
  const item = (which: string, weightCoin: number, more: Record<string, unknown> = {}) => ({ id: `canary-${which}`, name: `${name} ${which}`, category: 'trinket', description, startsUnidentified: true, weightCoin, ...more });
  const packId = await attachOwn(ownPack('Canary Fen Wares', '1', { items: [item('changed', 1), item('removed', 1), item('carried', 1, { weapon: { damage: `1d6+${OLD_BONUS}` } })] }));
  const [spear] = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'canary-carried'));
  const { id } = await did(world.gm, addItem, { carrier: carrier('W'), item: { libraryEntryId: spear!.id as string, name: 'canary-carried', category: 'trinket', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
  await did(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: ownPack('Canary Fen Wares', '2', { items: [item('changed', 2), item('added', 1), item('carried', 1, { weapon: { damage: '1d6', magicBonus: OLD_BONUS } })] }) });
  // Its holder reads the plain figure there, so the sweep has a copy to look at.
  const [held] = must(await world.playerA.db.from('inventory_lines').select('item_data').eq('id', id));
  const damage = (held?.item_data as { weapon?: { damage?: unknown } } | undefined)?.weapon?.damage;
  return own(OWN.update, 'pack update', damage === '1d6' ? null : `the carried item's damage: ${String(damage)}`);
}

/** A stackable item of the merges' own, with a power: its pack attached, its entry's id. */
async function pairEntry(index: number): Promise<string> {
  const { name, power, description } = itemWords(index);
  const rod = { id: 'canary-pair', name, category: 'trinket', stack: 20, appearsAs: 'Grey rod', startsUnidentified: true, description, abilities: [{ name: power, note: 'It hums.', uses: { count: 3, per: 'day' } }] };
  const packId = await attachOwn(ownPack(`Canary Fen Pairs ${index}`, '1', { items: [rod] }));
  return must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).single()).id as string;
}

/** Whether every line of a merge's item shows its face now; what they show, when one does not. */
async function facesOf(entryItem: string[], count: number): Promise<string | null> {
  const lines = must(await world.admin.from('inventory_lines').select('name, revealed_fields').in('id', entryItem)) as { name: string; revealed_fields: string[] }[];
  return lines.length === count && lines.every((l) => l.name === 'Grey rod' && l.revealed_fields.length === 0) ? null : `the lines: ${JSON.stringify(lines)}`;
}

/**
 * A told stack from which a player splits a part off, which joins it again, and is split once more; the GM hides the
 * name, and tries to undo the join and each hand-over (#1992): what stays or comes back shows its face.
 */
async function runResplit(): Promise<Outcome> {
  const { campaignId } = world;
  const entry = await pairEntry(OWN.resplit);
  const stack = (await did(world.gm, addItem, { carrier: carrier('W'), item: { libraryEntryId: entry, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 6, howGot: 'found' })).id;
  await did(world.gm, tellItem, { line: { id: stack, carrier: carrier('W') }, fact: 'everything' });
  const split = () => did(world.playerA, moveItem, { line: { id: stack, carrier: carrier('W') }, to: carrier('A'), qty: 2, of: 6 });
  const first = (await split()).id;
  await did(world.playerB, moveItem, { line: { id: first, carrier: carrier('A') }, to: carrier('W'), qty: 2, of: 2 });
  const second = (await split()).id;
  const ids = [...new Set([stack, first, second])];
  for (const [id, at] of [[stack, 'W'], [second, 'A']] as const) await did(world.gm, untellItem, { line: { id, carrier: carrier(at) }, fact: 'everything' });
  const moves = must(await world.admin.from('events').select('id, actor_user_id').in('target_id', ids).eq('type', 'inventory.move').order('seq', { ascending: false })) as { id: string; actor_user_id: string }[];
  // The database may refuse any of these; what it lets through is swept like the rest.
  for (const move of moves) await as(world.gm, undoChange, { campaignId, eventId: move.id, authorUserId: move.actor_user_id }, crypto.randomUUID());
  const left = must(await world.admin.from('inventory_lines').select('id').in('id', ids)).length;
  return own(OWN.resplit, 'a told stack split, joined and split > hidden > each hand-over undone', moves.length < 5 ? `${moves.length} lines of hand-overs` : await facesOf(ids, left));
}

/** Two lines of one item, each told on its own, then one stack: once its tell is undone, both show their face (#1992). */
async function runMerge(): Promise<Outcome> {
  const { campaignId } = world;
  const { name } = itemWords(OWN.merge);
  const entry = await pairEntry(OWN.merge);
  const give = async (to: 'W' | 'A', qty: number) =>
    (await did(world.gm, addItem, { carrier: carrier(to), item: { libraryEntryId: entry, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' })).id;
  const part = await give('A', 2);
  const stack = await give('W', 6);
  await did(world.gm, tellItem, { line: { id: part, carrier: carrier('A') }, fact: 'everything' });
  await did(world.gm, addToPartyXp, { campaignId, source: 'treasure', amount: 5, what: name, from: { kind: 'inventory_line', ref: part } });
  await did(world.gm, tellItem, { line: { id: stack, carrier: carrier('W') }, fact: 'everything' });
  const heard = JSON.stringify(must(await world.playerA.db.from('events').select('after').eq('target_id', part)));
  await did(world.playerB, moveItem, { line: { id: part, carrier: carrier('A') }, to: carrier('W'), qty: 2, of: 2 });
  const undo = async (type: string, author: Person) => {
    const [line] = must(await world.admin.from('events').select('id').eq('target_id', stack).eq('type', type).order('seq', { ascending: false }).limit(1));
    await did(world.gm, undoChange, { campaignId, eventId: line!.id as string, authorUserId: author.id });
  };
  await undo('inventory.tell', world.gm);
  await undo('inventory.move', world.playerB);
  return own(OWN.merge, 'two told lines joined > taken back', !heard.includes(name) ? 'the tell reached no player' : await facesOf([part, stack], 2));
}

/** A homebrew patch on a secret homebrew condition, deleted after it: the last line holds the condition's id (#1725). */
async function runPatch(): Promise<Outcome> {
  const { id, name, notes } = statusWords(OWN.patch);
  const save = (kind: 'condition' | 'patch', data: Record<string, unknown>) => did(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data });
  await save('condition', { id, name, notes, appearsAs: 'Restless', gmOnly: ['name', 'notes'] });
  await save('patch', { id: 'canary-mark', name: 'Canary mark', match: { kind: 'condition', ids: [id] }, change: { icon: '☽' } });
  await did(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'condition', packEntryId: id });
  await did(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'patch', packEntryId: 'canary-mark' });
  return { ...own(OWN.patch, 'homebrew condition deleted > its patch deleted'), kind: 'status' };
}

/** A homebrew patch on a known homebrew item's hidden notes, kept after the item is deleted: its row holds the notes (review of PR 1629, E2). */
async function runItemPatch(): Promise<Outcome> {
  const { notes } = itemWords(OWN.itemPatch);
  const save = (kind: 'item' | 'patch', data: Record<string, unknown>) => did(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data });
  await save('item', { id: 'canary-comb', name: 'Bone comb', category: 'trinket', forSale: false, notes, gmOnly: ['notes'] });
  must(await world.admin.from('known_items').insert({ campaign_id: world.campaignId, item_id: 'canary-comb' }).select('item_id'));
  await save('patch', { id: 'canary-comb-mark', name: 'Canary mark', match: { kind: 'item', ids: ['canary-comb'] }, change: { notes } });
  await did(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'item', packEntryId: 'canary-comb' });
  return own(OWN.itemPatch, 'known homebrew item deleted, its patch kept');
}

/**
 * A secret condition put on after a move of the clock, its time shown, the move undone, the time hidden again (#1682):
 * the Undo writes the condition's end anew on the row players read and on the GM's, each with a log line of its own.
 */
async function runClock(): Promise<Outcome> {
  const { id, name, notes } = statusWords(OWN.clock);
  await attachOwn(ownPack('Canary Fen Hours', '1', { conditions: [{ id, name, notes, appearsAs: 'Restless', gmOnly: ['name', 'notes', 'duration'] }] }));
  const campaignId = world.campaignId;
  const clock = (await loadScene(asDb(world.gm), campaignId))!.clock!;
  await did(world.gm, advanceTime, { campaignId, clock, seconds: 600 });
  const move = String(await latestChange(asDb(world.gm), campaignId, 'time.advance', world.gm.id, { table: 'campaign_clocks', id: clock.id }));
  const condition: Condition = { id, name, icon: null, stacks: false, levels: null, defaultRounds: null, note: notes };
  const [put] = await did(world.gm, addStatus, { target: { campaignId, characters: [wrenRef], secret: false }, status: { name, condition, timer: { seconds: SECRET_LENGTH, unit: 'turn' }, secret: false } });
  const row = async () => must(await world.admin.from('character_statuses').select('*').eq('id', put!.id).single()) as Parameters<typeof toCharacterStatus>[0] & { ends_at: number | null };
  await did(world.gm, showStatusPart, { character: wrenRef, status: toCharacterStatus(await row()), part: 'duration' });
  const before = Number((await row()).ends_at);
  await did(world.gm, undoChange, { campaignId, eventId: move, authorUserId: world.gm.id });
  const moved = Number((await row()).ends_at);
  await did(world.gm, hideStatusPart, { character: wrenRef, status: toCharacterStatus(await row()), part: 'duration' });
  const order = 'clock on > secret condition > time shown > clock undone > time hidden';
  return { ...own(OWN.clock, order, before - moved === 600 ? null : `clock undone: the end went from ${before} to ${moved}`), kind: 'status' };
}

/**
 * A level taken with a garb item, the GM's hidden charges set on it, and the player's Undo of the level (#1356). Beside it
 * two items that an Update renamed (#1858): the garb names the hood by its old id, so players are sent its face alone; the
 * veil is named by nothing, so they are sent nothing of it.
 */
async function runGarb(): Promise<Outcome> {
  const { name, description } = itemWords(OWN.garb);
  const garbPack = await attachOwn(
    ownPack('Canary Fen Patrons', '1', {
      classes: [{ id: 'hedge-caster', name: 'Hedge caster', progression: [{ level: 1, spellSlots: [1] }, { level: 4, spellSlots: [2, 1] }] }],
      patrons: [{ id: 'heron-mother', name: 'The Heron Mother', followers: { classes: ['hedge-caster'] }, holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle', itemIds: ['reed-mantle', 'canary-old-hood'] }] }],
      items: [
        { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing', forSale: false },
        { id: 'canary-hood', name: `${name} hood`, category: 'trinket', description, forSale: false, startsUnidentified: true, replaces: ['canary-old-hood'] },
        { id: 'canary-veil', name: `${name} veil`, category: 'trinket', description, forSale: false, replaces: ['canary-old-veil'] },
      ],
    }),
  );
  const opened = must(await world.playerB.db.rpc('campaign_library', { campaign: world.campaignId })) as unknown;
  expect(JSON.stringify(opened), 'players are sent the renamed hood').toContain('"canary-hood"');
  const mantle = must(await world.admin.from('library_entries').select('id').eq('pack_id', garbPack).eq('pack_entry_id', 'reed-mantle').single()).id as string;
  const odo = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3,
        classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, creation: { patron: { id: 'heron-mother', name: 'The Heron Mother' } },
      })
      .select('id')
      .single(),
  ).id as string;
  const character = { id: odo, campaignId: world.campaignId, ownerUserId: world.playerB.id };
  // A level the GM gave has no needs (lu-29), so no downtime or XP stands in the way.
  await did(world.gm, giveLevel, { character, classIndex: 0, level: 4, reason: 'Held the keep door', gains: [] });
  await did(world.playerB, confirmLevel, { character, classIndex: 0, level: 4, hpGain: 3, garb: [mantle] });
  const line = must(await world.admin.from('inventory_lines').select('id').eq('actor_id', odo).single()).id as string;
  // The GM's row alone, as in fix-1356-confirm-level-checks.test.ts: the app's command marks the line too, and a marked
  // line refused the Undo before #1356.
  must(await world.gm.db.from('inventory_line_secrets').insert({ id: line, campaign_id: world.campaignId, charges_total: CHARGES, spent: false }).select('id'));
  const taken = must(
    await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'level.confirm').eq('target_table', 'actors').eq('target_id', odo).order('seq', { ascending: false }).limit(1),
  )[0]!.id as string;
  const undone = await as(world.playerB, undoChange, { campaignId: world.campaignId, eventId: taken, authorUserId: world.playerB.id }, crypto.randomUUID());
  const refused = 'The garb has been used since. Put it back first.';
  // The same of a patron picked in play (#2681): its garb, the unidentified hood by its old id too, hidden charges on the
  // mantle, and the player's Undo refused.
  const fen = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name: 'Fenny', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 4,
        classes: [{ classRef: 'hedge-caster', level: 4, xp: 5000 }], hp_max: 8, hp_current: 8, creation: {},
      })
      .select('id')
      .single(),
  ).id as string;
  const hood = must(await world.admin.from('library_entries').select('id').eq('pack_id', garbPack).eq('pack_entry_id', 'canary-hood').single()).id as string;
  const ref: CharacterRef = { id: fen, campaignId: world.campaignId, ownerType: 'user', ownerUserId: world.playerB.id, approval: 'approved', archived: false };
  await did(world.playerB, pickPatron, { character: ref, patronId: 'heron-mother', garb: [mantle, hood] });
  const held = must(await world.admin.from('inventory_lines').select('id').eq('actor_id', fen).eq('library_entry_id', mantle).single()).id as string;
  must(await world.gm.db.from('inventory_line_secrets').insert({ id: held, campaign_id: world.campaignId, charges_total: CHARGES, spent: false }).select('id'));
  const back = await as(world.playerB, undoPickPatron, { campaignId: world.campaignId, characterId: fen, authorUserId: world.playerB.id }, crypto.randomUUID());
  const level = undone.ok ? 'undo: it was not refused' : undone.message === refused ? null : `undo: ${undone.message}`;
  const pick = back.ok ? 'undo of the pick: it was not refused' : back.message === "The garb has been used since, so this can't be undone." ? null : `undo of the pick: ${back.message}`;
  return own(OWN.garb, 'level garb > hidden charges > undo refused; pick in play > garb > hidden charges > undo refused', level ?? pick);
}

/**
 * Words players read with a link mark to a person of the pack's: the setting's (a spell, a calendar, an open table), an
 * item given out, a status put on, a homebrew spell saved, changed and deleted, and a day's weather (#2103, #2072, #2157).
 */
async function runLinks(expedition: string): Promise<Outcome> {
  const word = `Q7I${num(OWN.links)}`;
  const mark = `[[npc:${word}|the ferryman]]`;
  // A weather table that only the kept part of the rules names.
  const kept = `kept-${word.toLowerCase()}`;
  const packId = await attachOwn(
    ownPack('Canary Fen Marks', '1', {
      npcs: [{ id: word, name: 'The ferryman' }],
      spells: [{ id: 'fen-hush', name: `Hush of ${mark}`, level: 1, description: `Taught by ${mark}.` }],
      calendars: [{ id: 'fen-count', name: 'Fen count', months: [{ name: 'Thawmonth', days: 28 }], notes: `Kept by ${mark}.` }],
      rulesSets: [
        { id: 'fen-weather', name: 'Fen weather', weather: { tables: { any: 'canary-sky' } } },
        { id: 'fen-weather-kept', name: 'Fen weather by night', gmOnly: ['weather'], weather: { tables: { winter: kept } } },
      ],
      tables: [
        { id: 'canary-sky', name: 'Fen sky', die: '1d6', gmOnly: false, rows: [{ roll: 1, result: `Rain, says ${mark}` }] },
        { id: kept, name: 'Fen night sky', die: '1d6', rows: [{ roll: 2, result: 'Grey drizzle' }] },
      ],
      items: [{ id: 'marked-lamp', name: `Lamp of ${mark}`, category: 'trinket', notes: `Lost by ${mark}.`, properties: [`Burns for ${mark}`] }],
      conditions: [{ id: 'marked-chill', name: `Chill of ${mark}`, notes: `Cured by ${mark}.` }],
    }),
  );
  const [lamp] = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'marked-lamp'));
  const given = await did(world.gm, addItem, { carrier: carrier('W'), item: { libraryEntryId: lamp!.id as string, name: 'marked-lamp', category: 'trinket', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
  const chill: Condition = { id: 'marked-chill', name: `Chill of ${mark}`, icon: null, stacks: false, levels: null, defaultRounds: null, note: `Cured by ${mark}.` };
  await did(world.gm, addStatus, { target: { campaignId: world.campaignId, characters: [wrenRef], secret: false }, status: { name: chill.name, condition: chill, timer: null, secret: false } });
  const spell = { id: 'own-hush', name: 'Own hush', level: 1, description: `Taught by ${mark}.` };
  for (const level of [1, 2]) await did(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'spell', data: { ...spell, level } });
  await did(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'spell', packEntryId: spell.id });
  const weather = await did(world.gm, enterWeather, { campaignId: world.campaignId, expeditionId: expedition, period: 0, startsAt: 0, tableId: 'canary-sky', roll: '1', rolledBy: 'players' });
  // Then the GM changes it to a roll on a table that only the kept part of the rules names: its id is the word.
  const changed = await did(world.gm, correctWeather, { campaignId: world.campaignId, weather, tableId: kept, roll: '2' });
  const wrong = given.name !== 'Lamp of the ferryman' ? `item: ${given.name}` : weather.result !== 'Rain, says the ferryman' ? `weather: ${weather.result}` : changed.result !== 'Grey drizzle' ? `changed weather: ${changed.result}` : null;
  return own(OWN.links, 'words with a link mark > item given > status > homebrew > weather > weather changed', wrong);
}

/** A trap's answer whose hazard and row the GM never showed, noted, then the expedition's end and Downtime (#1193, #1668). */
async function runTrap(expedition: Parameters<typeof endExpedition.run>[2]['expedition']): Promise<Outcome> {
  const word = `Q7A${num(OWN.trap)}`;
  const trapRow = `flagstone-q7k${num(OWN.trap)}`;
  const crypt = { id: 'flooded-crypt', name: 'Flooded crypt', type: 'location', hazards: [{ name: word, row: trapRow }], gm: { text: { blocks: [{ id: trapRow, p: `A low flagstone, Q7K${num(OWN.trap)}.` }] } } };
  const packId = await attachOwn(ownPack('The Flooded Crypt', '1.0.0', { locations: [crypt] }));
  const placeId = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'Flooded crypt (GM)', pack_id: packId, pack_entry_id: crypt.id, pack_key: '3' }).select('id').single()).id as string;
  must(await world.admin.from('place_pieces').insert({ campaign_id: world.campaignId, place_id: placeId, kind: 'hazard', body: 'A seam of loose flagstones', position: 1, gm_value: 'The pit', gm_trigger: 'Stepped on' }).select('id'));
  const visit = (await did(world.gm, setPlace, { campaignId: world.campaignId, group: 1, name: '', placeId })).id;
  if (!visit) throw new Error('the party did not move to the trap');
  const requestId = crypto.randomUUID();
  const answered = await as(world.gm, recordCheck, { campaignId: world.campaignId, record: { checkKey: trapKey(visit, 'hazard-0'), name: `${word} in 3`, source: 'location', outcome: 'miss', modifiers: [] } }, requestId);
  if (!answered.ok) throw new Error(answered.message);
  await noteOn(requestId, answered.value.id, 'check_results', `${word}: they never looked down.`);
  await did(world.gm, endExpedition, { campaignId: world.campaignId, expedition });
  await did(world.gm, startDowntime, { campaignId: world.campaignId, refills: {} });
  return own(OWN.trap, 'trap answer > note > downtime');
}

/** Runs the jobs `width` at a time. */
async function inTurn<T>(jobs: (() => Promise<T>)[], width: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]!();
      }
    }),
  );
  return out;
}

// ---- The sweep -------------------------------------------------------------------------------------------------------

/** A question to the database as its owner; the test goes on meanwhile: the command line takes a second to start (#1533). */
const queryLater = async <Row>(sql: string) => JSON.parse(await runSqlLater(sqlTarget(), sql)) as Row[];

/**
 * How each players' read function's required arguments are filled, by the argument's name: the campaign, the reader's
 * own character, or the reader. A read with a required argument named nowhere here fails S2 until it has a row. Rows a
 * read of today does not use stay, so a new read named the usual way is swept at once.
 */
const READ_ARGS: Record<string, (reader: Person) => unknown> = {
  campaign: () => world.campaignId,
  campaign_id: () => world.campaignId,
  p_campaign: () => world.campaignId,
  for_campaign: () => world.campaignId,
  in_campaign: () => world.campaignId,
  character: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  actor: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  actor_id: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  character_id: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  // The one level's grid, with the party's marker and its plan on it (#1790).
  grid: () => gridId,
  // A players' read asked as the reader themself: what that player reads (c15f).
  as_player: (reader) => reader.id,
  // The GM's eye on a creature's picture (#1664): the party's group, and the creature shown in the mill (#1959).
  party_group: () => 1,
  pack: () => sceneRun.packId,
  the_kind: () => 'statBlock',
  the_entry: () => LURKER,
  // The GM's eyes at a place read ahead (#2388): the cave, where a line waits.
  place_entry: () => 'cn-cave',
  // The visit of the Scene's town (#2098); no visit's id until the party comes there.
  visit: () => sceneRun.town || '00000000-0000-0000-0000-000000000000',
  // The read behind Draw (#1871), asked of Wren's thing with a table (PR 2193); of no line until it is given out.
  the_line: () => sceneRun.deck || '00000000-0000-0000-0000-000000000000',
  // The merchant of the later secrets' town (#2257); of no town until it is made.
  town: () => sceneRun.shopTown || '00000000-0000-0000-0000-000000000000',
  shop: () => 'shop:cn-forge',
  // That merchant's stall, as the reader's own character reads it (#2259).
  who: (reader) => (reader.id === world.playerB.id ? world.ashId : world.wrenId),
  entry_key: () => 'place:cn-stall',
};
/** A read of one level is asked for the plan's level, the one with the Scene's doors (#1959) and the labelled one (N16), once each has a map. */
const levels = () => [gridId, sceneRun.gridId, sceneRun.laterGridId, sceneRun.deepGridId].filter(Boolean).map((grid) => ({ grid }));
/** Reads that answer nothing with their defaults, each with the arguments it is asked with (#1959). */
const ASKED_AGAIN: Record<string, () => Record<string, unknown>[]> = {
  // The GM's eyes on the dagger's properties, by its place in the mill's treasure.
  magic_item_rows: () => [{ the_place: sceneRun.places[0], item_key: '0:thing' }],
  // The names of a thing's own table, then each of its two rows (#1871).
  item_table: () => [{}, { row_at: 0 }, { row_at: 1 }],
  place_rows_ready: () => [sceneRun.laterPackId].filter(Boolean).map((pack) => ({ pack })),
  // What a pack said of its ways and places, for each pack with a level (#1955).
  door_shape: () => [sceneRun.packId, sceneRun.laterPackId].filter(Boolean).map((pack) => ({ pack })),
  // The money changer of that town, and the one that the pack keeps for the GM (#2266).
  money_changer_for_players: () => ['service:cn-scales', KEPT_CHANGER].map((entry_key) => ({ entry_key })),
  money_changer_for_gm: () => ['service:cn-scales', KEPT_CHANGER].map((entry_key) => ({ entry_key })),
  // The store of each of the two there (#2268).
  stored_coins_for_players: () => ['service:cn-scales', KEPT_CHANGER].map((entry_key) => ({ entry_key })),
  // The merchants' lines where Wren is, and where Ash alone is (#2264).
  town_services_for_players: () => ['place:cn-stall', LOFT_KEY].map((entry_key) => ({ entry_key })),
  town_services_for_gm: () => ['place:cn-stall', LOFT_KEY].map((entry_key) => ({ entry_key })),
};

/**
 * Leaks this test found on `main` when it was written, listed and not fixed here (#1496, point 6), each with its ticket:
 * the sequence (as the failure names it), the kinds of canary it excuses (never one that is never told) and the places
 * (a pattern over "table <name>, column <name>" or "function <name>"). The list only shrinks: S1 fails once one no
 * longer leaks, so the fix takes its line off. Empty since #1510 (told, removed, the removal undone).
 */
const KNOWN_LEAKS: { sequence: string; kinds: Kind[]; places: RegExp; ticket: string }[] = [];

/** Reads not swept, each with its reason. Every name here is a stable function `authenticated` may run. */
const NOT_SWEPT: Record<string, string> = {
  weather_die: "answers a weather table's die by the table's id, a player's only for a table their rules name (weatherTables.scenario.ts)",
};

/** Swept reads that may answer a player with an error, each with why. Any other error fails S2. */
const READ_FAILS_OK: Record<string, string> = {};

interface ReadFunction {
  name: string;
  args: { name: string | null; type: string }[];
  required: number;
}
interface Readable {
  table: string;
  columns: string[];
}
interface Hit {
  reader: string;
  where: string;
  kind: Kind;
  index: number;
  snippet: string;
}
/** One sweep's findings: its hits, the reads that failed, and each read (reader and table or function) that answered. */
interface Sweep {
  hits: Hit[];
  failed: string[];
  answered: Set<string>;
}
const newSweep = (): Sweep => ({ hits: [], failed: [], answered: new Set() });

function hitsIn(value: unknown, reader: string, where: string, into: Hit[]) {
  if (value === null || value === undefined) return;
  const text = (typeof value === 'string' ? value : JSON.stringify(value)).replace(CATEGORY_LIST_ENTRY, '"id":"(a category list)"');
  for (const match of text.matchAll(FIND)) {
    const kind = (match[1]?.toUpperCase() ?? (match[3] !== undefined ? 'C' : match[4] !== undefined ? 'R' : match[5] !== undefined ? 'Q' : match[6] !== undefined ? 'W' : match[7] !== undefined ? 'L' : match[8] !== undefined ? 'B' : match[9] !== undefined ? 'OB' : match[10] !== undefined ? 'PN' : 'X')) as Kind;
    const index = Number(match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? match[7] ?? match[10] ?? (kind === 'B' ? OWN.clock : kind === 'OB' ? OWN.update : OWN.garb));
    const at = match.index ?? 0;
    into.push({ reader, where, kind, index, snippet: text.slice(Math.max(0, at - 40), at + 40) });
  }
  for (const { index, at } of sceneSecretsIn(text, sceneRun)) into.push({ reader, where, kind: 'Z', index, snippet: text.slice(Math.max(0, at - 40), at + 40) });
}

/** The cap on rows one read answers (supabase/config.toml, `max_rows`). */
const PAGE = 1000;
/**
 * Reads a table page by page until a page comes back empty, in the order of its id where it has one; the count the
 * database gives must match the rows read. A view with no id has no fixed order, so it fails if it fills a page.
 */
async function sweepTable(person: Person, reader: string, readable: Readable, into: Sweep) {
  const select = readable.columns.map((c) => `"${c}"`).join(',');
  const ordered = readable.columns.includes('id');
  let rowsRead = 0;
  let total: number | null = null;
  for (let from = 0; ; from += PAGE) {
    const base = person.db.from(readable.table).select(select, { count: 'exact' });
    const { data, error, count: rows } = await (ordered ? base.order('id') : base).range(from, from + PAGE - 1);
    if (error) {
      // A range past the last row answers 416 with nothing to read: the end.
      if (from > 0 && error.code === 'PGRST103') break;
      into.failed.push(`${reader}: table ${readable.table}: ${error.message}`);
      return;
    }
    into.answered.add(`${reader}: table ${readable.table}`);
    total = rows ?? total;
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    if (page.length === 0) break;
    if (!ordered && page.length >= PAGE) into.failed.push(`${reader}: table ${readable.table}: ${page.length} rows with no id to page them in order`);
    rowsRead += page.length;
    for (const row of page) for (const column of readable.columns) hitsIn(row[column], reader, `table ${readable.table}, column ${column}`, into.hits);
    for (const { index, column } of restsIn(page, rests)) into.hits.push({ reader, where: `table ${readable.table}, column ${column}`, kind: 'Z', index, snippet: 'until a rest' });
  }
  if (total !== null && total !== rowsRead) into.failed.push(`${reader}: table ${readable.table}: read ${rowsRead} rows of ${total}`);
}
const PLAYERS_SCENE_READS = ['scene_for_players', 'scene_now_for_players', 'scene_ways_for_players'];
async function sweepFunction(person: Person, reader: string, read: ReadFunction, into: Sweep) {
  const args: Record<string, unknown> = {};
  for (const arg of read.args.slice(0, read.required)) args[arg.name!] = READ_ARGS[arg.name!]!(person);
  for (const more of ASKED_AGAIN[read.name]?.() ?? ('grid' in args ? levels() : [{}])) {
    const { data, error } = await person.db.rpc(read.name, { ...args, ...more });
    if (error) {
      if (!(read.name in READ_FAILS_OK)) into.failed.push(`${reader}: function ${read.name}: ${error.message}`);
      return;
    }
    into.answered.add(`${reader}: function ${read.name}`);
    if (Array.isArray(data) && data.length >= PAGE) into.failed.push(`${reader}: function ${read.name}: ${data.length} rows, so it may be cut at the cap`);
    // The players' Scene is told part by part, so that a secret's row can name the one part that may hold it (#1959); its
    // two small reads too (#2318, #2336).
    const inParts = PLAYERS_SCENE_READS.includes(read.name);
    const { parts, ...rest } = inParts ? (data as { parts: Record<string, unknown> }) : { parts: {} };
    hitsIn(inParts ? rest : data, reader, `function ${read.name}`, into.hits);
    for (const [part, value] of Object.entries(parts)) hitsIn(value, reader, `function ${read.name}, part ${part}`, into.hits);
    for (const { index, column } of restsIn(data, rests)) into.hits.push({ reader, where: `function ${read.name}`, kind: 'Z', index, snippet: `until a rest, in ${column}` });
  }
}
const sweepable = (read: ReadFunction) => !(read.name in NOT_SWEPT) && read.args.slice(0, read.required).every((a) => a.name !== null && a.name in READ_ARGS);
async function sweepAs(person: Person, reader: string, into: Sweep) {
  await inTurn(readables.map((readable) => () => sweepTable(person, reader, readable, into)), 8);
  await inTurn(reads.filter(sweepable).map((read) => () => sweepFunction(person, reader, read, into)), 8);
}

/** The place the plan was drawn at, one row of it shown; the known one beside it; two visited with nothing shown (#1924). */
const fen = { cellar: '', ledge: '', sill: '', nook: '', loft: '' };
/** Where the veiled one and the rider were met (#2058): players read two rows of it, one for each box. */
let veiledPlace = '';
let outcomes: Outcome[] = [];
let readables: Readable[] = [];
let reads: ReadFunction[] = [];
const players = newSweep();
const gm = newSweep();
/**
 * The players' functions asked where the party stands now (#1959): most send only the place a group is at, and the one
 * sweep at the end finds the party somewhere else.
 */
const onTheWay = newSweep();
/**
 * The two reads of all that the packs in play say, a second each. They don't ask where the party stands, so on the way they
 * are asked only at the first place and where a step since the sweep before changed what they say: a pack, an Update, an
 * eye of a town (#1533: both players' answers at all 14 places, compared). The sweep at the end asks them again.
 */
const PACK_READS = ['campaign_library', 'campaign_rules'];
const PACKS_CHANGED_BEFORE = ['the mill', 'the market', 'the market, each on their own'];
const sweptOnTheWay: string[] = [];
async function sweepHere(place: string) {
  sweptOnTheWay.push(place);
  const asked = reads.filter((read) => sweepable(read) && (!PACK_READS.includes(read.name) || PACKS_CHANGED_BEFORE.includes(place)));
  const readers = [[world.playerA, 'player A'], [world.playerB, 'player B']] as const;
  await inTurn(readers.flatMap(([person, reader]) => asked.map((read) => () => sweepFunction(person, `${reader} at ${place}`, read, onTheWay))), 16);
}
const seconds = { actions: 0, own: 0, scene: 0, sweep: 0 };

async function imported(pack: Parameters<typeof importPack.run>[2]['pack']): Promise<string> {
  const done = await as(world.gm, importPack, { pack }, crypto.randomUUID());
  if (!done.ok) throw new Error(done.message);
  return done.value as string;
}

/**
 * The party at a place with a level's map, a plan drawn to a stair the pack hides, and a turn that walks its first two
 * squares (#1790): the plan's rows, its events and the turn's all hold squares and a way no player may read.
 */
async function planOnTheMap() {
  const campaignId = world.campaignId;
  const did = async <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> => {
    const done = await as(world.gm, command, input, crypto.randomUUID());
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
    return done.value;
  };
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack', formatVersion: 4, meta: { name: 'Canary Fen Stairs', kind: 'adventure' },
      conditions: [GRIP],
      locations: [
        { id: 'fen-deep', name: 'The Fen Deep', type: 'area', rules: [{ id: 'deep-walk', name: 'Q7Y0003 walkers', text: 'They walk.', encounter: true }, { id: 'deep-keep', name: 'Q7Y0004 keeping', text: 'Kept.', gmOnly: true }] },
        {
          id: 'fen-cellar', name: 'The Fen Cellar', type: 'location', parentId: 'fen-deep', key: 'Q7Y0002', gmOnly: ['key'],
          gm: {
            text: { blocks: [{ id: 'step', p: 'A wet step.' }, { id: 'niche', p: 'Q7Y0001 waits in the niche.' }, { id: HATCH.row, p: 'A hatch, Q7M0001, under the straw.' }] },
            sections: [{ heading: 'The old damp', text: 'It has always dripped.' }, { heading: 'A tale kept', text: 'Q7Y0008 dug it.' }, { heading: 'A tale taken back', text: 'Q7Y0009 sealed it.' }],
          },
          rules: [{ id: 'cellar-drip', name: 'The drip', text: 'It drips.', encounter: true }, LEDGE],
          hazards: [{ name: 'The loose step', trigger: 'Trodden on', row: 'step' }, HATCH],
        },
        { id: 'fen-vault', name: 'The Fen Vault', type: 'location', parentId: 'fen-deep', key: 'Q7Y0014' },
        { id: 'fen-sill', name: 'The Fen Sill', type: 'location', parentId: 'fen-deep', key: 'Q7Y0013', gm: { text: { blocks: [{ id: 'silt', p: 'Silt on the sill.' }] } } },
        { id: 'fen-well', name: 'The Q7Y0005 Well', type: 'location', parentId: 'fen-deep', key: '3' },
        { id: 'fen-ledge', name: 'The Fen Ledge', type: 'location', parentId: 'fen-deep', key: 'Q7Y0007', gmOnly: ['key'], gm: { text: { blocks: [{ id: 'moss', p: 'Moss on the ledge.' }] } } },
        { id: 'fen-stall', name: 'The Fen Stall', type: 'building', parentId: 'fen-cellar', key: 'Q7Y0010', gmOnly: ['key'] },
        { id: 'fen-hush', name: 'The Q7Y0006 Hush', type: 'area' },
        { id: 'fen-nook', name: 'The Fen Nook', type: 'location', parentId: 'fen-hush', key: 'Q7Y0012' },
        { id: 'fen-loft', name: 'The Fen Loft', type: 'location', parentId: 'fen-hush' },
        // A place with a picture and a diagram (#2043); the party never comes here, and the picture is shown all the same.
        { id: 'fen-store', name: 'The Q7J0001 Store', type: 'location', gm: { text: { blocks: [{ picture: 'fen-art-lamps' }, { picture: 'fen-art-door' }, { picture: 'fen-crop-bins' }] } } },
      ],
      images: [
        { id: 'fen-art-lamps', file: 'art/lamps.webp', type: 'art', title: 'Q7J0002 lamps', alt: PICTURE_ALT, visibility: 'revealable' },
        { id: 'fen-art-door', file: 'art/door.webp', type: 'art', title: '', alt: 'Q7J0003 burnt into a door.', visibility: 'revealable' },
        { id: 'fen-crop-bins', file: 'art/bins.webp', type: 'crop', title: 'Q7J0004 bins', alt: 'Q7J0005 from above.', visibility: 'gm' },
        { id: 'fen-chart', file: 'maps/chart.webp', type: 'map', title: 'The fen, a chart', alt: 'Reeds and black water.', locationIds: ['fen-deep'], pins: PINS },
      ],
      routes: [
        { id: STAIR, from: 'fen-cellar', to: 'fen-vault', hidden: true, travel: { value: 1, unit: 'turn' } },
        // The players' ways on from here (#2025): one marked by its type alone, never sent, and a plain one that is.
        { id: 'fen-crawl', from: 'fen-cellar', to: 'fen-vault', type: 'secret', travel: [{ by: 'crawl', name: 'Crawl Q7E0001', value: 1, unit: 'turn' }] },
        { id: 'fen-steps', from: 'fen-cellar', to: 'fen-vault', type: 'path', travel: [{ by: 'walk', name: STEPS, value: 1, unit: 'turn' }] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  stairPackId = await imported(read.pack);
  await did(attachPack, { campaignId, packId: stairPackId });
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The Fen Cellar, a plan', visibility: 'gm' }).select('id').single()).id as string;
  const comeTo = async (name: string, values: Record<string, unknown>) => {
    const id = must(await world.admin.from('places').insert({ campaign_id: campaignId, name, pack_id: stairPackId, ...values }).select('id').single()).id as string;
    await did(setPlace, { campaignId, group: 1, name, placeId: id });
    return id;
  };
  // Two places of one Area visited with nothing shown: no read may tell what they sit in, or that they sit together (#1924).
  fen.nook = await comeTo('The Fen Nook', { pack_entry_id: 'fen-nook', pack_parent_id: 'fen-hush', pack_key: 'Q7Y0012' });
  fen.loft = await comeTo('The Fen Loft', { pack_entry_id: 'fen-loft', pack_parent_id: 'fen-hush' });
  // One row shown at the ledge, then one at the cellar: a shown place sends its rules, its trail and the known ledge.
  // The ledge's map is shown, under a title that is the GM's name of a place players call something else (#2037).
  must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Q7Y0011 Sump', players_name: 'The low room' }).select('id'));
  // It is a copy of the pack's chart, so the pins behind it are there to leak (#2389, #2390).
  const chart = must(await world.admin.from('library_entries').select('id').eq('pack_id', stairPackId).eq('kind', 'map').eq('pack_entry_id', 'fen-chart').single()).id as string;
  const shown = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The Q7Y0011 Sump', visibility: 'all', map_entry_id: chart }).select('id').single()).id as string;
  const spots = async () => must(await world.playerA.db.rpc('map_ways_for_players', { campaign: campaignId }));
  fen.ledge = await comeTo('The Fen Ledge', { pack_entry_id: 'fen-ledge', pack_parent_id: 'fen-deep', pack_key: 'Q7Y0007', map_asset_id: shown });
  await did(showBookRow, { campaignId, placeId: fen.ledge, group: 1, rowId: 'moss' });
  // Where the party stands is told while it stands there, once it is shown (#2390; Francis, 2026-12-30), and nothing more.
  expect(await spots()).toEqual([{ group_number: 1, route_id: null, x: 61.390002, y: 42 }]);
  // And one at the sill, whose number the pack keeps open: no read may tell that one either (#2045).
  fen.sill = await comeTo('The Fen Sill', { pack_entry_id: 'fen-sill', pack_parent_id: 'fen-deep', pack_key: 'Q7Y0013' });
  // The ledge's map is still up and nothing of the sill is shown: its pin is a canary here too.
  expect(must(await world.playerA.db.rpc('map_for_players', { campaign: campaignId }))).toHaveLength(1);
  const atTheSill = await spots();
  hitsIn(atTheSill, 'player A at the sill, nothing shown', 'function map_ways_for_players', onTheWay.hits);
  // Nor any other figure: a plain pin is no canary.
  expect(atTheSill).toEqual([]);
  await did(showBookRow, { campaignId, placeId: fen.sill, group: 1, rowId: 'silt' });
  const place = await comeTo('The Fen Cellar', { pack_entry_id: 'fen-cellar', pack_parent_id: 'fen-deep', pack_key: 'Q7Y0002', map_asset_id: map });
  await did(showBookRow, { campaignId, placeId: place, group: 1, rowId: 'step' });
  fen.cellar = place;
  // The cellar has a players' town list with one place on it, made by the GM; the list is read once a piece is shown (#2042).
  must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Fen Stall', pack_id: stairPackId, pack_entry_id: 'fen-stall', pack_parent_id: 'fen-cellar', pack_key: 'Q7Y0010' }).select('id'));
  must(await world.admin.from('places').update({ safety: 'safe', town: { 'place:fen-stall': { name: 'The Fen Stall', kind: 'other', shown: true, open: true } } }).eq('id', place).select('id'));
  const visit = must(await world.admin.from('group_places').select('id').eq('campaign_id', campaignId).eq('place_id', place).eq('moved_on', false).eq('undone', false).single()).id as string;
  // A trap of the cellar whose row is shown, answered as the trap card names it, with the kept number (#2070).
  await did(recordCheck, { campaignId, record: { checkKey: trapKey(visit, 'hazard-0'), name: 'The loose step in Q7Y0002', source: 'location', outcome: 'hit', modifiers: [], secret: false } });
  // A piece of the cellar is shown too: without one, players are sent no town list. A book row alone counts for the ways on
  // since the Scene's final review (N7), not for that list.
  const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: place, kind: 'clue', body: 'A dry shelf, Q7Z0063.' }).select('id').single()).id as string;
  must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: visit, piece_id: piece, group_number: 1 }).select('id'));
  // One picture of a place's text is shown; the diagram beside it is refused (#2043).
  for (const mapId of ['fen-art-lamps', 'fen-art-door', 'fen-crop-bins']) await did(addPackPicture, { packId: stairPackId, ownerUserId: world.gm.id, mapId, type: mapId.includes('crop') ? 'crop' : 'art', image: new Blob([mapId], { type: 'image/png' }) });
  const eye = async (entryId: string) => showEntryPicture(registry, asDb(world.gm), await userOf(world.gm), { campaignId, group: 1, entry: { packId: stairPackId, kind: 'image', entryId } });
  const [lamps, bins] = [await eye('fen-art-lamps'), await eye('fen-crop-bins')];
  if (!lamps.ok || bins.ok) throw new Error(`the pictures of a place's text: ${lamps.ok ? 'the diagram was shown' : lamps.message}`);
  // Of its Knowledge one section is shared, one never, and one shared and taken back.
  for (const [sectionAt, share] of [[0, true], [2, true], [2, false]] as const) await did(setKnowledgeShare, { campaignId, group: 1, packId: stairPackId, entryId: 'fen-cellar', sectionAt, share });
  gridId = (await did(addLevelGrid, { campaignId, placeId: place, assetId: map, width: 500, height: 400, feet: 5, pixels: 10, walls: [], doors: [] })).id;
  await did(placeParty, { campaignId, group: 1, gridId, at: [470, 306] });
  await did(setGroupPlan, { campaignId, group: 1, gridId, path: PLAN, way: STAIR });
  const clock = (await loadScene(asDb(world.gm), campaignId))!.clock!;
  await did(advanceTime, { campaignId, clock, seconds: 600, plans: [{ group: 1, walked: PLAN.slice(0, 2) }] });
  // The party's night (#1804): put away and given back, broken, and left open for the sweep. A night stands only while its
  // expedition does, so it is made here, on the one that runs to the end.
  const night = await did(startNight, { campaignId, group: 1, endsAt: NIGHT_END });
  await did(putNightAway, { campaignId, nightId: night.id });
  await did(undoChange, { campaignId, eventId: String(await latestChange(asDb(world.gm), campaignId, 'night.putAway', world.gm.id, { table: 'group_nights', id: night.id })), authorUserId: world.gm.id });
  await did(breakNight, { campaignId, nightId: night.id });
  // A rule of the place catches Wren (#1911): once undone, with the GM's note on its line, and once left as it is. What
  // players read is the hit points and the condition, and nothing of the rule.
  const caught = { campaignId, group: 1, placeId: place, entryId: 'fen-cellar', ruleId: LEDGE.id, people: [{ characterId: world.wrenId, damage: 1 }] };
  const hit = await did(hitByRule, caught);
  const line = String(await latestChange(asDb(world.gm), campaignId, 'rule.hit', world.gm.id, { table: 'rule_hits', id: hit.id }));
  await did(addNote, { campaignId, text: `${LEDGE.name} did it.`, annotatesEventId: line });
  await did(undoChange, { campaignId, eventId: line, authorUserId: world.gm.id });
  await did(hitByRule, caught);
  // A trap of the place (#1796): sprung on Wren, which puts a secret condition on, and armed again; with that condition's
  // name shown, sprung, noted and undone; sprung again and noted; armed again; and disarmed and noted, the name hidden
  // again, as it is at the sweep. Player A reads two alerts of it, and nothing of the trap or of the true name.
  const trap = { campaignId, placeId: place, rowId: HATCH.row };
  const spring = { ...trap, people: [{ characterId: world.wrenId, damage: 1, conditions: [{ id: GRIP.id }], words: ['Hold on'] }] };
  await did(springTrap, spring);
  await did(rearmTrap, trap);
  const held = must(await world.admin.from('status_hidden_parts').select('id').eq('campaign_id', campaignId).eq('condition_id', GRIP.id).single()).id as string;
  const status = (await loadStatuses(asDb(world.gm), campaignId))!.find((s) => s.id === held)!;
  await did(showStatusPart, { character: wrenRef, status, part: 'name' });
  const trapLine = async (type: string, id: string) => String(await latestChange(asDb(world.gm), campaignId, type, world.gm.id, { table: 'trap_changes', id }));
  const sprung = await trapLine('trap.spring', (await did(springTrap, spring)).id);
  await did(addNote, { campaignId, text: `${HATCH.name} dropped.`, annotatesEventId: sprung });
  await did(undoChange, { campaignId, eventId: sprung, authorUserId: world.gm.id });
  await did(springTrap, spring);
  const told = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'trap_spring_lines').order('seq', { ascending: false }).limit(1))[0]!.id as string;
  await did(addNote, { campaignId, text: `${HATCH.name} dropped again.`, annotatesEventId: told });
  await did(rearmTrap, trap);
  const disarmed = await did(disarmTrap, trap);
  await did(addNote, { campaignId, text: `${HATCH.name} is wedged.`, annotatesEventId: await trapLine('trap.disarm', disarmed.id) });
  await did(hideStatusPart, { character: wrenRef, status, part: 'name' });
}

/**
 * Hooks sent to the party from givers the pack keeps for the GM (#1906): a person it marks whole, one with a mark that
 * can't be read, one marked null, and one the importer refuses, whose role it hides; and a giver in the book's own words
 * whom the hook itself marks. One more, from an open person, is the proof that a giver does come with a send.
 * The same people's hooks are sent from a second pack whose hook entries hold no mark, as a pack imported before #1906
 * (#1951): there the database alone keeps them back. Not the hook with its own mark: without it nothing tells of a secret.
 * Answers how many hooks were sent.
 */
async function hooksFromHiddenGivers(): Promise<number> {
  const givers = [
    { id: 'open-one', name: 'Mother Tallow', role: 'harbour clerk' },
    { id: 'whole-one', name: 'The ferryman Q7V0001', role: 'Q7V0001 of the dark ferry', gmOnly: true },
    { id: 'Refused One', name: 'The eel seller', role: 'Q7V0001 for the reeve', gmOnly: ['role'] },
    { id: 'odd-one', name: 'The bell founder Q7V0001', role: 'Q7V0001 of the sluice', gmOnly: 'true' },
    { id: 'null-one', name: 'The reed cutter Q7V0001', role: 'Q7V0001 of the fen', gmOnly: null },
  ];
  const hook = { name: 'The dark ferry', text: 'The ferry bell rings at night.', pays: '' };
  const theirs = givers.map(({ id }) => ({ ...hook, id: `from-${id.toLowerCase().replace(' ', '-')}`, giverNpcId: id }));
  const itself = { ...hook, id: 'marked-itself', giver: { name: 'The keeper Q7V0001', role: 'Q7V0001 of the weir' }, gmOnly: ['giver'] };
  const sendAll = async (pack: ReturnType<typeof ownPack>) => {
    const from = await attachOwn(pack);
    const hooks = pack.entries.filter((e) => e.kind === 'adventureHook');
    for (const { packEntryId } of hooks) await did(world.gm, sendHook, { campaignId: world.campaignId, packId: from, hookId: packEntryId, actorId: null, body: hook.text, pays: '' });
    return hooks.length;
  };
  const older = ownPack('Canary Old Ferry', '1.0.0', { npcs: givers, adventureHooks: theirs });
  const unmarked = older.entries.map((e) => (e.kind === 'adventureHook' ? { ...e, data: Object.fromEntries(Object.entries(e.data).filter(([field]) => field !== 'gmOnly')) } : e));
  return (await sendAll(ownPack('Canary Dark Ferry', '1.0.0', { npcs: givers, adventureHooks: [...theirs, itself] }))) + (await sendAll({ ...older, entries: unmarked }));
}

/**
 * A person whose printed name is a secret (#2058), by each way the app names a person to players: the GM shows their box,
 * sends a hook they give, shows them as a mentor, and answers an encounter with them. The GM's device sends the printed
 * name for the last two, as the app does. The same for a creature with a name for players: its box, an encounter with it,
 * and the XP the party gets for it. And a row of two tables of the place whose printed titles are secrets (#2092), one in
 * the text and one named by id. The party moves to their place, so it runs before the plan is drawn.
 */
async function meetTheVeiledOne(): Promise<string> {
  const { campaignId } = world;
  const gm = <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => did(world.gm, command, input);
  const printed = 'The drowned queen Q7F0001';
  const packId = await attachOwn(
    ownPack('Canary Sluice', '1.0.0', {
      statBlocks: [{ id: 'veiled-rider', name: `${printed}, mounted`, shortName: 'The rider Q7F0001', playerView: { name: VEILED }, hp: '9d8', fields: { Armour: '3' } }],
      npcs: [{ id: 'veiled-one', name: printed, role: 'ferry hand', locationId: 'sluice', playerView: { name: VEILED, description: 'She never lifts her veil.' }, gm: { wants: 'The bell of Q7F0001' } }],
      adventureHooks: [{ id: 'from-veiled', name: 'The veiled ask', text: 'Bring reeds.', pays: '', giverNpcId: 'veiled-one' }],
      locations: [{ id: 'sluice', name: 'The Sluice House', type: 'location', gm: { text: { blocks: [{ id: 'veil', title: printed, tap: { npc: 'veiled-one' }, box: [{ p: 'Q7F0001 waits.' }, { lead: 'Wants', text: 'The bell of Q7F0001' }] }, { id: 'rider', title: 'The rider Q7F0001', box: [{ p: 'Reeds hang from the saddle.' }, { statLine: 'Q7F0001: armour 3', statBlockId: 'veiled-rider' }] }, { id: 'pegs', table: { title: 'What Q7F0002 stole', playerView: { title: PEGS }, columns: ['d4', 'Thing'], rows: [['1-4', 'A wet cloak']] } }, { id: 'bench', tableRef: 'veiled-thefts' }] } } }],
      tables: [{ id: 'veiled-thefts', name: 'What Q7F0002 hid', playerView: { name: BENCH }, die: 'd4', rows: [{ min: 1, max: 4, result: 'A tin whistle' }] }],
    }),
  );
  const sluice = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Sluice House', pack_id: packId, pack_entry_id: 'sluice' }).select('id').single()).id as string;
  await gm(setPlace, { campaignId, group: 1, name: 'The Sluice House', placeId: sluice });
  await gm(showBookRow, { campaignId, placeId: sluice, group: 1, rowId: 'veil' });
  await gm(sendHook, { campaignId, packId, hookId: 'from-veiled', actorId: null, body: 'Bring reeds.', pays: '' });
  await gm(showMentor, { campaignId, person: { packId, entryId: 'veiled-one' }, words: { name: printed, classes: 'any', level: 5, trainsTo: null, place: '' } });
  await gm(showBookRow, { campaignId, placeId: sluice, group: 1, rowId: 'rider' });
  for (const rowId of ['pegs', 'bench']) await gm(showBookRow, { campaignId, placeId: sluice, group: 1, rowId, tableRow: 0 });
  for (const [piece, otherName] of [[{ npcId: 'veiled-one' }, printed], [{ statBlockId: 'veiled-rider' }, 'The rider Q7F0001']] as const) {
    const card = await gm(meetEncounter, { campaignId, placeId: sluice, pieces: [piece] });
    await gm(answerSurprise, { campaignId, encounterId: String(card.id), run: 1, otherName, answer: 'others' });
  }
  await gm(addToPartyXp, { campaignId, source: 'foes', amount: 5, what: `${printed}, mounted ×2` });
  // An open check under its table's name, and the row rolled on it (#2155): the GM's device sends the printed title.
  const check = await gm(recordCheck, { campaignId, record: { checkKey: 'sluice-check', name: 'What Q7F0002 hid', source: 'location', outcome: 'hit', modifiers: [], secret: false } });
  await gm(setCheckRoll, { campaignId, result: check, tableId: 'veiled-thefts', roll: '1–4', rowText: 'What Q7F0002 hid: A tin whistle' });
  return sluice;
}

beforeAll(async () => {
  const catalogue = readCatalogue();
  // A failure waits for its `await` below: with no word on it here, the run would stop at it first.
  catalogue.catch(() => undefined);
  world = await buildWorld();
  packId = await imported(itemPack(ITEM_ORDERS.length));
  statusPackId = await imported(statusPack(STATUS_ORDERS.length));
  for (const pack of [packId, statusPackId]) {
    const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId: pack }, crypto.randomUUID());
    if (!attached.ok) throw new Error(attached.message);
  }
  const beforeGarb = Date.now();
  const garb = await runGarb();
  seconds.own = Date.now() - beforeGarb;
  const started = await as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon' }, crypto.randomUUID());
  if (!started.ok) throw new Error(started.message);
  for (const row of must(await world.admin.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId)) as { id: string; pack_entry_id: string }[]) {
    itemEntries.set(Number(row.pack_entry_id.replace('rod-', '')), row.id);
  }
  wrenRef = toCharacterRef(must(await world.admin.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status').eq('id', world.wrenId).single()));

  const begun = Date.now();
  outcomes = await inTurn(
    [...ITEM_ORDERS.map((order, i) => () => runItem(i, order)), ...STATUS_ORDERS.map((order, i) => () => runStatus(i, order))],
    4,
  );
  seconds.actions = (Date.now() - begun) / 1000;
  const ownBegun = Date.now();
  outcomes.push(garb, await runHomebrew(), await runUpdate(), await runPatch(), await runItemPatch(), await runClock(), await runMerge(), await runResplit(), await runLinks(started.value.id), await runTrap(started.value));
  seconds.own = (seconds.own + Date.now() - ownBegun) / 1000;
  // The trap's sequence moves the party, and a plan stands only for the visit it was drawn on (the GM's read,
  // group_plans_now), so the plan is drawn on a second expedition, after the last move of the party.
  const planned = await as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon' }, crypto.randomUUID());
  if (!planned.ok) throw new Error(planned.message);
  veiledPlace = await meetTheVeiledOne();
  // The Scene's secrets (#1959): those that need the party elsewhere before the plan, the suggested paths after it.
  await catalogue;
  const tools: SceneTools = { world, registry, userOf, did, as: (person, command, input) => as(person, command, input, crypto.randomUUID()), sweepHere };
  const sceneBegun = Date.now();
  await keepSceneSecrets(tools, sceneRun, statusWords(OWN.caught), statusWords(OWN.woken));
  await keepLaterSecrets(tools, sceneRun);
  await keepMagicSecrets(tools);
  await keepPackTabSecrets(tools, sceneRun);
  await keepUsedPower(tools);
  await keepCreationSecrets(tools);
  rests = await keepTablesAndRests(tools);
  seconds.scene = (Date.now() - sceneBegun) / 1000;
  for (const [index, order] of [[OWN.caught, 'put on by a rule'], [OWN.woken, 'put on by a bad night']] as const) outcomes.push({ ...own(index, order), kind: 'status' });
  await planOnTheMap();
  hooksSent = await hooksFromHiddenGivers();
  await suggestPaths(tools, sceneRun, gridId);

  const swept = Date.now();
  // The GM reads every canary: proof that each kind a player never reads is there to be found.
  await Promise.all([sweepAs(world.playerA, "player A (Wren's)", players), sweepAs(world.playerB, "player B (Ash's)", players), sweepAs(world.gm, 'the GM', gm)]);
  seconds.sweep = (Date.now() - swept) / 1000;
  console.log(
    `hidden canary (${FULL ? 'full' : 'day'} set): ${ITEM_ORDERS.length} item and ${STATUS_ORDERS.length} status sequences in ${seconds.actions.toFixed(1)} s, the 8 of their own in ${seconds.own.toFixed(1)} s, the Scene's secrets with ${sweptOnTheWay.length} sweeps on the way in ${seconds.scene.toFixed(1)} s; ` +
      `swept ${readables.length} tables and views and ${reads.filter(sweepable).length} of ${reads.length} read functions for 2 players and the GM in ${seconds.sweep.toFixed(1)} s ` +
      `(${players.answered.size} reads answered, ${players.failed.length} failed; the GM's sweep: ${gm.answered.size} answered, ${gm.failed.length} failed). ` +
      `Steps run: ${[...ran].map(([a, n]) => `${a} ${n}`).join(', ')}. ` +
      `Stopped early: ${outcomes.filter((o) => o.stoppedAt).map((o) => `[${o.kind} ${o.order}: ${o.stoppedAt}]`).join(' ') || 'none'}. ` +
      `Lines identified with the true name not among their told facts: ${[...new Set(oddLines)].map((o) => `[${o}]`).join(' ') || 'none'}.`,
  );
}, 1_800_000);

/**
 * Every table and view `authenticated` may select in `public`, with the columns it may select (a column grant narrows
 * it), and every stable or immutable function in `public` it may run that no extension owns.
 */
async function readCatalogue() {
  const columnsAsked = queryLater<{ table_name: string; column_name: string }>(
    `select table_name, column_name from information_schema.column_privileges
     where table_schema = 'public' and privilege_type = 'SELECT' and grantee in ('authenticated', 'PUBLIC')
     group by table_name, column_name order by table_name, column_name`,
  );
  const readsAsked = queryLater<{ name: string; args: { name: string | null; type: string }[] | string; nargs: number; ndefaults: number }>(
    `select p.proname as name, p.pronargs as nargs, p.pronargdefaults as ndefaults,
       (select coalesce(json_agg(json_build_object('name', a.name, 'type', format_type(a.type, null)) order by a.i), '[]'::json)
          from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[]), coalesce(p.proargnames, array[]::text[]),
                      coalesce(p.proargmodes, array_fill('i'::"char", array[p.pronargs]))) with ordinality a(type, name, mode, i)
          where a.mode in ('i', 'b', 'v')) as args
     from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile in ('s', 'i')
       and has_function_privilege('authenticated', p.oid, 'EXECUTE')
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     order by p.proname`,
  );
  const [columns, functions] = await Promise.all([columnsAsked, readsAsked]);
  const byTable = new Map<string, string[]>();
  for (const c of columns) byTable.set(c.table_name, [...(byTable.get(c.table_name) ?? []), c.column_name]);
  readables = [...byTable].map(([table, cols]) => ({ table, columns: cols }));
  reads = functions.map((r) => {
    const args = (typeof r.args === 'string' ? JSON.parse(r.args) : r.args) as { name: string | null; type: string }[];
    return { name: r.name, args, required: Number(r.nargs) - Number(r.ndefaults) };
  });
}

afterAll(async () => {
  if (!world) return;
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  for (const pack of [packId, statusPackId, stairPackId, sceneRun.packId, sceneRun.laterPackId, ...ownPackIds]) if (pack) await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 300_000);

const outcomeOf = (hit: Hit) => outcomes.find((o) => o.kind === CANARIES[hit.kind].of && o.index === hit.index);
const orderOf = (kind: 'item' | 'status', order: string) => outcomes.find((o) => o.kind === kind && o.order === order && !o.stoppedAt);

describe('the hidden-values canary (#1496)', () => {
  it('S1: no player read holds a value whose fact is hidden at the end of its sequence, past the known leaks on main', () => {
    const seen = new Set<string>();
    const leaks = [...onTheWay.hits, ...players.hits].flatMap((hit) => {
      if (hit.kind === 'Z') {
        if (mayReadScene(hit.index, hit.reader, hit.where)) return [];
        return [`${SCENE_SECRETS[hit.index]?.what ?? `an unknown secret of the Scene, ${hit.index}`}: ${hit.reader} reads it in ${hit.where}: …${hit.snippet}…`];
      }
      const outcome = outcomeOf(hit);
      if (outcome?.told.has(hit.kind)) return [];
      const sequence = outcome ? `${outcome.kind}: ${outcome.order}` : '';
      const known = KNOWN_LEAKS.find((k) => k.sequence === sequence && k.kinds.includes(hit.kind) && toldOf(hit.kind) !== 'never' && k.places.test(hit.where));
      if (known) {
        seen.add(`${known.sequence} ${hit.kind}`);
        return [];
      }
      return [`${CANARIES[hit.kind].what}, sequence "${outcome?.order ?? `#${hit.index}`}"${outcome?.stoppedAt ? ` (stopped at ${outcome.stoppedAt})` : ''}: ${hit.reader} reads it in ${hit.where}: …${hit.snippet}…`];
    });
    expect([...new Set(leaks)]).toEqual([]);
    // The list only shrinks: each kind a known leak names must still leak, or its line (or kind) is taken off. A leak
    // whose sequence is not in this run's set (the day's set lacks some of the full set's) is checked at night.
    const ran = new Set(outcomes.map((o) => `${o.kind}: ${o.order}`));
    const fullSet = new Set(itemOrders(3, ITEM_ACTIONS).map((order) => `item: ${order.join(' > ')}`));
    expect(KNOWN_LEAKS.map((k) => k.sequence).filter((s) => !s.startsWith('status: ') && !fullSet.has(s))).toEqual([]);
    expect(KNOWN_LEAKS.filter((k) => ran.has(k.sequence)).flatMap((k) => k.kinds.filter((kind) => !seen.has(`${k.sequence} ${kind}`)).map((kind) => `${k.sequence} ${kind} (${k.ticket})`))).toEqual([]);
  });

  it("S2: every players' read function is swept or named in NOT_SWEPT, and every read answers whole, as a player and as the GM", () => {
    const missing = reads
      .filter((read) => !(read.name in NOT_SWEPT))
      .flatMap((read) => read.args.slice(0, read.required).filter((a) => a.name === null || !(a.name in READ_ARGS)).map((a) => `${read.name}(${a.name ?? '(no name)'} ${a.type})`));
    expect(missing).toEqual([]);
    expect(Object.keys(NOT_SWEPT).filter((name) => !reads.some((read) => read.name === name))).toEqual([]);
    expect(Object.keys(READ_FAILS_OK).filter((name) => !reads.some((read) => read.name === name))).toEqual([]);
    expect(players.failed).toEqual([]);
    expect(onTheWay.failed).toEqual([]);
    expect(gm.failed).toEqual([]);
    // The two reads of the packs were asked on the way too, at each place named for it (#1533).
    expect(PACKS_CHANGED_BEFORE.filter((place) => !sweptOnTheWay.includes(place))).toEqual([]);
    for (const reader of ['player A', 'player B']) for (const place of PACKS_CHANGED_BEFORE) for (const read of PACK_READS) expect(onTheWay.answered.has(`${reader} at ${place}: function ${read}`), `${read} at ${place}`).toBe(true);
    // The players' one read and its two small ones are among those swept (#2318, #2336).
    expect(reads.filter(sweepable).map((read) => read.name)).toEqual(expect.arrayContaining(PLAYERS_SCENE_READS));
    // Each table and each swept function answered each reader (a function in READ_FAILS_OK may not).
    for (const [sweep, readers] of [
      [players, ["player A (Wren's)", "player B (Ash's)"]],
      [gm, ['the GM']],
    ] as const) {
      const expected = readers.flatMap((reader) => [
        ...readables.map((r) => `${reader}: table ${r.table}`),
        ...reads.filter(sweepable).filter((r) => !(r.name in READ_FAILS_OK)).map((r) => `${reader}: function ${r.name}`),
      ]);
      expect(expected.filter((read) => !sweep.answered.has(read))).toEqual([]);
    }
  });

  it('S3: the sweep sweeps: each step ran, each kind is found where it should be, and the plain sequences end hidden', async () => {
    for (const action of ITEM_ACTIONS) expect(ran.get(`item ${action}`) ?? 0, `item ${action}`).toBeGreaterThan(0);
    for (const action of STATUS_ACTIONS) expect(ran.get(`status ${action}`) ?? 0, `status ${action}`).toBeGreaterThan(0);
    expect(readables.length).toBeGreaterThan(20);
    expect(players.hits.some((h) => h.where.startsWith('table '))).toBe(true);
    expect(players.hits.some((h) => h.where.startsWith('function '))).toBe(true);
    // Each kind that can be told is read by a player in a sequence where it is told.
    for (const kind of TOLD_KINDS) {
      expect(players.hits.some((h) => h.kind === kind && outcomeOf(h)?.told.has(kind)), `a told ${CANARIES[kind].what}`).toBe(true);
    }
    // Each kind that is never told is there for the GM to read.
    for (const kind of NEVER_KINDS) expect(gm.hits.some((h) => h.kind === kind), `the GM reads ${CANARIES[kind].what}`).toBe(true);
    // Each sequence of its own ran to its end, and what it holds is there for the GM to read (#1631).
    for (const [index, kinds] of [
      [OWN.homebrew, ['N', 'D']],
      [OWN.update, ['N', 'D', 'OB']],
      [OWN.garb, ['X', 'N', 'D']],
      [OWN.trap, ['A', 'K']],
      [OWN.patch, ['R']],
      [OWN.clock, ['S', 'T', 'B']],
      [OWN.itemPatch, ['G']],
      [OWN.links, ['I']],
      [OWN.merge, ['N', 'P', 'D']],
      [OWN.resplit, ['N', 'P', 'D']],
    ] as const) {
      const outcome = outcomes.find((o) => o.kind === CANARIES[kinds[0]].of && o.index === index);
      expect(outcome?.stoppedAt, outcome?.order).toBeNull();
      for (const kind of kinds) expect(gm.hits.some((h) => h.kind === kind && h.index === index), `the GM reads ${CANARIES[kind].what} of "${outcome?.order}"`).toBe(true);
    }
    // The GM's notes on the lines of the tells, the shows and the trap were made, and the GM reads them.
    for (const table of ['inventory_lines', 'character_statuses', 'check_results']) expect(ran.get(`${table} note`) ?? 0, `${table} note`).toBeGreaterThan(0);
    for (const kind of ['N', 'S', 'A'] as const) expect(gm.hits.some((h) => h.kind === kind && h.where === 'table notes, column text'), `a note with ${CANARIES[kind].what}`).toBe(true);
    // The trap's row was kept with its answer, so the sweep read the store that holds it (#1668).
    expect(gm.hits.some((h) => h.kind === 'K' && h.where === 'table trap_answer_rows, column row_id'), "the GM reads a trap's row where its answer keeps it").toBe(true);
    // A plan's canaries are in each place that holds a plan, and the players' read of the level answers for its walked squares.
    for (const kind of ['Q', 'W'] as const) {
      for (const where of [`table group_plans, column ${kind === 'Q' ? 'path' : 'way'}`, 'function group_plans_now', 'table events, column after']) {
        expect(gm.hits.some((h) => h.kind === kind && h.where === where), `the GM reads ${CANARIES[kind].what} in ${where}`).toBe(true);
      }
    }
    // Each word the place doesn't show is there for the GM, and the place was shown while the players were swept: they
    // read its open row, its own encounter rule, the Area above it and the known ledge beside it, and of the two places with
    // nothing shown the name alone (#1924).
    for (const index of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) expect(gm.hits.some((h) => h.kind === 'Y' && h.index === index), `the GM reads Q7Y00${String(index).padStart(2, '0')}`).toBe(true);
    for (const index of [1, 2, 3, 4, 5]) expect(gm.hits.some((h) => h.kind === 'PN' && h.index === index), `the GM reads pin ${index}`).toBe(true);
    // They read the answer of the cellar's trap by the trap's name alone (#2070).
    expect(must(await world.playerA.db.from('check_results').select('name').eq('campaign_id', world.campaignId).like('name', 'The loose step%'))).toEqual([{ name: 'The loose step' }]);
    // The players read the place on the town list with no number (#2042), and the map under their name of the place (#2037).
    expect(must(await world.playerA.db.rpc('scene_town', { campaign: world.campaignId }))).toMatchObject([{ name: 'The Fen Stall', map_number: null }]);
    // Beside it the market's map, by its own title (#2250).
    const images = must(await world.playerA.db.rpc('shown_images', { campaign: world.campaignId })) as { name: string; kind: string }[];
    expect(images.map(({ name, kind }) => `${kind}: ${name}`).sort()).toEqual(['map: The Fen Ledge', 'map: The market, drawn']);
    // Each word of the pictures is there for the GM, the shown one's title in its record too, and the party reads the shown
    // one's own words (#2043).
    for (const index of [1, 2, 3, 4, 5]) expect(gm.hits.some((h) => h.kind === 'J' && h.index === index), `the GM reads Q7J000${index}`).toBe(true);
    expect(gm.hits.some((h) => h.kind === 'J' && h.index === 2 && h.where === 'table picture_shows, column entry_name'), "the GM reads a shown picture's title in its record").toBe(true);
    expect(must(await world.playerA.db.rpc('shown_pictures', { campaign: world.campaignId }))).toMatchObject([{ group_number: 1, alt: PICTURE_ALT }]);
    const scene = must(await world.playerA.db.rpc('scene_for_players', { campaign: world.campaignId })) as { parts: Record<string, { kind?: string; key?: string; name?: string; heading?: string; place_id?: string; above?: unknown }[]> };
    expect(scene.parts.scene_place_rows!.map((r) => r.place_id).sort()).toEqual([fen.cellar, fen.ledge, fen.sill, ...Array<string>(4).fill(veiledPlace), ...sceneRun.places].sort());
    expect(scene.parts.place_rules_for_players!.map((r) => r.name)).toEqual(['The drip']);
    expect(scene.parts.knowledge_for_players!.map((r) => r.heading)).toEqual(['The old damp']);
    expect(scene.parts.place_card_for_players!.filter((r) => r.kind === 'known')).toMatchObject([{ place_id: fen.ledge, name: 'The Fen Ledge', key: '' }, { place_id: fen.sill, name: 'The Fen Sill', key: '' }]);
    const aboveOf = (id: string) => scene.parts.visited_place_names!.find((r) => r.place_id === id)?.above;
    expect(aboveOf(fen.cellar)).toMatchObject([{ name: 'The Fen Deep', kind: 'area' }]);
    for (const id of [fen.nook, fen.loft]) expect(aboveOf(id)).toEqual([]);
    // So is the open night's, and it is still open.
    for (const where of ['table group_nights, column ends_at', 'function group_nights_now', 'table events, column after']) {
      expect(gm.hits.some((h) => h.kind === 'L' && h.where === where), `the GM reads ${CANARIES.L.what} in ${where}`).toBe(true);
    }
    // The players are sent the ways on from the plan's place, the plain one alone (#2025).
    const waysOn = must(await world.playerA.db.rpc('campaign_ways_on', { campaign: world.campaignId })) as { ways: { name: string }[] }[];
    expect(waysOn.flatMap((w) => w.ways.map((one) => one.name))).toEqual([STEPS]);
    // The GM's own read of that way has the far end's number, so the sweep looked for one that is there (#2045).
    expect(gm.hits.some((h) => h.kind === 'Y' && h.index === 14 && h.where.startsWith('function campaign_ways_on')), 'the GM reads the number of a way’s far end').toBe(true);
    // The players read every hook sent (six, and five from the pack with no marks on its hooks; two more, the veiled one's
    // and the Scene's own, #1959) and four givers: the open one of each pack, from the pack with no marks the refused
    // person's name, whose role alone is hidden, and the veiled one by the name for players.
    expect(hooksSent).toBe(11);
    expect(must(await world.playerA.db.from('hook_sends').select('id').eq('campaign_id', world.campaignId))).toHaveLength(hooksSent + 2);
    const tallow = { name: 'Mother Tallow', role: 'harbour clerk' };
    expect(must(await world.playerA.db.from('hook_send_givers').select('name, role').eq('campaign_id', world.campaignId).order('name'))).toEqual([tallow, tallow, { name: 'The eel seller', role: '' }, { name: VEILED, role: 'ferry hand' }]);
    // The veiled one did reach the players the other ways too, the creature's XP among them, and the GM reads the printed name in the library (#2058).
    expect(gm.hits.some((h) => h.kind === 'F' && h.where.startsWith('table library_entries')), `the GM reads ${CANARIES.F.what}`).toBe(true);
    const shownRows = JSON.stringify(must(await world.playerA.db.rpc('scene_place_rows', { campaign: world.campaignId })));
    // The rows of the two tables did too, under their titles for players (#2092), and the GM reads the printed ones.
    for (const title of [VEILED, PEGS, BENCH]) expect(shownRows).toContain(title);
    expect(gm.hits.some((h) => h.kind === 'F' && h.index === 2), "the GM reads the tables' printed titles").toBe(true);
    // So did the check recorded under one table's name, and its rolled row (#2155).
    expect(must(await world.playerA.db.from('check_results').select('name, row_text').eq('campaign_id', world.campaignId).eq('check_key', 'sluice-check'))).toEqual([{ name: BENCH, row_text: `${BENCH}: A tin whistle` }]);
    expect((must(await world.playerA.db.rpc('shown_mentors', { campaign: world.campaignId })) as { name: string }[]).map((m) => m.name)).toEqual([VEILED]);
    expect(JSON.stringify(must(await world.playerA.db.from('events').select('after').eq('campaign_id', world.campaignId).eq('type', 'encounter.surprise')))).toContain(VEILED);
    expect(must(await world.playerA.db.from('party_xp_lines').select('what').eq('campaign_id', world.campaignId).eq('source', 'foes'))).toEqual([{ what: `${VEILED} ×2` }]);
    // So is the rule that caught Wren, by its name and by its id, in the record, its lines and a note; and a player reads
    // that it happened (the people's own lines).
    for (const where of ['table rule_hits, column rule_name', 'table rule_hits, column rule_id', 'table events, column after', 'table notes, column text']) {
      expect(gm.hits.some((h) => h.kind === 'H' && h.where === where), `the GM reads ${CANARIES.H.what} in ${where}`).toBe(true);
    }
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'character.harmed')).length).toBeGreaterThan(0);
    // So is the trap that sprang on Wren, in each place that holds it, the GM's Scene (its state) and three notes with it;
    // and the players' sweep reached the alerts of the two springs that stand, the second with a name shown then.
    for (const where of ['table trap_changes, column row_id', 'table trap_changes, column trap_name', 'table trap_spring_lines, column trap_name', 'table events, column after', 'table notes, column text', 'function scene_for_gm']) {
      expect(gm.hits.some((h) => h.kind === 'M' && h.where === where), `the GM reads ${CANARIES.M.what} in ${where}`).toBe(true);
    }
    expect((await loadTrapAlerts(asDb(world.playerA), world.campaignId))?.map(({ characterId, damage, effects }) => ({ characterId, damage, effects }))).toEqual(
      [2, 1].map((stacks) => ({ characterId: world.wrenId, damage: 1, effects: [{ name: GRIP.appearsAs, stacks, time: null }, { words: 'Hold on' }] })),
    );
    // Each secret of the Scene is where the GM reads it, and each that a player is told is read by that player (#1959).
    const readsScene = (sweep: Sweep, index: string, reader: string, where = '') => sweep.hits.some((h) => h.kind === 'Z' && h.index === Number(index) && h.reader.startsWith(reader) && h.where.startsWith(where));
    expect(Object.entries(SCENE_SECRETS).filter(([index, { gm: where }]) => !readsScene(gm, index, 'the GM', where)).map(([index, { what }]) => `${index}: ${what}: in ${[...new Set(gm.hits.filter((h) => h.kind === 'Z' && h.index === Number(index)).map((h) => h.where))].join('; ') || 'nothing'}`)).toEqual([]);
    const both = { ...players, hits: [...onTheWay.hits, ...players.hits] };
    expect(Object.entries(SCENE_SECRETS).flatMap(([index, { what, told, tells }]) => told.filter((who) => !readsScene(both, index, `player ${who} `, tells)).map((who) => `player ${who}: ${what}`))).toEqual([]);
    // The sweeps on the way read something at each place, for each player: a shown row, there or at a place before it.
    for (const place of ['the mill', 'the loft', 'the pit', 'the level', 'the market', 'the hut, split', 'the lower floor']) for (const who of ['A', 'B']) expect(readsScene(onTheWay, '32', `player ${who} at ${place}`, 'function '), `player ${who} reads a shown row at ${place}`).toBe(true);
    // Of the level with the hidden door, shown and hidden again (#1791), each player reads the store's door alone, blocked,
    // so shut, with no state; and no room's number, of the two entered no more than of the cistern (#2045).
    for (const person of [world.playerA, world.playerB]) {
      const seen = await loadLevelForPlayers(asDb(person), sceneRun.gridId);
      expect(seen?.doors.map((door) => door.line)).toEqual([STORE_DOOR.line]);
      expect(seen?.looks).toEqual([{ line: STORE_DOOR.line, squares: STORE_DOOR.squares, open: false }]);
      expect((must(await person.db.rpc('level_for_players', { grid: sceneRun.gridId })) as { rooms: unknown }).rooms).toEqual([]);
    }
    // The two secret conditions: the GM reads the one a rule put on in the rule's record, and each, the bad night's too, in
    // what the GM keeps of a status on a character.
    const record = 'table rule_hits, column condition';
    const kept = [OWN.caught, OWN.woken].flatMap((index) => (['S', 'R', 'T'] as const).map((kind) => [kind, index, 'table status_hidden_parts'] as const));
    for (const [kind, index, where] of [['S', OWN.caught, record], ['R', OWN.caught, record], ...kept] as const) {
      expect(gm.hits.filter((h) => h.kind === kind && h.index === index).map((h) => h.where).join('; '), `where the GM reads ${CANARIES[kind].what}`).toContain(where);
    }
    const level = await loadLevelForPlayers(asDb(world.playerA), gridId);
    expect(level?.squares).toEqual([[470, 306], ...PLAN.slice(0, 2)]);
    // The told tests read each fact on its own: what each plain sequence leaves told (pick 6: a tell tells the spark).
    for (const [kind, order, told] of [
      ['item', '(added only)', []],
      ['item', 'tell', ['N', 'C', 'U']],
      ['item', 'tell > spark', ['N', 'U']],
      ['item', 'tell > hide', []],
      ['item', 'all', ['N', 'C', 'U', 'P', 'D', 'O']],
      ['item', 'all > hide', ['P']],
      ['status', 'put on', []],
      ['status', 'put on > show', ['S']],
    ] as const) {
      const outcome = orderOf(kind, order);
      expect(outcome, `${kind} ${order}`).toBeDefined();
      expect([...outcome!.told].sort(), `${kind} ${order}`).toEqual([...told].sort());
    }
  });

  // Last: it removes player A from the campaign that all the tests above read.
  it('S4: a player the GM has removed reads and changes nothing of this campaign, on the same sign-in', async () => {
    const campaign = world.campaignId;
    // The tables that name a campaign, and the functions that may change one: asked now, used at the end (#1533).
    const keptAsked = queryLater<{ table_name: string }>(
      `select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
       where c.table_schema = 'public' and c.column_name = 'campaign_id' and t.table_type = 'BASE TABLE' and c.table_name <> 'campaign_ticks' order by 1`,
    );
    const callsAsked = queryLater<{ name: string; args: { name: string; type: string }[] | string }>(
      `select p.proname as name, (select coalesce(json_agg(json_build_object('name', p.proargnames[i], 'type', format_type(p.proargtypes[i - 1], null)) order by i), '[]'::json)
         from generate_series(1, p.pronargs) i) as args
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile = 'v' and has_function_privilege('authenticated', p.oid, 'EXECUTE')
         and p.proname not in ('create_campaign', 'import_pack', 'redeem_invite', 'peek_invite') order by 1`,
    );
    for (const asked of [keptAsked, callsAsked]) asked.catch(() => undefined);
    const rowsRead = async (person: Person) =>
      new Map((await inTurn(readables.map(({ table, columns }) => async () => {
        const { data, error } = await person.db.from(table).select(columns.map((c) => `"${c}"`).join(',')).limit(1000);
        return [table, error ? [] : (data as unknown as Record<string, unknown>[])] as const;
      }), 8)).filter(([, rows]) => rows.length > 0));
    /** What each read function answers, asked by both of the same things: one character (Wren, else the one named), Player A. */
    const answers = async (person: Person, character = world.wrenId) =>
      new Map(await inTurn(reads.filter(sweepable).map((read) => async () => {
        const asked = (name: string) => {
          const value = READ_ARGS[name]!(world.playerA);
          return value === world.wrenId ? character : value;
        };
        const args = Object.fromEntries(read.args.slice(0, read.required).map((a) => [a.name!, asked(a.name!)]));
        const said: string[] = [];
        for (const more of ASKED_AGAIN[read.name]?.() ?? ('grid' in args ? levels() : [{}])) {
          const { data, error } = await person.db.rpc(read.name, { ...args, ...more });
          said.push(error ? `refused ${error.code}` : JSON.stringify(data));
        }
        return [read.name, said.join('\n')] as const;
      }), 8));

    // Two things in the player's own name, which a rule that asks only who owns a row would still give them: the GM's
    // word on a thing sent back, and a character that waits, which the GM approves after the removal.
    const put = async (table: string, row: Record<string, unknown>) => (must(await world.admin.from(table).insert({ campaign_id: campaign, ...row }).select('id').single()) as { id: string }).id;
    const whistle = await put('inventory_lines', { actor_id: world.wrenId, name: 'Bone whistle', category: 'gear', stack: 1, qty: 1, how_got: 'found' });
    const declined = await (taggedDb(asDb(world.gm), { type: 'inventory.decline', level: 'simple' }) as unknown as Person['db']).rpc('decline_item', { line: whistle, word: 'Too loud for the marsh.' });
    expect(declined.error).toBeNull();
    const waiting = await put('actors', { kind: 'pc', name: 'Teasel', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'pending' });

    // One request of the player's own, sent again with its own id (#2487).
    const asking = crypto.randomUUID();
    const ask = () => tagged(world.playerA, 'test.repeat', asking).rpc('request_sheet_change', { actor: world.wrenId, field: 'level', label: 'Level', to_value: 3 });
    const asked = must(await ask()) as { id: string };
    expect(must(await ask())).toMatchObject({ id: asked.id });

    // An outsider is the measure: what anyone signed in may read, and no more.
    const filesAsked = queryLater<{ bucket_id: string; name: string }>(`select bucket_id, name from storage.objects where split_part(name, '/', 1) = '${campaign}'`);
    const readsOf = async (person: Person) => {
      const [rows, said] = await Promise.all([rowsRead(person), answers(person)]);
      return { rows, said };
    };
    const [outside, before, files] = await Promise.all([readsOf(world.outsider), readsOf(world.playerA), filesAsked]);
    const more = (said: Map<string, string>) => [...said].filter(([name, text]) => text !== outside.said.get(name)).map(([name]) => name);
    // Before, the player reads: else the reads after it would prove nothing.
    expect([...before.rows.keys()].filter((table) => !outside.rows.has(table)).length).toBeGreaterThan(30);
    expect(more(before.said).length).toBeGreaterThan(20);
    expect(more(before.said)).toEqual(expect.arrayContaining([...PLAYERS_SCENE_READS, 'sent_back_words']));

    /** The campaign's files that the player can open, in every bucket (the rules of the files are not a table's). */
    const opens = async () => (await inTurn(files.map(({ bucket_id, name }) => async () => ((await world.playerA.db.storage.from(bucket_id).createSignedUrl(name, 60)).error ? [] : [name])), 8)).flat();
    expect((await opens()).length).toBeGreaterThan(0);

    const removed = await as(world.gm, removePlayer, { campaignId: campaign, userId: world.playerA.id, closeLinks: true }, crypto.randomUUID());
    expect(removed).toMatchObject({ ok: true });
    must(await world.gm.db.from('actors').update({ approval: 'approved' }).eq('id', waiting).select('id').single());
    expect(must(await world.admin.from('actors').select('owner_user_id, approval').eq('id', waiting).single())).toEqual({ owner_user_id: world.playerA.id, approval: 'approved' });

    expect((await ask()).error).toMatchObject({ code: '42501' });
    const after = await readsOf(world.playerA);
    expect(more(after.said)).toEqual([]);
    const [outsiders, theirs] = await Promise.all([answers(world.outsider, waiting), answers(world.playerA, waiting)]);
    expect([...theirs].filter(([name, text]) => text !== outsiders.get(name)).map(([name]) => name)).toEqual([]);
    expect(await opens()).toEqual([]);
    // The lists of the app itself, the person's own profile and their own tick (three numbers; Francis, 6 Dec 2026).
    const own: Record<string, (row: Record<string, unknown>) => boolean> = {
      profiles: (row) => row.id === world.playerA.id,
      campaign_ticks: (row) => row.user_id === world.playerA.id,
    };
    const left = [...after.rows].filter(([table, rows]) => (own[table] ? !rows.every(own[table]) : JSON.stringify(rows) !== JSON.stringify(outside.rows.get(table)))).map(([table]) => table);
    expect(left).toEqual([]);

    // And they change nothing: no row of any table that names the campaign, and no function they may call.
    const kept = (await keptAsked).map((r) => r.table_name);
    const print = () => queryLater<{ name: string; rows: string }>(kept.map((t) => `select '${t}' as name, count(*) || ' ' || coalesce(md5(string_agg(md5(x::text), '' order by md5(x::text))), '') as rows from public."${t}" x where campaign_id = '${campaign}'`).join(' union all '));
    // Beside it one row of each table that has any, read in one question: a question for each took two minutes (#1533).
    const [stood, likeRows] = await Promise.all([
      print(),
      queryLater<{ name: string; row: Record<string, unknown> | string }>(kept.map((t) => `(select '${t}' as name, to_jsonb(x) as row from public."${t}" x where campaign_id = '${campaign}' limit 1)`).join(' union all ')),
    ]);
    expect(stood.filter(({ rows }) => !rows.startsWith('0 ')).length).toBeGreaterThan(40);
    const likes = new Map(likeRows.map(({ name, row }) => [name, typeof row === 'string' ? (JSON.parse(row) as Record<string, unknown>) : row]));
    expect([...likes.keys()].sort()).toEqual(stood.filter(({ rows }) => !rows.startsWith('0 ')).map(({ name }) => name).sort());
    await inTurn(kept.map((table) => async () => {
      await world.playerA.db.from(table).update({ campaign_id: campaign }).eq('campaign_id', campaign);
      await world.playerA.db.from(table).delete().eq('campaign_id', campaign);
      await world.playerA.db.from(table).insert({ campaign_id: campaign });
      // A whole row, as the ones there: with a new id, and on the character still in their name.
      const row = likes.get(table);
      if (!row) return;
      await world.playerA.db.from(table).insert({ ...row, ...('id' in row ? { id: crypto.randomUUID() } : {}), ...('actor_id' in row ? { actor_id: waiting } : {}) });
    }), 8);
    const calls = (await callsAsked).map((c) => ({ name: c.name, args: (typeof c.args === 'string' ? JSON.parse(c.args) : c.args) as { name: string; type: string }[] }));
    expect(calls.length).toBeGreaterThan(150);
    const filled = ({ name, type }: { name: string; type: string }, character: string): unknown => {
      const known = name in READ_ARGS ? READ_ARGS[name]!(world.playerA) : undefined;
      if (known !== undefined) return known === world.wrenId ? character : known;
      const one = type.startsWith('uuid') ? character : /^(integer|bigint|smallint|numeric)/.test(type) ? 1 : type.startsWith('boolean') ? true : type.startsWith('json') ? {} : type.startsWith('text') ? 'describe' : null;
      return type.endsWith('[]') ? [one] : one;
    };
    for (const character of [world.wrenId, waiting]) {
      await inTurn(calls.map(({ name, args }) => async () => void (await (taggedDb(asDb(world.playerA), { type: name, level: 'simple' }) as unknown as Person['db']).rpc(name, Object.fromEntries(args.map((a) => [a.name, filled(a, character)]))))), 8);
    }
    const now = new Map((await print()).map(({ name, rows }) => [name, rows]));
    expect(stood.filter(({ name, rows }) => now.get(name) !== rows).map(({ name }) => name)).toEqual([]);
  }, 300_000);
});
