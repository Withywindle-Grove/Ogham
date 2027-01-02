// Test-only page for the Playwright layout checks (layout.html, tests/layout): the real screens against the
// in-memory stand-in database, filled with invented sample data. Never part of the built app.
//   ?as=gm      signed in as the GM (Priya)
//   ?as=player  signed in as a player with an approved, active character (Sam, playing Wren)
//   ?as=new     signed in as a player who joined but has no character yet (Jo)
//   (none)      signed out: the sign-in screen
//   &p1=1       the shared P1-like character (layoutP1Character.ts): "The Storm Lantern Road", Sam playing Brannoch
//               Fenward, with a full right column, a lit storm lantern and oil, a spear in hand, a pinned knife and
//               four statuses; every Player screen row of plan dec-13 is pictured against it
//   &gear=1     "The Fen Muster" on the invented fixture pack, Jo (?as=new) joined with no character: creation's Gear step
//               (&armour=on|off: its load in armour mode, and `window.__gmSetsTreasure()` for the GM's Carrying
//               treasure switch on Jo's new character, page 59: `on` with no treasure, `off` with 999 coins' weight)
//               (&kitNotes=1: the Warden's kit with notes and an added line, and a kit at 999 with a long name; 63-B)
//               (&spread=1|messy: the Lantern Warden's and the Bog folk's spreads in creation's entry; 72-B7)
//               (&capped=1|long: the stone kin's score changes capped at the setting's range; 63-C)
//   &gmWaiting=1  "The Fen Reckoning" on the invented fixture pack, Jo's Tam waiting for the GM (?as=gm), no score rolled;
//               with &spelllist=1 Tam is a Reed Witch who picked a spell list with a long name (cl-18)
//   &creation=full  "The Fen Census" on the whole fixture pack with creation-full.fixture.json over it, Jo (?as=new)
//               joined with no character: guided creation reaches every step (Method, Patron, the hit points row,
//               Roll for a name, First spells, Gear's pick and trinket sheets, Languages, Weapon skills, backgrounds,
//               Details); walked in tests/layout/creationWorld.spec.ts
//               (&marked=1: the Marsh Chaplain offered only by Kindred, then calling, and a third method, Point buy,
//               that hides it; FX7, #708, tests/layout/markedClass.spec.ts)
//   &send=refuse   the send command (Send to the GM) comes back refused while online
//   &send=offline  the send fails as offline: the device reads offline and the request errors, for the page's life (Try again never succeeds)
//   &slow=1     every answer from the stand-in database waits 600 ms, so creation's loading state (300 ms) shows
//   &leftOpen=attached|library|messy  packs whose books leave rules open (`noDefault`; ./leftOpenRules.ts)
//   &skills=1   Wren is a level 3 Lantern Warden with two skills (the pop-up scene); off by default, so the
//               gallery's pictures of Wren stay as they are
//   ?popupsFit=1 every form of the pop-up, with words too long for the screen, opened from the foot of a page taller
//               than the screen (FX2-7, #748; frame 72-B3); tests/layout/popupsFit.spec.ts
//   ?door=states|messy  a door's pop-up in its six states, or with a long key name (#1793; 97-G101), wired to no screen (src/gallery/DoorSpecimens.tsx)
//   ?playerTurn=tile|icons  the players' time tile and top row in a dungeon, and the weather's icons (src/gallery/PlayerTurnSpecimens.tsx)
//   ?playersMap=plain|long|rock|doors  the players' map in a dungeon (#959; frame 82-6), its card (src/testing/bigMapLayout.tsx)
//   ?bigMap=plain|guide|wall|noplan|stair|levels|split|long|large|nogrid|ways|secrets|rock|doors|labelled|labelsOnly|nospeed|rate|fast|spent|unread|asleep  the GM's
//               dungeon map (#1792; page 97: 97-G60 to G66, G100, G103), the app's DungeonMap opened at once (src/testing/bigMapLayout.tsx)
//               `drawn`, `drawnLong`, `drawnOne`, `drawnWays`, `drawnLarge`, `drawnStair`, `drawnNone`: levels the app draws; `drawnPlayers…`: a player's (#1864, #1865; src/testing/drawnMapLayout.tsx)
//   ?print=app  the whole app on the Print pop-up's database, for its Print rows (#1980, #2578), as its player or `&as=gm`
//   ?print=two|many|nopages  the Print pop-up of a character's official sheet (#1979; frames 101-5 to 101-10), for its
//               player or `&as=gm` (src/testing/printLayout.tsx)
//   ?crosshatch=98-1|98-2|98-3|98-4|98-5|oneRoom|threeWays|threeWaysPlayers|nothing|hundred|hundredNear  a level that the app
//               draws, alone (#1861, page 98; src/gallery/CrosshatchSpecimens.tsx); `&phone=1` at a phone's size
//   ?skyline=<a town's name>&size=<a pack's word>  the skyline of a town with no picture, alone (#2253; src/gallery/SkylineSpecimens.tsx)
//   ?stepperLimit=camp|activity  a player's camp card or activity buttons alone, for their steppers' limits (#1474; src/testing/stepperLimitScenes.tsx)
//   ?mapParts=1 the map tile and the map pop-up alone (dec-7 piece 5a), on an invented harbour picture, wired to no
//               screen: `loading` or `failed` for those frames, `&open=1` opens the pop-up at once
//   ?moveOn=gm  Moving on as parts (dec-7 piece 4a), wired to no screen: `gm` the GM's list (a plain way has no step
//               since sl-9: its tap moves), `frame` 97-G26's three rows, `asked` one glowing, `none`, `way-out` with End
//               expedition, `obstacle` a way's step open on its obstacle, `locked`, `locked-none`,
//               `locked-messy` a shut lock's step (EB8), `proposal` a proposed way (1 of 3), `proposal-plain`
//               one with no obstacle (2 of 3) (MoveOnLayoutPage, src/gallery/MoveOnSpecimens.tsx)
//   ?placePage=spots|spot|hand|none  the GM's place page (dec-7 piece 5b): see the block that builds it, below
//   &hidden=kind:field,…  those fields kept in each entry's hidden part (#844); &unread=1 never kept at all; see below;
//               tests/layout/gmHiddenFacts.spec.ts
//   &presets=lost  River Rules' presets on a rules set Fen Rules wins (#842); &titled=1 River Rules' book named by its
//               title (#842); tests/layout/ruleSourcesPictures.spec.ts
//   &lights=several    two reed lamps beside Wren's rushlights (the Light tile's "Light which?")
//   &lights=party|out|ten  the party's lights on the GM's Scene (#2357): see the block that builds them
//   &finds=1    new until Got it (K20b): the GM has just sent a Bronze ring to Wren (his send, K16b); `two` two pearls
//               onto her six as well (his Add item, which joins the stack); `many` six things (the card's "and N
//               more"); `hundred` a hundred things (the Pack's count past 99, "99+", K19b); `long` one long name;
//               `none` nothing yet; with &coin=1 (K21b), `coin` 240 herons alone (FD4),
//               `cap` 3 crowns and 999,999,969 herons in one send, her herons at their cap (FD4b B), `hoard` 240
//               herons, two moon opals, four boat hooks and a hooded lantern in one send (FD5b); `bundle` a hoard row
//               of one bundle of ten arrows, sent by the hoard's own rows (KG-6, P-7: "Arrow ×10"). The page then offers
//               `window.__findArrives(name)`, `window.__stashArrives(name, qty)` (K18e: the GM's send to the party
//               stash, told by a toast) and
//               `window.__gmUndoesFind()`, the GM's send and its Undo while the page is open
//               &longName=1 (K18c, page 51's 51-1): Wren's name made long, the card above it on a phone's Player tab
//   ?placeCard=1 the players' place card (#1688) in the page's card area; `bare` nothing shown, `nameless` a section of a
//               place not known, `new` at no place with a section shared, `messy` long names and 999
//   ?knowledge=1 the GM's Region sheet open on Knowledge (97-G68), its shares kept on the page: `one` a lone section
//               (set out in blocks), `empty` a place with nothing written, `area` a Location with its own and its
//               Area's, `alone` nothing of its own, `neither`, `long` long names
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/fonts.css';
import '../ui/tokens.css';
import '../ui/base.css';
import '../ui/buttons.css';
import '../ui/tileSurface.css';
import { Root } from '../app/App.tsx';
import { applyTextSize, getTextSize } from '../ui/textSize.ts';
import { applyThemeChoice, getThemeChoice } from '../ui/theme.ts';
import { BOOK_PLACES, LONG_HITS, markPlace, withHeldMagic, withTraps } from './bookPlaces.ts';
import { createFakeDb } from './fakeDb.ts';
import { addArcana } from './layoutArcana.ts';
import { addMagicPage } from './layoutMagicPage.ts';
import { addPatronPage } from './layoutPatronPage.ts';
import { addKindredPowers } from './layoutKindredPowers.ts';
import { addPowers } from './layoutPowers.ts';
import { addSpellLevels } from './layoutSpellLevels.ts';
import { addLevelLists, addMagicLists } from './layoutSpellLists.ts';
import { addPatronPick } from './layoutPatronPick.ts';
import { addSetting } from './layoutSetting.ts';
import { addWhoItGoesOn } from './layoutWhoItGoesOn.ts';
import fenFixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { addPage124, creationStates, givenState, growthState, levelStates, rollHigh, sentBackState, twiceOn, waitingStates } from './layoutPage124.ts';
import fullCreationFixture from '../../scripts/fixtures/creation-full.fixture.json?raw';
import { BuildContext, STAND_IN_BUILD } from '../app/AppUpdate.tsx';
import { keepAppUpdated } from '../app/appUpdates.ts';
import { EVENT_HEADER } from '../core/eventTags.ts';
import { settingStripProcedure, stripProcedure } from './harnessStrip.ts';
import { addLeftOpenRules } from './leftOpenRules.ts';
import { firstSpellsPack } from './firstSpellsPack.ts';
import { ADJUST_PANEL, LEANING_PANEL, METHOD_PANEL } from './stepWordsPack.ts';

const world = createFakeDb();
const gm = world.addPerson('priya@lantern.example', 'Priya');
const sam = world.addPerson('sam@lantern.example', 'Sam');
const jo = world.addPerson('jo@lantern.example', 'Jo');
const campaign = world.addCampaign('The Drowned Marches of the Lantern Coast', gm);
const reedmouth = world.addCampaign('The Reedmouth Delve', gm);
// Recent places for Where? (M5 step 10, DG1): two earlier expeditions, one from a very long place name.
for (const [i, name] of ['The Drowned Stair beneath the Abbey of the Seven Sunken Lanterns of Old Reedmouth', 'Bog Gate'].entries()) {
  world.tables.expeditions.push({ id: `expedition-reedmouth-${i}`, campaign_id: reedmouth, session_id: null, mode: 'dungeon', started_at: 0, ended_at: 600, who_went: [], summary: { seconds: 600 }, started_by: gm, undone: false, version: 1 });
  world.tables.expedition_places.push({ id: `place-reedmouth-${i}`, campaign_id: reedmouth, expedition_id: `expedition-reedmouth-${i}`, name, mode: 'dungeon', undone: false, created_by: gm, created_at: `2026-10-2${i}T12:00:00Z` });
}
// A campaign the GM has retired: read only, folded away on the list.
const fen = world.addCampaign('The Old Fen Road', gm);
world.tables.campaigns.find((c) => c.id === fen)!.retired_at = '2026-10-22T09:00:00Z';

const wren = world.addCharacter(campaign, 'Wren of the Lantern Wardens', {
  ownerId: sam,
  companyName: 'The Sluice Gate Company',
});
world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
// A character the GM sent back with a note and two sections ticked (B18).
const moss = world.addCharacter(campaign, 'Moss of the Reed Ferry', { ownerId: sam, approval: 'rejected' });
// A draft not sent yet (ruled 2026-10-26): on Your characters, and its review with Send to the GM.
world.addCharacter(campaign, 'Rush of the Low Fen Crossing', { ownerId: sam, approval: 'draft' });
Object.assign(world.tables.actors.find((a) => a.id === moss)!, {
  review_note: 'Please roll hit points again, and say where Moss learned the ferry songs.',
  review_sections: ['hp', 'story'],
  hp_max: null,
});
world.addMember(campaign, sam, 'player', wren);
world.addMember(campaign, jo, 'player');
world.addInvite(campaign, 'RQ7KX2MP');
// A campaign with a very long name, where Sam has no character yet: its top row's back link must end in "…" on a
// phone at the largest text size, not push the page sideways.
const ferry = world.addCampaign('The Long Night Ferry Across the Seven Drowned Lanterns of Old Reedmouth', gm);
world.addMember(ferry, sam, 'player');
Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
  level: 3,
  hp_current: 11,
  hp_max: 14,
  backstory: 'Born on the sluice barges; raised by the lamplighters after the flood year.',
  notes: 'Owes the lamplighters’ guild a favour.',
  fields: { folk: 'Marsh folk', path: 'Lantern Warden', might: 13, wits: 15, oath: 'Keep the beacons lit' },
});
/** Where the invented harbour's drawing (src/gallery/invented-harbour-map.svg, 1200 by 800) prints its numbers (#2389). */
const HARBOUR_PINS = [
  { locationId: 'the-jetty', x: 26.25, y: 37.5 },
  { locationId: 'the-wreck', x: 39.2, y: 75 },
  { locationId: 'the-breakwater', x: 53.3, y: 56.25 },
  { locationId: 'customs-shed', x: 68.3, y: 82.5 },
  { locationId: 'sea-cave', x: 13.3, y: 16.25 },
];
const field = (key: string, label: string, type: string, sort: number, extra: Record<string, unknown> = {}) =>
  world.tables.field_definitions.push({
    id: `field-${key}`,
    campaign_id: campaign,
    applies_to: 'pc',
    key,
    label,
    type,
    choices: [],
    field_group: '',
    sort_order: sort,
    show_on_card: false,
    hidden: false,
    created_at: '2026-10-19T12:00:00Z',
    ...extra,
  });
field('folk', 'Folk', 'text', 1, { show_on_card: true });
field('path', 'Path', 'list', 2, { show_on_card: true, choices: ['Lantern Warden', 'Reedblade'] });
field('might', 'Might', 'number', 3, { field_group: 'Abilities' });
field('wits', 'Wits', 'number', 4, { field_group: 'Abilities' });
field('oath', 'Oath', 'longtext', 5, { field_group: 'Oaths and debts' });

// A few log entries, as the database would write them.
const logged = (seq: number, type: string, actor: string, level: string, before: unknown, after: unknown, minutesAgo: number) =>
  world.tables.events.push({
    id: `event-${seq}`,
    seq,
    campaign_id: campaign,
    type,
    level,
    actor_user_id: actor,
    target_table: 'actors',
    target_id: wren,
    before,
    after,
    fiat: false,
    reason: null,
    reverts_event_id: null,
    audience: 'all',
    owner_user_id: null,
    reveal_at: 'now',
    request_id: `request-${seq}`,
    created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
logged(1, 'character.review', gm, 'simple', { approval: 'pending' }, { approval: 'approved' }, 90);
logged(2, 'character.edit', sam, 'simple', { notes: '' }, { notes: 'Owes the lamplighters’ guild a favour.' }, 45);
logged(3, 'character.setHp', sam, 'verbose', { hp_current: 14 }, { hp_current: 11 }, 5);
logged(5, 'character.edit', gm, 'simple', { notes: '' }, { notes: 'Bitten by a bog lurker' }, 3);
Object.assign(world.tables.events.at(-1)!, { fiat: true, reason: 'Failed the marsh crossing' });
// Moss's send back, so the GM's note shows its author line ("Priya, your GM, today"; 22-G5): written as the page
// opens, so "today" holds even just after midnight.
logged(6, 'character.review', gm, 'simple', { approval: 'pending' }, { approval: 'rejected', review_note: 'Please roll hit points again, and say where Moss learned the ferry songs.', review_sections: ['hp', 'story'] }, 0);
world.tables.events.at(-1)!.target_id = moss;

// A note about Wren, and one added to the approval line.
const note = (id: string, by: string, text: string, extra: Record<string, unknown>) => {
  const now = new Date(Date.now() - 30 * 60_000).toISOString();
  world.tables.notes.push({ id, campaign_id: campaign, created_by: by, text, about_actor_id: null, annotates_event_id: null, audience: 'all', owner_user_id: null, created_at: now, updated_at: now, ...extra });
};
note('note-1', sam, 'The ferryman wants paying before dawn.', { about_actor_id: wren });
logged(4, 'note.add', sam, 'simple', null, { text: 'The ferryman wants paying before dawn.', about_actor_id: wren }, 30);
world.tables.events.at(-1)!.target_table = 'notes';
world.tables.events.at(-1)!.target_id = 'note-1';
note('note-2', gm, 'Welcome to the Lantern Wardens.', { annotates_event_id: 'event-1' });

// A setting-rules pack in the GM's library (invented).
world.tables.packs.push({ id: 'pack-river', owner_user_id: gm, campaign_id: null, name: 'River Rules', version: '0.2', kind: 'setting', format_version: 4, source: 'Invented for layout checks', notes: '', extra_meta: { author: 'Priya', licence: 'For our table only' }, updated_at: '2026-10-18T12:00:00Z' });
// Some entries carry details, for the setting-rules browser.
const details: Record<string, Record<string, unknown>> = {
  'lantern-warden': { hitDie: 'd8', notes: 'Keeps the lamps of the river towns lit.', abilities: [{ name: 'Lamp lore', fromLevel: 1, notes: 'Knows how long any flame will burn.' }] },
  'bog-lurker': { hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft', Attacks: '1 bite (1d6)' }, notes: 'Hides under still water.' },
};
for (const [kind, id, name] of [['class', 'lantern-warden', 'Lantern Warden'], ['race', 'marsh-folk', 'Marsh folk'], ['item', 'rope-50ft', 'Rope, 50 ft'], ['statBlock', 'bog-lurker', 'Bog lurker']]) {
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-river', kind, pack_entry_id: id, name, data: { id, name, ...details[id ?? ''] } });
}

world.tables.library_entries.push(
  { id: 'entry-lantern-oil', pack_id: 'pack-river', kind: 'option', pack_entry_id: 'lantern-oil', name: 'Lanterns need oil', data: { id: 'lantern-oil', name: 'Lanterns need oil', default: 'on', changeLater: 'warn', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] } },
  { id: 'entry-ac-style', pack_id: 'pack-river', kind: 'option', pack_entry_id: 'ac-style', name: 'Armour class', data: { id: 'ac-style', name: 'Armour class', default: 'desc', changeLater: 'never', notes: 'Whether a better armour class is a higher number or a lower one.', choices: [{ id: 'asc', name: 'Ascending', notes: 'Higher is better.' }, { id: 'desc', name: 'Descending', notes: 'Lower is better.' }] } },
  // An optional rule the app doesn't apply yet (`manual`, ex-7), so the Rules tab's rows show "Run by hand ›".
  { id: 'entry-ferry-tolls', pack_id: 'pack-river', kind: 'option', pack_entry_id: 'ferry-tolls', name: 'Ferry tolls by the hour', data: { id: 'ferry-tolls', name: 'Ferry tolls by the hour', default: 'off', changeLater: 'warn', manual: true, notes: 'The ferryman charges for every hour the crossing takes.', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] } },
);
// River Rules is attached to the campaign, with one optional rule changed.
world.tables.campaign_packs.push({ id: 'campaign-pack-river', campaign_id: campaign, pack_id: 'pack-river', option_choices: { 'lantern-oil': 'off', 'ac-style': 'desc' }, priority: 1 });
// Rules whose books prefer no choice (#2546, #2547), only with ?leftOpen=attached|library|messy.
addLeftOpenRules(world, gm, campaign, new URLSearchParams(window.location.search).get('leftOpen'));
// Page 73's rules (the kindred abilities line, ticket #781; mockup december/73), only with ?kindreds=1: a switch on, a
// switch off, three choices, a long line with a 52-letter kindred (cut, "and 4 more ›"), and a rule that gives nothing,
// with the kindreds they give to, in River Rules. Open lineages and the long rule ask first, for the "Change <rule>?"
// pop-up's paragraph (ticket #782, frame 73-A3).
if (new URLSearchParams(window.location.search).get('kindreds') === '1') {
  const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
  const words: Record<string, string> = {
    'Bog sight': "Sees through mist and murky water as far as a thrown stone.",
    'Reed step': 'Moves through reeds and shallows without slowing.',
    'Lantern eye': "A faint glow in the eyes lights a hand's breadth ahead.",
    'Mire walk': 'Never sinks in mud or bog.',
    'Eel grip': 'Cannot be made to drop a held thing by a slippery surface.',
    'Still breath': 'Holds breath twice as long.',
    'Frog call': 'Mimics marsh creatures well enough to fool a listener.',
  };
  const ability = (name: string) => (words[name] ? { name, note: words[name] } : { name });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => ({ id: `entry-${id}`, pack_id: 'pack-river', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  world.tables.library_entries.push(
    entry('option', 'open-lineages', 'Open lineages', { default: 'off', changeLater: 'warn', source: 'p. 12', choices: onOff }),
    entry('option', 'hill-blood', 'Hill blood', { default: 'off', changeLater: 'allow', source: 'p. 13', choices: onOff }),
    entry('option', 'old-pacts', 'Old pacts', { default: 'closed', changeLater: 'allow', source: 'p. 14', choices: [{ id: 'closed', name: 'Closed' }, { id: 'some', name: 'Some' }, { id: 'open', name: 'Open' }] }),
    entry('option', 'drowned-compact', 'The drowned compact', { default: 'off', changeLater: 'warn', source: 'p. 15', choices: onOff }),
    entry('option', 'torch-smoke', 'Torch smoke', { default: 'off', changeLater: 'allow', source: 'p. 16', choices: onOff }),
    entry('race', 'drowned-kin', 'Children of the Drowned Lantern Marshes and Their Kin', { optionalAbilities: { whenOption: 'drowned-compact=on', abilities: ['Bog sight', 'Reed step', 'Lantern eye'].map(ability) } }),
    entry('race', 'fenfolk', 'Fenfolk', {
      optionalAbilities: { whenOption: 'open-lineages=on', abilities: ['Bog sight', 'Reed step'].map(ability) },
      byOption: { 'drowned-compact=on': { abilities: ['Mire walk', 'Eel grip', 'Still breath', 'Frog call', 'Reed weave', 'Mist step'].map(ability) } },
    }),
    entry('race', 'hillfolk', 'Hillfolk', { byOption: { 'hill-blood=on': { abilities: [ability('Stone sense')] } } }),
    entry('race', 'marsh-kin', 'Marsh-kin', { byOption: { 'old-pacts=open': { abilities: ['Reed step', 'Lantern eye'].map(ability) } } }),
  );
  Object.assign(world.tables.campaign_packs.at(-1)!.option_choices as Record<string, string>, { 'open-lineages': 'on', 'old-pacts': 'some', 'drowned-compact': 'on' });
}
// A spell with formulas, for the level picker.
world.tables.library_entries.push({ id: 'entry-glimmer', pack_id: 'pack-river', kind: 'spell', pack_entry_id: 'glimmer', name: 'Glimmer', data: { id: 'glimmer', name: 'Glimmer', range: '30 ft', duration: { formula: '2 + level', unit: 'turn' }, damage: { formula: '1d6 + level / 2' } } });
// A second pack above it with its own Lantern Warden, so the browser has another version to show.
world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-10-17T12:00:00Z' });
world.tables.library_entries.push({ id: 'entry-fen-warden', pack_id: 'pack-fen', kind: 'class', pack_entry_id: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6', notes: 'Wardens of the fen lamps.', requirements: { STR: 9 }, primeRequisites: ['STR'] } });
world.tables.campaign_packs.push({ id: 'campaign-pack-fen', campaign_id: campaign, pack_id: 'pack-fen', option_choices: {}, overrides: {}, priority: 2 });
// Places the campaign made from River Rules, for the Update preview's places (ticket #384; frame 58-5), only with
// ?refresh=1: the mill the GM edited (a note of his own), the long-named customs shed whose two pieces players saw,
// and the lock untouched; and Reed Hollow, using River Rules but run by Ada, where Priya plays.
// With ?refresh=notes (134-5 and 134-6, #2472) the mill and the lock hold the notes an old import wrote, and the mill's
// own word is the name its players use, so both have those notes emptied.
const refresh = new URLSearchParams(window.location.search).get('refresh');
if (refresh === '1' || refresh === 'notes') {
  const oldNotes = refresh === 'notes';
  const SHED = 'The Customs Shed on the Long Quay below the Seventeen Lanterns of Reedmouth';
  const spots = [
    { id: 'sunken-mill', name: 'The Sunken Mill', text: 'A tall mill, its wheel still.', exit: 'A plank bridge (east)', notes: 'Old Tam keeps it.' },
    { id: 'customs-shed', name: SHED, text: 'A tarred shed on the quay.', exit: 'A side door to the river', notes: 'The clerk takes bribes.' },
    { id: 'fen-lock', name: 'The Fen Lock', text: 'A stone lock.', exit: 'The towpath (north)', notes: oldNotes ? 'The keeper sleeps until noon.' : '' },
  ];
  for (const spot of spots) {
    const data = { id: spot.id, name: spot.name, playerView: { text: spot.text, exits: [{ text: spot.exit }] }, gm: { notes: spot.notes } };
    world.tables.library_entries.push({ id: `entry-${spot.id}`, pack_id: 'pack-river', kind: 'location', pack_entry_id: spot.id, name: spot.name, data });
    const placeId = `place-river-${spot.id}`;
    world.tables.places.push({ id: placeId, campaign_id: campaign, name: spot.name, players_name: oldNotes && spot.id === 'sunken-mill' ? 'The Leaning Mill' : '', description: '', pack_id: 'pack-river', pack_entry_id: spot.id, undone: false, version: 1, updated_at: '2026-11-20T10:00:00Z' });
    // As composePackPlace makes them: the GM's notes in the first note column, the description then the exit. A GM's edit
    // moves the notes' version, as the database's trigger does; at version 1 they are an import's (#2423).
    const edited = spot.id === 'sunken-mill' && !oldNotes ? '\nOwes the party a favour since the flood.' : '';
    world.tables.place_notes.push({ id: placeId, campaign_id: campaign, traps: spot.id === 'customs-shed' ? '' : `${spot.notes}${edited}`.trim(), puzzles: '', encounters: '', treasure: '', doors: '', undone: false, version: edited ? 2 : 1 });
    [
      ['description', spot.text],
      ['exit', spot.exit],
    ].forEach(([kind, body], position) => {
      const id = `piece-river-${spot.id}-${position}`;
      world.tables.place_pieces.push({ id, campaign_id: campaign, place_id: placeId, kind, body, lead: '', position, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: '2026-11-20T10:00:00Z' });
      if (spot.id === 'customs-shed') world.tables.piece_shows.push({ id: `show-${id}`, campaign_id: campaign, group_place_id: 'visit-river-shed', piece_id: id, group_number: 1, shown: true, shown_at: '2026-11-21T10:00:00Z', undone: false });
    });
  }
  const ada = world.addPerson('ada@lantern.example', 'Ada');
  const hollow = world.addCampaign('Reed Hollow', ada);
  world.addMember(hollow, gm, 'player');
  world.tables.campaign_packs.push({ id: 'campaign-pack-river-hollow', campaign_id: hollow, pack_id: 'pack-river', option_choices: {}, overrides: {}, priority: 1 });
}
// A rule with five choices, more than a row holds, only with ?fivechoices=1: its button opens the choices' pop-up (#2509).
if (new URLSearchParams(window.location.search).get('fivechoices') === '1') {
  const choices = ['By the lantern', 'By the bell', 'By the tide', 'By the long count of the causeway wardens', 'Never'].map((name, n) => ({ id: `rest-${n}`, name, description: n === 3 ? 'The wardens keep it, and they are seldom asked.' : '' }));
  world.tables.library_entries.push({ id: 'entry-rest-count', pack_id: 'pack-river', kind: 'option', pack_entry_id: 'rest-count', name: 'How rests are counted', data: { id: 'rest-count', name: 'How rests are counted', default: 'rest-0', changeLater: 'allow', choices } });
}

// Two attached packs offering the same rules (rc-fold, 2026-11-20), only with ?clash=1: Rules for this campaign shows
// two rule cards, folded, one with a long topic and a long choice name (messy data at 375 px).
if (new URLSearchParams(window.location.search).get('clash') === '1') {
  const ac = world.tables.library_entries.find((e) => e.id === 'entry-ac-style')!;
  ac.data = { ...(ac.data as Record<string, unknown>), ruleKey: 'ac-style' };
  const ties = (pack: string, choices: { id: string; name: string; notes?: string }[]) =>
    world.tables.library_entries.push({
      id: `entry-${pack}-ties`,
      pack_id: `pack-${pack}`,
      kind: 'option',
      pack_entry_id: `${pack}-ties`,
      name: 'Initiative ties',
      data: { id: `${pack}-ties`, name: 'Initiative ties', ruleKey: 'initiative-ties-between-two-lantern-wardens-on-the-same-count', default: choices[0]!.id, changeLater: 'allow', choices },
    });
  ties('river', [
    { id: 'again', name: 'Roll again with the lowest die kept until one of the lantern-keepers stands above the other', notes: 'Both sides roll once more.' },
    { id: 'same', name: 'Both act at once' },
  ]);
  ties('fen', [
    { id: 'keeper', name: "The lantern-keeper's chosen warden acts first, then the other, then everyone else in order" },
    { id: 'same', name: 'Both act at once' },
  ]);
  world.tables.library_entries.push({
    id: 'entry-fen-ac',
    pack_id: 'pack-fen',
    kind: 'option',
    pack_entry_id: 'fen-ac',
    name: 'Armour class',
    data: { id: 'fen-ac', name: 'Armour class', ruleKey: 'ac-style', default: 'up', changeLater: 'never', choices: [{ id: 'up', name: 'Upwards' }, { id: 'down', name: 'Downwards' }] },
  });
}
// A rule whose ⓘ holds long text (loop 6, pw-2; page 55, 55-1 B), only with ?longRule=1: Armour class's description and
// each choice's notes run to several lines, so its pop-up fits out to 720 px on a tablet.
if (new URLSearchParams(window.location.search).get('longRule') === '1') {
  const ac = world.tables.library_entries.find((e) => e.id === 'entry-ac-style');
  if (!ac || typeof ac.data !== 'object' || ac.data === null) throw new Error("?longRule=1 needs the layout world's Armour class rule (entry-ac-style) with its data");
  const data: object = ac.data;
  ac.data = {
    ...data,
    notes: 'Whether a better armour class is a higher number or a lower one, which changes how every stat block, every piece of armour and every shield in the campaign reads its number.',
    choices: [
      { id: 'asc', name: 'Ascending', notes: 'Higher is better: an unarmoured Lantern Warden starts low and each piece of armour and each shield adds to the number.' },
      { id: 'desc', name: 'Descending', notes: 'Lower is better: an unarmoured Lantern Warden starts high and each piece of armour and each shield takes from the number.' },
    ],
  };
}
// A supplement (spec C, #325; mockup december/56), only with ?supplement=1: a long name, written for River Rules, with
// parts (a rules part, 999 toolkit articles, an adventure) and groups (three topics, three pick lists, a pick-one), in the
// library and attached to the campaign, so set-up step 3 and the Rules tab draw its group with messy data.
if (new URLSearchParams(window.location.search).get('supplement') === '1') {
  const river = world.tables.packs.find((p) => p.id === 'pack-river')!;
  river.extra_meta = { ...(river.extra_meta as Record<string, unknown>), id: 'river-rules' };
  const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
  world.tables.packs.push({
    id: 'pack-reed-zine',
    owner_user_id: gm,
    campaign_id: null,
    name: 'The Reed Zine, issues 1 to 7, gathered with the readers’ letters and the errata from every printing',
    version: '0.1',
    kind: 'homebrew',
    format_version: 3,
    source: '',
    notes: '',
    extra_meta: {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'river-rules',
      $parts: [
        { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
        // 999 toolkit articles (#326; 56-3): the first two named and holding things, the rest folded under "997 more".
        { id: 'tool-1', name: 'Marsh creatures', kind: 'toolkit', source: 'Reed Zine 2' },
        { id: 'tool-2', name: 'Fen herbs and remedies', kind: 'toolkit', source: 'Reed Zine 3' },
        ...Array.from({ length: 997 }, (_, n) => ({ id: `tool-${n + 3}`, name: `Toolkit article ${n + 3}`, kind: 'toolkit' })),
        { id: 'abbey', name: 'The Drowned Abbey of the Seventeen Lanterns, its undercroft and the river gate', kind: 'adventure', source: 'Reed Zine 3' },
      ],
      $groups: [
        { id: 'characters', name: 'Characters' },
        { id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
        { id: 'new-kindreds', name: 'New kindreds', parentId: 'characters', mode: 'pickMany', of: 'races' },
        { id: 'kin-classes', name: 'Kin-classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
        { id: 'magic', name: 'Magic' },
        { id: 'casting', name: 'Spell casting', parentId: 'magic', mode: 'pickOne' },
        { id: 'fights', name: 'Fights, equipment and treasure, with the rules for boats and the long portages between rivers' },
      ],
    },
    updated_at: '2026-11-30T09:00:00Z',
  });
  const zineOption = (data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-zine-${String(data.id)}`, pack_id: 'pack-reed-zine', kind: 'option', pack_entry_id: String(data.id), name: String(data.name), data: { default: 'off', changeLater: 'allow', choices: onOff, part: 'reed-1', ...data } });
  zineOption({ id: 'start-zero', name: 'Start at level 0', group: 'characters', changeLater: 'lock', source: 'Reed Zine 5, p. 30', notes: 'Characters begin as ordinary folk.' });
  zineOption({ id: 'second-wind', name: 'Hardy at the start, with a second wind after every hard-fought battle in the reeds', group: 'characters', source: 'Reed Zine 1, p. 6' });
  zineOption({
    id: 'zine-casting', name: 'Spell casting', group: 'casting', default: 'setting', source: 'Reed Zine 6, p. 14', notes: 'How spells tire the caster.',
    choices: [{ id: 'setting', name: "The setting's way" }, { id: 'tiring', name: 'Tiring', notes: 'Each spell costs a point of strength.' }, { id: 'wild', name: 'Wild', notes: 'A spell may go astray.' }],
  });
  zineOption({ id: 'cantrips', name: 'Cantrips', group: 'magic', source: 'Reed Zine 5, p. 8', notes: 'Small magics at will.' });
  zineOption({ id: 'scrolls-anyone', name: 'Scrolls read by anyone', group: 'magic', source: 'Reed Zine 4, p. 11' });
  zineOption({ id: 'sharp-reeds', name: 'Sharp reeds', group: 'fights', source: 'Reed Zine 2, p. 9' });
  zineOption({ id: 'rising-water', name: 'Rising water', part: 'abbey', source: 'Reed Zine 3, p. 40' });
  zineOption({ id: 'lamp-oil', name: 'Lamp oil runs short', part: 'abbey', source: 'Reed Zine 3, p. 41' });
  // What the toolkit articles and the adventure hold (#326: "Reed Zine 2. 8 creatures, 1 table").
  const zineEntry = (kind: string, id: string, part: string, extra: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-zine-${id}`, pack_id: 'pack-reed-zine', kind, pack_entry_id: id, name: id, data: { id, name: id, part, ...extra } });
  for (let n = 1; n <= 8; n += 1) zineEntry('statBlock', `marsh-beast-${n}`, 'tool-1');
  zineEntry('table', 'marsh-encounters', 'tool-1', { rows: [] });
  for (let n = 1; n <= 12; n += 1) zineEntry('item', `fen-herb-${n}`, 'tool-2');
  zineEntry('table', 'fen-remedies', 'tool-2', { rows: [] });
  zineEntry('location', 'abbey-grounds', 'abbey', { type: 'site' });
  for (let n = 1; n <= 17; n += 1) zineEntry('location', `abbey-room-${n}`, 'abbey', { type: 'area', parentId: 'abbey-grounds' });
  // Three pick lists in one topic (#327; 56-1, 56-2): 5 new classes, 999 new kindreds and 16 kin-classes, one with a
  // long name, so their buttons ("0 of 5", "0 of 999", "0 of 16 allowed") share one width and the pop-up wraps.
  const member = (kind: 'class' | 'race', group: string, id: string, name: string, extra: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-zine-${id}`, pack_id: 'pack-reed-zine', kind, pack_entry_id: id, name, data: { id, name, part: 'reed-1', group, ...extra } });
  for (const name of ['Reed witch', 'Fen warden', 'Eel-catcher', 'Lock keeper', 'Mud friar']) member('class', 'new-classes', name.toLowerCase().replace(/ /g, '-'), name);
  for (let n = 1; n <= 999; n += 1) member('race', 'new-kindreds', `kindred-${String(n).padStart(3, '0')}`, `Marsh kindred ${n}`);
  const kin = ['Ash-born warden of the burnt marches and the cinder roads beyond them', 'Bog lurker-kin', 'Lantern Warden', 'Mire-dancer', 'Reed-singer', 'Stone-sleeper', 'Toad-speaker', 'Gloam runner', 'Hollow knight', 'Moth-caller', 'Fen-singer', 'Barrow-keeper', 'Ember-wright', 'Wick-thief', 'Heron-sworn', 'Silt-oracle'];
  kin.forEach((name, n) => member('class', 'kin-classes', `kin-${String(n + 1).padStart(2, '0')}`, name, { source: `Reed Zine ${2 + Math.floor(n / 3)}`, description: `${name}: a kin-class of the reed country, half kindred and half calling.` }));
  // A piece in use (#328; 56-3), only with &inuse=1 too: the long-named kin-class allowed and taken by the campaign's
  // first four characters (the GM sees three: Rush is a player's draft), and Fen herbs and remedies allowed with Wren
  // holding a herb from it, so switching either off names who uses it ("Wren of the Lantern Wardens, Hollis and 1 more
  // use it.") and its rows say so.
  const inUse = new URLSearchParams(window.location.search).get('inuse') === '1';
  // &inuse=2 (#448, #449; 60-6, 60-7): several pieces already off and in use. The same four characters take two
  // kin-classes each, none allowed, and Wren holds a thing from the 17th toolkit article, which is off.
  if (new URLSearchParams(window.location.search).get('inuse') === '2') {
    world.tables.actors.filter((a) => a.campaign_id === campaign && a.kind === 'pc').slice(0, 4).forEach((actor, n) => {
      actor.classes = [n + 1, n + 5].map((kinNo) => ({ classRef: `kin-0${kinNo}`, level: 1, xp: 0 }));
    });
    zineEntry('item', 'bog-candle', 'tool-17');
    world.tables.inventory_lines.push({ id: 'line-bog-candle', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Bog candle', category: 'gear', qty: 1, stack: 1, approval: 'approved', item_data: {}, source_pack_id: 'pack-reed-zine', source_entry_id: 'bog-candle', version: 1 });
  }
  // The GM's flag (#329; 56-4), only with &flag=1 instead: the same characters take the long-named kin-class, which the
  // GM switched off on 2 December (a logged rules.setOptions line), so their rows and sheets carry its Warning line.
  // &flag=2 (#450; 60-8): the same, and Moss is of a kindred that is off too, a second piece.
  const flagged = new URLSearchParams(window.location.search).get('flag');
  const flag = flagged === '1' || flagged === '2';
  if (flagged === '2') world.tables.actors.find((a) => a.id === moss)!.race_ref = 'kindred-001';
  if (inUse || flag) {
    for (const actor of world.tables.actors.filter((a) => a.campaign_id === campaign && a.kind === 'pc').slice(0, 4)) actor.classes = [{ classRef: 'kin-01', level: 1, xp: 0 }];
    world.tables.inventory_lines.push({ id: 'line-fen-herb', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Fen herb', category: 'gear', qty: 1, stack: 1, approval: 'approved', item_data: {}, source_pack_id: 'pack-reed-zine', source_entry_id: 'fen-herb-1', version: 1 });
  }
  world.tables.campaign_packs.push({
    id: 'campaign-pack-reed-zine',
    campaign_id: campaign,
    pack_id: 'pack-reed-zine',
    option_choices: inUse ? { '$pick:kin-01': 'on', '$part:tool-2': 'on' } : flag ? { '$pick:kin-01': 'off', '$part:tool-2': 'on' } : {},
    overrides: {},
    priority: 3,
  });
  if (flag)
    world.tables.events.push({
      id: 'event-kin-off',
      seq: 90,
      campaign_id: campaign,
      type: 'rules.setOptions',
      level: 'simple',
      actor_user_id: gm,
      target_table: 'campaign_packs',
      target_id: 'campaign-pack-reed-zine',
      before: { option_choices: { '$pick:kin-01': 'on', '$part:tool-2': 'on' } },
      after: { option_choices: { '$pick:kin-01': 'off', '$part:tool-2': 'on' } },
      fiat: false,
      reason: null,
      reverts_event_id: null,
      audience: 'all',
      owner_user_id: null,
      reveal_at: 'now',
      request_id: 'request-kin-off',
      created_at: '2026-12-02T12:00:00Z',
    });
}
// "A new version is ready" (#1340, table 92-T; review Important 7), only with ?appUpdate=held: a new version found
// while a form is at stake is held, so the GM's Notices and the player's Notices box hold its item with Reload. The
// stand-in form goes once the version is held (held stays until a reload). Never tap Reload here: it would reload.
if (new URLSearchParams(window.location.search).get('appUpdate') === 'held') {
  const atStake = document.createElement('form');
  document.body.append(atStake);
  keepAppUpdated((options) => {
    options.onNeedRefresh?.();
    return async () => undefined;
  });
  atStake.remove();
}
// An item a player made up, waiting for the GM (#1118, #1121), only with ?madeUp=1: Wren's "Lantern of the drowned
// ferryman", 3 coins, so the GM's Waiting for you shows its card, Edit, Send back and Approve as one group (MG-3; was Approve, Edit first and Decline). &madeUp=999
// (review of c6ad5cef; spec story 47): the same item at 999 coins, for a phone. &madeUp=messy (MG-3, #1033; 85-D2): a
// 45-letter name, 999 of them at 999 coins, for the GM's made-thing sheet. Each has its words, made today.
const madeUpFlag = new URLSearchParams(window.location.search).get('madeUp');
if (madeUpFlag === '1' || madeUpFlag === '999' || madeUpFlag === 'messy')
  world.tables.inventory_lines.push({
    id: 'line-made-up-lantern',
    campaign_id: campaign,
    actor_id: wren,
    location_id: null,
    name: madeUpFlag === 'messy' ? 'Lantern of the drowned ferryman, Saltmere Fen' : 'Lantern of the drowned ferryman',
    category: 'gear',
    qty: madeUpFlag === 'messy' ? 999 : 1,
    stack: 1,
    weight_coin: madeUpFlag === '1' ? 3 : 999,
    slots: null,
    approval: 'pending',
    item_data: { description: 'Hooded, its glass green with river weed. It burns without oil on the night of a drowning.' },
    source_entry_id: null,
    created_at: new Date().toISOString(),
    version: 1,
  });
// A setting in the book's chapters (#378; mockup december/57), only with ?setting=1, off, setup, none, gone or joined (layoutSetting.ts).
const setting = new URLSearchParams(window.location.search).get('setting');
if (setting) addSetting(world, { gm, campaign, carrier: wren, state: setting });
// Rules whose stored choice their pack no longer has (#2634), with ?gone=1 beside ?clash=1&supplement=1: the topic that two
// packs share, two rules of the supplement and one of its adventure. ?gone=few: the supplement has two topics, so their
// names are plain headings.
const goneState = new URLSearchParams(window.location.search).get('gone');
if (goneState === '1' || goneState === 'few') {
  if (goneState === 'few') world.tables.library_entries = world.tables.library_entries.filter((e) => e.id !== 'entry-zine-sharp-reeds');
  const lost: Record<string, Record<string, string>> = {
    'pack-fen': { 'fen-ties': 'by-the-bell' },
    'pack-river': { 'river-ties': 'by-the-bell' },
    'pack-reed-zine': { 'second-wind': 'once-a-day', 'sharp-reeds': 'in-winter', '$part:abbey': 'on', 'rising-water': 'in-spring' },
  };
  for (const link of world.tables.campaign_packs) Object.assign(link.option_choices as Record<string, string>, lost[String(link.pack_id)]);
}
// The Rules library by kind (M5b step 0d.2), only with ?library=1: messy data (a homebrew overlay with a long name
// and description that needs River Rules, 0 and 999 counts) and an adventure, so the groups and chips show.
if (new URLSearchParams(window.location.search).get('library') === '1') {
  world.tables.packs.find((p) => p.id === 'pack-river')!.extra_meta = { id: 'river-rules', author: 'Priya', licence: 'For our table only', description: 'The rules for a river-and-ferry campaign.' };
  world.tables.packs.push({
    id: 'pack-long-overlay',
    owner_user_id: gm,
    campaign_id: null,
    name: 'A Very Long Homebrew Overlay Name That Someone Typed Into The File Without Stopping',
    version: '0.0.1',
    kind: 'homebrew',
    format_version: 2,
    source: '',
    notes: '',
    extra_meta: { id: 'long-overlay', requires: [{ packId: 'river-rules' }], description: 'Extra poisons, fogs and ferry tolls for the river towns, gathered from many evenings of play and written down at length.' },
    updated_at: '2026-11-02T09:00:00Z',
  });
  for (let n = 1; n <= 999; n++) world.tables.library_entries.push({ id: `entry-overlay-item-${n}`, pack_id: 'pack-long-overlay', kind: 'item', pack_entry_id: `toll-${n}`, name: `Toll token ${n}`, data: { id: `toll-${n}` } });
  world.tables.packs.push({ id: 'pack-ferry-adventure', owner_user_id: gm, campaign_id: null, name: 'The Ferry at Dusk', version: '0.2', kind: 'adventure', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-29T09:00:00Z' });
  // Campaign set-up step 3 (M5b step 0d.3): the overlay's armour-class rule shares River Rules' ruleKey (one clash
  // callout), with a long name and notes, and a page on River Rules' rule.
  const ac = world.tables.library_entries.find((e) => e.id === 'entry-ac-style')!;
  ac.data = { ...(ac.data as Record<string, unknown>), ruleKey: 'ac-style', source: 'p. 112' };
  world.tables.library_entries.push({
    id: 'entry-overlay-ac',
    pack_id: 'pack-long-overlay',
    kind: 'option',
    pack_entry_id: 'overlay-ac',
    name: 'Armour class counted the ferry-town way, upwards from ten',
    data: { id: 'overlay-ac', ruleKey: 'ac-style', default: 'up', changeLater: 'never', source: 'issue 5, p. 21', notes: 'The towns along the river count armour upwards; a ferryman in a padded coat is harder to hit than one without.', choices: [{ id: 'up', name: 'Upwards' }, { id: 'down', name: 'Downwards' }] },
  });
}
// Link marks in what a pack's entries and tables say (#2071), only with ?linkMarks=1: an item whose notes name a thing
// the setting has and a person it lacks, and a table that is only read, with both in its rows, its notes and its lead.
if (new URLSearchParams(window.location.search).get('linkMarks') === '1') {
  const fenEntry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  fenEntry('item', 'reed-hook', 'Reed hook', { category: 'gear', description: 'A long pole with a blunt hook, for pulling boats and people.' });
  fenEntry('item', 'moss-rope', 'Moss rope', { category: 'gear', notes: 'Plaited by [[npc:old-tom|the ferryman]] from dry fen moss. It holds best with [[item:reed-hook|a reed hook]], and it slips when wet.' });
  fenEntry('table', 'fen-finds', 'What the fen gives back', {
    die: 'd4',
    description: 'Drawn up with [[item:reed-hook|a reed hook]] at low water.',
    rows: [
      { min: 1, max: 1, result: 'A coil of [[item:moss-rope|moss rope]]', note: 'Still sound; [[npc:old-tom|the ferryman]] asks for it back.' },
      { min: 2, max: 3, result: '[[item:reed-hook|Reed hooks]], bent', count: '1d4' },
      { min: 4, max: 4, result: 'Nothing but mud' },
    ],
  });
}
// Encounter tables, full screen (M5b step g3), only with ?tables=1: messy data (a long name and description, a d100
// table of long rows, a table with three columns, a row that opens another table).
if (new URLSearchParams(window.location.search).get('tables') === '1') {
  const fenTable = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'table', pack_entry_id: id, name, data: { id, name, ...data } });
  fenTable('sluice-depths', 'The drowned sluices beneath the lantern-keepers\u2019 chapter house, second and third levels', {
    die: 'd100',
    description: 'Everything that moves in the flooded cells and crypts below the chapter house, and the things that feed on them at night.',
    nextTablePattern: 'sluice-{result}',
    rows: Array.from({ length: 50 }, (_, i) => ({
      min: i * 2 + 1,
      max: i * 2 + 2,
      result: i === 3 ? 'Mortal' : `Reed wraiths of the ${i + 1}th sluice, drifting in a slow line against the current`,
      count: i % 3 === 0 ? '2d6' : null,
      note: i % 2 === 0 ? 'Silent until they touch the lantern light; then they wail and scatter into the reeds.' : null,
    })),
  });
  fenTable('sluice-Mortal', 'Mortal', { die: 'd4', rows: [{ min: 1, max: 4, result: 'Pilgrims lost on the causeway with a lame mule', count: '999' }] });
  fenTable('fen-wild', 'Wilderness of the fen, by day', {
    die: 'd12',
    columns: ['Wild', 'Road', 'River'],
    rows: [{ min: 1, max: 2, results: ['Animal', 'Patrol', 'Otters'] }, { min: 3, max: 12, results: ['No one', 'No one', 'No one'] }],
  });
}
// Skills on the Player screen (M5 gate fix, gate item 8), only with ?skills=1: the class's skills filled at level 3.
if (new URLSearchParams(window.location.search).get('skills') === '1') {
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as Record<string, unknown>, {
    skills: { names: { HR: 'Hide in reeds', LW: 'Listen at water' }, die: 'd6', byLevel: [{ level: 1, HR: 1, LW: 1 }, { level: 3, HR: 2, LW: 2 }] },
  });
  world.tables.library_entries.push({ id: 'entry-fill-level', pack_id: 'pack-fen', kind: 'hook', pack_entry_id: 'fill-level', name: 'fill-level', data: { id: 'fill-level', name: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['skills'] } });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }] });
}

// The full sheet's Magic section (sr-4), only with ?magic=1 or ?magic=empty: Wren is a level 3 Lantern Warden who
// keeps a spell book (slots 3 at level 1, 2 at level 2). With 1, a book of five (one given, one with a very long name),
// two glamours from another list (a second kind of magic, its own tab) and spells prepared (one twice); with empty,
// nothing picked yet.
const magicFlag = new URLSearchParams(window.location.search).get('magic');
if (magicFlag === '1' || magicFlag === 'empty') {
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as Record<string, unknown>, {
    spellcasting: { listId: 'lamp-lore', type: 'book', fromLevel: 1, firstSpells: { given: ['glimmer'] } },
    progression: [
      { level: 1, spellSlots: [2] },
      { level: 3, spellSlots: [3, 2] },
    ],
  });
  if (!world.tables.library_entries.some((e) => e.id === 'entry-fill-level')) {
    world.tables.library_entries.push({ id: 'entry-fill-level', pack_id: 'pack-fen', kind: 'hook', pack_entry_id: 'fill-level', name: 'fill-level', data: { id: 'fill-level', name: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] } });
  }
  const spell = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'spell', pack_entry_id: id, name, data: { id, name, ...data } });
  spell('reed-whisper', 'Reed whisper', { range: 'touch', duration: 'instant', notes: 'The reeds repeat the last thing said near them.' });
  // Invented descriptions for the Magic tab's opened spell (dec-8 B; mm-12): Reed whisper's is short, Mire grip's has a
  // lead-in and a list, the long lantern's is long enough to scroll on a phone.
  spell('mire-grip', 'Mire grip', {
    range: '70 ft',
    duration: { value: 2, unit: 'round' },
    notes: {
      blocks: [
        { p: 'Mud rises around one creature the caster can see and holds its feet.' },
        { lead: 'Breaking free', text: 'The held creature may try once a round; the mud lets go on a success.' },
        { list: ['It cannot walk or run while held.', 'It can still swing, throw and speak.', 'Fire dries the mud and ends the spell at once.'] },
      ],
    },
    source: 'Fen rules p. 12',
  });
  spell('damp-wick', 'Damp wick', { range: '20 ft', duration: { value: 2, unit: 'hour' } });
  spell('long-lantern', 'The long lantern of the drowned abbey that burns beneath the black water until dawn', {
    range: '50 ft',
    duration: { value: 1, unit: 'night' },
    notes: {
      blocks: [
        { p: 'A pale lantern kindles under the nearest water and burns there until the sun comes up. Its light rises through mud, weed and ice alike, and shows the bottom as clearly as a lit floor.' },
        { p: 'Anything that swims into the light is seen by everyone on the bank, however deep it goes. Creatures that shun the light will not cross it, and turn back at its edge rather than pass through.' },
        { lead: 'Moving it', text: 'The caster may carry the lantern along the water at a walking pace by keeping a hand in the water; letting go leaves it where it is.' },
        { lead: 'Putting it out', text: 'Draining the water, or covering it with earth, snuffs the lantern. Nothing else does, not wind, rain or the caster’s sleep.' },
        { p: 'Old reed-cutters say the lantern was first lit to find a bell lost when the abbey sank, and that on a still night it still swings toward the place the bell lies.' },
      ],
    },
    source: 'Fen rules p. 13',
  });
  spell('heron-hush', 'Heron hush', { range: 'self', duration: '4 turns' });
  spell('frog-song', 'Frog song', { range: '90 ft', duration: 'instant' });
  const list = (id: string, name: string, levels: { level: number; spells: string[] }[]) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'spellList', pack_entry_id: id, name, data: { id, name, levels } });
  list('lamp-lore', 'Lamp lore', [
    { level: 1, spells: ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick'] },
    { level: 2, spells: ['long-lantern'] },
  ]);
  // With &levelNames=1 the list names its levels (lv-1, pf-22: the Magic tab's headings and the sheet's spells a day
  // read them); with &levelNames=long, level 2's name is as long as the longest a real pack gives (13 letters); with
  // &levelNames=long2, both levels' names are (the spells a day at 375 px). Invented words.
  const levelNamesFlag = new URLSearchParams(window.location.search).get('levelNames');
  if (levelNamesFlag === 'long2') {
    (world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as Record<string, unknown>).levelNames = { '1': { one: 'marsh vesper', many: 'marsh vespers' }, '2': { one: 'reed warding', many: 'reed wardings' } };
  }
  if (levelNamesFlag === '1' || levelNamesFlag === 'long') {
    const lore = world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as Record<string, unknown>;
    lore.levelNames = { '1': { one: 'lamp rite', many: 'lamp rites' }, '2': levelNamesFlag === 'long' ? { one: 'reed warding', many: 'reed wardings' } : { one: 'deep rite', many: 'deep rites' } };
  }
  list('marsh-glamours', 'Glamours', [{ level: 1, spells: ['heron-hush', 'frog-song'] }]);
  const wrenRow = world.tables.actors.find((a) => a.id === wren)!;
  Object.assign(wrenRow, { classes: [{ classRef: 'lantern-warden', level: 3 }] });
  if (magicFlag === '1') {
    Object.assign(wrenRow, { spell_book: ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick', 'long-lantern', 'heron-hush', 'frog-song'] });
    world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }, { spell: 'long-lantern', level: 2 }], uses_spent: {}, ac_override: null, form_id: null, version: 1 });
  }
  // Embers on the spell rows (loop 9a, RC-5 #983; 84-L1, 84-M), only with ?magic=1&embers=arcane|divine|none: the class
  // takes that casting kind (none: no `castingType`); Mire grip turns reversible ("Mire release", chosen at the cast) and
  // is ready; the long lantern's 78-letter name is ready twice, beside its embers; Glimmer has one of its two cast and is
  // pinned At hand. Invented names.
  const embersFlag = new URLSearchParams(window.location.search).get('embers');
  if (magicFlag === '1' && (embersFlag === 'arcane' || embersFlag === 'divine' || embersFlag === 'none')) {
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting: Record<string, unknown> };
    if (embersFlag !== 'none') warden.spellcasting.castingType = embersFlag;
    Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-mire-grip')!.data as Record<string, unknown>, { reversible: true, reversedName: 'Mire release' });
    const row = world.tables.character_play.find((r) => r.actor_id === wren)!;
    row.prepared = [
      { spell: 'glimmer', level: 1 },
      { spell: 'glimmer', level: 1 },
      { spell: 'mire-grip', level: 1 },
      { spell: 'long-lantern', level: 2 },
      { spell: 'long-lantern', level: 2 },
    ];
    row.spells_cast = { '1:glimmer': 1 };
    row.pins = [{ kind: 'spell', key: 'glimmer' }];
    // The spell's sheet (loop 9a, RC-7 #985; 84-F1), with &spellSheet=1 too: the class says what casting needs; Mire
    // grip has a save and its reversed form its own range and words (#1293); the long lantern turns reversible, its reversed name as long
    // as its own, so the two-way Cast has two long names. Invented words.
    if (new URLSearchParams(window.location.search).get('spellSheet') === '1') {
      warden.spellcasting.castingNeeds = 'Speak the words aloud and move both hands freely; see the target or the place.';
      Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-mire-grip')!.data as Record<string, unknown>, { saves: ['spells'], reversed: { name: 'Mire release', range: '30 ft', text: 'The mud lets go of one creature it holds.' } });
      Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-long-lantern')!.data as Record<string, unknown>, { reversible: true, reversedName: 'The long darkness of the drowned abbey that smothers every lantern till dawn' });
    }
    // The Magic tab rebuilt (loop 9a, RC-6 #984; 84-A1, 84-B1, 84-P1, 84-Q1 to 84-Q4), with &magicTab=1 too: the class
    // recovers by study (arcane) or prayer (divine) and says what casting needs; the setting has a magic chapter; a
    // divine Wren serves a patron with a long name; Glimmer's light runs (lit by its cast, 3 turns left). With
    // &magicTab=999, Glimmer is ready 999 times and level 1 holds nine spells. Invented words.
    const magicTabFlag = new URLSearchParams(window.location.search).get('magicTab');
    if (magicTabFlag === '1' || magicTabFlag === '999') {
      warden.spellcasting.recover = embersFlag === 'divine' ? 'prayer' : 'restAndStudy';
      warden.spellcasting.castingNeeds = 'Speak the words aloud and move both hands freely.';
      world.tables.library_entries.push({ id: 'entry-fen-magic', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-magic', name: 'Fen magic', data: { id: 'fen-magic', name: 'Fen magic', magic: { text: { blocks: [{ h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }, { h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }] } } } });
      // Spells that may fail after a bad night or a watch (#2426), with &spellRisk=watch|badRest too: the setting's sleep
      // step says so, an expedition is under way, and Wren has the risk. Invented words.
      const riskFlag = new URLSearchParams(window.location.search).get('spellRisk');
      if (riskFlag === 'watch' || riskFlag === 'badRest') {
        const sleep = { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', spellRisk: { after: ['badRest', 'watch'], text: 'Roll 1d8 for each spell you cast. On a 1 it fizzles.' } };
        const nights = { exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], camp: { procedure: [sleep] } }] } };
        world.tables.library_entries.push({ id: 'entry-fen-nights', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-nights', name: 'Fen nights', data: { id: 'fen-nights', name: 'Fen nights', ...nights } });
        world.tables.expeditions.push({ id: 'expedition-risk', campaign_id: campaign, session_id: null, mode: 'creep', started_at: 0, ended_at: null, who_went: [wren], summary: null, undone: false, version: 1, created_at: '2026-12-28T10:00:00Z' });
        world.tables.spell_risks.push({ id: 'risk-wren', campaign_id: campaign, actor_id: wren, reason: riskFlag, expedition_id: 'expedition-risk' });
      }
      // Spell save (84-R1, `magic-bento-18-dec`), with &spellSave=1 too: a save against spells, 13 at level 3, rolled on
      // a d20 at or over, so the tile reads "Roll d20: 13+ saves.". Invented words.
      if (new URLSearchParams(window.location.search).get('spellSave') === '1') {
        Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-fen-magic')!.data as Record<string, unknown>, {
          rolls: { save: { die: 'd20', pass: 'atOrOver' } },
          saveCategories: [{ key: 'spells', name: 'Save vs spells', short: 'Spells' }],
        });
        const wardenData = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { progression: Record<string, unknown>[] };
        wardenData.progression = wardenData.progression.map((p) => ({ ...p, saves: { spells: p.level === 3 ? 13 : 15 } }));
        (world.tables.library_entries.find((e) => e.id === 'entry-fill-level')!.data as { target: string[] }).target.push('saves');
        // Two lists Wren holds no spell from, so Spell lists has neither (mgt-45; first built for review of PR 1320,
        // finding 3). Invented words.
        spell('moss-call', 'Moss call', { range: '30 ft', duration: '1 turn' });
        spell('rune-of-reeds', 'Rune of reeds', { range: 'touch', duration: 'instant' });
        list('moss-knacks', 'Moss knacks', [{ level: 1, spells: ['moss-call'] }]);
        list('fen-runes', 'Runes', [{ level: 1, spells: ['rune-of-reeds'] }]);
      }
      // Memorise (loop 9b, MP-3 #991; 84-C1, 84-P2), with &memorise=1 too: the class memorises a reversible spell's way
      // (`reverseAt: "memorise"`), so Mire grip's row offers Mire grip and Mire release. Invented words.
      if (new URLSearchParams(window.location.search).get('memorise') === '1') warden.spellcasting.reverseAt = 'memorise';
      // The open book (specs/magic-tab.md, MGT13; 104-G1 to G3, Q18 to Q20), with &openBook=1 too: the Fen rules are the
      // campaign's setting, their chapter has sections for each kind of caster, sub-headings, a heading with no words of
      // its own and a source; Lamp lore has three levels; the Eel Market is a second pack with a section of its own. With
      // &openBook=messy, headings, a pack's name and a spell's facts are long, a word has no space to break at, there are
      // twenty more sections, 999 and 0 stand in a wide table, and a level holds 40 spells. Invented words.
      const openBookFlag = new URLSearchParams(window.location.search).get('openBook');
      if (openBookFlag === '1' || openBookFlag === 'messy') {
        const messy = openBookFlag === 'messy';
        // Homebrew stacks over a setting: without its own Lantern Warden, the River rules leave Wren the Fen rules' one.
        world.tables.packs.find((p) => p.id === 'pack-river')!.kind = 'homebrew';
        world.tables.library_entries = world.tables.library_entries.filter((e) => !(e.pack_id === 'pack-river' && e.kind === 'class' && e.pack_entry_id === 'lantern-warden'));
        Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-fen-magic')!.data as Record<string, unknown>, {
          magic: {
            source: 'p. 68',
            sections: [
              { heading: 'Memorising spells', castingTypes: ['arcane'] },
              { heading: 'Spell books', castingTypes: ['arcane'] },
              { heading: 'Praying for spells', castingTypes: ['divine'] },
              { heading: 'A patron’s disfavour', castingTypes: ['divine'] },
            ],
            text: {
              blocks: [
                { h: 'Spells' },
                { p: 'A spell is a set of words that the marsh answers.' },
                { h: 'Memorising spells' },
                { p: 'A Fen-witch reads at dawn, from a book that is their own. The reading takes one turn for each spell that they wish to hold.' },
                { p: 'The same spell may be held twice. It then fills two places.' },
                { lead: 'When', text: 'After a night’s rest with no alarm' },
                { lead: 'Needs', text: 'The spell book, and light to read by' },
                { lead: 'A lost book.', text: 'The spells that are held stay until they are cast. No new ones are read.' },
                { lead: 'A two-way spell.', text: 'The witch chooses its turn when they read it.' },
                { h: 'Praying for spells' },
                { p: 'A Warden prays at first light, with a lit lamp and wet hands. The prayer takes one turn for each circle of prayers the Warden holds.' },
                { lead: 'Needs', text: 'A flame and open water' },
                { h: 'A patron’s disfavour' },
                { p: 'A Warden who lets a flame die prays to a dark house.' },
                { h: 'Casting a spell' },
                { p: 'The caster speaks the words aloud and moves both hands freely.' },
                { h: 'What a spell does' },
                { h: 'Range', sub: true },
                { p: 'A range is measured from the caster’s own feet.' },
                { h: 'Two spells at once', sub: true },
                { p: 'The second spell waits until the first one is over.' },
                { h: 'Spell books' },
                { p: 'A book holds as many spells as its pages allow.' },
                { list: ['A wet page is a lost spell.', 'A dry one may be read again.'] },
                ...(messy
                  ? [
                      { h: 'Lanterns, wards and the turning of the restless dead who walk below the drowned abbey at the year’s end' },
                      { p: 'Reedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreed is one word.' },
                      { table: { title: 'The restless turned, by the level of the Warden', columns: ['Level', '1 HD', '2 HD', '3 HD', '4 HD', '5 HD', '6 HD', '7 HD', 'Of the drowned abbey'], rows: [['0', '0', '999', '999', '999', '999', '999', '999', '999'], ['999', '7', '9', '11', '13', '15', '17', '19', 'none']] } },
                      ...Array.from({ length: 20 }, (_, i) => [{ h: `Rule ${i + 1} of the fen` }, { p: 'The reeds keep it.' }]).flat(),
                    ]
                  : []),
              ],
            },
          },
        });
        spell('hush', 'Hush', { range: 'touch', duration: { value: 6, unit: 'turn' } });
        spell('marsh-light', 'Marsh light', { range: '30 paces', duration: '2d4 +2 turns' });
        spell('fog-on-the-water', 'Fog on the water', { range: '120 paces', duration: '1 turn a level' });
        spell('heron-sight', 'Heron sight', { range: 'yourself', duration: { value: 1, unit: 'hour' } });
        spell('long-stride', 'Long stride', { range: 'touch', duration: { value: 1, unit: 'hour' } });
        spell('tide-of-sleep', 'Tide of sleep', { range: '240 paces', duration: '4d4 turns' });
        const lore = world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as { source?: string; levels: { level: number; spells: string[] }[] };
        lore.source = 'p. 74';
        lore.levels = [
          { level: 1, spells: ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick', 'hush', 'marsh-light'] },
          { level: 2, spells: ['fog-on-the-water', 'heron-sight', 'long-lantern'] },
          { level: 3, spells: ['long-stride', 'tide-of-sleep'] },
        ];
        if (messy) {
          spell('mile-of-reeds', 'Reedreedreedreedreedreedreedreedreedreedreedreedreedreed', { range: 'a mile along still water, and 999 paces over dry land', duration: 'until the next new moon, or 0 turns by day' });
          const many = Array.from({ length: 40 }, (_, i) => `rite-${i + 1}`);
          many.forEach((id, i) => spell(id, `Rite ${i + 1}`, i % 3 === 0 ? {} : { range: `${i} paces` }));
          lore.levels.push({ level: 9, spells: ['mile-of-reeds', ...many] });
        }
        world.tables.packs.push({ ...world.tables.packs.find((p) => p.id === 'pack-fen')!, id: 'pack-eel', name: messy ? 'The Eel Market, a zine of odd and borrowed hedge-magic from the lower fen, issue 999' : 'The Eel Market, issue 2', kind: 'homebrew' });
        world.tables.campaign_packs.push({ id: 'campaign-pack-eel', campaign_id: campaign, pack_id: 'pack-eel', option_choices: {}, overrides: {}, priority: 9 });
        world.tables.library_entries.push({ id: 'entry-eel-magic', pack_id: 'pack-eel', kind: 'rulesSet', pack_entry_id: 'eel-magic', name: 'Eel magic', data: { id: 'eel-magic', name: 'Eel magic', magic: { source: 'p. 4', text: { blocks: [{ h: 'Charms of the marsh' }, { p: 'A charm costs one silver eel.' }] } } } });
      }
      if (embersFlag === 'divine') {
        world.tables.library_entries.push({ id: 'entry-lantern-saint', pack_id: 'pack-fen', kind: 'patron', pack_entry_id: 'lantern-saint', name: 'The Lantern Saint of the Drowned Abbey Bells', data: { id: 'lantern-saint', name: 'The Lantern Saint of the Drowned Abbey Bells', blurb: 'Keeper of the marsh lights.' } });
        Object.assign(wrenRow, { creation: { patron: { id: 'lantern-saint', name: 'The Lantern Saint of the Drowned Abbey Bells' } } });
        // The patron's own words (MGT12 #2134; 104-A4, A6, A7), with &patronKind=demon or circle too.
        givePatronKind('entry-fen-magic', 'entry-lantern-saint');
        // Pray (loop 9b, MP-4 #992; 84-D1, 84-D2), with &pray=1 too: the warden prays for any spell of the whole list;
        // with &pray=displeased, the saint is displeased since the clock's start (−1 to rolls, level 2 withheld, the
        // GM's why). Invented words.
        const prayFlag = new URLSearchParams(window.location.search).get('pray');
        if (prayFlag === '1' || prayFlag === 'displeased') warden.spellcasting.type = 'divine';
        if (prayFlag === 'displeased') {
          world.tables.patron_standings.push({ actor_id: wren, campaign_id: campaign, favoured: false, since: 0, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], other: null, why: 'Left the shrine burning.', atone: null });
        }
        // The patron's pop-up (loop 9b, MP-5 #993; 84-N1, 84-N1b), with &patron=displeased too: the saint is displeased
        // since the clock's start, −1 to rolls, level 2 withheld, the GM's why and how to atone (a long line); with no
        // flag the saint is favoured (no row). Invented words.
        if (new URLSearchParams(window.location.search).get('patron') === 'displeased') {
          world.tables.patron_standings.push({
            actor_id: wren, campaign_id: campaign, favoured: false, since: 0, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], other: null,
            why: 'Left the shrine burning.', atone: 'Rekindle the shrine lamp at Saltmere, and keep a night’s vigil beside the drowned abbey’s last bell.',
          });
        }
        // The GM's form at its limits (#2137), with &patron=harsh: −99, every level withheld, long words that cannot break.
        if (new URLSearchParams(window.location.search).get('patron') === 'harsh') {
          const long = `Lampblackenedwardenhoodofthedrownedabbeybellsandtheirkeepers, ${'and carry the lamp round the marsh again '.repeat(8)}999 times.`;
          world.tables.patron_standings.push({
            actor_id: wren, campaign_id: campaign, favoured: false, since: 0, rolls: 99, spells_a_day: [1, 2, 3].map((level) => ({ level, count: 0 })), other: long, why: long, atone: long,
          });
        }
        // The patron's whole entry (loop 9a, RC-8 #986; 84-N4), with &patronEntry=1 too: the saint's title, depiction,
        // holy symbol, garb by tier, strictures, prayer, two swapped spells and a mark, in the pack's words; no source of
        // its own, so the source line names the pack. Invented words.
        if (new URLSearchParams(window.location.search).get('patronEntry') === '1') {
          Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-lantern-saint')!.data as Record<string, unknown>, {
            title: 'Keeper of the last light, warden of travellers in the dark',
            depiction: 'A hooded figure holding a horn lantern high over black water.',
            followers: { classes: ['lantern-warden'], alignments: ['Lawful', 'Neutral'] },
            holySymbol: 'A horn lantern, shuttered on one side.',
            holyGarb: [{ atSpellLevel: 0, text: 'A grey hood with a lantern badge' }, { atSpellLevel: 2, text: 'A lamp-chain stole; once a day it gives light as a torch for 1 turn' }],
            strictures: 'Never let a lit flame die by your neglect. Give light to any traveller who asks. Carry no weapon that is drawn in darkness.',
            prayer: 'At dusk, with a lamp lit and set facing the road.',
            spells: { swap: [{ level: 1, with: 'glimmer', replaces: 'mire-grip' }, { level: 2, with: 'long-lantern' }] },
            marks: [{ atSpellLevel: 1, text: 'Your eyes catch the light like a cat’s.' }],
          });
        }
        // The patron's page (#2136), with &patronPage=1, long or empty too: layoutPatronPage.ts.
        const patronPageFlag = new URLSearchParams(window.location.search).get('patronPage');
        if (patronPageFlag) addPatronPage(world, patronPageFlag, wrenRow);
        // A circle still to pick in play (#2681; page 123), with &circle=1 or long too: layoutPatronPick.ts.
        const circleFlag = new URLSearchParams(window.location.search).get('circle');
        if (circleFlag) addPatronPick(world, circleFlag, wrenRow);
      }
      world.tables.library_entries.push({ id: 'entry-fen-glow-tab', pack_id: 'pack-fen', kind: 'lightType', pack_entry_id: 'fen-glow', name: 'Fen glow', data: { id: 'fen-glow', name: 'Fen glow', duration: 6, unit: 'turn', warnAt: 1 } });
      const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
      world.tables.character_lights.push({
        id: 'light-wren-tab', actor_id: wren, campaign_id: campaign, line_id: null, type_id: 'fen-glow', name: 'Glimmer', lit_at: now, burn_seconds: 1800, full_seconds: 3600, warn_seconds: 600,
        left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, spell_id: 'glimmer', before_cast: null, version: 1,
      });
      // Turn the undead (loop 9a, RC-9 #987; 84-B1, 84-I1), with &turning=1 too: the warden sends back the restless from
      // level 1, by a table of the warden's level and the restless's Hit Dice (a d20 roll, an automatic result at 1 HD),
      // two uses a day; the chapter has a turning section; the ability is pinned At hand after Glimmer. With
      // &turning=long, the ability's name is 70 letters and so is a kind's; with &turning=999, 999 uses a day. Invented words.
      const turningFlag = new URLSearchParams(window.location.search).get('turning');
      if (turningFlag === '1' || turningFlag === 'long' || turningFlag === '999') {
        const name = turningFlag === 'long' ? 'Send back the restless dead of the drowned abbey with lantern and bell' : 'Send back the restless';
        const warden2 = warden as unknown as { abilities?: Record<string, unknown>[] };
        warden2.abilities = [...(warden2.abilities ?? []), { name, note: 'Hold up the lantern and roll; your GM says what turns.', fromLevel: 1, icon: 'shambling-zombie', source: 'p. 19', uses: { count: turningFlag === '999' ? 999 : 2, per: 'day' }, turningTableId: 'fen-sending', turning: { outcomes: ['sent back', 'unmade'] } }];
        world.tables.library_entries.push({
          id: 'entry-fen-sending', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'fen-sending', name: 'Sending back the restless',
          data: { id: 'fen-sending', name: 'Sending back the restless', gmOnly: false, kind: 'matrix', description: 'Roll d20 and reach the number for the restless one’s Hit Dice.', columns: ['1 HD', '2 HD', '3 HD', '4 HD', turningFlag === 'long' ? 'The restless kings who lie in the barrows under the black water of the fen' : '5 HD'], rows: [{ level: '1-2', results: ['7', '10', '13', '16', '—'] }, { level: '3+', results: ['S', '5', '9', '13', '—'] }] },
        });
        const magic = (world.tables.library_entries.find((e) => e.id === 'entry-fen-magic')!.data as { magic: { text: { blocks: Record<string, unknown>[] } } }).magic.text.blocks;
        magic.push({ h: 'Turning the restless' }, { p: 'A warden holds up the lantern and rolls; the GM says which of the restless turn back.' });
        row.pins = [...(row.pins as { kind: string; key: string }[]), { kind: 'trait', key: name }];
      }
      // An item's power At hand (loop 9a, RC-10 #988; 84-I1), with &itemPower=1 too: Wren carries the Thornhilt blade,
      // whose power casts Unmake fear once a day, pinned At hand after Turn the undead (with &turning=1). With
      // &itemPower=long, the blade's and the power's names make a 72-letter title. Invented words.
      const itemPowerFlag = new URLSearchParams(window.location.search).get('itemPower');
      if (itemPowerFlag === '1' || itemPowerFlag === 'long') {
        const item = itemPowerFlag === 'long' ? 'Thornhilt blade of the drowned abbey' : 'Thornhilt blade';
        const power = itemPowerFlag === 'long' ? 'Bolster the courage of the fearful' : 'Bolster courage';
        world.tables.inventory_lines.push({ id: 'line-thornhilt', campaign_id: campaign, actor_id: wren, location_id: null, name: item, category: 'weapon', qty: 1, stack: 1, approval: 'approved', item_data: { abilities: [{ name: power, note: 'Casts Unmake fear', uses: { count: 1, per: 'day' } }] }, source_entry_id: null, version: 1 });
        row.pins = [...(row.pins as { kind: string; key: string }[]), { kind: 'trait', key: `${item}: ${power}` }];
      }
      if (magicTabFlag === '999') {
        for (const [id, name] of [['moss-mote', 'Moss mote'], ['eel-ward', 'Eel ward'], ['fog-bell', 'Fog bell']] as const) spell(id, name, { range: '10 ft', duration: 'instant' });
        const extra = ['frog-song', 'heron-hush', 'damp-wick', 'reed-whisper', 'moss-mote', 'eel-ward', 'fog-bell'];
        (world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as { levels: { level: number; spells: string[] }[] }).levels[0]!.spells.push('frog-song', 'heron-hush', 'moss-mote', 'eel-ward', 'fog-bell');
        row.prepared = [...Array.from({ length: 999 }, () => ({ spell: 'glimmer', level: 1 })), { spell: 'mire-grip', level: 1 }, ...extra.map((spell) => ({ spell, level: 1 })), { spell: 'long-lantern', level: 2 }];
      }
      // The levels of Memorise and Pray (#2138), with &levels=two, pray, six or messy too: layoutSpellLevels.ts.
      const levelsFlag = new URLSearchParams(window.location.search).get('levels');
      if (levelsFlag) addSpellLevels(world, levelsFlag, wrenRow);
    }
  }
  // The Magic tab's page (MGT6, #2141; 104-A1 to A7, Q1 to Q5), with &magicPage=… beside &embers=… and &magicTab=1:
  // layoutMagicPage.ts.
  const search = new URLSearchParams(window.location.search);
  if (magicFlag === '1' && search.get('magicTab') === '1' && search.get('magicPage')) addMagicPage(world, search, wrenRow);
  // Arcana and Divinity (MGT11, #2142; 104-E1 to E8, Q12 to Q15), with &arcana=… too: layoutArcana.ts.
  if (magicFlag === '1' && search.get('magicTab') === '1' && search.get('arcana')) addArcana(world, search);
  // A class with powers and no spell slots (#1998; 104-A8, Q17), with &powers=… too: layoutPowers.ts.
  if (magicFlag === '1' && search.get('magicTab') === '1' && search.get('powers')) addPowers(world, search.get('powers')!, wrenRow);
  // The powers a kindred gives, with &kindred=… too: layoutKindredPowers.ts.
  if (magicFlag === '1' && search.get('magicTab') === '1' && search.get('kindred')) addKindredPowers(world, search.get('kindred')!, wrenRow);
  // A choice of two spell lists and none picked (#2575), with &lists=1|long too, beside &kindred=owed or alone: layoutSpellLists.ts.
  if (magicFlag === '1' && search.get('magicTab') === '1' && search.get('lists')) addMagicLists(world, search.get('lists')!);
  // The spell books (MGT9 #998; page 104, 104-D1 to D4, Q9), only with ?magic=1&embers=arcane&magicTab=1&books=…: 1, 2,
  // 3 or 8 books; lost, the first of two lost and the second destroyed with &both=1; long, a name of 80 letters and a
  // spell's of 78; many, a book of 40 spells; 0, no book; blank, a book with no spells. The rule is standard books (as many spells a level as a day's), or with
  // &bookRule=none no limit, or with &bookRule=999 a limit of 999. Invented names.
  const booksFlag = new URLSearchParams(window.location.search).get('books');
  if (magicFlag === '1' && booksFlag) {
    const bookRule = new URLSearchParams(window.location.search).get('bookRule') ?? 'standard';
    spell('fen-hush', 'Hush', { range: 'touch', duration: { value: 6, unit: 'turn' }, notes: 'No sound leaves the thing you touch.' });
    spell('marsh-light', 'Marsh light', { range: '30 paces', duration: '2d4 +2 turns' });
    spell('reed-wall', 'Reed wall', { range: '60 paces', duration: '1 turn a level' });
    spell('quiet-reeds', 'Quiet the reeds', { range: '60 paces', duration: '1 hour' });
    spell('mud-grip', 'Mud grip', { range: '70 paces', duration: '2 rounds' });
    spell('water-fog', 'Fog on the water', { range: '120 paces', duration: '1 turn a level' });
    const many = Array.from({ length: 36 }, (_, i) => `fen-verse-${i + 1}`);
    if (booksFlag === 'many') many.forEach((id, i) => spell(id, `Fen verse ${i + 1}`, { range: '30 paces', duration: '1 turn' }));
    const lore = world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as { levels: { level: number; spells: string[] }[] };
    lore.levels[0]!.spells.push('fen-hush', 'marsh-light', 'reed-wall', 'quiet-reeds', ...(booksFlag === 'many' ? many : []));
    lore.levels[1]!.spells.push('mud-grip', 'water-fog');
    world.tables.library_entries.push({
      id: 'entry-fen-books', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'fen-books', name: 'Book learning',
      data: {
        id: 'fen-books', name: 'Book learning', ruleKey: 'spell-books', default: bookRule === '999' || bookRule === 'roll' ? 'advanced-books' : bookRule === 'none' ? 'off' : 'standard',
        choices: [{ id: 'standard', name: 'Standard books' }, { id: 'advanced-books', name: 'Advanced books', tableId: 'fen-book-learning', ability: 'STR', chanceColumn: 'Copy chance', capColumn: 'Spells a level' }, { id: 'off', name: 'No limit' }],
      },
    });
    world.tables.library_entries.push({
      id: 'entry-fen-book-learning', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'fen-book-learning', name: 'Book learning',
      // Open to players, as a pack marks it: without the mark the table is the GM's, and a book shows no count.
      data: { id: 'fen-book-learning', name: 'Book learning', gmOnly: false, columns: ['Copy chance', 'Spells a level'], rows: [{ key: '3-18', values: bookRule === 'roll' ? ['65%', '3'] : ['50%', '999'] }] },
    });
    // The limit is read by STR: the River rules, on top of the stack, name two scores, STR and DEX.
    if (bookRule === '999' || bookRule === 'roll') wrenRow.creation = { ...(wrenRow.creation as object | null), scores: { STR: 9, DEX: 9 } };
    const ledger = { name: 'Mossy ledger', spells: ['fen-hush', 'marsh-light', 'reed-wall', 'mud-grip'] };
    const folio = { name: 'Grey folio', spells: ['fen-hush', 'quiet-reeds'] };
    const eel = { name: 'Eel-skin book', spells: ['fen-hush', 'water-fog'] };
    const others = ['Tin psalter', 'Heron daybook', 'Black water notes', 'Lamp roll', 'Ferry book'].map((name) => ({ name, spells: ['marsh-light'] }));
    const long = { name: 'The long account of the drowned abbey bells, kept by its last lantern warden there', spells: ['long-lantern', 'fen-hush'] };
    const shown: { name: string; spells: string[]; state?: string }[] =
      booksFlag === '0' ? []
      : booksFlag === 'blank' ? [{ name: 'Mossy ledger', spells: [] }]
      : booksFlag === '1' ? [ledger]
      : booksFlag === '3' ? [ledger, folio, eel]
      : booksFlag === '8' ? [ledger, folio, eel, ...others]
      : booksFlag === 'lost' ? [{ ...ledger, state: 'lost' }, { ...folio, ...(new URLSearchParams(window.location.search).get('both') === '1' ? { state: 'destroyed' } : {}) }]
      : booksFlag === 'long' ? [{ ...long, state: 'destroyed' }, long]
      : booksFlag === 'many' ? [{ name: 'Mossy ledger', spells: [...many, ...ledger.spells] }, folio]
      : [ledger, folio];
    shown.forEach(({ name, spells, state = null as string | null }, i) =>
      world.tables.spell_books.push({ id: `book-${i + 1}`, campaign_id: campaign, actor_id: wren, name, state, spells, place: i + 1, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' }),
    );
    wrenRow.spell_book = [...new Set(shown.flatMap((b) => b.spells))];
    // Copy a spell (MGT10 #999; page 104, 104-D6 to D10, Q10, Q11), with &copy=… too: 1, a scroll and a book in Wren's
    // pack with a spell of each kind of grey plus, and an unidentified scroll that no list shows; long, a scroll and a
    // spell of 80 letters; many, a book of 40 spells; 0, only the unidentified scroll; downtime, a copy takes downtime.
    // The chance is 65% by STR, and three spells a level fit in a book, with &bookRule=roll. Invented names.
    const copyFlag = new URLSearchParams(window.location.search).get('copy');
    if (copyFlag) {
      const longSpell = 'The word that calls the grey heron over the black water of the drowned abbey fen';
      spell('heron-word', 'Word of the heron', { range: 'yourself', duration: '3 turns' });
      spell('heron-sight', 'Heron sight', { range: 'yourself', duration: '1 hour' });
      spell('stone-tongue', 'Stone tongue', { range: '10 paces', duration: '1 turn' });
      spell('fen-spark', 'Spark of the fen', { range: '10 paces', duration: 'instant' });
      spell('moth-call', 'Moth call', { range: '10 paces', duration: '1 turn' });
      spell('saint-word', 'The saint’s word', { range: 'touch', duration: 'instant' });
      if (copyFlag === 'long') spell('heron-long', longSpell, { range: 'everyone who stands within sight of the lantern', duration: '6 turns, and 1 turn more for each level of the caster' });
      const verses = Array.from({ length: 40 }, (_, i) => `copy-verse-${i + 1}`);
      if (copyFlag === 'many') verses.forEach((id, i) => spell(id, `Reed verse ${i + 1}`, { range: '30 paces', duration: '1 turn' }));
      lore.levels[0]!.spells.push('heron-word', 'fen-spark', 'moth-call', ...(copyFlag === 'long' ? ['heron-long'] : []), ...(copyFlag === 'many' ? verses : []));
      lore.levels[1]!.spells.push('heron-sight');
      lore.levels.push({ level: 9, spells: ['stone-tongue'] });
      (world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting: Record<string, unknown> }).spellcasting.scrollCopy = {
        onFailure: 'never', ...(copyFlag === 'downtime' ? { when: 'downtime' } : {}),
        note: bookRule === 'roll' || bookRule === '999'
          ? 'Roll d100. If the roll is your chance or lower, the spell is yours and goes into the book. If it is higher, the words will not hold, and you can never learn this spell.'
          : 'Write the words into the book by lamplight. The scroll crumbles when the last word is dry.',
      };
      const thing = (id: string, name: string, category: string, spells: string[], more: Record<string, unknown> = {}) =>
        world.tables.inventory_lines.push({ id: `line-${id}`, campaign_id: campaign, actor_id: wren, location_id: null, name, category, qty: 1, stack: 1, approval: 'approved', identified: true, item_data: { id, name, category, spells }, source_entry_id: null, version: 1, ...more });
      if (copyFlag === 'long') thing('heron-scroll', 'Scroll of the grey heron that stands in the black water below the drowned abbey', 'scroll', ['heron-long', 'heron-word']);
      else if (copyFlag === 'many') thing('verse-book', 'Book of reed verses', 'book', verses);
      else if (copyFlag !== '0') {
        thing('heron-scroll', 'Scroll of the heron', 'scroll', ['heron-word', 'heron-sight']);
        thing('eel-book', 'Eel-skin notes', 'book', ['quiet-reeds', 'fen-spark', 'moth-call', 'stone-tongue', 'saint-word']);
      }
      thing('damp-scroll', 'Damp scroll', 'scroll', ['heron-sight'], { identified: false });
      const failed = (spellId: string, again: number | null) =>
        world.tables.spell_failures.push({ id: `failure-${spellId}`, campaign_id: campaign, actor_id: wren, spell: spellId, again_at_level: again, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' });
      failed('fen-spark', null);
      failed('moth-call', 14);
    }
  }
  // Prepare's full list (FX2-12, #753; fx2-14; page 72, 72-C1 and P6), only with ?magic=1&prepareList=…: Wren chooses
  // from the whole class list (no book), each spell its own row. 999: level 1 holds 999 spells, Glimmer chosen twice
  // (bold, first); long: level 1 holds the four as given plus a 70-letter spell, chosen once (bold, wrapping beside its
  // stepper); none: level 1 as given, nothing chosen (72-P6, its line as built, "None chosen"; #753 review, Francis: A).
  // Invented names.
  const prepareListFlag = new URLSearchParams(window.location.search).get('prepareList');
  if (magicFlag === '1' && (prepareListFlag === '999' || prepareListFlag === 'long' || prepareListFlag === 'none')) {
    (world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting: Record<string, unknown> }).spellcasting.type = 'divine';
    const lore = world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as { levels: { level: number; spells: string[] }[] };
    const one = lore.levels.find((l) => l.level === 1)!;
    const row = world.tables.character_play.find((r) => r.actor_id === wren)!;
    if (prepareListFlag === '999') {
      for (let n = one.spells.length + 1; n <= 999; n += 1) spell(`fen-chant-${n}`, `Fen chant ${n}`, { range: '30 ft', duration: '1 turn' });
      one.spells.push(...Array.from({ length: 999 - one.spells.length }, (_, i) => `fen-chant-${one.spells.length + i + 1}`));
      row.chosen = [{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }];
    } else if (prepareListFlag === 'none') {
      row.chosen = [];
    } else {
      spell('reed-crown', 'The reed crown of the drowned abbot that sings beneath the black water', { range: 'self', duration: '1 hour' });
      one.spells.push('reed-crown');
      row.chosen = [{ spell: 'reed-crown', level: 1 }];
    }
  }
  // The cantrip group (the magic loop, MG2; page 68), only with ?magic=1&glimmers=…: the list calls level 0 "Glimmers"
  // and the class's `known` block says how they are ready. always: three in the book, at will (68-A1 to A3); prepared:
  // 3 a day, Spark of the Fen chosen twice and Mote of moss cast (68-B1 to B4); twelve: twelve at will, one with a
  // 44-letter name (68-D1); none: at will, none in the book (68-D2); prepared-none: 3 a day, none in the book (68-D3);
  // uses: at will with 3 uses a day, Reed whistle cast once (MG3, 68-A4).
  // A cast that starts a light (MG6; 68-F1 to 68-F3): light, Spark of the Fen names the light type "fen-glow" (6 turns),
  // at will, with a rushlight lit, so Cast lights the spell's light (68-F1); lightlong, the same with the 44-letter
  // glimmer (68-F3); lightended and lightlongended, the spell's light already ended, the rushlights still in the pack
  // (68-F2, 68-F3).
  const glimmersFlag = new URLSearchParams(window.location.search).get('glimmers');
  if (magicFlag === '1' && glimmersFlag) {
    const prepared = glimmersFlag.startsWith('prepared');
    const castLight = glimmersFlag.startsWith('light');
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting: Record<string, unknown> };
    warden.spellcasting.known = { listLevel: 0, count: 3, memorise: prepared ? 3 : 'all', ...(glimmersFlag === 'uses' ? { usesPerDay: 3 } : {}) };
    const twelve = ['Spark of the Fen', 'Reed whistle', 'Mote of moss', 'Hush of the heron', 'Fen-fire wink', 'Knot of the net', 'Dew drop', 'The small green spark of the Lantern Wardens', 'Eel slip', 'Owl ear', 'Rush light', 'Mud mend'];
    const glimmerId = (name: string) => `g-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    const lightGlimmer = glimmersFlag.startsWith('lightlong') ? twelve[7]! : 'Spark of the Fen';
    for (const name of twelve) spell(glimmerId(name), name, { range: 'touch', duration: 'instant', ...(castLight && name === lightGlimmer ? { lightTypeId: 'fen-glow', notes: 'A small green light on the tip of a finger.' } : {}) });
    const lore = world.tables.library_entries.find((e) => e.id === 'entry-lamp-lore')!.data as { levels: { level: number; spells: string[] }[]; levelNames?: Record<string, unknown> };
    lore.levels.unshift({ level: 0, spells: twelve.map(glimmerId) });
    lore.levelNames = { ...lore.levelNames, '0': { one: 'glimmer', many: 'glimmers' } };
    const inBook = glimmersFlag === 'twelve' ? twelve : glimmersFlag.endsWith('none') ? [] : glimmersFlag.startsWith('lightlong') ? [lightGlimmer, ...twelve.slice(1, 3)] : twelve.slice(0, 3);
    wrenRow.spell_book = [...inBook.map(glimmerId), ...(wrenRow.spell_book as string[])];
    const row = world.tables.character_play.find((r) => r.actor_id === wren)!;
    if (glimmersFlag === 'prepared') {
      const at0 = (name: string) => ({ spell: glimmerId(name), level: 0 });
      row.prepared = [at0('Spark of the Fen'), at0('Spark of the Fen'), at0('Mote of moss'), ...(row.prepared as unknown[])] as typeof row.prepared;
      row.spells_cast = { [`0:${glimmerId('Mote of moss')}`]: 1 };
    }
    if (glimmersFlag === 'uses') row.spells_cast = { [`0:${glimmerId('Reed whistle')}`]: 1 };
    if (castLight) {
      world.tables.library_entries.push({ id: 'entry-fen-glow', pack_id: 'pack-fen', kind: 'lightType', pack_entry_id: 'fen-glow', name: 'Fen glow', data: { id: 'fen-glow', name: 'Fen glow', duration: 6, unit: 'turn', radius: '20 ft', warnAt: 1 } });
      const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
      const ended = glimmersFlag.endsWith('ended');
      // Lit: a rushlight burning (Cast puts it out, its time kept). Ended: the spell's light, as the clock leaves it.
      world.tables.character_lights.push({
        id: 'light-wren', actor_id: wren, campaign_id: campaign, line_id: ended ? null : 'line-rushlights', type_id: ended ? 'fen-glow' : 'rushlight', name: ended ? lightGlimmer : 'Rushlight',
        lit_at: ended ? null : now, burn_seconds: 3600, full_seconds: 3600, warn_seconds: 600, left_seconds: null, consumed: !ended, fuel_item: null, keep_lit: false,
        out_at: ended ? now : null, spell_id: ended ? glimmerId(lightGlimmer) : null, before_cast: null, version: 1,
      });
      // `window.__gmMovesTime(turns)`: the GM moves the clock while the page is open, so a cast light runs out in
      // front of the player and the toast "<spell> ended" shows with Light another (68-F2; sitting C, M1).
      (window as unknown as { __gmMovesTime: (turns: number) => Promise<string | null> }).__gmMovesTime = async (turns) => {
        world.signInAs(gm);
        const moved = await world.db.rpc('advance_clock', { campaign, by_seconds: turns * 600 });
        world.signInAs(sam);
        return moved.error ? moved.error.message : null;
      };
    }
  }
}

// The Pack tab (M4): coin mode from River Rules' rules set, Wren's items, and the Party stash (invented).
Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
world.tables.library_entries.push(
  {
    id: 'entry-river-rules',
    pack_id: 'pack-river',
    kind: 'rulesSet',
    pack_entry_id: 'river-rules',
    name: 'River rules',
    data: {
      id: 'river-rules',
      name: 'River rules',
      // Two scores, so guided creation has something to enter and trade (the M4b re-test and m5b-0c scenes); the
      // tiles start at the dice average, and the trade as data gives the Adjust scores step.
      abilities: [
        { key: 'STR', short: 'STR', name: 'Strength' },
        { key: 'DEX', short: 'DEX', name: 'Dexterity' },
      ],
      scores: { dice: '3d6', min: 3, max: 18 },
      abilityAdjustment: { lowerBy: 2, raiseBy: 1, lowerable: 'nonPrime', raise: 'prime', floor: 3, note: 'Lower a score by 2 to raise your prime by 1.', source: 'River rules p. 4' },
      encumbrance: {
        mode: 'coin',
        coin: {
          maxLoadCoin: 1000,
          miscGearCoin: 40,
          miscGearCategories: ['gear'],
          tiers: [
            { label: 'Unhurried', max: 300, effect: 'Full pace' },
            { label: 'Loaded', max: 700, effect: 'Slower' },
            { label: 'Bowed', max: 1000, effect: 'Crawling' },
          ],
          overMax: 'Stuck',
        },
        treasureWeights: { gem: 1 },
      },
    },
  },
  { id: 'entry-eel-trap', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'eel-trap', name: 'Eel trap', data: { id: 'eel-trap', name: 'Eel trap', category: 'gear', weightCoin: 40, value: { sp: 5 }, notes: 'Wicker, smells of river.', availability: { rarity: 'Uncommon', where: ['Village', 'Town'], note: 'Waterside settlements only.', chance: '3-in-6' } } },
);
// Alignment on Who they are (cr-12), only with ?alignments=1: the campaign keeps an Alignment field and River rules
// names the alignments, each with a one-line blurb for its row and a longer note for its entry (invented).
if (new URLSearchParams(window.location.search).get('alignments') === '1') {
  field('alignment', 'Alignment', 'list', 6);
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>, {
    alignments: ['Reed', 'Mire', 'Open water'],
    alignmentBlurbs: { Reed: 'Bends with the current, keeps the old ways.', Mire: 'Holds fast and trusts no stranger.', 'Open water': 'Goes where the wind goes.' },
    alignmentNotes: {
      Reed: 'Reed folk keep the lamps lit and the ferries running, and they mend what the floods break before they ask who broke it.',
      Mire: 'Mire folk keep to their own stilts and their own debts; a promise made in the mire is kept, and a slight is remembered.',
      'Open water': 'Open water folk follow no lamp and no oath for long; they trade, wander and leave before the water rises.',
    },
  });
}
const ash = world.addCharacter(campaign, 'Ash', { ownerId: gm });
// Who a spell's effect goes on (MGT7, #1005; 104-H1 to H3, Q22, Q23), only with ?magic=1&magicTab=1&magicPage=…&who=…:
// layoutWhoItGoesOn.ts, after the campaign's own people, whom it puts away.
{
  const search = new URLSearchParams(window.location.search);
  if (search.get('magicPage') && search.get('who')) addWhoItGoesOn(world, search, world.tables.actors.find((a) => a.id === wren)!, sam);
}
const line =(id: string, actorId: string | null, name: string, extra: Record<string, unknown> = {}) =>
  world.tables.inventory_lines.push({
    id,
    campaign_id: campaign,
    actor_id: actorId,
    location_id: actorId ? null : `location-stash-${campaign}`,
    library_entry_id: null,
    name,
    category: 'gear',
    weight_coin: null,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: {},
    source_pack_id: null,
    source_entry_id: null,
    charges_left: null,
    charges_hidden: false,
    charges_used: 0,
    spent_shown: false,
    last_roll: null,
    pinned: false,
    at_hand_hidden: false,
    approval: 'approved',
    per_units: 1,
    created_at: `2026-10-23T09:00:${String(world.tables.inventory_lines.length).padStart(2, '0')}Z`,
    ...extra,
  });
line('line-coat', wren, 'Quilted coat', { weight_coin: 100, equipped: true, item_data: { slot: 'armour', notes: 'Patched at the elbows.' } });
line('line-sack', wren, 'Sack', { weight_coin: 5, item_data: { container: { capacityCoin: 200 } } });
line('line-pearls', wren, 'River pearls', { category: 'gem', qty: 6, stack: 50, container_line_id: 'line-sack' });
line('line-arrows', wren, 'Reed arrows', { weight_coin: 1, qty: 18, stack: 20 });
line('line-chalk', wren, 'Chalk');
line('line-wand', wren, 'Glow wand', { category: 'magic-wand', weight_coin: 10 });
line('line-ewer', null, 'Silver ewer', { weight_coin: 30 });
// A table where a spell's notes name it, and links in an item's notes (#623, pp-9, pp-10), only with ?links=1: with
// ?magic=1 too, Mire grip's notes name a table players may read (drawn where it stands) and a GM-only one (never on a
// player's device, so it draws nothing); Wren's reed lantern's notes link a thing she may read (a fen candle) and a
// creature she may not (a bog lurker, its label in plain words). Invented.
if (new URLSearchParams(window.location.search).get('links') === '1') {
  const fen = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  fen('table', 'mud-lets-go', 'Where the mud lets go', {
    gmOnly: false,
    die: 'd6',
    rows: [
      { min: 1, max: 2, result: 'At the ankles: the held creature stumbles free and falls prone' },
      { min: 3, max: 5, result: 'At the knees' },
      { min: 6, max: 6, result: 'Not at all' },
    ],
  });
  fen('table', 'mud-whispers', 'What the mud whispers', { die: 'd4', rows: [{ min: 1, max: 4, result: 'A name the caster forgot' }] });
  const grip = world.tables.library_entries.find((e) => e.id === 'entry-mire-grip');
  const notes = grip ? ((grip.data as Record<string, unknown>).notes as { blocks: unknown[] } | undefined) : undefined;
  if (notes) notes.blocks.splice(2, 0, { tableRef: 'mud-lets-go' }, { tableRef: 'mud-whispers' });
  // The Lantern Warden's ability whose note names the same table (the rules browser's class, pp-9).
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden');
  if (warden) {
    const data = warden.data as Record<string, unknown>;
    const note = { blocks: [{ p: 'From level 2 the warden reads which way the mud will give.' }, { tableRef: 'mud-lets-go' }] };
    data.abilities = [...(Array.isArray(data.abilities) ? data.abilities : []), { name: 'Mud sense', note }];
  }
  // Prepared, so the Magic tab opens its whole description.
  const play = world.tables.character_play.find((p) => p.actor_id === wren);
  if (play && Array.isArray(play.prepared)) (play.prepared as unknown[]).push({ spell: 'mire-grip', level: 1 });
  fen('item', 'fen-candle', 'Fen candle', { category: 'gear', weightCoin: 1, description: 'A stub of rush and tallow that burns green.' });
  fen('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A thing of reeds and mud.' });
  const lanternNotes = 'Burns [[mark:bu|a [[item:fen-candle|fen candle]] a night]]; a [[statBlock:bog-lurker|bog lurker]] shuns its light.';
  line('line-reed-lantern', wren, 'Reed lantern', { weight_coin: 10, item_data: { notes: lanternNotes }, source_pack_id: 'pack-fen' });
}
// Take from the stash (K12, PK4b), only with ?stash=1: a stack of 999 with a long name (the "Take" sheet), and a heavy
// chest that puts Wren over the limit (the toast's warning).
if (new URLSearchParams(window.location.search).get('stash') === '1') {
  line('line-beads', null, 'Glass trade beads from the drowned market at the edge of the long fen', { weight_coin: 0, qty: 999, stack: 999 });
  line('line-chest', null, 'Iron-bound reed chest', { weight_coin: 5000 });
  // The stash's worded way back (fx3-8, frame 77-F1), with &stashName=long as well: Wren's name at 45 letters.
  if (new URLSearchParams(window.location.search).get('stashName') === 'long') world.tables.actors.find((a) => a.id === wren)!.name = 'Wren of the Lantern Wardens, Keeper of Fenmor';
}
// The full sheet's Combat tiles (sheet plan order 4), only with ?combat=1: a long shield beside the coat, so AC's
// caption has two parts ("Quilted coat · Barge-plank tower shield") that can't share a line in a phone's tile, and
// Wren at level 3 with XP for Level's caption.
if (new URLSearchParams(window.location.search).get('combat') === '1') {
  line('line-shield', wren, 'Barge-plank tower shield', { weight_coin: 100, equipped: true, item_data: { slot: 'shield' } });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 3, xp: 2100 }] });
}
// The Pack tab's Tiny things section (SC-5-2), only with ?tiny=1: three weightless tiny things (`unencumbering`), one
// with a long name, one of 999, one in the Sack, so the section reads "3 items: …" with "They don't count" under it.
if (new URLSearchParams(window.location.search).get('tiny') === '1') {
  const tiny = { unencumbering: true };
  line('line-pebble', wren, 'Lucky pebble from the drowned causeway at the edge of the long fen', { weight_coin: 0, item_data: tiny });
  line('line-hooks', wren, 'Eel hooks', { weight_coin: 0, qty: 999, stack: 999, item_data: tiny });
  line('line-needle', wren, 'Fishbone needle', { weight_coin: 0, container_line_id: 'line-sack', item_data: tiny });
}
// The coin line and its sheets (K9, K10), only with ?coin=1: River rules names three invented coins and Wren's purse
// holds two of them (a coin at none is left out of the line and shown as 0 in the sheet); ?coin=messy gives five coins
// with long names and 999 of one, as mockup pack/07 PC2 draws.
const coinFlag = new URLSearchParams(window.location.search).get('coin');
if (coinFlag) {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.currency =
    coinFlag === 'messy'
      ? [
          { key: 'moon', label: 'moon-silver crowns of the Old Causeway', valueInBase: 1000 },
          { key: 'heron', label: 'heron marks', valueInBase: 100 },
          { key: 'reed', label: 'reed-bits', valueInBase: 10 },
          { key: 'penny', label: 'drowned pennies', valueInBase: 5 },
          { key: 'token', label: 'lantern tokens', valueInBase: 1 },
          { key: 'chit', label: 'ferry chits', valueInBase: 1 },
        ]
      : [
          { key: 'crown', label: 'crowns', valueInBase: 100 },
          { key: 'heron', label: 'herons', valueInBase: 10 },
          { key: 'bit', label: 'bits', valueInBase: 1 },
        ];
  const coins = coinFlag === 'messy' ? { moon: 2, heron: 999, reed: 120, penny: 7, token: 3 } : { crown: 12, heron: 30 };
  world.tables.purses.push({ id: 'purse-wren', campaign_id: campaign, actor_id: wren, location_id: null, coins, version: 1 });
  // The stash's coin (K13, PC6), with ?stash=1 as well: 40 herons and 12 bits (messy: 999 of one long-named coin).
  if (new URLSearchParams(window.location.search).get('stash') === '1') {
    const stashCoins = coinFlag === 'messy' ? { moon: 1, heron: 999, token: 12 } : { heron: 40, bit: 12 };
    world.tables.purses.push({ id: 'purse-stash', campaign_id: campaign, actor_id: null, location_id: `location-stash-${campaign}`, coins: stashCoins, version: 1 });
  }
  // Add item and after a purchase (K7, PK10b): a thing priced in the setting's coins, so "Spend 4 herons" can be drawn.
  world.tables.library_entries.push({ id: 'entry-storm-lantern', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'storm-lantern', name: 'Storm lantern', data: { id: 'storm-lantern', name: 'Storm lantern', category: 'gear', weightCoin: 30, value: { heron: 4 } } });
  // ...and Wren's reed arrows from the setting's list, so more bought join them and the toast has Undo beside Spend.
  world.tables.library_entries.push({ id: 'entry-reed-arrows', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'reed-arrows', name: 'Reed arrows', data: { id: 'reed-arrows', name: 'Reed arrows', category: 'gear', weightCoin: 1, stack: 20, value: { bit: 1 } } });
  Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-arrows')!, { library_entry_id: 'entry-reed-arrows', source_pack_id: 'pack-river', source_entry_id: 'reed-arrows' });
}
// Divide the stash (MG-6, #1036; page 85, 85-E1), only with ?divide=…: the River rules mark Down at 0; Orrin and Pell
// (Down, at 0 hit points) join Wren and Ash; `1` the stash holds 412 crowns and 30 herons and its things (with ?stash=1:
// 999 beads with a long name); `empty` nothing at all in the stash, no coin and no thing. With &stashName=long, Wren's
// name is 45 letters in every group.
const divideFlag = new URLSearchParams(window.location.search).get('divide');
if (divideFlag) {
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>, { death: { at: 0 } });
  world.addCharacter(campaign, 'Orrin', { ownerId: gm });
  const pell = world.addCharacter(campaign, 'Pell', { ownerId: gm });
  Object.assign(world.tables.actors.find((a) => a.id === pell)!, { hp_current: 0, hp_max: 6 });
  const stashPurse = world.tables.purses.find((p) => p.location_id === `location-stash-${campaign}`);
  const coins = divideFlag === 'empty' ? {} : { crown: 412, heron: 30 };
  if (stashPurse) stashPurse.coins = coins;
  else world.tables.purses.push({ id: 'purse-stash', campaign_id: campaign, actor_id: null, location_id: `location-stash-${campaign}`, coins, version: 1 });
  if (divideFlag === 'empty') world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.location_id !== `location-stash-${campaign}`);
}
// The new Divide (#1882; 100-P20), only with ?divided=… (layoutDivide.ts).
const dividedFlag = new URLSearchParams(window.location.search).get('divided');
if (dividedFlag) {
  const { addDivided, isDividedFlag } = await import('./layoutDivide.ts');
  if (isDividedFlag(dividedFlag)) addDivided(world, campaign, gm, wren, dividedFlag);
}
void ash;
// A long Give list (#1535; page 96, 96-1B and 96-P1), only with ?give=crowd: six more people in Wren's party, as at the
// table of 20 Dec, one with a 52-letter name, so the Give sheet's list scrolls under its foot; Hob a hireling and Mutt an
// animal companion (97-G27, #1672).
if (new URLSearchParams(window.location.search).get('give') === 'crowd') {
  for (const name of ['Bram', 'Odile', 'Marisol Thistlewick-Fenhallow of the Lower Saltmarsh', 'Pell', 'Tamsin', 'Hob', 'Mutt']) {
    const id = world.addCharacter(campaign, name, { ownerId: gm, approval: 'approved' });
    const kind = name === 'Hob' ? 'hireling' : name === 'Mutt' ? 'animal' : null;
    if (kind) Object.assign(world.tables.actors.find((a) => a.id === id)!, { kind });
  }
}
// New until Got it (K20b), only with ?finds=…: what the GM sends to Wren from an invented place (K16b's send, a road
// p45-21 names), each a log line the player's device reads; then helpers to send one or undo the last send while the
// page is open, signed back in as whoever the page is.
const findsFlag = new URLSearchParams(window.location.search).get('finds');
if (findsFlag) {
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { addItem } = await import('../modules/inventory/inventory.ts');
  const { giveFind, undoFind } = await import('../modules/expedition/findSend.ts');
  world.tables.places.push({ id: 'place-drowned-shrine', campaign_id: campaign, name: 'The drowned shrine', description: '', pack_entry_id: null, version: 1, undone: false, created_by: gm, created_at: '2026-10-23T09:00:00Z', updated_at: '2026-10-23T09:00:00Z' });
  if (new URLSearchParams(window.location.search).get('longName')) world.tables.actors.find((a) => a.id === wren)!.name = 'Wren Fenward of the Seven Drowned Cairns, called the Unbowed';
  const sent: string[] = [];
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  const wrenCarrier = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
  const asPage = () => {
    const back = new URLSearchParams(window.location.search).get('as');
    if (back === 'player') world.signInAs(sam);
    else if (back === 'gm') world.signInAs(gm);
  };
  const give = async (name: string) => {
    world.signInAs(gm);
    const done = await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: wren, placeId: 'place-drowned-shrine', things: [{ name, qty: 1 }], coins: {}, rows: [] });
    if (done.ok) sent.push(done.value.eventId);
  };
  const names =
    findsFlag === 'many'
      ? ['Silver key', 'Boat hooks', 'Hooded lantern', 'Moon opals', 'Bronze ring', 'Eel trap']
      : findsFlag === 'hundred'
        ? Array.from({ length: 100 }, (_, n) => `Reed token ${n + 1}`)
        : findsFlag === 'long'
          ? ['The Old Lantern of the Drowned and of the Nine Tides']
          : findsFlag === 'none'
            ? []
            : ['Bronze ring'];
  // Coin in a send (K21b): the GM's send of a hoard's coin, alone or with things (FD4, FD4b B, FD5b).
  const coinSends: Record<string, { things: { name: string; qty: number }[]; coins: Record<string, number> }> = {
    coin: { things: [], coins: { heron: 240 } },
    cap: { things: [], coins: { crown: 3, heron: 999_999_969 } }, // her 30 herons and these: the purse's cap
    hoard: { things: [{ name: 'Moon opals', qty: 2 }, { name: 'Boat hooks', qty: 4 }, { name: 'Hooded lantern', qty: 1 }], coins: { heron: 240 } },
  };
  const coinSend = coinSends[findsFlag];
  if (findsFlag === 'bundle') {
    // KG-6 (P-7): a hoard row of one bundle of the setting's arrows, ten to a bundle, through the hoard's own rows and send.
    const { hoardRows } = await import('../modules/expedition/hoard.ts');
    const { sendOf } = await import('../modules/expedition/findSend.ts');
    world.tables.library_entries.push({ id: 'entry-reed-arrow', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'reed-arrow', name: 'Arrow', data: { id: 'reed-arrow', name: 'Arrow', category: 'gear', bundle: 10 } });
    const quiver = { text: 'A quiver of reed arrows', itemId: 'reed-arrow', qty: 1 };
    const hoard = hoardRows({ kind: 'treasure', text: quiver.text }, { treasure: [quiver] }, [], new Set(['reed-arrow']), new Map([['reed-arrow', 10]]));
    world.signInAs(gm);
    const done = await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: wren, placeId: 'place-drowned-shrine', ...sendOf(hoard.rows, new Map([['reed-arrow', 'entry-reed-arrow']])) });
    if (done.ok) sent.push(done.value.eventId);
  } else if (coinSend) {
    world.signInAs(gm);
    const done = await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: wren, placeId: 'place-drowned-shrine', ...coinSend, rows: [] });
    if (done.ok) sent.push(done.value.eventId);
  } else for (const name of names) await give(name);
  if (findsFlag === 'two') {
    // Her pearls from the setting's list, so more of them join the stack (Q2).
    world.tables.library_entries.push({ id: 'entry-river-pearls', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'river-pearls', name: 'River pearls', data: { id: 'river-pearls', name: 'River pearls', category: 'gem', stack: 50 } });
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-pearls')!, { library_entry_id: 'entry-river-pearls', source_pack_id: 'pack-river', source_entry_id: 'river-pearls' });
    world.signInAs(gm);
    await runCommand(registry, world.db, asGm, addItem, {
      carrier: wrenCarrier,
      item: { libraryEntryId: 'entry-river-pearls', name: 'River pearls', category: 'gem', weightCoin: null, slots: null, stack: 50 },
      qty: 2,
      howGot: 'given',
      containerLineId: 'line-sack',
    });
  }
  const w = window as unknown as { __findArrives: (name: string) => Promise<void>; __stashArrives: (name: string, qty: number) => Promise<void>; __gmUndoesFind: () => Promise<string> };
  w.__findArrives = async (name) => {
    await give(name);
    asPage();
  };
  // K18e: the GM's send to the party stash while the page is open (FD2, FD2b), told to the player by a toast.
  w.__stashArrives = async (name, qty) => {
    world.signInAs(gm);
    await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: null, placeId: 'place-drowned-shrine', things: [{ name, qty }], coins: {}, rows: [] });
    asPage();
  };
  w.__gmUndoesFind = async () => {
    world.signInAs(gm);
    const eventId = sent.pop();
    const undone = eventId ? await runCommand(registry, world.db, asGm, undoFind, { campaignId: campaign, eventId }) : null;
    asPage();
    return undone === null ? 'nothing to undo' : undone.ok ? 'ok' : undone.message;
  };
}
// A light (M5 step 7, invented): River Rules' rushlight, used up when it burns out, and four of them in Wren's pack,
// so Light lights one in one tap (key journey 5).
world.tables.library_entries.push({
  id: 'entry-rushlight',
  pack_id: 'pack-river',
  kind: 'lightType',
  pack_entry_id: 'rushlight',
  name: 'Rushlight',
  data: {
    id: 'rushlight',
    name: 'Rushlight',
    duration: 6,
    unit: 'turn',
    radius: '30 ft',
    warnAt: 1,
    consumed: true,
  },
});
line('line-rushlights', wren, 'Rushlights', { category: 'light', qty: 4, stack: 10, item_data: { lightTypeId: 'rushlight' } });
// &lights=several: two reed lamps too, so "Light which?" (97-P9) has two rows.
if (new URLSearchParams(window.location.search).get('lights') === 'several') {
  world.tables.library_entries.push({
    id: 'entry-reed-lamp',
    pack_id: 'pack-river',
    kind: 'lightType',
    pack_entry_id: 'reed-lamp',
    name: 'Reed lamp',
    data: { id: 'reed-lamp', name: 'Reed lamp', duration: 4, unit: 'turn', radius: '20 ft', warnAt: 1, consumed: true },
  });
  line('line-reed-lamps', wren, 'Reed lamps', { category: 'light', qty: 2, stack: 10, item_data: { lightTypeId: 'reed-lamp' } });
}

// The GM's reminders (M5 step 6, invented): an encounter check every 2 turns, the GM's own, and a public reminder
// with a long name (messy data for the players' reference list).
const reminder = (id: string, extra: Record<string, unknown>) =>
  world.tables.reminders.push({
    id,
    campaign_id: campaign,
    kind: 'reminder',
    encounter_check: false,
    every_value: 1,
    every_unit: 'turn',
    anchor: 0,
    active: true,
    is_public: false,
    chance: null,
    table_id: null,
    note: null,
    created_by: gm,
    undone: false,
    version: 1,
    created_at: `2026-10-29T09:00:0${world.tables.reminders.length}Z`,
    ...extra,
  });
// With ?tables=1 its hit rolls the Mortal table (M5b step 2: the combined GM turn's 4 taps, and an Encounter waiting card).
reminder('reminder-wander', {
  label: 'Wandering check',
  kind: 'check',
  encounter_check: true,
  every_value: 2,
  chance: { die: 'd6', on: [1] },
  ...(new URLSearchParams(window.location.search).get('tables') === '1' ? { table_id: 'sluice-Mortal' } : {}),
});
reminder('reminder-lamps', { label: 'Check the lamps and the lantern oil before the long dark of the lower sluices', every_value: 3, is_public: true });

// Statuses (M5 step 9, invented; messy data): on Ash, a long name that stacks to 12, a level of a condition with
// levels, and a timer only the GM sees (its time in the GM-only table). River Rules gets the two conditions.
world.tables.library_entries.push(
  { id: 'entry-weary', pack_id: 'pack-river', kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary', stacks: true, notes: 'Slow and sore until a proper rest.' } },
  {
    id: 'entry-dazed',
    pack_id: 'pack-river',
    kind: 'condition',
    pack_entry_id: 'dazed',
    name: 'Dazed',
    data: { id: 'dazed', name: 'Dazed', levels: [{ id: 'dazed', name: 'Dazed' }, { id: 'reeling', name: 'Reeling' }, { id: 'out-cold', name: 'Out cold' }] },
  },
  // B6 (M5b g6): a family of two kinds, one with a long name and a long effect.
  { id: 'entry-fen-bite', pack_id: 'pack-river', kind: 'condition', pack_entry_id: 'fen-bite', name: 'Fen bite', data: { id: 'fen-bite', name: 'Fen bite', family: 'Bog rot', notes: 'Itches until dawn.' } },
  {
    id: 'entry-reed-cut',
    pack_id: 'pack-river',
    kind: 'condition',
    pack_entry_id: 'reed-cut',
    name: 'Reed cut from the long sluice-gate rushes of the lower causeway',
    data: { id: 'reed-cut', name: 'Reed cut from the long sluice-gate rushes of the lower causeway', family: 'Bog rot', notes: 'Bleeds a little at every step until bound with clean linen and left to rest for a full night.' },
  },
);
const status = (id: string, extra: Record<string, unknown>) =>
  world.tables.character_statuses.push({
    id,
    campaign_id: campaign,
    actor_id: ash,
    name: '',
    condition_id: null,
    icon: null,
    stacks: 1,
    stacking: false,
    levels: null,
    level: null,
    source: 'typed',
    note: null,
    started_at: 0,
    ends_at: null,
    total_seconds: null,
    unit: null,
    secret: false,
    ended_at: null,
    end_reason: null,
    undone: false,
    version: 1,
    created_at: `2026-10-31T09:00:0${world.tables.character_statuses.length}Z`,
    ...extra,
  });
status('status-bog', { name: 'Bog-sickness of the Seven Drowned Lanterns of Old Reedmouth', stacks: 12, stacking: true });
status('status-dazed', { name: 'Dazed', condition_id: 'dazed', source: 'condition', levels: [{ id: 'dazed', name: 'Dazed' }, { id: 'reeling', name: 'Reeling' }, { id: 'out-cold', name: 'Out cold' }], level: 1 });
status('status-sight', { name: 'Fen-sight', secret: true });
world.tables.status_secrets.push({ id: 'status-sight', campaign_id: campaign, ends_at: 1800, total_seconds: 2400, unit: 'turn', version: 1 });

// Rest (M5 step 9, DG5; invented): a campaign whose setting rules want a turn of rest in every three, or Weary,
// with an expedition under way two turns in. Sam plays Bram there; Jo's Tamsin hasn't rested.
const causeway = world.addCampaign('The Weary Causeway', gm);
const bram = world.addCharacter(causeway, 'Bram the Lamplighter of the Lower Sluices', { ownerId: sam });
const causewayTamsin = world.addCharacter(causeway, 'Tamsin', { ownerId: jo });
world.addMember(causeway, sam, 'player', bram);
world.addMember(causeway, jo, 'player');
world.tables.packs.push({ id: 'pack-causeway', owner_user_id: gm, campaign_id: null, name: 'Causeway Rules', version: '1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-10-31T12:00:00Z' });
world.tables.library_entries.push(
  {
    id: 'entry-causeway-rules',
    pack_id: 'pack-causeway',
    kind: 'rulesSet',
    pack_entry_id: 'causeway-rules',
    name: 'Causeway rules',
    data: {
      id: 'causeway-rules',
      name: 'Causeway rules',
      exploration: {
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [],
            checks: [],
            movement: {},
            rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three, or grow weary and slow on the long causeway.', source: 'Causeway Rules, page 14' },
          },
        ],
      },
    },
  },
  { id: 'entry-causeway-weary', pack_id: 'pack-causeway', kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary', stacks: true } },
);
world.tables.campaign_packs.push({ id: 'campaign-pack-causeway', campaign_id: causeway, pack_id: 'pack-causeway', option_choices: {}, overrides: {}, priority: 1 });
world.tables.campaign_clocks.find((c) => c.campaign_id === causeway)!.seconds = 1200;
// &restDue=1|elect (scene-build SB11, #1684; 97-P19, 97-P20): the clock a turn on, at the third turn, so the rest falls
// due. `1`: Bram, Sam's, is the caller, whose player answers for the party; `elect`: the party has no caller.
const restFlag = new URLSearchParams(window.location.search).get('restDue');
if (restFlag === '1' || restFlag === 'elect') {
  world.tables.campaign_clocks.find((c) => c.campaign_id === causeway)!.seconds = 1800;
  if (restFlag === '1') Object.assign(world.tables.campaigns.find((c) => c.id === causeway)!, { settings: { caller: bram } });
}
// &torch=1 (FX2-4, fx2-9; page 72, frames 72-A1, A3, P1): three reed torches in Bram's pack, so "No light" has its one
// action and the notices box reads "No light · Light a torch" and lights one in one tap. Invented. &torch=long: the
// same light with a long name, so the head's one-tap strip wraps (mpd-8). &crowd=1: five statuses on Bram, two
// long-named, so the head shows rings beside the strip (mpd-8; review of PR 1182, finding 2).
const torchFlag = new URLSearchParams(window.location.search).get('torch');
if (torchFlag === '1' || torchFlag === 'long') {
  const torchName = torchFlag === 'long' ? "Sluice-keeper's tarred reed torch" : 'Torch';
  world.tables.library_entries.push({
    id: 'entry-causeway-torch',
    pack_id: 'pack-causeway',
    kind: 'lightType',
    pack_entry_id: 'torch',
    name: torchName,
    data: { id: 'torch', name: torchName, duration: 6, unit: 'turn', radius: '30 ft', warnAt: 1, consumed: true },
  });
  line('line-causeway-torches', bram, 'Reed torches', { category: 'light', qty: 3, stack: 10, item_data: { lightTypeId: 'torch' } });
  Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-causeway-torches')!, { campaign_id: causeway });
}
// &torch=low (review of c6ad5cef; 92-11): the same three torches, one of them lit with a turn and a half left, so the
// player's "!" holds "Your torch goes out next turn", "Torches left: 2", with Light another.
if (torchFlag === 'low') {
  world.tables.library_entries.push({
    id: 'entry-causeway-torch',
    pack_id: 'pack-causeway',
    kind: 'lightType',
    pack_entry_id: 'torch',
    name: 'Torch',
    data: { id: 'torch', name: 'Torch', duration: 6, unit: 'turn', radius: '30 ft', warnAt: 1, consumed: true },
  });
  line('line-causeway-torches', bram, 'Reed torches', { category: 'light', qty: 3, stack: 10, item_data: { lightTypeId: 'torch' } });
  Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-causeway-torches')!, { campaign_id: causeway });
  const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === causeway)?.seconds ?? 0);
  world.tables.character_lights.push({
    id: 'light-bram-low', actor_id: bram, campaign_id: causeway, line_id: 'line-causeway-torches', type_id: 'torch', name: 'Torch',
    lit_at: now, burn_seconds: 900, full_seconds: 3600, warn_seconds: 600, left_seconds: null, consumed: true, fuel_item: null, keep_lit: false,
    out_at: null, spell_id: null, before_cast: null, version: 1,
  });
}
if (new URLSearchParams(window.location.search).get('crowd') === '1') {
  const names = ['Weary', 'Soaked through by the sluice-gate spray', 'Chilled', 'Heartened by the long causeway song', 'Watchful'];
  names.forEach((name, i) => status(`status-bram-${i}`, { campaign_id: causeway, actor_id: bram, name }));
}
/**
 * With &patronKind=demon or circle (MGT12 #2134): the setting names a demon and a circle, and this patron is of that
 * kind, with a symbol of its own. New objects, so the fixture files stay as they were. Invented words.
 */
function givePatronKind(rulesEntryId: string, patronEntryId: string) {
  const kind = new URLSearchParams(window.location.search).get('patronKind');
  if (!kind) return;
  const add = (id: string, more: Record<string, unknown>) => {
    const row = world.tables.library_entries.find((e) => e.id === id)!;
    row.data = { ...(row.data as Record<string, unknown>), ...more };
    return row;
  };
  const rules = add(rulesEntryId, {
    patronKinds: [
      { id: 'demon', name: 'Demon', word: 'demon', disfavour: { label: 'Demon’s wrath' } },
      { id: 'circle', name: 'Circle', tile: 'Circle', word: 'circle', disfavour: { label: 'Disfavour' }, icons: { favoured: 'dolmen', disfavoured: 'dolmen' }, realmLabel: 'Waters', symbolItemId: 'reed-token' },
    ],
  });
  add(patronEntryId, { kind, holySymbol: 'Worn at the belt, never hidden.', realm: 'The low fen' });
  world.tables.library_entries.push({ id: 'entry-reed-token', pack_id: rules.pack_id, kind: 'item', pack_entry_id: 'reed-token', name: 'Token of plaited reed and heron bone', data: { id: 'reed-token', name: 'Token of plaited reed and heron bone' } });
}
/**
 * A session under way in a campaign whose expedition is running (plan dec-9-the-whole-scene S9: with no session the
 * GM's band offers Start session in Next turn's place, so the harness's adventures are mid-session, as at the table).
 */
function sessionUnderWay(campaignId: string) {
  world.tables.sessions.push({ id: `session-${campaignId}`, campaign_id: campaignId, number: 1, started_at: '2026-10-31T09:00:00Z', ended_at: null, started_by: gm, ended_by: null, undone: false, version: 1 });
}
world.tables.expeditions.push({ id: 'expedition-causeway', campaign_id: causeway, session_id: null, mode: 'creep', started_at: 0, ended_at: null, who_went: [bram], summary: null, started_by: gm, undone: false, version: 1 });
sessionUnderWay(causeway);
Object.assign(world.tables.campaigns.find((c) => c.id === causeway)!, { mode: 'adventure' });

// Today's weather (M5b): two wading expeditions under invented weather rules, Sam playing in both. On the Wet Road
// the weather is due (the card on Scene and the urgent strip's prompt); on the Dry Ford it's in, with a long result
// and four tags, to check the card wraps on a phone at the largest text. ?weather=fair makes the Dry Ford's weather the
// shortest word, "Fair" (tv-1: the facts' tiles with the longest and the shortest weather).
world.tables.packs.push({ id: 'pack-sky', owner_user_id: gm, campaign_id: null, name: 'Sky Rules', version: '1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-10-17T12:00:00Z' });
const skyEntry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-sky', kind, pack_entry_id: id, name, data: { id, name, ...data } });
skyEntry('rulesSet', 'sky-rules', 'Sky rules', {
  weather: {
    tables: { any: 'fen-sky' },
    tags: {
      wet: { name: 'Wet', note: 'Lighting a campfire is hard, and damp tinder smokes for a long while before it takes' },
      mired: { name: 'Mired', budget: -2 },
      fog: { name: 'Fog', note: 'You see only a few paces ahead' },
      gusty: { name: 'Gusty', note: 'Arrows drift' },
    },
  },
  exploration: { modes: [{ id: 'wade', name: 'Wading the long marsh roads', step: { value: 1, unit: 'day' }, procedure: [], movement: { kind: 'budget', name: 'Travel points', unit: 'points' } }] },
});
skyEntry('table', 'fen-sky', 'Fen sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'A grey, drowning rain that comes sideways off the lantern coast', tags: ['wet', 'mired', 'fog', 'gusty'] }] });
for (const [name, rolled] of [['The Wet Road', false], ['The Dry Ford', true]] as const) {
  const id = world.addCampaign(name, gm);
  const who = world.addCharacter(id, `Wren of ${name.slice(4)}`, { ownerId: sam });
  world.addMember(id, sam, 'player', who);
  world.tables.campaign_packs.push({ id: `campaign-pack-sky-${id}`, campaign_id: id, pack_id: 'pack-sky', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.expeditions.push({ id: `expedition-${id}`, campaign_id: id, session_id: null, mode: 'wade', started_at: 0, ended_at: null, who_went: [who], summary: null, started_by: gm, undone: false, version: 1 });
  sessionUnderWay(id);
  if (rolled)
    world.tables.weather_rolls.push({
      id: `weather-${id}`,
      campaign_id: id,
      expedition_id: `expedition-${id}`,
      period: 0,
      starts_at: 0,
      table_id: 'fen-sky',
      roll: '3',
      result: new URLSearchParams(window.location.search).get('weather') === 'fair' ? 'Fair' : 'A grey, drowning rain that comes sideways off the lantern coast',
      tags: ['wet', 'mired', 'fog', 'gusty'],
      entered_by: sam,
      entered_at: '2026-10-30T19:00:00Z',
      corrected_by: null,
      undone: false,
      version: 1,
    });
}

// Places (M5 step 11): an expedition under way where the GM has shown Sam's group the Moth Gallery (the GM and the
// player can't share one page's world, so the player's side is seeded already shown; the GM's side is clicked through
// from Start expedition in tests/layout/journeys.spec.ts).
const hall = world.addCampaign('The Lantern Hall', gm);
const ilsa = world.addCharacter(hall, 'Ilsa', { ownerId: sam });
world.addMember(hall, sam, 'player', ilsa);
world.tables.expeditions.push({ id: 'expedition-hall', campaign_id: hall, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [ilsa], summary: null, started_by: gm, undone: false, version: 1 });
sessionUnderWay(hall);
Object.assign(world.tables.campaigns.find((c) => c.id === hall)!, { mode: 'adventure' });
world.tables.places.push({ id: 'place-moth-gallery', campaign_id: hall, name: 'The Moth Gallery', description: 'Dusty frames line the walls and a draught stirs the cobwebs.', version: 1, undone: false, created_by: gm, created_at: '2026-10-31T12:00:00Z', updated_at: '2026-10-31T12:00:00Z' });
world.tables.place_notes.push({ id: 'place-moth-gallery', campaign_id: hall, traps: 'A loose flagstone.', puzzles: '', encounters: '', treasure: '', doors: '', version: 1 });
world.tables.group_places.push({ id: 'group-place-hall', campaign_id: hall, expedition_id: 'expedition-hall', group_number: 1, place_id: 'place-moth-gallery', shown: true, moved_on: false, undone: false, created_at: '2026-10-31T12:00:00Z' });
// Its pieces (M5b g2, B1): the description and one exit shown to Sam's group; a clue the GM keeps hidden.
const piece = (id: string, kind: string, body: string, position: number) => ({ id, campaign_id: hall, place_id: 'place-moth-gallery', kind, body, position, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, created_at: '2026-10-31T12:00:00Z' });
world.tables.place_pieces.push(
  piece('piece-hall-description', 'description', 'Dusty frames line the walls and a draught stirs the cobwebs.', 0),
  piece('piece-hall-exit', 'exit', 'A narrow stair down, to the west', 1),
  piece('piece-hall-clue', 'clue', 'Moth wings swept into one corner', 2),
);
const showIn = (id: string, at: string) => ({ id: `show-${id}`, campaign_id: hall, group_place_id: 'group-place-hall', piece_id: id, group_number: 1, shown: true, shown_at: at, undone: false });
world.tables.piece_shows.push(showIn('piece-hall-description', '2026-10-31T12:01:00Z'), showIn('piece-hall-exit', '2026-10-31T12:02:00Z'));

// The wilderness (M5b gate, plan m5b-5 build order 2): two day-by-day treks on the invented fixture pack's Fen trek
// (scripts/fixtures/m5b-creation.fixture.json), Sam playing a long-named character with the GM's Moss beside him.
//   The Long Fen Road: day 1 under way in the sedge, 5 of 12 leagues spent, the weather in; the GM has marked the
//     party lost and a Prowlers hit waits as an Encounter waiting card; one place shown.
//   The Reed Camp: the first evening, camp made with the reed fire lit, Reed has eaten, the watches set.
const fenPack = JSON.parse(fenFixture) as Record<string, Record<string, unknown>[]>;
world.tables.packs.push({ id: 'pack-fen-trek', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-03T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
for (const [list, kind] of [['rulesSets', 'rulesSet'], ['items', 'item'], ['lightTypes', 'lightType'], ['tables', 'table']] as const) {
  for (const data of fenPack[list] ?? []) world.tables.library_entries.push({ id: `entry-fen-${kind}-${String(data.id)}`, pack_id: 'pack-fen-trek', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
}
const HOUR = 3600;
function fenTrek(name: string, hour: number) {
  const id = world.addCampaign(name, gm);
  const reed = world.addCharacter(id, 'Reed of the Long Sedge Causeway and the Nine Drowned Steps', { ownerId: sam }); // words: names
  const moss = world.addCharacter(id, 'Moss', { ownerId: gm });
  world.addMember(id, sam, 'player', reed);
  Object.assign(world.tables.campaigns.find((c) => c.id === id)!, { mode: 'adventure', settings: { encumbrance: { mode: 'coin' } } });
  world.tables.campaign_packs.push({ id: `campaign-pack-fen-${id}`, campaign_id: id, pack_id: 'pack-fen-trek', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === id)!.seconds = hour * HOUR;
  const expedition = `expedition-${id}`;
  world.tables.expeditions.push({ id: expedition, campaign_id: id, session_id: null, mode: 'fen-trek', started_at: 0, ended_at: null, who_went: [reed, moss], summary: null, started_by: gm, undone: false, version: 1 });
  sessionUnderWay(id);
  for (const actor of [reed, moss]) world.tables.carrier_loads.push({ actor_id: actor, campaign_id: id, tier: 'Light', load: 0, version: 1 });
  world.tables.weather_rolls.push({ id: `weather-${id}`, campaign_id: id, expedition_id: expedition, period: 0, starts_at: 0, table_id: 'fen-sky', roll: '5', result: 'Clear', tags: [], entered_by: sam, entered_at: '2026-11-03T09:00:00Z', corrected_by: null, undone: false, version: 1 });
  world.tables.travel_groups.push({
    id: `travel-${id}`, campaign_id: id, expedition_id: expedition, group_number: 1, day: 0, total: 12, gm_per_day: null, pace: 'foot', spent: 5, forced: 0, terrain_id: 'sedge', route_id: null,
    pending_owed: null, pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-03T09:00:00Z',
  });
  return { id, reed, moss, expedition };
}
const road = fenTrek('The Long Fen Road', 6);
world.tables.group_lost.push({ id: 'lost-road', campaign_id: road.id, expedition_id: road.expedition, group_number: 1, since_day: 0, found_day: null, attempts: 0, roll: null, roll_by: null, note: '', created_by: gm, undone: false, version: 1, created_at: '2026-11-03T10:00:00Z' });
world.tables.check_results.push({
  id: 'check-road-prowl', campaign_id: road.id, expedition_id: road.expedition, check_key: 'mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome: 'hit', at_seconds: 5 * HOUR, modifiers: [], note: null,
  table_id: 'fen-prowlers', roll: '2', row_text: 'Bog lurkers (1d4)', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-03T10:00:00Z',
});
world.tables.waiting_encounters.push({ id: 'waiting-road', campaign_id: road.id, expedition_id: road.expedition, check_result_id: 'check-road-prowl', watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-03T10:00:00Z' });
world.tables.places.push({ id: 'place-heron-rise', campaign_id: road.id, name: 'Heron Rise', description: '', terrain_id: 'sedge', image_asset_id: null, version: 1, undone: false, created_by: gm, created_at: '2026-11-03T10:00:00Z', updated_at: '2026-11-03T10:00:00Z' });
// The group was shown the hummock on an earlier visit: an old piece shown on the visit under way is not sent to
// players (#2019).
world.tables.group_places.push({ id: 'group-place-heron-before', campaign_id: road.id, expedition_id: road.expedition, group_number: 1, place_id: 'place-heron-rise', shown: true, moved_on: true, undone: false, created_at: '2026-11-03T09:00:00Z' });
world.tables.group_places.push({ id: 'group-place-heron', campaign_id: road.id, expedition_id: road.expedition, group_number: 1, place_id: 'place-heron-rise', shown: true, moved_on: false, undone: false, created_at: '2026-11-03T10:00:00Z' });
world.tables.place_pieces.push({ id: 'piece-heron', campaign_id: road.id, place_id: 'place-heron-rise', kind: 'description', body: 'A low hummock where grey herons stand in the shallows and watch the causeway.', position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, created_at: '2026-11-03T10:00:00Z' });
world.tables.piece_shows.push({ id: 'show-heron', campaign_id: road.id, group_place_id: 'group-place-heron-before', piece_id: 'piece-heron', group_number: 1, shown: true, shown_at: '2026-11-03T09:01:00Z', undone: false });

const reedCamp = fenTrek('The Reed Camp', 20);
world.tables.camps.push({ id: 'camp-reed', campaign_id: reedCamp.id, expedition_id: reedCamp.expedition, group_number: 1, day: 0, quick: false, fire_type_id: 'reed-fire', fire_name: 'Reed fire', fuel_item: 'reed-bundle', applied_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-03T19:00:00Z', updated_at: '2026-11-03T19:00:00Z' });
const campEntry = (n: number, kind: string, actor: string, extra: Record<string, unknown>) =>
  world.tables.camp_entries.push({
    id: `camp-entry-${n}`, camp_id: 'camp-reed', campaign_id: reedCamp.id, group_number: 1, kind, actor_id: actor, qty: 0, seconds: 0, at: 20 * HOUR, line_id: null, food_name: null, food_kind: null, from_pot: false, outcome: null, detail: [],
    created_by: sam, undone: false, version: 1, created_at: `2026-11-03T19:0${n}:00Z`, updated_at: `2026-11-03T19:0${n}:00Z`, ...extra,
  });
campEntry(1, 'fuel', reedCamp.reed, { qty: 2, seconds: 4 * HOUR, line_id: 'line-camp-reeds' });
campEntry(2, 'meal', reedCamp.reed, { line_id: 'line-camp-rations', food_name: 'Dry rations', food_kind: 'preserved' });
campEntry(3, 'watches', reedCamp.reed, { detail: [[reedCamp.reed], [reedCamp.moss]] });

// The town's and downtime's top (the whole Scene's S5; page 16, T4 and T5), only with ?town=town|downtime: a campaign
// between expeditions, a session running, its rules a market town by parts of the day and the cellars by the turn; in
// town (adventure time) its afternoon after the clock has moved, or in downtime. Names and rules are invented.
const townFlag = new URLSearchParams(window.location.search).get('town');
if (townFlag === 'town' || townFlag === 'downtime') {
  const quay = world.addCampaign('The Reedmouth Quay', gm);
  const nell = world.addCharacter(quay, 'Nell', { ownerId: sam });
  world.addMember(quay, sam, 'player', nell);
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-15T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-quay-rules',
    pack_id: 'pack-quay',
    kind: 'rulesSet',
    pack_entry_id: 'quay-rules',
    name: 'Quay rules',
    data: {
      id: 'quay-rules',
      name: 'Quay rules',
      ...settingStripProcedure(),
      exploration: {
        modes: [
          { id: 'quay', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] },
          { id: 'cellars', name: 'Under the quay', step: { value: 1, unit: 'turn' }, procedure: [], checks: [] },
          // Four and five methods for "Exploration method…"'s grid (fx2-24; page 72, 72-G1, P5), only with ?methods=4|5.
          ...['By boat', 'Day by day by the long causeway']
            .slice(0, Math.max(0, Number(new URLSearchParams(window.location.search).get('methods') ?? 3) - 3))
            .map((name, i) => ({ id: `quay-more-${i}`, name, step: { value: 1, unit: 'hour' }, procedure: [], checks: [] })),
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: quay, pack_id: 'pack-quay', option_choices: {}, overrides: {}, priority: 1 });
  Object.assign(world.tables.campaigns.find((c) => c.id === quay)!, { mode: townFlag === 'town' ? 'adventure' : 'downtime' });
  // The afternoon of day 2 (the morning starts at 06:00 and a part is 8 hours): past the first day, so the date line is no longer the tap that sets the hour.
  world.tables.campaign_clocks.find((c) => c.campaign_id === quay)!.seconds = (24 + 14) * HOUR;
  sessionUnderWay(quay);
  // The session number (FX2-14, #755; page 72, 72-G2 and G3), only with ?sessionNo=N: the running session is session N,
  // after sessions 1 to 3 (ended, one a day earlier each), so the pop-up can say a number is used; N=999 the messy case.
  const sessionNo = Number(new URLSearchParams(window.location.search).get('sessionNo') ?? 0);
  if (sessionNo >= 1) {
    for (const n of [1, 2, 3]) {
      world.tables.sessions.push({ id: `session-quay-${n}`, campaign_id: quay, number: n, started_at: `2026-10-2${n}T09:00:00Z`, ended_at: `2026-10-2${n}T13:00:00Z`, started_by: gm, ended_by: gm, undone: false, version: 1 });
    }
    world.tables.sessions.find((s) => s.id === `session-${quay}`)!.number = sessionNo;
  }
  // Start expedition's Where with Locations (#1695; page 97, 97-G55), only with ?places=isle: an adventure pack of two
  // Areas and their Locations, one name long enough to wrap. Names are invented. The Harbour's Locations are out of
  // order in the pack, with a 0 and a 10, so the list's own order shows (Q1, F1 a). The Beach has the pack's mark, so its
  // places ask no way of exploring; the Harbour has none.
  const placesFlag = new URLSearchParams(window.location.search).get('places');
  // &startReads=failed (#1695): the GM's standing ways of exploring can't be read, so Start expedition says so.
  if (new URLSearchParams(window.location.search).get('startReads') === 'failed') world.failTable('exploration_choices', 'Failed to fetch');
  if (placesFlag === 'isle' || placesFlag === 'marches') {
    world.tables.packs.push({ id: 'pack-isle', owner_user_id: gm, campaign_id: null, name: 'Saltwick Isle', version: '1', kind: 'adventure', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-isle', campaign_id: quay, pack_id: 'pack-isle', pack_name: 'Saltwick Isle', option_choices: {}, overrides: {}, priority: 2 });
    const isle = [
      { id: 'i01-isle', name: 'Saltwick Island', type: 'region', parentId: null },
      { id: 'i02-harbour', name: 'The Drowned Harbour', type: 'area', parentId: 'i01-isle' },
      { id: 'i07-shed', name: 'The Customs Shed of the Old Lantern Wardens, Long Since Flooded', type: 'location', parentId: 'i02-harbour', key: '10' },
      { id: 'i05-wreck', name: 'The Wreck', type: 'location', parentId: 'i02-harbour', key: '2' },
      { id: 'i03-anchorage', name: 'The Anchorage', type: 'location', parentId: 'i02-harbour' },
      { id: 'i06-breakwater', name: 'The Breakwater', type: 'location', parentId: 'i02-harbour', key: '0' },
      { id: 'i04-jetty', name: 'The Jetty', type: 'location', parentId: 'i02-harbour', key: '1' },
      { id: 'i08-beach', name: 'The Shingle Beach', type: 'area', parentId: 'i01-isle', exploration: 'waterborne' },
      { id: 'i09-landing', name: 'The Landing', type: 'location', parentId: 'i08-beach' },
      { id: 'i10-stack', name: 'The Sea Stack', type: 'location', parentId: 'i08-beach', key: '1' },
    ];
    for (const data of isle) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-isle', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    // &startWays=1 (#2296): The Wreck has a way on, so Start expedition starts on Point to point there.
    if (new URLSearchParams(window.location.search).get('startWays')) world.tables.library_entries.push({ id: 'entry-i11-row', pack_id: 'pack-isle', kind: 'route', pack_entry_id: 'i11-row', name: 'i11-row', data: { id: 'i11-row', from: 'i05-wreck', to: 'i06-breakwater' } });
  }
  // Many places for the tree of places (#2503), only with ?places=marches: the isle above, a second adventure of
  // one Area with a long name and thirteen Locations (one with no number, then 0 to 11), and a region pack with no
  // Location, whose one Region holds three Areas of buildings and hexes. Names are invented.
  if (placesFlag === 'marches') {
    world.tables.packs.push({ id: 'pack-outer-bar', owner_user_id: gm, campaign_id: null, name: 'The Outer Bar', version: '1', kind: 'adventure', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-26T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-outer-bar', campaign_id: quay, pack_id: 'pack-outer-bar', pack_name: 'The Outer Bar', option_choices: {}, overrides: {}, priority: 3 });
    const barNames = ['The Anchorage', 'The Jetty', 'The Wreck', 'The Breakwater', 'The Customs Shed', 'The Sea Cave', 'The Sluice', 'The Net Loft', 'The Chain Tower', 'The Salt Pans', 'The Sea Gate', 'The Outer Mole'];
    const bar = [
      { id: 'o01-bar', name: 'The Drowned Harbour and the Wrecks of the Outer Bar', type: 'area', parentId: null },
      // Out of order in the pack, so the list's own order shows.
      ...barNames.map((name, n) => ({ id: `o-${n}`, name, type: 'location', parentId: 'o01-bar', key: String(n) })).reverse(),
      { id: 'o-none', name: 'The Old Mooring', type: 'location', parentId: 'o01-bar' },
    ];
    for (const data of bar) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-outer-bar', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', version: '1', kind: 'setting', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-26T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: quay, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 4 });
    const reed = [
      { id: 'r01-marches', name: 'The Reed Marches', type: 'region', parentId: null },
      { id: 'r02-moss', name: 'Moss Landing', type: 'area', parentId: 'r01-marches' },
      { id: 'r03-post', name: 'The Reeve’s Post', type: 'building', parentId: 'r02-moss', key: '2' },
      { id: 'r04-ford', name: 'The Ford', type: 'building', parentId: 'r02-moss' },
      { id: 'r05-jetty', name: 'The Drowned Jetty', type: 'building', parentId: 'r02-moss', key: '1' },
      { id: 'r06-road', name: 'The Bog Road', type: 'area', parentId: 'r01-marches' },
      ...[1, 2, 3, 4].map((n) => ({ id: `r-road-${n}`, name: `Causeway ${n}`, type: 'location', parentId: 'r06-road', key: `070${n}`, hex: `070${n}` })),
      { id: 'r07-thorn', name: 'Thornwater', type: 'area', parentId: 'r01-marches' },
      ...Array.from({ length: 45 }, (_, n) => ({ id: `r-thorn-${n}`, name: `Thornwater reach ${n + 1}`, type: 'location', parentId: 'r07-thorn', key: String(1000 + n), hex: String(1000 + n) })),
    ];
    for (const data of reed) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    // The party stood at the isle's Wreck before: Recently visited, and the Area last played (⚑ 10).
    world.tables.places.push({ id: 'place-quay-wreck', campaign_id: quay, name: 'The Wreck', description: '', pack_id: 'pack-isle', pack_entry_id: 'i05-wreck', pack_type: 'location', pack_parent_id: 'i02-harbour', pack_key: '2', version: 1, undone: false, created_by: gm, created_at: '2026-11-25T12:00:00Z', updated_at: '2026-11-25T12:00:00Z' });
  }
  // Depart at an Area (EB2, #799; page 69, 69-1, 69-3, 69-9, 69-16), only with ?places=mill: an adventure of three
  // Areas. The Sunken Mill (`dungeon`) names its arrival place "0. Arrival"; Fenwick Hole names none; a 44-letter Area
  // of 999 places names one. Names are invented.
  if (placesFlag === 'mill') {
    world.tables.packs.push({ id: 'pack-mill', owner_user_id: gm, campaign_id: null, name: 'The Sunken Mill', version: '1', kind: 'adventure', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-08T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-mill', campaign_id: quay, pack_id: 'pack-mill', pack_name: 'The Sunken Mill', option_choices: {}, overrides: {}, priority: 2 });
    const millNames = ['Arrival', 'The Sluice Gate', 'The Wheel Pit', 'The Miller’s Rooms', 'The Grain Loft', 'The Mill Race'];
    const mill = [
      { id: 'm01-isle', name: 'Saltwick Island', type: 'region', parentId: null },
      { id: 'm02-mill', name: 'The Sunken Mill', type: 'area', parentId: 'm01-isle', mode: 'dungeon', arrivalId: 'm-0' },
      ...millNames.map((name, n) => ({ id: `m-${n}`, name, type: 'location', parentId: 'm02-mill', key: String(n) })),
      { id: 'm03-fen', name: 'Fenwick Hole', type: 'area', parentId: 'm01-isle' },
      ...['The Ford', 'The Drowned Jetty', 'The Reeve’s Post', 'The Hole'].map((name, n) => ({ id: `f-${n}`, name, type: 'location', parentId: 'm03-fen', key: String(n + 1) })),
      { id: 'm04-bar', name: 'The Drowned Harbour and the Wreck of the Bar', type: 'area', parentId: 'm01-isle', arrivalId: 'b-0' },
      ...Array.from({ length: 999 }, (_, n) => ({ id: `b-${n}`, name: n === 0 ? 'Arrival' : `Berth ${n}`, type: 'location', parentId: 'm04-bar', key: String(n) })),
    ];
    for (const data of mill) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-mill', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  }
  // End expedition away from a town (#2496; the drawing `near-and-tree`), only with ?places=end|end-long|end-hex: the
  // party is ten minutes into an expedition at a dungeon. `end`: an Area of three settlements and the dungeon, a Region
  // beside it, and two places visited before. `end-long`: more rows, one with a long name. `end-hex`: the dungeon is in
  // a hex of a Region of 59, no settlement near, and nothing visited before. Names are invented.
  if (placesFlag?.startsWith('end')) {
    const hexes = placesFlag === 'end-hex';
    const long = placesFlag === 'end-long';
    const settlement = (size: string) => ({ settlement: { size } });
    const banks = [
      { id: 'e01-fen', name: 'Saltmere Fen', type: 'region', parentId: null },
      { id: 'e02-shore', name: 'The Long Shore', type: 'region', parentId: null },
      { id: 'e03-banks', name: 'The Sallow Banks', type: 'area', parentId: 'e01-fen', key: 'A' },
      { id: 'e04-eelgate', name: 'Eelgate Marsh', type: 'area', parentId: 'e01-fen', key: 'B' },
      { id: 'e05-peat', name: 'The Peat Cuttings', type: 'area', parentId: 'e01-fen', key: 'C' },
      { id: 'e06-mossford', name: 'Mossford', type: 'location', parentId: 'e03-banks', key: '1', ...settlement('Small town') },
      { id: 'e07-inn', name: 'Thornwick Ferry Inn', type: 'location', parentId: 'e03-banks', key: '2', ...(long ? {} : settlement('Wayside inn')) },
      { id: 'e08-low', name: long ? 'The Customs Shed of the Old Lantern Wardens, Long Since Flooded' : 'Low Sallow', type: 'location', parentId: 'e03-banks', key: '3', ...(long ? settlement('Hamlet') : {}) },
      { id: 'e09-chapel', name: 'The Drowned Chapel', type: 'location', parentId: 'e03-banks', key: '4', exploration: 'dungeon' },
      { id: 'e10-keep', name: 'Greywater Keep', type: 'location', parentId: 'e02-shore', ...settlement('Keep') },
      { id: 'e11-stakes', name: 'The Eel Stakes', type: 'location', parentId: 'e04-eelgate' },
      { id: 'e12-cut', name: 'The Old Cut', type: 'location', parentId: 'e05-peat' },
      ...(long ? ['Heron Stake', 'The Tollkeeper’s Hut', 'Withy Landing', 'Old Sluice', 'The Eel Traps', 'Blackreed Farm', 'The Leaning Stones'] : []).map((name, n) => ({ id: `e2${n}-more`, name, type: 'location', parentId: 'e03-banks', key: String(n + 5) })),
    ];
    const wild = [
      { id: 'e01-fen', name: 'Saltmere Fen', type: 'region', parentId: null, hexGrid: { size: 6, orientation: 'flat', coords: 'offset-even-columns', keyFormat: 'CCRR' } },
      ...[['0412', 'Reedwater'], ['0413', 'The Black Mere'], ['0312', 'Gallows Rise'], ['0610', 'The Far Holm']].map(([hex, name]) => ({ id: `e-${hex}`, name, type: 'location', parentId: 'e01-fen', key: hex, hex })),
      ...Array.from({ length: 55 }, (_, n) => ({ id: `e-far-${n}`, name: `Fen Reach ${n + 1}`, type: 'location', parentId: 'e01-fen', key: String(2001 + n), hex: String(2001 + n) })),
      { id: 'e09-chapel', name: 'The Drowned Chapel', type: 'location', parentId: 'e-0412', exploration: 'dungeon' },
    ];
    world.tables.packs.push({ id: 'pack-end', owner_user_id: gm, campaign_id: null, name: 'The Sallow Fen', version: '1', kind: 'setting', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-29T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-end', campaign_id: quay, pack_id: 'pack-end', pack_name: 'The Sallow Fen', option_choices: {}, overrides: {}, priority: 2 });
    for (const data of hexes ? wild : banks) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-end', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const visited = (id: string, name: string, entryId: string | null, at: string) =>
      world.tables.places.push({ id, campaign_id: quay, name, description: '', pack_id: entryId && 'pack-end', pack_entry_id: entryId, pack_type: entryId && 'location', pack_parent_id: null, pack_key: null, version: 1, undone: false, created_by: gm, created_at: at, updated_at: at });
    if (!hexes) {
      visited('place-end-weir', 'Camp by the Weir', null, '2026-11-24T12:00:00Z');
      visited('place-end-keep', 'Greywater Keep', 'e10-keep', '2026-11-25T12:00:00Z');
    }
    visited('place-end-chapel', 'The Drowned Chapel', 'e09-chapel', '2026-11-26T12:00:00Z');
    const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === quay)!.seconds);
    world.tables.expeditions.push({ id: 'expedition-end', campaign_id: quay, session_id: null, mode: 'cellars', started_at: now - 600, ended_at: null, who_went: [nell], summary: null, started_by: gm, undone: false, version: 1 });
    world.tables.group_places.push({ id: 'group-place-end', campaign_id: quay, expedition_id: 'expedition-end', group_number: 1, place_id: 'place-end-chapel', shown: true, moved_on: false, undone: false, created_at: '2026-11-26T12:00:00Z' });
  }
}

// Set the date (the whole Scene's S10; page 16, T6), only with ?date=1: a new campaign whose calendar start isn't set
// and whose clock hasn't moved, so the GM's date line opens the sheet with the day, the month and the hour. Its
// calendar has seven months, one with a long name. Names are invented.
if (new URLSearchParams(window.location.search).get('date') === '1') {
  const mere = world.addCampaign('The Reckoning Mere', gm);
  world.tables.packs.push({ id: 'pack-mere', owner_user_id: gm, campaign_id: null, name: 'Mere Rules', version: '1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-15T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-mere-calendar',
    pack_id: 'pack-mere',
    kind: 'calendar',
    pack_entry_id: 'mere-reckoning',
    name: 'Reckoning of the mere',
    data: {
      id: 'mere-reckoning',
      name: 'Reckoning of the mere',
      months: [
        { name: 'Frostwane', days: 30, season: 'winter' },
        { name: 'Thawmonth', days: 30, season: 'spring' },
        { name: 'Reedmonth', days: 30, season: 'spring' },
        { name: 'Highsun', days: 30, season: 'summer' },
        { name: 'Hayfall', days: 30, season: 'summer' },
        { name: 'The month of the long lantern-lit evenings over the drowned causeway', days: 30, season: 'autumn' },
        { name: 'Mistmonth', days: 30, season: 'autumn' },
      ],
    },
  });
  world.tables.campaign_packs.push({ id: 'link-mere', campaign_id: mere, pack_id: 'pack-mere', option_choices: {}, overrides: {}, priority: 1 });
  // With &first=1 it is a campaign just made, so its Scene asks where and when (#2381).
  if (new URLSearchParams(window.location.search).get('first') !== '1') Object.assign(world.tables.campaigns.find((c) => c.id === mere)!, { mode: 'adventure' });
}

// A full character on the invented fixture pack (sheet plan order 4, Design 2026-11-05), only with ?full=1: Tamsin, a
// level 3 bog folk Lantern Warden with the six scores, saves, movement, Hark, traits (a drawback, a use, one from
// level 4), a spell book and spells prepared (two kinds of magic), and XP with the prime bonus and the title. The
// warden's spells and the level 4 trait are added here for the picture; every name and number is invented.
if (new URLSearchParams(window.location.search).get('full') === '1') {
  const ledger = world.addCampaign('The Fen Ledger', gm);
  world.tables.packs.push({ id: 'pack-fen-full', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-05T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const fullEntry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-full-${kind}-${String(data.id)}`, pack_id: 'pack-fen-full', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const lists: [string, string][] = [['rulesSets', 'rulesSet'], ['races', 'race'], ['hooks', 'hook'], ['fieldTemplates', 'fieldTemplate'], ['spells', 'spell'], ['spellLists', 'spellList'], ['traitLists', 'traitList'], ['items', 'item']];
  for (const [list, kind] of lists) for (const data of fenPack[list] ?? []) fullEntry(kind, data);
  for (const data of fenPack.classes ?? []) {
    if (data.id !== 'lantern-warden') fullEntry('class', data);
    else
      fullEntry('class', {
        ...data,
        abilities: [...((data.abilities as unknown[]) ?? []), { name: 'Beacon call', note: 'Calls every lantern in sight to flare at once.', fromLevel: 4 }],
        spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1 },
        progression: [
          { level: 1, hitDice: '1d8', attack: 19, saves: { mire: 12 }, spellSlots: [1] },
          { level: 3, hitDice: '3d8', attack: 18, saves: { mire: 11 }, spellSlots: [2, 1] },
        ],
      });
  }
  fullEntry('xpTable', { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }, { level: 3, xp: 3000 }, { level: 4, xp: 6000 }] });
  world.tables.campaign_packs.push({ id: 'campaign-pack-full', campaign_id: ledger, pack_id: 'pack-fen-full', option_choices: {}, overrides: {}, priority: 1 });
  type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean; from?: string };
  ((fenPack.fieldTemplates?.[0]?.fields ?? []) as LayoutField[])
    .filter((f) => f.key !== 'hp' && !f.from)
    .forEach((f, order) => {
      const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
      world.tables.field_definitions.push({ id: `field-full-${f.key}`, campaign_id: ledger, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, from_list: null, created_at: '2026-11-05T12:00:00Z' });
    });
  const tamsin = world.addCharacter(ledger, 'Tamsin Reedwater', { ownerId: sam, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === tamsin)!, {
    level: 3,
    hp_current: 14,
    hp_max: 17,
    race_ref: 'bog-folk',
    fields: { MUS: 13, NIM: 12, GRT: 11, WIT: 14, LORE: 9, CHARM: 10, alignment: 'Lantern', languages: 'Reedish, Common', motto: 'Light first, then talk.' },
    classes: [{ classRef: 'lantern-warden', level: 3, xp: 3400 }],
    spell_book: ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick'],
  });
  world.addMember(ledger, sam, 'player', tamsin);
  // &page124=kindred (#2635): Tamsin stands at the highest level for her kindred (layoutPage124.ts).
  addPage124(world, ledger, [tamsin]);
  rollHigh(world);
  world.tables.character_play.push({ actor_id: tamsin, campaign_id: ledger, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'mire-grip', level: 1 }], uses_spent: { 'Steady flame': 1 }, ac_override: null, form_id: null, version: 1 });
  // &cards=many|none and &ownParty=one|ten|asks|others (#2518; layoutPartyPage.ts): Your characters and the Party page.
  const [cards, ownParty] = ['cards', 'ownParty'].map((name) => new URLSearchParams(window.location.search).get(name));
  if (cards || ownParty) (await import('./layoutPartyPage.ts')).addPartyPage(world, { campaign: ledger, gm, player: sam, character: tamsin, cards: cards ?? null, party: ownParty ?? null });
}

// Creation's Gear step on the invented fixture pack (d5-19: the burden's levels as a pop-up there too), only with
// ?gear=1: "The Fen Muster", its load tracked in coins, which Jo (?as=new) has joined with no character yet; guided
// creation reaches Gear after Who they are. As gearStep.test.tsx's world: the layout's fields without the ones other
// steps own.
if (new URLSearchParams(window.location.search).get('gear') === '1') {
  const muster = world.addCampaign('The Fen Muster', gm);
  world.addMember(muster, jo, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === muster)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen-gear', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-20T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const lists: [string, string][] = [['rulesSets', 'rulesSet'], ['races', 'race'], ['classes', 'class'], ['items', 'item'], ['startingKits', 'startingKit']];
  for (const [list, kind] of lists)
    for (const data of fenPack[list] ?? []) world.tables.library_entries.push({ id: `entry-gear-${kind}-${String(data.id)}`, pack_id: 'pack-fen-gear', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  world.tables.campaign_packs.push({ id: 'campaign-pack-gear', campaign_id: muster, pack_id: 'pack-fen-gear', option_choices: {}, overrides: {}, priority: 1 });
  type GearField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[] };
  ((fenPack.fieldTemplates?.[0]?.fields ?? []) as GearField[])
    .filter((f) => !['background', 'languages', 'hp', 'alignment'].includes(f.key))
    .forEach((f, order) =>
      world.tables.field_definitions.push({ id: `field-gear-${f.key}`, campaign_id: muster, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-11-20T12:00:00Z' }),
    );
}

// A weapon bought into the hands (#1016; sc-3, sc-4), only with ?gear=1&darts=1: two weapons that stack, so each opens the
// count screen with Where it goes; the Warden's kit has a spear in hand already. Invented names and figures.
if (new URLSearchParams(window.location.search).get('darts') === '1')
  for (const [id, name] of [['bog-dart', 'Bog dart'], ['eel-dart', 'Eel dart']] as const)
    world.tables.library_entries.push({ id: `entry-gear-item-${id}`, pack_id: 'pack-fen-gear', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'weapon', slot: 'hand', stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });

// One carried load (spec carrier-load, page 59), only with ?gear=1&armour=on|off: The Fen Muster's load in armour mode
// by invented rows (the Waxed coat, light, worn moves 5 paces without treasure, 3 with; 999 coins' weight at most; a gem
// is treasure). Once Jo's character is made (Who they are), `window.__gmSetsTreasure()` sets the GM's Carrying treasure
// switch on it: `on` with nothing that counts as treasure (frame 59-1), `off` with 999 coins' weight of moon pearls
// in the pack (frame 59-2). The Gear step reads it on its next read (a kit taken).
const armourFlag = new URLSearchParams(window.location.search).get('gear') === '1' ? new URLSearchParams(window.location.search).get('armour') : null;
if (armourFlag === 'on' || armourFlag === 'off') {
  const muster = world.tables.campaigns.find((c) => c.name === 'The Fen Muster')!;
  Object.assign(muster, { settings: { encumbrance: { mode: 'armour' } } });
  const armour = { maxLoadCoin: 999, movement: [{ armour: 'none', withoutTreasure: '7 paces', withTreasure: '5 paces' }, { armour: 'light', withoutTreasure: '5 paces', withTreasure: '3 paces' }], armourTypes: { light: 'light', heavy: 'heavy' } };
  for (const found of world.tables.library_entries.filter((e) => e.pack_id === 'pack-fen-gear' && e.kind === 'rulesSet')) {
    const data = found.data as Record<string, unknown>;
    found.data = { ...data, encumbrance: { ...(data.encumbrance as Record<string, unknown>), armour, treasureWeights: { gem: 1 } } };
  }
  (window as unknown as { __gmSetsTreasure: () => void }).__gmSetsTreasure = () => {
    const made = world.tables.actors.find((a) => a.campaign_id === muster.id && a.owner_user_id === jo)!;
    made.carrying_treasure = armourFlag === 'on';
    if (armourFlag === 'off')
      world.tables.inventory_lines.push({
        id: 'line-muster-pearls', campaign_id: muster.id, actor_id: made.id, location_id: null, library_entry_id: null, name: 'Moon pearls', category: 'gem', weight_coin: 1, slots: null, stack: 1, qty: 999,
        container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false,
        charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-12-02T10:00:00Z',
      });
  };
}

// A skipped First spells (L5, 23-H3), only with ?gear=1&skipped=1: in The Fen Muster the Marsh Chaplain is renamed
// with a long name ("Warden of the Seventeen Drowned Lanterns") and given one prayer when its spells come at level 2,
// with the pack's spells and spell lists, so a level-2 character has First spells and, lowered to level 1 on Who they
// are, reaches it by Back with nothing to choose (as firstSpells.test.tsx's walk).
if (new URLSearchParams(window.location.search).get('gear') === '1' && new URLSearchParams(window.location.search).get('skipped') === '1') {
  const chaplain = world.tables.library_entries.find((e) => e.id === 'entry-gear-class-marsh-chaplain')!;
  const data = chaplain.data as Record<string, unknown> & { spellcasting: Record<string, unknown> };
  chaplain.name = 'Warden of the Seventeen Drowned Lanterns';
  chaplain.data = { ...data, name: chaplain.name, spellcasting: { ...data.spellcasting, firstSpells: { given: ['lantern-blessing'] } } };
  for (const [list, kind] of [['spellLists', 'spellList'], ['spells', 'spell']] as const)
    for (const found of fenPack[list] ?? []) world.tables.library_entries.push({ id: `entry-gear-${kind}-${String(found.id)}`, pack_id: 'pack-fen-gear', kind, pack_entry_id: String(found.id), name: String(found.name ?? found.id), data: found });
}

// A class's and a kindred's spread in creation (FX2-11b, #758; frame 72-B7), only with ?gear=1&spread=1|messy: in The
// Fen Muster the Lantern Warden and the Bog folk get layoutP1Spread.ts's spreads (`messy`: the class named at 45 letters,
// its table to level 999); Stone kin keeps none, so its panel is today's.
const gearSpread = new URLSearchParams(window.location.search).get('gear') === '1' ? new URLSearchParams(window.location.search).get('spread') : null;
if (gearSpread === '1' || gearSpread === 'messy') {
  const { withSpread } = await import('./layoutP1Spread.ts');
  for (const found of world.tables.library_entries.filter((e) => e.pack_id === 'pack-fen-gear' && (e.kind === 'class' || e.kind === 'race'))) {
    found.data = withSpread(gearSpread === 'messy' ? 'spreadmessy' : 'spread', String(found.kind), found.data as Record<string, unknown>);
    found.name = String((found.data as Record<string, unknown>).name ?? found.name);
  }
}

// A kit's notes on Gear (cl-5, cl-14; page 63, frames 63-B1 to 63-B4), only with ?gear=1&kitNotes=1: in The Fen Muster
// the Warden's kit carries notes and one line marked `added` (read as any other), and the Lantern Warden has a second
// kit with a long name at 999, so the rows and the entry wrap as the frames draw them.
if (new URLSearchParams(window.location.search).get('gear') === '1' && new URLSearchParams(window.location.search).get('kitNotes') === '1') {
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-gear-startingKit-warden-kit')!;
  const data = warden.data as Record<string, unknown> & { items: Record<string, unknown>[] };
  warden.data = { ...data, notes: 'If your class can’t use a spear, take a bog sling in its place.', items: data.items.map((line, n) => (n === data.items.length - 1 ? { ...line, added: true } : line)) };
  const name = 'Kit of the Night Ferry across the Drowned Causeway, with every lamp and pole it needs';
  world.tables.library_entries.push({
    id: 'entry-gear-startingKit-night-ferry-kit', pack_id: 'pack-fen-gear', kind: 'startingKit', pack_entry_id: 'night-ferry-kit', name,
    data: { id: 'night-ferry-kit', name, classIds: ['lantern-warden'], blurb: 'The long way round, for a party that travels by night.', costGp: 999, items: [{ itemId: 'storm-lantern', qty: 1 }], notes: 'Light the lamps before the causeway, never on it.' },
  });
}

// The spell list picked at the top of First spells (cl-4; frames 63-A1 to A6), only with ?gear=1&spelllist=1: in The
// Fen Muster the Marsh Chaplain casts from a choice of two lists from level 1 (a spell from its class, then pick 2),
// one with a long name that wraps, as page 63 draws them. With &note=1 the class has a note of several lines (#2376).
if (new URLSearchParams(window.location.search).get('gear') === '1' && new URLSearchParams(window.location.search).get('spelllist') === '1') {
  const chaplain = world.tables.library_entries.find((e) => e.id === 'entry-gear-class-marsh-chaplain')!;
  const data = chaplain.data as Record<string, unknown> & { spellcasting: Record<string, unknown> };
  const note = new URLSearchParams(window.location.search).get('note') === '1' ? 'Marsh rites: Some folk (the bog folk, the reed folk) know a rite from birth. Such a rite is in addition to the rites this calling teaches. A chaplain of the towns knows three rites, and a chaplain born to the bog knows four: one from their folk, and three from their calling.' : undefined;
  chaplain.data = { ...data, spellcasting: { ...data.spellcasting, type: 'book', fromLevel: 1, listId: ['marsh-rites', 'lamp-lore'], firstSpells: { given: ['still-water'], choose: 2, note } } };
  const add = (kind: string, found: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-gear-${kind}-${String(found.id)}`, pack_id: 'pack-fen-gear', kind, pack_entry_id: String(found.id), name: String(found.name), data: found });
  const spell = (id: string, name: string, blurb: string, duration: string, range: string) => add('spell', { id, name, blurb, duration: { text: duration }, range });
  spell('still-water', 'Still Water', 'Calm a pool or a reach of river.', '1 turn', '60 feet');
  spell('mend-net', 'Mend the Net', 'Knots and tears close up as you watch.', 'instant', 'touch');
  spell('herons-patience', 'Heron’s Patience', 'Stand unseen while you do not move.', 'until you move', 'self');
  spell('fog-hand', 'Fog Hand', 'A hand of fog that carries one small thing.', '3 turns', '30 feet');
  spell('glimmer-spark', 'Glimmer', 'A small light that follows your hand.', '6 turns', 'touch');
  spell('smoke-reading', 'Smoke Reading', 'Learn which way a fire’s maker went.', '1 turn', '30 feet');
  add('spellList', { id: 'marsh-rites', name: 'Marsh rites', blurb: 'Old prayers of the fen: mending, warding, calm water.', levels: [{ level: 1, spells: ['still-water', 'mend-net', 'herons-patience', 'fog-hand'] }] });
  add('spellList', { id: 'lamp-lore', name: 'Lamp lore of the Lantern Wardens’ Long Night, as the zine’s last issue writes it', blurb: 'Lights, signs and the reading of smoke.', levels: [{ level: 1, spells: ['glimmer-spark', 'smoke-reading'] }] });
  // With &later=1 the chaplain rolls one marsh rite at level 1 and gains one more at level 2, on the same table (#2379).
  if (new URLSearchParams(window.location.search).get('later') === '1') {
    chaplain.data = { ...data, spellcasting: { listId: 'marsh-rites', known: { listLevel: 1, byLevel: [{ level: 2, count: 1 }] }, firstSpells: { rollTable: 'first-rite', note } } };
    const rites = [['still-water', 'Still Water'], ['mend-net', 'Mend the Net'], ['herons-patience', 'Heron’s Patience'], ['fog-hand', 'Fog Hand']];
    add('table', { id: 'first-rite', name: 'Marsh rites', die: 'd4', gmOnly: false, rows: rites.map(([id, result], i) => ({ min: i + 1, max: i + 1, result, spells: [id] })) });
  }
}

// A capped score (cl-7, cl-11; frames 63-C1 to C5), only with ?gear=1&capped=1: in The Fen Muster the stone kin change
// Muscle by +2, Grit by +1 and Charm by −2, as page 63 draws them, so a Muscle of 15 stops at the setting's 16 and a
// Charm of 3 at its 2; with &capped=long their name is long, so the strip's capped entries wrap.
const cappedFlag = new URLSearchParams(window.location.search).get('gear') === '1' ? new URLSearchParams(window.location.search).get('capped') : null;
if (cappedFlag === '1' || cappedFlag === 'long') {
  const stoneKin = world.tables.library_entries.find((e) => e.id === 'entry-gear-race-stone-kin')!;
  if (cappedFlag === 'long') stoneKin.name = 'Stone kin of the Lower Causeway Deeps';
  stoneKin.data = { ...(stoneKin.data as Record<string, unknown>), name: stoneKin.name, abilityModifiers: { MUS: 2, GRT: 1, CHARM: -2 } };
}

// Every step of guided creation on the invented fixture pack (row test-creation-world), only with ?creation=full: "The
// Fen Census", which Jo (?as=new) has joined with no character yet. The whole fixture pack (its spells, tables, trait
// lists, hooks and layout too) with creation-full.fixture.json laid over it (a patron, and a table of odds and ends
// the rules set's given gear picks from: the Gear step's pick sheet), and the options that open the
// rest: Method (each player chooses), Weapon skills (drill on), the stone kin's class limits lifted (so a stone-kin
// Reed Witch has the name table, the trinket and Details beside First spells), and the patron option on. The campaign
// asks for hit points, so Who they are has the hit points row. The fields as the importer makes them (kindredTables.test.tsx);
// the omen left out, its option being off, and the layout's own hit points (the campaign's row stands for them).
if (new URLSearchParams(window.location.search).get('creation') === 'full') {
  const census = world.addCampaign('The Fen Census', gm);
  world.addMember(census, jo, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === census)!, { settings: { encumbrance: { mode: 'coin' }, hpRequired: true } });
  world.tables.packs.push({ id: 'pack-fen-full', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-24T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const extras = JSON.parse(fullCreationFixture) as Record<string, Record<string, unknown>[]>;
  const lists: [string, string][] = [
    ['rulesSets', 'rulesSet'], ['fieldTemplates', 'fieldTemplate'], ['options', 'option'], ['races', 'race'], ['classes', 'class'], ['spellLists', 'spellList'], ['spells', 'spell'],
    ['tables', 'table'], ['items', 'item'], ['lightTypes', 'lightType'], ['startingKits', 'startingKit'], ['traitLists', 'traitList'], ['hooks', 'hook'], ['patrons', 'patron'],
  ];
  const addRules = (extras.harnessRulesSet ?? {}) as Record<string, unknown>;
  // With &powers=1 (mg-12, #664; frames 68-E1, 68-E2): the causeway mason grants two powers, one casting Glimmer, and
  // its Rules say them, so the Background step's entry shows Powers after Rules. Only with the flag.
  const withPowers = new URLSearchParams(window.location.search).get('powers') === '1';
  const stoneKinWithPowers = (found: Record<string, unknown>): Record<string, unknown> => ({
    ...found,
    entries: ((found.entries ?? []) as Record<string, unknown>[]).map((e) =>
      e.id !== 'causeway-mason'
        ? e
        : {
            ...e,
            notes: 'Stone listens to you. Once a day you can set a stone so firmly no tide shifts it, and you know one glimmer, cast once a day.',
            abilities: [
              { name: 'Set stone', note: 'A stone set so firmly no tide shifts it.', uses: { count: 1, per: 'day' } },
              { name: 'Mason’s glimmer', note: 'One glimmer.', uses: { count: 1, per: 'day' }, spellId: 'glimmer' },
            ],
          },
    ),
  });
  // With &foe=1 (#2107; G-207): the stone kin pick two backgrounds, and the causeway mason asks for a kind of foe under
  // its pick, once for each take; the second background asks for one of the pack's weapon types. Only with the flag.
  const withFoe = new URLSearchParams(window.location.search).get('foe') === '1';
  const stoneKinWithFoe = (found: Record<string, unknown>): Record<string, unknown> => ({
    ...found,
    rolls: 2,
    entries: ((found.entries ?? []) as Record<string, unknown>[]).map((e, i) => (e.id === 'causeway-mason' ? { ...e, choose: { label: 'Kind of foe', free: true } } : i === 1 ? { ...e, choose: { label: 'Weapon type', from: 'weaponTypes' } } : e)),
  });
  // With &again=1 (#2571): the stone kin's background table has six results on a d8, and its last row says to roll for
  // two (`instruction`), so the step asks for two picks once that row is rolled. Only with the flag.
  const withAgain = new URLSearchParams(window.location.search).get('again') === '1';
  const stoneKinWithAgain = (found: Record<string, unknown>): Record<string, unknown> => ({
    ...found,
    die: 'd8',
    entries: [
      { id: 'causeway-mason', name: 'Causeway mason', min: 1, max: 1, blurb: 'Lays stone where the bog allows.' },
      { id: 'rope-walker', name: 'Rope walker', min: 2, max: 2, blurb: 'Crosses the mire on lines.' },
      { id: 'bell-founder', name: 'Bell founder', min: 3, max: 3, blurb: 'Casts the bells that call boats home.' },
      { id: 'salt-boiler', name: 'Salt boiler', min: 4, max: 4, blurb: 'Boils the brine down in wide pans.' },
      { id: 'well-digger', name: 'Well digger', min: 5, max: 5, blurb: 'Finds sweet water under sour ground.' },
      { id: 'marker-carver', name: 'Marker carver', min: 6, max: 6, blurb: 'Cuts the names on the way stones.' },
      { id: 'roll-for-two', name: 'Roll for two backgrounds', min: 7, max: 8, blurb: 'Roll again twice and keep both.', instruction: true },
    ],
  });
  // With &bare=1 (cef-9, CEF2a, #705; frame 70-F4): Deep croak has no words of its own, so its entry has nothing beyond
  // its row and the Languages step draws its row with no ⓘ. Only with the flag.
  const bareTongue = new URLSearchParams(window.location.search).get('bare') === '1';
  // With &rolledTongues=1 (#2404) the setting's tongues have a number each on one die, so the step draws its roll table.
  const rolledTongues = new URLSearchParams(window.location.search).get('rolledTongues') === '1';
  const withBareTongue = (rules: Record<string, unknown>): Record<string, unknown> => {
    const languages = rules.languages as { list?: Record<string, unknown>[] } | undefined;
    if (rolledTongues && languages?.list) return { ...rules, languages: { ...languages, list: languages.list.map((l, i) => ({ blurb: 'A speech of the fen, slow and low.', ...l, roll: { die: 'd12', min: i + 1, max: i + 1 } })) } };
    if (!bareTongue || !languages?.list) return rules;
    return { ...rules, languages: { ...languages, list: languages.list.map((l) => (l.id === 'deep-croak' ? { id: l.id, name: l.name } : l)) } };
  };
  // With &cannotRead=1 (#2594): every class cannot read up to level 3, whatever the score. Only with the flag.
  const cannotRead = new URLSearchParams(window.location.search).get('cannotRead') === '1';
  // With &spells=<states, by commas> (#2501): the pack holds a book's words on casting and its spells' whole texts, and the
  // other kinds of first spells (the states: firstSpellsPack.ts; `words` for the marks and texts alone).
  const spellStates = new URLSearchParams(window.location.search).get('spells');
  for (const source of [spellStates ? firstSpellsPack(fenPack, spellStates.split(',')) : fenPack, extras])
    for (const [list, kind] of lists)
      for (const found of source[list] ?? []) {
        const data = kind === 'rulesSet' ? withBareTongue({ ...found, ...addRules }) : kind === 'class' && cannotRead ? { ...found, literacy: { value: 'Cannot read', toLevel: 3 } } : found.id === 'fen-backgrounds-stone-kin' && withPowers ? stoneKinWithPowers(found) : found.id === 'fen-backgrounds-stone-kin' && withFoe ? stoneKinWithFoe(found) : found.id === 'fen-backgrounds-stone-kin' && withAgain ? stoneKinWithAgain(found) : found.id === 'fen-omens' && withAgain ? { ...found, rolls: 2 } : found;
        world.tables.library_entries.push({ id: `entry-full-${kind}-${String(data.id)}`, pack_id: 'pack-fen-full', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
      }
  givePatronKind(world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === 'rulesSet')!.id as string, 'entry-full-patron-the-drowned-lamp');
  // With &marked=1 (CEF5, #708; FX7, fxb-1 to fxb-5): the Marsh Chaplain is marked for the methods it lists only
  // (`creationMethodsOnly`, offered by "Kindred, then calling" alone), and a third method the players choose among,
  // "Point buy", leaves it out, so it is hidden there and a pick of Point buy over it clears it with Undo. New objects
  // in the stand-in database only: the fixture files and the scene without the flag stay as they were.
  if (new URLSearchParams(window.location.search).get('marked') === '1') {
    const entry = (kind: string, id: string) => world.tables.library_entries.find((e) => e.id === `entry-full-${kind}-${id}`)!;
    const path = entry('option', 'creation-path');
    const pathData = path.data as { choices: Record<string, unknown>[] };
    path.data = {
      ...pathData,
      choices: [
        ...pathData.choices.map((c) => (c.id === 'players-choose' ? { ...c, methods: [...(c.methods as string[]), 'point-buy'] } : c)),
        { id: 'point-buy', name: 'Point buy', short: 'Point buy', races: 'required' },
      ],
    };
    const chaplain = entry('class', 'marsh-chaplain');
    chaplain.data = { ...(chaplain.data as Record<string, unknown>), creationMethods: ['kindred-first'], creationMethodsOnly: true };
  }
  world.tables.campaign_packs.push({
    id: 'campaign-pack-full', campaign_id: census, pack_id: 'pack-fen-full', pack_name: 'Fen sample', overrides: {}, priority: 1,
    option_choices: { 'creation-path': 'players-choose', 'fen-weapon-drill': 'on', 'fen-kin-limits': 'lifted', 'fen-patrons': 'on' },
  });
  type FullField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean; from?: string };
  ((fenPack.fieldTemplates?.[0]?.fields ?? []) as FullField[])
    .filter((f) => (f.key !== 'omen' || withAgain) && f.key !== 'hp')
    .forEach((f, order) => {
      const fromList = f.from && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.from) ? f.from : null;
      const type = f.type === 'list' && !f.choices?.length && !fromList ? 'text' : f.type;
      world.tables.field_definitions.push({ id: `field-full-${f.key}`, campaign_id: census, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, from_list: fromList, created_at: '2026-11-24T12:00:00Z' });
    });
  // With &again=1 (#2571) the omens are on too, rolled twice, so Freeform has a list field that may hold several picks.
  if (withAgain) {
    const link = world.tables.campaign_packs.find((l) => l.id === 'campaign-pack-full')!;
    link.option_choices = { ...(link.option_choices as Record<string, string>), 'fen-omens': 'on' };
  }
  // With &bookwords=1 (#2492): the pack marks its book's words for the first step (stepWordsPack.ts); &bookwords=long: with
  // a long name on a rule, on a block and in the step's title, and both optional rules on, so their words show too.
  const bookWords = new URLSearchParams(window.location.search).get('bookwords');
  if (bookWords) {
    const fen = world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === 'rulesSet')!;
    const long: Record<string, string> = { 'Two Ways to Begin': 'The Two Ways in Which a Marsher of the Drowned Causeway May Begin', 'For and Against': 'For and Against, as the Lampkeepers of the Nine Drowned Bells Have Argued It', 'Kindred and Calling Apart': 'Kindred and Calling Apart, with Unforeseeablecircumstances', 'Trade One Score for Another': 'Trade One Score for Another, as the Lampkeepers of the Nine Drowned Bells Allow It', 'Living by Your Leaning': 'Living by Your Leaning in Unforeseeablecircumstances of the Drowned Causeway' };
    const named = (panel: { entries: { heading: string }[] }) => ({ ...panel, entries: panel.entries.map((e) => ({ ...e, heading: long[e.heading] ?? e.heading })) });
    fen.data = { ...(fen.data as Record<string, unknown>), gmReference: [...((fen.data as { gmReference?: unknown[] }).gmReference ?? []), ...[METHOD_PANEL, ADJUST_PANEL, LEANING_PANEL].map((p) => (bookWords === 'long' ? named(p) : p))] };
    const link = world.tables.campaign_packs.find((l) => l.id === 'campaign-pack-full')!;
    if (bookWords === 'long') link.option_choices = { ...(link.option_choices as Record<string, string>), 'fen-two-bands': 'on', 'fen-omens': 'on' };
  }
  // With &leanings=2 or 5 (#2399, page 106's rule for the alignments): that many to pick from on Who they are, not three.
  const leanings = Number(new URLSearchParams(window.location.search).get('leanings'));
  const leaning = world.tables.field_definitions.find((f) => f.id === 'field-full-alignment');
  if (leanings && leaning) leaning.choices = ['Lantern', 'Reed', 'Mire', 'Causeway-keeper', 'Eel'].slice(0, leanings);
  // With &literate=yesno (#2403): the campaign asks Literacy as a Yes/No, the one own field creation explains behind an ⓘ.
  const literacy = world.tables.field_definitions.find((f) => f.id === 'field-full-literacy');
  if (literacy && new URLSearchParams(window.location.search).get('literate') === 'yesno') Object.assign(literacy, { type: 'checkbox', fill: null });
  // With &secondWind=1 (#2399): the setting lets a low roll of the hit points be rolled again.
  const fullPack = world.tables.campaign_packs.find((l) => l.id === 'campaign-pack-full');
  if (new URLSearchParams(window.location.search).get('secondWind') === '1' && fullPack) fullPack.option_choices = { ...(fullPack.option_choices as Record<string, string>), 'fen-second-wind': 'on' };
  // With &liege=1 (#2399): a field rolled on a table whose rows set the leaning, as knightsLiege.test.tsx's.
  if (new URLSearchParams(window.location.search).get('liege') === '1') {
    const rows = [['The Lantern Court', 'Lantern'], ['The Reed Moot', 'Reed'], ['The Drowned Hall', 'Mire']].map(([name, alignment], i) => ({ min: i + 1, max: i + 1, name, result: name, alignment, note: 'Sworn since the first flood.' }));
    const oath = { key: 'lodge', label: 'Lodge', type: 'text', group: 'Who they are', from: 'fen-lodges', help: 'The lodge your character is sworn to.' };
    const template = world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === 'fieldTemplate')!;
    template.data = { ...(template.data as Record<string, unknown>), fields: [...((template.data as { fields: unknown[] }).fields), oath] };
    world.tables.library_entries.push({ id: 'entry-full-table-fen-lodges', pack_id: 'pack-fen-full', kind: 'table', pack_entry_id: 'fen-lodges', name: 'Lodges', data: { id: 'fen-lodges', name: 'Lodges', die: 'd3', gmOnly: false, description: 'The lodge a character is sworn to.', rows } });
    world.tables.field_definitions.push({ id: 'field-full-lodge', campaign_id: census, applies_to: 'pc', key: oath.key, label: oath.label, type: oath.type, choices: [], field_group: oath.group, sort_order: 80, show_on_card: false, hidden: false, fill: null, required: false, from_list: null, created_at: '2026-11-24T12:00:00Z' });
  }
  // With &gear2400=<states, by commas> (#2400): the states of the Gear step that page 106 names but does not draw.
  //   given: the market is off, so two things are Yours already and there is no shop; nocoin: no starting coin to roll;
  //   noload: the load isn't tracked; approval: no kit is the Reed Witch's own; kits: two more of hers, one free, one with
  //   a long name; coins: copper too, and a thing at a price of three coins; money: the causeway mason brings 15 gold.
  const states = (new URLSearchParams(window.location.search).get('gear2400') ?? '').split(',');
  const entryOf = (kind: string, id: string) => world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === kind && e.pack_entry_id === id)!;
  const fullRules = world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === 'rulesSet')!;
  const more = (entry: Record<string, unknown>, data: Record<string, unknown>) => Object.assign(entry, { data: { ...(entry.data as Record<string, unknown>), ...data } });
  if (states.includes('given') && fullPack) fullPack.option_choices = { ...(fullPack.option_choices as Record<string, string>), 'fen-market': 'off' };
  if (states.includes('nocoin')) more(fullRules, { startingMoney: undefined });
  if (states.includes('noload')) Object.assign(world.tables.campaigns.find((c) => c.id === census)!, { settings: { encumbrance: { mode: 'none' }, hpRequired: true } });
  if (states.includes('approval')) more(entryOf('startingKit', 'witch-kit'), { classIds: ['lantern-warden'] });
  if (states.includes('kits'))
    for (const kit of [
      { id: 'gift-kit', name: "Gleaner's bundle", blurb: 'What the bog left at the door.', items: [{ itemId: 'rope-reed', qty: 1 }] },
      { id: 'night-ferry-kit', name: 'Kit of the Night Ferry across the Drowned Causeway', blurb: 'The long way round, for a party that travels by night.', costGp: 999, items: [{ itemId: 'storm-lantern', qty: 1 }] },
    ])
      world.tables.library_entries.push({ id: `entry-full-startingKit-${kit.id}`, pack_id: 'pack-fen-full', kind: 'startingKit', pack_entry_id: kit.id, name: kit.name, data: { ...kit, classIds: ['reed-witch'] } });
  if (states.includes('coins')) {
    more(fullRules, { currency: [{ key: 'gp', label: 'Gold', valueInBase: 100 }, { key: 'sp', label: 'Silver', valueInBase: 10 }, { key: 'cp', label: 'Copper', valueInBase: 1 }] });
    more(entryOf('item', 'storm-lantern'), { value: { gp: 12, sp: 5, cp: 3 } });
  }
  //   gifts: the stone kin and the Drowned Lamp each give a thing, the kin's age is dice in words only, and a stack of
  //   coats asks which armour they are.
  if (states.includes('gifts')) {
    const kin = entryOf('race', 'stone-kin');
    more(kin, { startingItems: ['rope-reed'], usual: { ...((kin.data as { usual: Record<string, unknown> }).usual), age: undefined } });
    more(entryOf('patron', 'the-drowned-lamp'), { holyGarb: [{ atSpellLevel: 0, text: 'A lantern, lit under water.', itemIds: ['storm-lantern', 'drowned-veil'] }] });
    more(entryOf('item', 'waxed-coat'), { stack: 5, armour: { baseArmour: { choose: ['waxed-coat', 'bog-iron-coat'] } } });
  }
  //   ofclass: the Reed Witch gives a whistle and one of two things to choose (#2674); ofclasslong: one of three, a long name.
  if (states.includes('ofclass') || states.includes('ofclasslong')) {
    const long = states.includes('ofclasslong');
    more(entryOf('class', 'reed-witch'), { startingItems: ['reed-whistle', { itemId: 'eel-hooks', oneOf: ['eel-hooks', 'bog-sling', ...(long ? ['bog-iron-coat'] : [])] }] });
    if (long) Object.assign(entryOf('item', 'bog-iron-coat'), { name: 'Coat of the Night Ferry across the Drowned Causeway' });
  }
  //   rolled: the witch's kit costs 20 gold and has a roll, so it can be rolled again when the coin is gone (#2111).
  if (states.includes('rolled')) more(entryOf('startingKit', 'witch-kit'), { costGp: 20, rolls: [{ name: 'Armour', die: 'd6', rows: [{ min: 1, max: 3, items: [] }, { min: 4, max: 6, items: [{ itemId: 'waxed-coat', qty: 1 }] }] }] });
  if (states.includes('money')) {
    const list = entryOf('traitList', 'fen-backgrounds-stone-kin');
    more(list, { entries: (list.data as { entries: Record<string, unknown>[] }).entries.map((e) => (e.id === 'causeway-mason' ? { ...e, money: 15 } : e)) });
  }
  // With &review2401=<states, by commas> (#2401): atonce: the campaign needs no approval, so the review and Freeform read
  // "Add to the party"; coat: the witch's kit holds a coat that her class can't wear.
  const reviewStates = (new URLSearchParams(window.location.search).get('review2401') ?? '').split(',');
  if (reviewStates.includes('atonce')) Object.assign((world.tables.campaigns.find((c) => c.id === census) as { settings: Record<string, unknown> }).settings, { characterApproval: false });
  if (reviewStates.includes('coat')) {
    const kit = entryOf('startingKit', 'witch-kit');
    more(kit, { items: [...(kit.data as { items: unknown[] }).items, { itemId: 'bog-iron-coat', qty: 1 }] });
    more(entryOf('class', 'reed-witch'), { armourAllowed: { types: [], note: 'Iron drowns the whisper.' } });
  }
  // With &page122=<states, by commas> (page 122; #2611, #2678, #2679): lifespan: the stone kin have a lifespan with dice,
  // and their height two ways, so Details has four tiles; ageless: a lifespan in a word; rare: a word on two classes;
  // two: the stone kin have two classes; several: the optional rule for more than one class is on.
  const page122 = (new URLSearchParams(window.location.search).get('page122') ?? '').split(',');
  const stone = entryOf('race', 'stone-kin');
  const usual = (stone.data as { usual: Record<string, unknown> }).usual;
  if (page122.includes('lifespan')) more(stone, { lifespan: '80 + 2d20 years', usual: { ...usual, lifespan: { base: 80, dice: '2d20', unit: 'years' }, height: { variants: [{ label: 'Tall', base: 64, dice: '2d6' }, { label: 'Short', base: 60, dice: '2d6' }], unit: 'in' } } });
  if (page122.includes('ageless')) more(stone, { lifespan: 'Immortal' });
  if (page122.includes('rare')) more(stone, { byOption: undefined, classMaxLevels: { 'lantern-warden': 8, 'reed-witch': { maxLevel: 6, word: 'Rare' }, 'marsh-chaplain': { word: 'Occasional' }, 'fen-cantor': { maxLevel: 5, soft: true } } });
  if (page122.includes('two')) more(stone, { twoClasses: true });
  // With &page124=twice (#2636): the bog folk roll each hit die twice (layoutPage124.ts).
  twiceOn(entryOf('race', 'bog-folk'));
  creationStates(world);
  sentBackState(world, census, jo);
  if (page122.includes('several') && fullPack) {
    const rule = { id: 'fen-two-trades', name: 'Two trades', default: 'off', severalClasses: true, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] };
    world.tables.library_entries.push({ id: 'entry-full-option-fen-two-trades', pack_id: 'pack-fen-full', kind: 'option', pack_entry_id: rule.id, name: rule.name, data: rule });
    fullPack.option_choices = { ...(fullPack.option_choices as Record<string, string>), 'fen-two-trades': 'on' };
  }
  // With &ownFields=1|long (#2399, #2483; layoutOwnFields.ts): the campaign asks more of its own on Who they are.
  const ownFlag = new URLSearchParams(window.location.search).get('ownFields');
  const ownFields = ownFlag ? await import('./layoutOwnFields.ts') : null;
  if (ownFields?.isOwnFieldsFlag(ownFlag)) ownFields.addOwnFields(world, { campaign: census, flag: ownFlag });
}

// #1133 group c's pictures (review of PR 1439; tests/layout/campaignScreens1133cScenes.spec.ts), a block of its own:
// ?g1133c=<scene>, the scenes in src/testing/la1133cCScenes.ts, after the creation world so they can change it.
const g1133cScene = new URLSearchParams(window.location.search).get('g1133c');
if (g1133cScene) (await import('./la1133cCScenes.ts')).seed1133cC(world, g1133cScene, { gm, sam, campaign, wren });

// The GM's approval card with scores (plan dec-15 row 9, caf-8), only with ?gmWaiting=1: "The Fen Reckoning" on the
// invented fixture pack, where Jo's Tam, a bog folk Lantern Warden, waits for the GM (Priya, ?as=gm). Tam's scores were
// all left at the average (2d8: 9), none rolled; the kindred moved two of them (Nimbleness up one, Grit down one), so
// the record's `rolled` differs from its `scores` there, as guided creation writes it. The layout's fields without hp
// and the omen, as approvalHomebrew.test.tsx's world.
if (new URLSearchParams(window.location.search).get('gmWaiting') === '1') {
  const reckoning = world.addCampaign('The Fen Reckoning', gm);
  world.addMember(reckoning, jo, 'player');
  world.tables.packs.push({ id: 'pack-fen-reckoning', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-24T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const lists: [string, string][] = [['rulesSets', 'rulesSet'], ['races', 'race'], ['classes', 'class'], ['items', 'item'], ['startingKits', 'startingKit'], ['fieldTemplates', 'fieldTemplate']];
  for (const [list, kind] of lists)
    for (const data of fenPack[list] ?? []) world.tables.library_entries.push({ id: `entry-reckoning-${kind}-${String(data.id)}`, pack_id: 'pack-fen-reckoning', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  world.tables.campaign_packs.push({ id: 'campaign-pack-reckoning', campaign_id: reckoning, pack_id: 'pack-fen-reckoning', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  type ReckoningField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean };
  ((fenPack.fieldTemplates?.[0]?.fields ?? []) as ReckoningField[])
    .filter((f) => f.key !== 'hp' && f.key !== 'omen')
    .forEach((f, order) => {
      const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
      world.tables.field_definitions.push({ id: `field-reckoning-${f.key}`, campaign_id: reckoning, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, created_at: '2026-11-24T12:00:00Z' });
    });
  const tam = world.addCharacter(reckoning, 'Tam', { ownerId: jo, approval: 'pending' });
  Object.assign(world.tables.actors.find((a) => a.id === tam)!, {
    level: 1,
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    race_ref: 'bog-folk',
    creation: {
      method: null,
      rolled: { MUS: 9, NIM: 9, GRT: 9, WIT: 9, LORE: 9, CHARM: 9 },
      scores: { MUS: 9, NIM: 10, GRT: 8, WIT: 9, LORE: 9, CHARM: 9 },
      scoresAverage: ['MUS', 'NIM', 'GRT', 'WIT', 'LORE', 'CHARM'],
    },
  });
  waitingStates(world, fenPack);
}

// The approval card's spell list line (cl-18, a5-6), only with ?gmWaiting=1&spelllist=1: in The Fen Reckoning the Reed
// Witch casts from a choice of two lists, and Tam is a Reed Witch who picked the one with a long name, which wraps.
if (new URLSearchParams(window.location.search).get('gmWaiting') === '1' && new URLSearchParams(window.location.search).get('spelllist') === '1') {
  const witch = world.tables.library_entries.find((e) => e.id === 'entry-reckoning-class-reed-witch')!;
  const data = witch.data as Record<string, unknown> & { spellcasting: Record<string, unknown> };
  witch.data = { ...data, spellcasting: { ...data.spellcasting, listId: ['marsh-rites', 'lamp-lore'] } };
  for (const [id, name] of [['marsh-rites', 'Marsh rites'], ['lamp-lore', 'Lamp lore of the Lantern Wardens’ Long Night, as the zine’s last issue writes it']])
    world.tables.library_entries.push({ id: `entry-reckoning-spellList-${id}`, pack_id: 'pack-fen-reckoning', kind: 'spellList', pack_entry_id: id, name, data: { id, name, levels: [{ level: 1, spells: [] }] } });
  const tam = world.tables.actors.find((a) => a.name === 'Tam' && a.approval === 'pending')!;
  Object.assign(tam, { classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }], creation: { ...(tam.creation as Record<string, unknown>), spellList: 'lamp-lore' } });
}

// A place's rules and its own check (December dec-7 piece 3), only with ?placeRules=1: an invented harbour in River
// Rules with an encounter check on each move that stands in, a rule with a button, a plain rule and one the book keeps
// for the GM; an expedition under way with the party at its jetty, the jetty's description shown. Made through the
// app's own commands, as the GM, before the screens start. "Falling into the harbour" has an icon button (pf-12e, dec-7
// piece 2: the set's water-splash, its words its label); "Rowing and swimming" keeps plain words, so the fallback (the
// generic mark with its words) stays in the pictures. ?placeRules=splash leaves out the rowing rule: the icon alone.
const placeRulesFlag = new URLSearchParams(window.location.search).get('placeRules');
if (placeRulesFlag === '1' || placeRulesFlag === 'splash') {
  const harbour = {
    id: 'drowned-harbour',
    name: 'The Drowned Harbour',
    type: 'region',
    playerView: { text: 'A silted harbour of five spots, crossed by boat or by swimming.' },
    encounterCheck: { name: 'Encounters on the water', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
    rules: [
      {
        id: 'falling-in',
        name: 'Falling into the harbour',
        button: { icon: 'water-splash', words: 'Someone fell in' },
        text: {
          blocks: [
            { p: 'A character in the harbour’s water is cold at once and in danger within the turn.' },
            { h: 'Each turn in the water' },
            { lead: 'Swimming', p: 'A save, or the character becomes Exhausted.' },
            { table: { title: 'Hauled out', columns: ['By', 'Takes'], rows: [['A rope from the jetty', '1 turn'], ['A boat alongside', 'At once']] } },
            { source: 'From your adventure: The Reed Marches, p. 40.' },
          ],
        },
      },
      // A second rule with a long button (rp-10's layout check: two buttons in a row that wraps, a long one inside a phone).
      ...(placeRulesFlag === 'splash' ? [] : [{ id: 'rowing', name: 'Rowing and swimming', button: 'Someone is swimming for the breakwater at the turn of the tide', text: 'A boat crosses between two spots in a turn; a swimmer takes three.' }]),
      { id: 'tidewife-bargain', name: 'What the Tidewife’s bargain costs', gmOnly: true, text: 'A name, given freely, and never asked back.' },
    ],
  };
  const jetty = { id: 'the-jetty', name: '1 The jetty', type: 'area', parentId: 'drowned-harbour', playerView: { text: 'Black piles, a mooring ring, weed to the waterline.' } };
  for (const data of [harbour, jetty]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-river', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { loadGroupPlaces, setPlace, showPiece } = await import('../modules/expedition/placePlay.ts');
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-river', packEntryId: 'the-jetty', name: jetty.name, data: jetty } });
  const row = started.data ? (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1) : undefined;
  if (row?.pieces[0]) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece: row.pieces[0] });
  // The GM closing "Falling into the harbour" while a player's page is open (rp-8's picture): the switch as the GM,
  // then back to whoever the page is signed in as. Test page only.
  const { setRuleEye } = await import('../modules/expedition/placeRules.ts');
  (window as unknown as { __closeFallingIn: () => Promise<void> }).__closeFallingIn = async () => {
    const back = new URLSearchParams(window.location.search).get('as');
    world.signInAs(gm);
    await runCommand(registry, world.db, asGm, setRuleEye, { campaignId: campaign, packId: 'pack-river', entryId: 'drowned-harbour', ruleId: 'falling-in', open: false });
    if (back === 'player') world.signInAs(sam);
  };
}

// A town's GM sections set out like the book (pf-18b; page 22, approved 2026-11-18), only with ?townSections=1: an
// invented river town in River Rules whose GM sections are written five ways: in blocks (a sub-heading, a list with one
// very long item, a bold lead-in, a paragraph), a box with no title holding a numbered list, a plain string, blocks the
// app can't read, and an empty one. An expedition under way with the party in the town, set as the GM through the app's own command.
const townSectionsFlag = new URLSearchParams(window.location.search).get('townSections');
if (townSectionsFlag === '1') {
  const reedmouth = {
    id: 'reedmouth',
    name: 'Reedmouth',
    type: 'area',
    identity: 'A river town of reed-cutters and ferrymen, held by the Heron Wardens.',
    // With no size it is a place like any other: a town's own page (#2246) has no Region tile.
    ...(new URLSearchParams(window.location.search).get('askShops') === '1' ? { settlement: { size: 'town' } } : {}),
    playerView: { text: 'Tarred roofs on stilts over the river mouth.' },
    gm: {
      sections: [
        {
          heading: 'The Eel and Lantern',
          text: {
            blocks: [
              { h: 'What the house offers' },
              {
                list: [
                  'Hot eel stew all day, two coppers a bowl.',
                  'A dry loft over the stables for anyone short of coin.',
                  'A message board by the door; the keeper reads it aloud at dusk.',
                  'A boat to hire, with or without a ferryman who keeps quiet, by the hour or the tide, with a lantern for the night crossing and a second oar for anyone who insists on rowing themselves.',
                ],
              },
              { lead: 'The keeper', text: 'Old Marrow remembers every face and forgets every name, on purpose.' },
              { p: 'Anyone asking after the [[npc:heron-wardens|Heron Wardens]] is pointed, politely, to the quay.' },
            ],
          },
        },
        {
          heading: 'The ferry families',
          text: {
            blocks: [
              {
                box: [
                  { p: 'The two ferry families have not spoken in three generations. Each says the other sank the first ferry, and each keeps a splinter of it to prove so.' },
                  { lead: 'The rule', text: 'Insults on the landing, never on the water: a fight in a boat would end both families’ trade.' },
                  { lead: 'When it flares', text: 'Roll a d4, or pick one.' },
                  { list: ['Each family rings its bell at the other’s landing at dawn.', 'A boat is found painted in the other family’s colours.', 'Both families send the Wardens a gift on the same day.', 'A wedding is proposed between them, and both sides object, loudly.'], numbered: true },
                ],
              },
            ],
          },
        },
        { heading: 'A brewing trouble', text: 'Halewyn owes the ferrymen a season’s pay and has begun to avoid the quay.\nIf the party lodges at the Eel and Lantern, someone asks them to carry a letter to the Wardens’ Hall.' },
        { heading: 'Older notes', text: { blocks: [{ words: 'a block the app cannot read' }] } },
        // Empty (Francis, 2026-11-18): its heading, and nothing under it when opened.
        { heading: 'Still to write', text: '' },
      ],
    },
  };
  world.tables.library_entries.push({ id: 'entry-reedmouth', pack_id: 'pack-river', kind: 'location', pack_entry_id: reedmouth.id, name: reedmouth.name, data: reedmouth });
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { setPlace } = await import('../modules/expedition/placePlay.ts');
  world.signInAs(gm);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' as const } }, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-river', packEntryId: reedmouth.id, name: reedmouth.name, data: reedmouth } });
  // &askShops=1 (town-rest piece C, ticket #268; TW4c, tsn-2): Reedmouth shown to the players, with the shops its list
  // shows them: the setting's stall, and the pack's places in town of kind shop, as the GM's list stores them, one
  // numbered 3, one named at length numbered 999, and one with no number, closed. Names are invented.
  if (new URLSearchParams(window.location.search).get('askShops') === '1') {
    const town = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === reedmouth.id && !p.undone)!;
    const visit = world.tables.group_places.find((g) => g.campaign_id === campaign && g.place_id === town.id && !g.moved_on && !g.undone)!;
    world.tables.place_pieces.push({ id: 'piece-reedmouth-ask', campaign_id: campaign, place_id: town.id, kind: 'description', body: 'Tarred roofs on stilts.', position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
    world.tables.piece_shows.push({ id: 'show-reedmouth-ask', campaign_id: campaign, group_place_id: visit.id, piece_id: 'piece-reedmouth-ask', shown: true, undone: false, shown_at: '2026-11-30T10:00:00Z' });
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
    rules.settlement = { ...((rules.settlement as object) ?? {}), services: [{ id: 'river-stall', name: 'The Ferry Stall', kind: 'buy', note: 'Rope, lamps and the like.' }] };
    const shops: [string, string, string | null, boolean][] = [
      ['r-market', 'The Reed Market', '3', true],
      ['r-long', 'The Chandlery and Rope Walk of the Heron Wardens Under the Customs Steps', '999', true],
      ['r-loft', 'The Net Loft', null, false],
    ];
    const list: Record<string, unknown> = { 'service:river-stall': { name: 'The Ferry Stall', kind: 'shop', shown: true, open: true } };
    for (const [id, name, key, open] of shops) {
      list[`place:${id}`] = { name, kind: 'shop', shown: true, open };
      // Its own entry in the pack: players are told no number of a place that the pack does not hold (#1924, #2042).
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-river', kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', parentId: reedmouth.id, ...(key !== null && { key }) } });
      world.tables.places.push({ id: `place-${id}`, campaign_id: campaign, name, description: '', version: 1, undone: false, players_name: '', pack_id: 'pack-river', pack_entry_id: id, pack_type: 'location', pack_parent_id: reedmouth.id, pack_key: key, region_id: null, terrain_id: null, safety: null, town: {}, settlement: null });
    }
    town.town = list;
  }
}

// The town on the GM's place page (loop 5b piece E, TC1; page 19 TW1, page 23 LA1), only with ?gmTown=under|between:
// an invented river town from River Rules with its watch, a table, a rule's button, the book's text, a cost of living
// and a picture, the party there during an expedition (`under`) or after it ended, a session running (`between`: the
// band's Depart). `&name=long` gives the town a 72-character name; `&bare=1` a hamlet with no watch, facts or tables;
// `&townPlaces=N` and `&leftovers=1` its places in town (piece F, below); `&placePicture=1|fail` a picture on the first
// (piece G's sheet, below); `&eyes=some` two of the first's parts shown (piece I's eyes, below). `&links=1` (pw-5, the
// Link in text; frame 55-8 A): a fact and a watch lead that name entries, two the pack has and one it lacks.
const gmTownFlag = new URLSearchParams(window.location.search).get('gmTown');
if (gmTownFlag === 'under' || gmTownFlag === 'between') {
  const query = new URLSearchParams(window.location.search);
  const bare = query.get('bare') === '1';
  const links = query.get('links') === '1';
  const named = 'Six [[statBlock:heron-warden|Heron Wardens]] under [[npc:captain-orla|Captain Orla]] walk the quays from dusk; at night a [[statBlock:bog-lurker|Bog lurker]] hunts the reeds past the last lamp.';
  const name = query.get('name') === 'long' ? 'Reedmouth-under-the-Heron-Wardens, Where the River Forgets Itself Among the Reeds' : bare ? 'Otter Holm' : 'Reedmouth';
  const town = bare
    ? { id: 'gm-town', name, type: 'area', settlement: { size: 'hamlet' }, playerView: { text: 'Three huts and a jetty.' } }
    : {
        id: 'gm-town',
        name,
        type: 'area',
        identity: 'A river town of reed-cutters and ferrymen.',
        settlement: {
          size: 'town',
          population: 1100,
          watch: {
            text: 'Six Wardens with poles and nets.',
            leads: [{ lead: 'Arrival on the scene', text: '2d6 rounds after a cry is raised.' }, ...(links ? [{ lead: 'By night', text: named }] : [])],
            statBlockId: 'heron-warden',
          },
        },
        playerView: { text: 'Smoke over reed roofs; a bell at the water gate.', aspects: [{ lead: 'Water gate', text: 'New tar on the Wardens’ boats: they mean to sail.' }] },
        facts: [{ lead: 'Ruler', text: 'Warden Halewyn, for the Heron Wardens.' }, ...(links ? [{ lead: 'Watch', text: named }] : [])],
        gm: { text: 'Reedmouth stands where the river forgets itself among the reeds.', sections: [{ heading: 'The Wardens’ grip', text: 'They tax the quay.' }] },
        rules: [{ id: 'town-trouble', name: 'The watch, and trouble in town', button: { icon: 'trumpet-flag', words: 'The watch comes' }, text: 'A cry raised brings the watch.' }],
        tableIds: ['town-locals', 'town-encounters'],
      };
  world.tables.library_entries.push(
    { id: 'entry-gm-town', pack_id: 'pack-river', kind: 'location', pack_entry_id: town.id, name: town.name, data: town },
    { id: 'entry-town-locals', pack_id: 'pack-river', kind: 'table', pack_entry_id: 'town-locals', name: 'What the locals look like', data: { id: 'town-locals', name: 'What the locals look like', die: 'd6', rows: [{ min: 1, max: 6, result: 'Mud to the knee' }] } },
    { id: 'entry-town-encounters', pack_id: 'pack-river', kind: 'table', pack_entry_id: 'town-encounters', name: 'Encounters in town, by day', data: { id: 'town-encounters', name: 'Encounters in town, by day', die: 'd6', rows: [{ min: 1, max: 6, result: 'A ferry casting off' }] } },
    { id: 'entry-heron-warden', pack_id: 'pack-river', kind: 'statBlock', pack_entry_id: 'heron-warden', name: 'Heron Warden', data: { id: 'heron-warden', name: 'Heron Warden' } },
    ...(links ? [{ id: 'entry-bog-lurker', pack_id: 'pack-river', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', description: 'A long shape under the reeds.' } }] : []),
  );
  // Places in town (piece F, TC2; TW1b, TW12, TW1d), only with `&townPlaces=N` (0 to 40): N places one level under the
  // town, keyed 1 to N, the third a pack's shop, the fifth closed, the sixth with a very long name, and the first with a
  // crypt inside it (never on the town's list); the setting's things to do with them. `&leftovers=1` adds two of the
  // setting's places still shown from before (TW1d).
  // Their words, for the wide sheet (piece G, TC3; TW2): the first has a description and three parts, the crypt inside it
  // a description; the second none; the sixth (the long name) a description and twenty parts. `&placePicture=1` gives the
  // first place a picture (the layout spec serves the file); `&placePicture=fail`, one whose file never comes.
  const placesCount = query.has('townPlaces') ? Math.max(0, Math.min(40, Number(query.get('townPlaces')) || 0)) : null;
  // The Reed Market's stock (piece J, TC10; TW8, TW8j, TW8k), only with `&stock=3|60`: its own lines, as invented things
  // of the setting. Three: a chance, a thing with no chance, the very long name at 12,500 crowns. Sixty: seven to decide
  // (one flipped in, one out), fifty always to be had, three sold only in a city. Without it the market lists nothing.
  const stockCount = query.get('stock') === '60' ? 60 : query.get('stock') === '3' ? 3 : 0;
  function townStock() {
    const LONG = 'A very long name for a thing the market sometimes has, when the barges are in from upriver';
    const three = [
      { id: 'stock-rope', name: 'A coil of rope', value: { heron: 1 }, availability: { chance: '3-in-6' } },
      { id: 'stock-lantern', name: 'Brass lantern', value: { heron: 12 }, availability: { rarity: 'Uncommon' } },
      { id: 'stock-long', name: LONG, value: { crown: 12500 }, availability: { chance: '1-in-6' } },
    ];
    const decide = ['Eel traps', 'Lamp oil', 'Spyglass', 'Tarred twine'].map((name, i) => ({ id: `stock-decide-${i}`, name, value: { heron: i + 2 }, availability: i === 0 ? 'Waterside towns only.' : { chance: `${i}-in-6` } }));
    const always = Array.from({ length: 50 }, (_, i) => ({ id: `stock-always-${i}`, name: `${['Bandages', 'Candles', 'Chalk', 'Dry rations'][i] ?? `Market thing ${i + 1}`}`, value: { bit: 2 }, availability: { chance: 'Always' } }));
    const city = ['Carriage wheel', 'Plate harness', 'Warhorse'].map((name, i) => ({ id: `stock-city-${i}`, name, value: { crown: 6 + i }, availability: { where: ['City'] } }));
    const things = stockCount === 60 ? [...three, ...decide, ...always, ...city] : stockCount === 3 ? three : [];
    for (const t of things) world.tables.library_entries.push({ id: `entry-${t.id}`, pack_id: 'pack-river', kind: 'item', pack_entry_id: t.id, name: t.name, data: { ...t, category: 'gear' } });
    return things.map((t) => ({ itemRef: `river:${t.id}` }));
  }
  const leftovers = query.get('leftovers') === '1';
  const townPlaceNames = ['The Lantern Chapel', 'Wardens’ Hall', 'The Reed Market', 'The Eel and Lantern (inn)', 'Hob Tanner’s (bladesmith)', 'The House of the Drowned Bell and the Seven Lanterns of the Old Causeway, with its yard (almshouse)', 'The ferry stage', 'The graveyard'];
  const townPlaceLines = ['A squat stone chapel with a brass lantern over its door.', 'On stilts above the flood line.', 'Open stalls under a thatched roof, loud until noon.', 'Three storeys of tarred timber over the quay.', 'A forge that never seems to go out.', 'A very long name, and a long line under it that also wraps to a second line on this card.', 'Planks and a bell.', 'Above the flood line, just.'];
  for (let i = 0; i < (placesCount ?? 0); i++) {
    const id = `town-place-${i + 1}`;
    const name = townPlaceNames[i] ?? `Net loft ${i + 1}`;
    const words =
      i === 0
        ? { playerView: { text: 'A squat stone chapel with a brass lantern over its door, lit at dusk by whoever is nearest.', aspects: [{ lead: 'The lantern', text: 'Brass, green with age, never let go out.' }, { lead: 'The crypt stair', text: 'Behind the altar cloth; wet to the third step at high water.' }, { lead: 'The tally', text: 'A slate of names under the lectern.' }] } }
        : i === 5
          ? { playerView: { text: 'Bells hang from every beam of the long hall, each tied with a drowned sailor’s ribbon.', aspects: Array.from({ length: 20 }, (_, n) => ({ lead: `Bell ${n + 1}`, text: n === 19 ? 'The last bell, cracked across its lip, rung once a year when the causeway floods and the lanterns are carried out along it.' : 'Rung at the turn of the tide.' })) } }
          : i === 1
            ? {}
            : { playerView: { text: townPlaceLines[i] ?? 'Nets hung to dry from every rafter.' } };
    const data = { id, name, type: 'location', parentId: town.id, key: String(i + 1), identity: townPlaceLines[i] ?? 'Nets hung to dry.', ...words };
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-river', kind: 'location', pack_entry_id: id, name, data });
  }
  if ((placesCount ?? 0) > 0) {
    world.tables.library_entries.push(
      { id: 'entry-town-crypt', pack_id: 'pack-river', kind: 'location', pack_entry_id: 'town-crypt', name: 'The crypt', data: { id: 'town-crypt', name: 'The crypt', type: 'location', parentId: 'town-place-1', key: '1a', playerView: { text: 'Low, damp, and lined with the town’s old reeves.' } } },
      { id: 'entry-town-shop', pack_id: 'pack-river', kind: 'shop', pack_entry_id: 'town-shop', name: 'Market goods', data: { name: 'Market goods', locationId: 'town-place-3', stock: townStock() } },
    );
  }
  // The keeper's box (piece H, TC4), only with &people=1: the chapel's two (the keeper first, as the pack lists her,
  // though the verger's name sorts first), the market's three (one with a very long name and role), the hall none.
  if ((placesCount ?? 0) > 0 && query.get('people') === '1') {
    const person = (id: string, order: number, name: string, role: string, locationId: string, description: string, leads: [string, string][], alignment = '') =>
      world.tables.library_entries.push({
        id: `entry-${id}`,
        pack_id: 'pack-river',
        kind: 'npc',
        pack_entry_id: id,
        name,
        data: { id, name, role, locationId, order, ...(alignment ? { alignment } : {}), playerView: { description }, gm: { leads: leads.map(([lead, text]) => ({ lead, text })) }, holds: [{ itemId: 'brass-lantern' }] },
      });
    person('npc-anse', 1, 'Anse', 'Verger', 'town-place-1', 'A boy of twelve with a broom taller than he is.', [['Demeanour', 'Eager, then shy.'], ['Speech', 'Quick. Reedspeech.'], ['Desires', 'To ring the bell, once.']]);
    person('npc-orla', 0, 'Sister Orla', 'Keeper of the Lantern Chapel', 'town-place-1', 'Small, weather-brown, a lamp-trimmer’s burn across one palm.', [['Demeanour', 'Warm to the poor, short with the Wardens.'], ['Speech', 'Slow and sure. Reedspeech.'], ['Desires', 'The brass lantern’s twin, lost when the old quay went under.'], ['Knowledge', 'Hears every ferryman’s confession, and keeps a tally of who has stopped coming.']], 'Lantern');
    person('npc-marda', 0, 'Marda Vane', 'Stallholder at the Reed Market', 'town-place-3', 'Quick, loud, a tally stick behind one ear.', [['Demeanour', 'Sharp and merry. Forgets no debt.'], ['Speech', 'Fast. Reedspeech, river cant.'], ['Desires', 'A stall under the Wardens’ own roof.']], 'Tide');
    person('npc-long', 1, 'Wilhelmina Thrushcombe-Underwood of the Lower Causeway', 'Keeper of the Weights and Measures of the Reed Market and its Seven Landings', 'town-place-3', 'Tall and grey, with a brass rule on a chain.', [['Demeanour', 'Exact.'], ['Speech', 'Measured. Reedspeech.'], ['Desires', 'One honest scale.']]);
    person('npc-pike', 2, 'Old Pike', '', 'town-place-3', 'A bent man in a tarred hat.', [['Demeanour', 'Patient. Counts everything twice.'], ['Speech', 'Low, in river cant.'], ['Desires', 'The ferrymen’s back pay.']], 'Tide');
  }
  const townServices =
    placesCount === null
      ? {}
      : {
          settlement: {
            services: [
              ...(leftovers ? [{ id: 'stall', name: 'The Tinker’s Stall', kind: 'buy', note: 'Mending, pots and small ironwork.' }] : []),
              { id: 'criers', name: 'Hear the criers at the Reed Market', kind: 'other', note: 'Each noon the criers read the Wardens’ notices.' },
              { id: 'carouse', name: 'Carouse at the Eel and Lantern', kind: 'other', note: 'A long night, and news from upriver.' },
              { id: 'toll', name: 'Pay the Wardens’ toll', kind: 'other' },
            ],
          },
        };
  const townLodgings = leftovers ? [{ name: 'A common lodging', rate: { sp: 1 }, per: 'night' }] : [];
  // The cost of living (Overview's second half), but for the bare hamlet, which has nothing to say.
  if (!bare) world.tables.library_entries.push({ id: 'entry-town-living', pack_id: 'pack-river', kind: 'rulesSet', pack_entry_id: 'town-living', name: 'Town living', data: { id: 'town-living', name: 'Town living', ...townServices, downtime: { lifestyles: [{ name: 'Comfortable', rate: { sp: 2 } }], ...(townLodgings.length > 0 ? { lodgings: townLodgings } : {}) } } });
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { setPlace } = await import('../modules/expedition/placePlay.ts');
  world.signInAs(gm);
  sessionUnderWay(campaign);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' as const } }, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-river', packEntryId: town.id, name: town.name, data: town } });
  const placed = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === 'gm-town' && !p.undone);
  if (placed && !bare) placed.safety = 'safe';
  // Shown before (TW1d): the setting's stall and lodging; the fifth place closed today.
  if (placed && placesCount !== null) {
    placed.town = {
      ...(leftovers ? { 'service:stall': { name: 'The Tinker’s Stall', kind: 'shop', shown: true, open: true }, 'lodging:a common lodging': { name: 'A common lodging', kind: 'lodging', shown: true, open: true } } : {}),
      ...(placesCount >= 5 ? { 'place:town-place-5': { name: townPlaceNames[4]!, kind: 'other', shown: false, open: false } } : {}),
    };
  }
  // The market's sixty things: Lamp oil flipped in today and Tarred twine out (TW8), as stock.set stores them.
  if (stockCount === 60) {
    for (const [item, answer] of [['stock-decide-1', 'in'], ['stock-decide-3', 'out']] as const) {
      world.tables.shop_stock.push({ id: `stock-row-${item}`, campaign_id: campaign, service_id: 'place:town-place-3', item_id: item, day: 1, answer, undone: false, created_at: '2026-11-30T09:00:00Z', updated_at: '2026-11-30T09:00:00Z' });
    }
  }
  // The first place's picture (piece G): its campaign place made from the pack, then the picture set on it, as the GM
  // would; `fail` leaves the file out of storage, so its link never comes.
  const placePicture = query.get('placePicture');
  if ((placePicture === '1' || placePicture === 'fail') && (placesCount ?? 0) > 0) {
    const { placeFromPack } = await import('../modules/expedition/placeFromPack.ts');
    const { setPlacePicture } = await import('../modules/expedition/placePicture.ts');
    const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
    const chapel = world.tables.library_entries.find((e) => e.pack_entry_id === 'town-place-1')!;
    const made = await runCommand(createAppRegistry(), world.db, asGm, placeFromPack, { campaignId: campaign, entry: { packId: 'pack-river', packEntryId: 'town-place-1', name: String(chapel.name), data: chapel.data as Record<string, unknown> } });
    world.tables.assets.push({ id: 'asset-chapel-picture', campaign_id: campaign, kind: 'place', name: 'The Lantern Chapel', visibility: 'gm' });
    if (placePicture === '1') await world.db.storage.from('campaign-files').upload(`${campaign}/asset-chapel-picture`, new Blob(['a picture'], { type: 'image/png' }));
    if (made.ok) await runCommand(createAppRegistry(), world.db, asGm, setPlacePicture, { campaignId: campaign, place: made.value, assetId: 'asset-chapel-picture' });
  }
  if (gmTownFlag === 'between') {
    const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone);
    if (trip) await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
  }
}

// Calls to adventure for the GM (dec-12 piece B), only with ?calls=…: an expedition under way with the party at
// Saltreach (a typed place), and invented adventures attached with their hooks, as the importer keeps them. Made
// through the app's own commands, as the GM, before the screens start.
//   ?calls=1     one adventure, "The Eel Weirs", four hooks, the first sent to the party (its row says so);
//   ?calls=many  that and two more: "The Lantern Barrow" (its one hook sent: "All sent") and one with a very long name;
//   ?calls=long  one adventure, and a second player's character with a very long name (the character list, SC-1).
// With every flag the character list has Wren (Sam's character in play); ?calls=long adds Jo's.
// Rumours (dec-12 piece E), with every flag: "The Eel Weirs" has a rumours table of eight rows (d8, a very long one,
// True, False and Partly), its first given to the party (its row says "Heard by the party").
const callsFlag = new URLSearchParams(window.location.search).get('calls');
if (callsFlag === '1' || callsFlag === 'many' || callsFlag === 'long') {
  const adventure = (packId: string, name: string, priority: number, hooks: { id: string; name: string; text: string; pays: string; giver?: { name: string; role: string; place: string } }[]) => {
    world.tables.packs.push({ id: packId, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'adventure', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-13T12:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `campaign-pack-${packId}`, campaign_id: campaign, pack_id: packId, option_choices: {}, overrides: {}, priority });
    hooks.forEach((h, order) =>
      world.tables.library_entries.push({ id: `entry-${packId}-${h.id}`, pack_id: packId, kind: 'adventureHook', pack_entry_id: h.id, name: h.name, data: { text: h.text, pays: h.pays, giver: h.giver ?? null, order } }),
    );
  };
  adventure('pack-eel-weirs', 'The Eel Weirs', 10, [
    { id: 'quay-notice', name: 'The quay-reeve’s notice', text: 'Nailed to the quay post: the reeve wants the drowned ferry’s ledger back before the spring tide.', pays: '40 crowns for the ledger' },
    {
      id: 'debt',
      name: 'A debt come due',
      text: 'The sluice-keeper has waited two winters. She will wait no longer, she says, unless someone brings back what lies in the weir house.\nShe names no sum. She does not need to.',
      pays: 'Nothing; clears what Wren owes',
      giver: { name: 'Marda Coyle', role: 'sluice-keeper', place: '3 The Weir Market' },
    },
    { id: 'eel-wife', name: 'The eel-wife’s bargain', text: 'A favour, once, for the eel-wife’s lost net.', pays: 'A favour, once', giver: { name: 'the eel-wife', role: '', place: '2 The Wreck' } },
    { id: 'salvage', name: 'Salvage rights', text: 'Whatever is raised from the weir pool, a third is yours.', pays: 'A third of what is raised', giver: { name: 'Reeve Halbrook', role: 'quay-reeve', place: '2 Reeve’s Hall' } },
  ]);
  world.tables.library_entries.push({
    id: 'entry-pack-eel-weirs-rumours',
    pack_id: 'pack-eel-weirs',
    kind: 'table',
    pack_entry_id: 'weirs-rumours',
    name: 'What they say in Saltreach',
    data: {
      uses: ['world.rumours'],
      die: 'd8',
      rows: [
        ['The ferry went down with her reeve still aboard.', 'true'],
        ['The customs men left because of what they saw on the bar.', 'false'],
        ['There is a light in the weir house some nights.', 'true'],
        ['The eel-wife drowns anyone who rows at slack water.', 'partial'],
        ['A very long rumour that someone’s cousin swears to, about the bell under the water and the night the ferryman drowned, and every such night since, whatever the priest says.', 'false'],
        ['Eels in the well.', 'false'],
        ['The reeve sold the sluice keys.', 'partial'],
        ['Nobody has crossed the bar since the storm.', 'true'],
      ].map(([result, truth], n) => ({ min: n + 1, max: n + 1, result, truth })),
    },
  });
  if (callsFlag === 'many') {
    adventure('pack-lantern-barrow', 'The Lantern Barrow', 11, [{ id: 'barrow-bell', name: 'The barrow bell', text: 'A bell rings under the hill at dusk.', pays: '' }]);
    adventure('pack-long-drowning', 'The Long Drowning of the Nine Bells at Saltwick Stair, being the second part', 12, [
      { id: 'stair-1', name: 'The first bell', text: 'It rings at low water.', pays: '' },
      { id: 'stair-2', name: 'The second bell', text: 'It rings at high water.', pays: '' },
    ]);
  }
  if (callsFlag === 'long') {
    const long = world.addCharacter(campaign, 'Bartholomew Underbough-Fenwick, Keeper of the Seventh Sluice-Gate of Saltwick Stair', { ownerId: jo, approval: 'approved' });
    world.tables.members.find((m) => m.campaign_id === campaign && m.user_id === jo)!.active_actor_id = long;
  }
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { setPlace } = await import('../modules/expedition/placePlay.ts');
  const { sendHook } = await import('../modules/library/callsToAdventure.ts');
  const { giveRumour } = await import('../modules/library/rumours.ts');
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  // With ?gmTown=under the party is already in the town (a settlement, so its place card has the calls' line: loop 6,
  // the hook's edit box); with &callsAt=giver at the market where Marda Coyle, the giver of "A debt come due", is: that
  // place's card has the line, and it is no town; otherwise at Saltreach.
  if (gmTownFlag !== 'under') {
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    if (new URLSearchParams(window.location.search).get('callsAt') === 'giver') {
      const debt = world.tables.library_entries.find((e) => e.id === 'entry-pack-eel-weirs-debt')!;
      debt.data = { ...(debt.data as Record<string, unknown>), giverNpcId: 'marda-coyle' };
      const market = { id: 'weir-market', key: '3', name: 'The Weir Market', type: 'location', playerView: { text: 'Six stalls on a plank floor.' } };
      world.tables.library_entries.push({ id: 'entry-weir-market', pack_id: 'pack-eel-weirs', kind: 'location', pack_entry_id: market.id, name: market.name, data: market });
      await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-eel-weirs', packEntryId: market.id, name: market.name, data: market } });
    } else await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: 'Saltreach', placeId: null, packEntry: null });
  }
  await runCommand(registry, world.db, asGm, sendHook, { campaignId: campaign, packId: 'pack-eel-weirs', hookId: 'quay-notice', actorId: null, body: 'Nailed to the quay post: the reeve wants the drowned ferry’s ledger back before the spring tide.', pays: '40 crowns for the ledger' });
  await runCommand(registry, world.db, asGm, giveRumour, { campaignId: campaign, packId: 'pack-eel-weirs', tableId: 'weirs-rumours', min: 1, max: 1, actorId: null });
  if (callsFlag === 'many') await runCommand(registry, world.db, asGm, sendHook, { campaignId: campaign, packId: 'pack-lantern-barrow', hookId: 'barrow-bell', actorId: null, body: 'A bell rings under the hill at dusk.', pays: '' });
}

// The shared P1-like character (plan dec-13; layoutP1Character.ts), only with ?p1=1: its own campaign, Sam playing.
// ?p1=messy: a long name and title, nine statuses; ?p1=two: two statuses; ?p1=noline: no roll for scores; ?p1=classless:
// no class, the GM's card line in the head (the head's checks, dec-13 C2); ?p1=heavy: 999 bundles of reeds, over the
// most (movement and load, dec-13 C10); ?p1=modes: a bow with its quiver, a long-named axe with its grip and a wand
// with charges pinned to At hand (the stacked buttons, dec-13 C6); ?p1=weapon: a long-named weapon in hand, melee and
// missile, with a Grip (C14); ?p1=bare: nothing at hand, 0 hit points, a long title; ?p1=packless: no pack, 999 of 999
// (the screen's states, C11); ?p1=skills: a roll for skills and five more skills (rows C13, C14 of plan
// test-feedback-2026-11-19; #526's "1-in-8" and "2-in-10"); ?p1=finish: the languages left for "To finish" and a change waiting for the GM, two notices
// in the notices box (row C1); ?p1=pins: an ability and a trait pinned, a row and a block in the right column's list
// (row P3 of plan test-feedback-2026-11-19; page 28); ?p1=unlit|several|burnt|burntnone|longlight: the light's states
// (plan light-tap, page 35); ?p1=armour: the load in armour mode, carrying treasure (pss-12).
// ?p1=details|detailslong: Details as frame P3 draws it; detailslong with the kindred named at 64 characters (plf-10).
// ?p1=unrolled: the age and height left at the average, the weight rolled, so Details shows Weight alone (F-076, FB-2).
// ?p1=spells: a caster with pinned spells At hand (Player sitting piece 2; frame M4g).
// ?p1=icons: Fire, Eat, Drink and Stance at hand (p47-2's icons; tests/layout/player-icons.spec.ts).
// ?p1=lituse|lituselong: a lit lantern with charges pinned At hand, one row with Use (piece 9; frame 47-3).
// ?p1=units|unitsmessy: counts that name their unit, pinned At hand (G-233, page 49 frame 49-1).
// ?p1=fromclass: Hark standing for a long-named class skill under Expertise points (#250; frame 53-4, pfb-4).
// ?p1=rolls: abilities with a roll, pinned rows and a block, and the full sheet's rows (page 53, frames 53-1, 53-2).
// ?p1=saves|savesmessy|savesshort|savesstop|savesall|classfacts: save and armour class bonuses, the Armour class tile's
// at-times lines (pp-24), Save tiles with none (#2568) and the save's sheet with its stops (pp-30; layoutSaveBonuses.ts).
// ?p1=1 is the head 'four'; every other head by its name in P1_HEADS.
const p1Flag = new URLSearchParams(window.location.search).get('p1');
const p1Page = p1Flag ? await import('./layoutP1Character.ts') : null;
const p1Head = p1Flag === '1' ? 'four' : p1Page?.P1_HEADS.find((h) => h === p1Flag);
if (p1Page && p1Head) {
  const p1Id = await p1Page.addP1Character(world, { gm, sam, fenPack, head: p1Head });
  if (p1Head === 'unrolled') (await import('./layoutP1Unrolled.ts')).addUnrolledDetails(world, p1Id);
  // ?p1=timed: the GM's clock moving on while the page is open, `window.__timedEnds` (pp-16, frames 64-C3, C6).
  if (p1Head === 'timed') {
    const back = () => world.signInAs(new URLSearchParams(window.location.search).get('as') === 'gm' ? gm : sam);
    (await import('./layoutTimedStatuses.ts')).exposeTimedEnds(world, gm, back);
  }
  // &notices=1|many, and &friend=timed with ?p1=timed (#1689, #1692; layoutPlayersNotices.ts); &notices=unread: as 1, and
  // the player's marks can't be read (#1958).
  const noticesFlag = new URLSearchParams(window.location.search).get('notices');
  if (noticesFlag === '1' || noticesFlag === 'many' || noticesFlag === 'unread') {
    const p1Campaign = String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id);
    await (await import('./layoutPlayersNotices.ts')).addPlayersNotices(world, { gm, campaign: p1Campaign, flag: noticesFlag === 'many' ? 'many' : '1' });
    if (noticesFlag === 'unread') world.failTable('player_marks', 'Failed to fetch');
    // &quest=1|many|unread beside it (#1691; layoutPlayersQuest.ts).
    const questFlag = new URLSearchParams(window.location.search).get('quest');
    if (questFlag === '1' || questFlag === 'many' || questFlag === 'unread') (await import('./layoutPlayersQuest.ts')).addPlayersQuest(world, { gm, player: sam, campaign: p1Campaign, character: p1Id, flag: questFlag === 'many' ? 'many' : '1' });
    if (questFlag === 'unread') world.failTable('hook_send_ends', 'Failed to fetch');
  }
  // &away=1|long|nomap|level (#1833; layoutPlayerPage.ts): a session and an expedition under way, a map shared, for ?new=player.
  const awayFlag = new URLSearchParams(window.location.search).get('away');
  const awayPage = awayFlag ? await import('./layoutPlayerPage.ts') : null;
  if (awayPage?.isAwayFlag(awayFlag)) await awayPage.addAway(world, { gm, campaign: String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), flag: awayFlag });
  // &points=1|messy (#1844; layoutPlayerPage.ts): skill points on the class, for Edit.
  const pointsFlag = new URLSearchParams(window.location.search).get('points');
  if (pointsFlag === '1' || pointsFlag === 'messy') (await import('./layoutPlayerPage.ts')).addPoints(world, { character: p1Id, flag: pointsFlag });
  // &ownFields=1|long (#2483; layoutOwnFields.ts): the campaign's own fields, some written, for Edit and the full sheet.
  const ownFlag = new URLSearchParams(window.location.search).get('ownFields');
  const ownFields = ownFlag ? await import('./layoutOwnFields.ts') : null;
  if (ownFields?.isOwnFieldsFlag(ownFlag)) {
    ownFields.addOwnFields(world, { campaign: String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), flag: ownFlag });
    ownFields.fillOwnFields(world, p1Id);
  }
  // &parts=1|messy (#1845; layoutPlayerPage.ts): something in every part of Edit.
  const partsFlag = new URLSearchParams(window.location.search).get('parts');
  if (partsFlag === '1' || partsFlag === 'messy') (await import('./layoutPlayerPage.ts')).addParts(world, { character: p1Id, fenPack, flag: partsFlag });
  // &switch=1|waiting|dead|messy (#1847; layoutSwitches.ts): the player's other characters, for Your characters; with &away=1.
  const ownSwitchFlag = new URLSearchParams(window.location.search).get('switch');
  const ownSwitchPage = ownSwitchFlag ? await import('./layoutSwitches.ts') : null;
  if (ownSwitchPage?.isOwnFlag(ownSwitchFlag)) await ownSwitchPage.addOwnCharacters(world, { gm, player: sam, character: p1Id, flag: ownSwitchFlag });
  // &load=slots|bands|over (PR 2201's PT-18; layoutPlayerPage.ts): the campaign counts load in slots.
  const loadFlag = new URLSearchParams(window.location.search).get('load');
  const loadPage = loadFlag ? await import('./layoutPlayerPage.ts') : null;
  if (loadPage?.isLoadFlag(loadFlag)) loadPage.addSlotLoad(world, { campaign: String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), flag: loadFlag });
  // &left=ten|uses|long|popup|popuplong|draw|drawlong|drawfail|bent|notes|noteslong with ?p1=spells (#1835; layoutPlayerLeft.ts): what stands at the left of the ?new=player page.
  const leftFlag = new URLSearchParams(window.location.search).get('left');
  const leftPage = leftFlag ? await import('./layoutPlayerLeft.ts') : null;
  if (leftPage?.isLeftFlag(leftFlag)) leftPage.addLeft(world, p1Id, leftFlag);
  // &packPage=1|long|slots|none|armour|marks|over|limit|limitlong|bare|conditions|held (#1873, #1874, #1876, #1877, #1885; layoutPackPage.ts): what the character carries.
  const packPageFlag = new URLSearchParams(window.location.search).get('packPage');
  const packPage = packPageFlag ? await import('./layoutPackPage.ts') : null;
  if (packPage?.isPackPageFlag(packPageFlag)) packPage.addPackPage(world, p1Id, packPageFlag);
  // &packParty=1|long (#1879; layoutPackPage.ts): the people a thing can be given to.
  const packParty = new URLSearchParams(window.location.search).get('packParty');
  if (packParty) (await import('./layoutPackPage.ts')).addPackParty(world, p1Id, packParty);
  // &packStash=1|long|empty (#1881; layoutStash.ts): what the Party Stash holds.
  const stashFlag = new URLSearchParams(window.location.search).get('packStash');
  const stashPage = stashFlag ? await import('./layoutStash.ts') : null;
  if (stashPage?.isStashFlag(stashFlag)) stashPage.addStash(world, p1Id, stashFlag);
  // &packState=stashCoin|whose|whoseStash|scoreRule|noSpeed|noCoin|notAllowed|manyModifiers (layoutPackStates.ts): what is missing, not read or full.
  const packState = new URLSearchParams(window.location.search).get('packState');
  if (packState) (await import('./layoutPackStates.ts')).addPackState(world, packState);
  const pinnedFlag = new URLSearchParams(window.location.search).get('pinned');
  const pinnedPage = pinnedFlag ? await import('./layoutPlayerPage.ts') : null;
  if (pinnedPage?.isPinnedFlag(pinnedFlag)) pinnedPage.addPinned(world, { actor: p1Id, flag: pinnedFlag });
  // &purse=1|four|one|plain|messy (#1880; layoutPurse.ts): the setting's coins, the purse, and who coin can go to.
  const purseFlag = new URLSearchParams(window.location.search).get('purse');
  const pursePage = purseFlag ? await import('./layoutPurse.ts') : null;
  if (pursePage?.isPurseFlag(purseFlag)) pursePage.addPurse(world, { actor: p1Id, flag: purseFlag });
  // &details=1|long with ?p1=details (#1839; layoutDetails.ts): the ?new=player page's Details book.
  const detailsFlag = new URLSearchParams(window.location.search).get('details');
  const detailsPage = detailsFlag ? await import('./layoutDetails.ts') : null;
  if (detailsPage?.isDetailsFlag(detailsFlag)) detailsPage.addDetails(world, { actor: p1Id, flag: detailsFlag });
  // &reference=1|long with ?p1=details (#1840; layoutReference.ts): the ?new=player page's Reference book.
  const referenceFlag = new URLSearchParams(window.location.search).get('reference');
  const referencePage = referenceFlag ? await import('./layoutReference.ts') : null;
  if (referencePage?.isReferenceFlag(referenceFlag)) referencePage.addReference(world, { gm, campaign: String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), flag: referenceFlag });
  // &trapped=1|two|bare (#1697; 97-P36; layoutTrapAlert.ts): a trap caught him; `two`, and his player's other character;
  // `bare`, with no damage and no effect.
  const trapped = new URLSearchParams(window.location.search).get('trapped');
  if (trapped) await (await import('./layoutTrapAlert.ts')).addTrapAlert(world, { gm, campaign: String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), caught: p1Id, flag: trapped === 'two' || trapped === 'bare' ? trapped : '1' });
  // &shownPicture=1|long (#1673; 97-P21; shownPictures.ts): a creature's picture shown to the character's group.
  const shownPicture = new URLSearchParams(window.location.search).get('shownPicture');
  if (shownPicture === '1' || shownPicture === 'long') {
    const p1Campaign = String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id);
    await (await import('./shownPictures.ts')).showPictures(world, { gm, campaign: p1Campaign, flag: shownPicture });
  }
  if (new URLSearchParams(window.location.search).get('friend') === 'timed') (await import('./layoutPlayersNotices.ts')).addTimedFriend(world, String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id));
  // ?p1=burnsout: the lantern burns out while the page is open, `window.__burnOut` (lsc-b1; layoutP1Lsc.ts).
  if (p1Head === 'burnsout') {
    const back = () => world.signInAs(new URLSearchParams(window.location.search).get('as') === 'gm' ? gm : sam);
    (await import('./layoutP1Lsc.ts')).exposeBurnOut(world, gm, back);
  }
  // ?maxhp=none: no most hit points recorded, so the vitals offer "Set max" (N24) and its Max hit points pop-up (fb-7).
  if (new URLSearchParams(window.location.search).get('maxhp') === 'none') Object.assign(world.tables.actors.find((a) => a.id === p1Id)!, { hp_max: null });
  // &down=1: the rules mark Down at 0 (07 `death.at`) and the character is at 0, so the head leads with "Down" (#165);
  // &down=alone: the same with no other status, so "Down" reads in words beside its ring; &down=rule (#1841; 99-P24): the
  // rule with its page; &down=long: a long rule with a dying rule's words; &down=bare: the mark with no words.
  const downFlag = new URLSearchParams(window.location.search).get('down');
  const DOWN_RULES: Record<string, Record<string, unknown>> = {
    '1': { note: 'Down at nothing left.' },
    alone: { note: 'Down at nothing left.' },
    rule: { note: 'A character with 0 hit points or fewer sinks. The marsh does not give back what it has taken, unless someone lights a lamp before the next dawn.', source: 'Harm and healing, p. 52' },
    long: {
      note: Array.from({ length: 9 }, (_, i) => `${i + 1}. A character with 0 hit points or fewer sinks. The marsh does not give back what it has taken, unless someone lights a lamp before the next dawn.`).join('\n'),
      dying: { startAt: 0, note: 'While the lamp burns, the sunken one still breathes.' },
      source: 'Harm, healing and what the drowned lantern wardens of the far reed marches are owed, pp. 52–999',
    },
    bare: {},
  };
  const downRule = downFlag === null ? undefined : DOWN_RULES[downFlag];
  if (downRule) {
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    rules.data = { ...(rules.data as Record<string, unknown>), death: { at: 0, belowZero: false, ...downRule } };
    Object.assign(world.tables.actors.find((a) => a.id === p1Id)!, { hp_current: 0 });
    if (downFlag === 'alone') for (const s of world.tables.character_statuses) if (s.actor_id === p1Id) s.ended_at = 0;
  }
  // &partyXp=1|messy (LU3, #826; frames 75-A1, A2): party XP waiting, 55 from a bog lurker and a hidden shrine (a source
  // the pack adds), a silver chalice carried and not counted yet, and the pack's words with their page; `messy`: 99,999
  // XP from a long-named foe, and a long-named treasure.
  const partyXpFlag = new URLSearchParams(window.location.search).get('partyXp');
  if (partyXpFlag === '1' || partyXpFlag === 'messy') {
    const actor = world.tables.actors.find((a) => a.id === p1Id)!;
    const campaignId = actor.campaign_id;
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    const data = rules.data as Record<string, unknown>;
    rules.data = {
      ...data,
      xp: { ...(data.xp as Record<string, unknown> | undefined), sources: [{ id: 'exploration', name: 'Exploration' }], treasure: { perGp: 1 } },
      levelUp: { gates: [{ kind: 'place', note: 'Experience is won by those who come home alive. Treasure is counted when it is brought to safety, and only once.', source: 'p. 31' }] },
      encumbrance: { ...(data.encumbrance as Record<string, unknown> | undefined), treasureWeights: { treasure: 1 } },
    };
    const xp = (n: number, source: string, amount: number, what: string) => ({
      id: `party-xp-${n}`, campaign_id: campaignId, source, amount, what, from_kind: null, from_ref: null, shared_in: null, removed: false, undone: false, version: 1, created_by: gm, created_at: `2026-12-11T05:0${n}:00Z`,
    });
    world.tables.party_xp_lines.push(
      ...(partyXpFlag === 'messy'
        ? [xp(1, 'foes', 99999, 'The drowned king of the long reed marches and all of his eel-bitten court')]
        : [xp(1, 'foes', 35, 'Bog lurker'), xp(2, 'exploration', 20, 'The hidden shrine')]),
    );
    world.tables.inventory_lines.push({
      id: 'p1-chalice', campaign_id: campaignId, actor_id: p1Id, location_id: null, library_entry_id: null,
      name: partyXpFlag === 'messy' ? 'The silver chalice of the lantern wardens of the far reed marches' : 'Silver chalice',
      category: 'treasure', weight_coin: 10, slots: null, stack: null, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
      item_data: { value: { gp: 50 } }, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false,
      pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, base_armour_id: null, needs_fuel: false, fuel_left_seconds: null, mode_id: null,
      identified: true, appears_as: '', noticed: '', revealed_fields: [], created_at: '2026-12-11T05:00:00Z',
    });
  }
  // &lastShare=1|messy (LU13, #1090; page 86, 86-C1 to C4, P2, P3): the character's last share-out, +77 on Day 14 in
  // Brindle (with &partyXp=1, under Party XP, 86-C1; alone, Party XP at 0, 86-C2); `messy` (86-C4): +1,248,820 with a long
  // day and place. Invented names.
  const lastShareFlag = new URLSearchParams(window.location.search).get('lastShare');
  if (lastShareFlag === '1' || lastShareFlag === 'messy') {
    const actor = world.tables.actors.find((a) => a.id === p1Id)!;
    const messy = lastShareFlag === 'messy';
    world.tables.xp_shares.push({
      id: 'p1-share-1', campaign_id: actor.campaign_id, share_out: 'p1-share-out-1', actor_id: p1Id, given: messy ? 1248820 : 77,
      parts: messy
        ? { sources: [{ source: 'foes', amount: 1248750 }, { source: 'treasure', amount: 70 }], bonuses: [], capLost: 0, trainingLost: 0, when: '3 Reedmonth, spring, in Brindle-under-the-Long-Reed-Marches' }
        : { sources: [{ source: 'foes', amount: 70 }], bonuses: [{ name: 'Prime requisite', amount: 7 }], capLost: 0, trainingLost: 0, when: 'Day 14, in Brindle' },
      undone: false, version: 1, created_by: gm, created_at: '2026-12-11T06:00:00Z', updated_at: '2026-12-11T06:00:00Z',
    });
  }
  // &levelUp=ready|gated|downtime|given|messy (LU9, #831; page 75, 75-C1 to C3, G4): the character has the XP for
  // level 4 (6,457 of 6,000). `ready`: no gate (75-C2); `gated`: downtime and training in an adventure (75-C1);
  // `downtime`: the same in downtime (75-C3); `given`: the GM gave level 4 (75-G4); `messy`: 999,999 XP, a long
  // training name and long words. Invented words only.
  const levelUpFlag = new URLSearchParams(window.location.search).get('levelUp');
  if (levelUpFlag) {
    const actor = world.tables.actors.find((a) => a.id === p1Id)!;
    const messy = levelUpFlag === 'messy';
    actor.classes = [{ ...((actor.classes as Record<string, unknown>[])[0] ?? {}), xp: messy ? 999999 : levelUpFlag === 'given' ? 6000 : 6457 }];
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    const training = {
      kind: 'requirement', id: 'training', name: messy ? 'Training under a lantern-keeper of the far reed marches' : 'Training', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 },
      note: messy ? 'No warden rises a level untrained. Each must spend a week or more under a mentor of higher level who keeps a lantern on the long reed road, or train alone for twice as long and twice the bruises.' : 'No warden rises a level untrained. Each must spend a week or more under a mentor of higher level, or train alone for longer.',
      source: 'p. 44',
    };
    rules.data = { ...(rules.data as Record<string, unknown>), levelUp: { gates: levelUpFlag === 'ready' ? [] : [{ kind: 'time', note: 'Wardens rise only between journeys, in downtime.', source: 'p. 40' }, training] } };
    Object.assign(world.tables.campaigns.find((c) => c.id === actor.campaign_id)!, { mode: levelUpFlag === 'downtime' ? 'downtime' : 'adventure' });
    // Downtime is owed only while an expedition is open (#1462, #2251): the gate does not read the stored mode.
    if (levelUpFlag === 'gated' || messy) world.tables.expeditions.push({ id: 'expedition-level', campaign_id: actor.campaign_id, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
    if (levelUpFlag === 'given') {
      world.tables.given_levels.push({ id: 'p1-given-4', campaign_id: actor.campaign_id, actor_id: p1Id, class_index: 0, level: 4, reason: 'At the keep’s door', undone: false, version: 1, created_by: gm, created_at: '2026-12-11T07:00:00Z' });
    }
  }
  // &page124=kindred|last|twice (#2635, #2636): the character is one of the bog folk (layoutPage124.ts).
  addPage124(world, String(world.tables.actors.find((a) => a.id === p1Id)!.campaign_id), [p1Id]);
  growthState(world, p1Id);
  rollHigh(world);
  // &levelUp=preview|previewset|previewmessy (LU11, #833; page 75, 75-E1 to E3, P2): ready for level 4 with no gate, and
  // the Warden's level 4 brings something to show: a row with new hit dice, attack and saves, Beacon call (New), Hark's
  // chance (Changed) and a Fen knack pick (`atLevels`). `previewset`: level 4 gains a set 2 hit points, no roll, and
  // nothing to choose (E3);
  // `previewmessy`: a long-named new ability, and 12 What changes rows. `previewgarb` (#1378): as `previewset`, and Wren
  // serves the Heron Mother, whose tier 2 garb (a reed mantle) comes with the second-level spells the Warden casts from
  // level 4. `previewroll` (#2404; 106-7): in place of the knack, one more marsh rite, rolled on the class's table of six;
  // Wren has the first. `previewmany` (#2514): four choices, a chance that changes under a long name with no line and
  // under a one-sentence line, and figures of 0 and 999.
  // `previewsigns` (#2569, part 1): beside the knack, a roll on the fen signs' table (2d4: a miss, or a
  // row that opens a second table, where Wren has one of the four) and one more language. Invented names and figures.
  // `previewsignslack`: the same, one of its second tables not on this device. `previewsignsnone`: the first table missing,
  // and every language of the list on the sheet.
  // `previewtwice` (#2675): the knacks with no result twice, but for Bane, and Wren has Eel grip and Bane (toads).
  const signs = !!levelUpFlag?.startsWith('previewsigns');
  const twice = levelUpFlag === 'previewtwice';
  if (levelUpFlag === 'preview' || levelUpFlag === 'previewmany' || levelUpFlag === 'previewset' || levelUpFlag === 'previewmessy' || levelUpFlag === 'previewgarb' || levelUpFlag === 'previewroll' || twice || signs) {
    const messy = levelUpFlag === 'previewmessy';
    const many = levelUpFlag === 'previewmany';
    const rolled = levelUpFlag === 'previewroll';
    const set = levelUpFlag === 'previewset' || levelUpFlag === 'previewgarb';
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    rules.data = { ...(rules.data as Record<string, unknown>), levelUp: { gates: [] } };
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
    const data = warden.data as Record<string, unknown>;
    const rows = data.progression as Record<string, unknown>[];
    const row4 = {
      level: 4, hitDice: '4d8', attack: many ? 999 : 2, saves: { mire: many ? 0 : 10, drown: 11, fever: 12, wisp: 13, barrow: 14 },
      ...(set ? { hpGain: { fixed: 2, addCon: false } } : {}),
      ...(levelUpFlag === 'previewgarb' ? { spellSlots: [1, 1] } : {}),
    };
    const longName = 'The Lady of the Lanterns’ long-reaching beacon over the drowned stone';
    warden.data = {
      ...data,
      progression: [...(levelUpFlag === 'previewgarb' ? rows.map((r) => ({ ...r, spellSlots: [1] })) : rows), row4],
      // Messy: a long title at level 4 and four class skills that rise, so What changes has 12 rows.
      ...(messy
        ? {
            levelTitles: [...(data.levelTitles as string[]), 'Lantern-keeper of the far reed marches'],
            skills: { die: 'd6', names: { WL: 'Wade the long reed beds by night', HL: 'Hood a lantern', RF: 'Read fen signs', TR: 'Trim a wick' }, byLevel: [{ level: 1, WL: 1, HL: 1, RF: 1, TR: 1 }, { level: 4, WL: 2, HL: 2, RF: 2, TR: 2 }] },
          }
        : {}),
      abilities: [
        ...(data.abilities as unknown[]),
        { name: messy ? longName : 'Beacon call', fromLevel: 4, uses: { count: 1, per: 'day' }, notes: 'Your lantern’s light reaches twice as far for a turn.' },
        { name: 'Hark', notes: many ? 'When wading, and only while the lantern is hooded.' : 'When wading.', byLevel: [{ level: 1, chance: '6+ on d6' }, { level: 4, chance: '5+ on d6' }] },
        ...(many
          ? [
              { name: 'Read the reeds, the slow currents and the far herons', byLevel: [{ level: 1, chance: '6+ on d6 by day, 6 on d6 by night' }, { level: 4, chance: '5+ on d6 by day, 5+ on d6 by night' }] },
              { name: 'Wade', byLevel: [{ level: 1, chance: '1 in 6' }, { level: 4, chance: '2 in 6' }] },
            ]
          : []),
      ],
    };
    if (levelUpFlag === 'previewgarb') {
      const fill = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-fill-level')!;
      const hook = fill.data as Record<string, unknown>;
      fill.data = { ...hook, target: [...(hook.target as string[]), 'spellSlots'] };
      const heron = { id: 'heron-mother', name: 'The Heron Mother', followers: { classes: ['lantern-warden'] }, holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle, grey as the heron’s back', itemIds: ['reed-mantle'] }] };
      // Ids as uuids: level.confirm sends the garb by its library entry ids, and the stand-in refuses another shape.
      world.tables.library_entries.push(
        { id: '0d5e0c1a-4b7e-4c3a-9a51-5f0e6a2b7c20', pack_id: 'pack-p1-fen', kind: 'patron', pack_entry_id: 'heron-mother', name: heron.name, data: heron },
        { id: '0d5e0c1a-4b7e-4c3a-9a51-5f0e6a2b7c21', pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: 'reed-mantle', name: 'Reed mantle', data: { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing', weight: 10 } },
      );
      Object.assign(world.tables.actors.find((a) => a.id === p1Id)!, { creation: { patron: { id: 'heron-mother', name: heron.name } } });
    }
    if (rolled) {
      const rites = [
        ['still-water', 'Still Water', 'Calm a pool or a reach of river.'],
        ['mend-net', 'Mend the Net', 'Knots and tears close up as you watch.'],
        ['herons-patience', 'Heron’s Patience', 'Stand unseen while you do not move.'],
        ['fog-hand', 'Fog Hand', 'A hand of fog that carries one small thing.'],
        ['smoke-reading', 'Smoke Reading', 'Learn which way a fire’s maker went.'],
        ['dry-boots', 'Dry Boots', 'Water does not touch your feet.'],
      ] as const;
      const add = (kind: string, found: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-pack-p1-fen-${kind}-${String(found.id)}`, pack_id: 'pack-p1-fen', kind, pack_entry_id: String(found.id), name: String(found.name), data: found });
      warden.data = { ...(warden.data as Record<string, unknown>), spellcasting: { listId: 'marsh-rites', known: { listLevel: 1, byLevel: [{ level: 4, count: 1 }] }, firstSpells: { rollTable: 'first-rite' } } };
      for (const [id, name, blurb] of rites) add('spell', { id, name, blurb, duration: { text: '3 turns' }, range: '30 feet' });
      add('spellList', { id: 'marsh-rites', name: 'Marsh rites', levels: [{ level: 1, spells: rites.map(([id]) => id) }] });
      add('table', { id: 'first-rite', name: 'Marsh rites', die: 'd6', gmOnly: false, rows: rites.map(([id, result], i) => ({ min: i + 1, max: i + 1, result, spells: [id] })) });
      Object.assign(world.tables.actors.find((a) => a.id === p1Id)!, { spell_book: ['still-water'] });
    }
    if (many) {
      for (const [id, name] of [['lantern-oath', 'Lantern oath'], ['old-road-song', 'A song of the old road'], ['tool-of-the-trade', 'A tool of the trade']] as const)
        world.tables.library_entries.push({
          id: `entry-pack-p1-fen-traitList-${id}`, pack_id: 'pack-p1-fen', kind: 'traitList', pack_entry_id: id, name,
          data: { id, name, atLevels: [4], forClasses: ['lantern-warden'], source: 'p. 23', entries: [{ id: `${id}-1`, name: 'The first', blurb: 'As the elders tell it.' }, { id: `${id}-2`, name: 'The second', blurb: 'As the young tell it.' }] },
        });
    }
    if (signs) {
      (await import('./layoutLevelRolls.ts')).addSigns(world, levelUpFlag === 'previewsignsnone' ? { lacks: 'first' } : levelUpFlag === 'previewsignslack' ? { lacks: 'small' } : {});
      rules.data = { ...(rules.data as Record<string, unknown>), languages: { common: ['Common'], list: [{ id: 'eelish', name: 'Eelish' }, { id: 'heronspeech', name: 'Heronspeech' }, { id: 'low-marsh', name: 'Low Marsh' }] } };
      Object.assign(world.tables.actors.find((a) => a.id === p1Id)!, { spell_book: ['cold-wick'] });
      if (levelUpFlag === 'previewsignsnone') {
        const wren = world.tables.actors.find((a) => a.id === p1Id)!;
        wren.fields = { ...(wren.fields as Record<string, unknown>), languages: 'Common, Eelish, Heronspeech, Low Marsh, Reedspeak' };
      }
    }
    if (!set && !rolled) world.tables.library_entries.push({
      id: 'entry-pack-p1-fen-traitList-fen-knack', pack_id: 'pack-p1-fen', kind: 'traitList', pack_entry_id: 'fen-knack', name: 'Fen knack',
      data: {
        id: 'fen-knack', name: 'Fen knack', atLevels: [1, 4, 8], forClasses: ['lantern-warden'], source: 'p. 22',
        entries: [
          { id: 'reed-step', name: 'Reed-step', blurb: 'Walk the soft fen at full speed.' },
          { id: 'eel-grip', name: 'Eel grip', blurb: 'Hold what slips.' },
          { id: 'mist-eye', name: 'Mist eye', blurb: 'See through fen mist.' },
        ],
      },
    });
    // &lists=1|long (#2575): a class with two spell lists and none picked (layoutSpellLists.ts).
    const listsFlag = new URLSearchParams(window.location.search).get('lists');
    if (listsFlag) addLevelLists(world, listsFlag);
    if (twice) (await import('./layoutLevelRolls.ts')).takeKnacks(world, p1Id);
    // &page124=levels|few|more|prays|challenge (layoutPage124.ts).
    levelStates(world);
  }
  // &rolls=both|growth|none|messy (#2569, part 2): the growth of Wren's kindred, and the rolls from earlier levels
  // (layoutLevelRolls.ts), alone or with &levelUp=previewsigns.
  const rollsFlag = new URLSearchParams(window.location.search).get('rolls');
  if (rollsFlag) (await import('./layoutLevelRolls.ts')).addRolls(world, { character: p1Id, flag: rollsFlag, signs });
  // &levelUp=logged (LU12b, #834; page 75, 75-F2): the log holds Wren's level 4, taken by Sam with Dame Orrin's
  // training, and the GM's Undo of it on top. Invented names and figures.
  if (levelUpFlag === 'logged') {
    const actor = world.tables.actors.find((a) => a.id === p1Id)!;
    const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
    const record = { id: 'p1-level-4', campaign_id: actor.campaign_id, actor_id: p1Id, class_index: 0, level: 4, hp_roll: 3, hp_gain: 3, mentor_id: 'm-orrin', mentor_name: 'Dame Orrin', training_id: 'p1-training-4', undone: false, picks: { hp: '3', words: ['Beacon call', 'Fen knack: Reed-step'] } };
    const line = (seq: number, type: string, by: string, table: string, id: string, before: unknown, after: unknown, request: string, reverts: string | null, minutesAgo: number) =>
      world.tables.events.push({ id: `event-${seq}`, seq, campaign_id: actor.campaign_id, type, level: 'simple', actor_user_id: by, target_table: table, target_id: id, before, after, fiat: false, reason: null, reverts_event_id: reverts, audience: 'all', owner_user_id: null, reveal_at: 'now', request_id: request, created_at: at(minutesAgo) });
    line(9001, 'level.confirm', sam, 'actors', p1Id, { id: p1Id, level: 3, hp_max: 22 }, { id: p1Id, level: 4, hp_max: 25 }, 'request-level-4', null, 30);
    line(9002, 'level.confirm', sam, 'level_ups', record.id, null, record, 'request-level-4', null, 30);
    line(9003, 'event.undo', gm, 'level_ups', record.id, record, { ...record, undone: true }, 'request-level-4-undo', 'event-9002', 5);
    line(9004, 'event.undo', gm, 'actors', p1Id, { id: p1Id, level: 4, hp_max: 25 }, { id: p1Id, level: 3, hp_max: 22 }, 'request-level-4-undo', 'event-9001', 5);
  }
  // &nocast=1 with ?p1=spells (SB25; #1797): the coat Brannoch wears stops his casting, so the head leads with the
  // casting ring.
  if (new URLSearchParams(window.location.search).get('nocast') === '1') {
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
    const data = warden.data as { spellcasting: Record<string, unknown> };
    warden.data = { ...data, spellcasting: { ...data.spellcasting, blockedBy: { armour: 'any' }, statusName: "Can't kindle" } };
  }
  // &training=plan|short|running|gm|gm-short (LU10, #832; page 75, 75-D1 to D5, P3, P4), with &levelUp=downtime: the training is
  // rolled (1d4 weeks), costs 50 herons a week times the level, and may be done alone (twice the weeks); three mentors
  // shown, one with a long name and one who trains another class; 840 herons in the purse. `short`: 210 herons, so the
  // cost is short (75-P4). `running`: the GM allowed it with Dame Orrin, week 1 of 3 (75-D5). `gm`: Wren asks the GM to
  // train for level 4, waiting in Waiting for you on the Players tab and behind the GM's Notices (75-D4, redrawn 17 Dec).
  // `gm-nomentors` and `gm-failed` (#2514): as `gm`, with no mentor yet, and the mentors' read failing.
  // `nomentors`: as `plan`, with no mentor shown.
  // `gm-town`: the same, the party back from its last expedition at a wayside inn (no town: a town has its own page,
  // #2246), so the GM's Scene has the Mentors list (review of #1049, Important 7; 92-1). Invented names only.
  const trainingFlag = new URLSearchParams(window.location.search).get('training');
  if (trainingFlag) {
    const actor = world.tables.actors.find((a) => a.id === p1Id)!;
    const campaignId = actor.campaign_id;
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    const data = rules.data as Record<string, unknown>;
    const training = {
      kind: 'requirement', id: 'training', name: 'Training', weeks: { roll: '1d4' }, cost: { coin: 50, perWeek: true, timesLevel: true },
      by: { sameClass: true, levelAbove: true }, alone: { weeksTimes: 2, costTimes: 1 }, xpWhile: 'lost',
      note: 'No warden rises a level untrained. Each must spend a week or more under a mentor of higher level, or train alone for twice as long.', source: 'p. 44',
    };
    rules.data = {
      ...data,
      currency: Array.isArray(data.currency) ? data.currency : [{ key: 'heron', label: 'herons', valueInBase: 1 }],
      levelUp: { gates: [{ kind: 'time', note: 'Wardens rise only between journeys, in downtime.', source: 'p. 40' }, training] },
    };
    world.tables.purses.push({ id: 'purse-p1-training', campaign_id: campaignId, actor_id: p1Id, location_id: null, coins: { heron: trainingFlag === 'short' || trainingFlag === 'gm-short' ? 210 : 840 }, version: 1 });
    const mentor = (id: string, name: string, classes: string[], level: number, place: string) => ({
      // A marked mentor is a person (actor), as the database keeps one, so Shown and Show players find the row again.
      id, campaign_id: campaignId, actor_id: `actor-${id}`, pack_id: null, entry_id: null, from_pack: false, marked: true, shown: true, name, classes, level, trains_to: null, place, undone: false, version: 1, created_by: gm, created_at: '2026-12-11T07:00:00Z',
    });
    world.tables.mentors.push(
      mentor('mentor-orrin', 'Dame Orrin', ['lantern-warden'], 7, 'The Fenwatch keep'),
      mentor('mentor-bartholomew', 'Bartholomew Reedwater-Finch of the Lower Fens', ['lantern-warden'], 5, 'A reed hut past the third causeway, where the eels sleep'),
      mentor('mentor-fenn', 'Brother Fenn', ['hedge-caster'], 6, 'The Mill House'),
    );
    if (trainingFlag === 'nomentors' || trainingFlag === 'gm-nomentors') world.tables.mentors.length = 0;
    if (trainingFlag === 'gm-failed') {
      const stand = world.db as unknown as { from: (table: string) => unknown };
      const read = stand.from.bind(world.db);
      stand.from = (table: string) => (table === 'mentors' ? { select: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) }) } : read(table));
    }
    if (trainingFlag === 'gm-town') {
      world.tables.expeditions.push({ id: 'expedition-p1-done', campaign_id: campaignId, session_id: null, mode: 'dungeon', started_at: 0, ended_at: 3600, who_went: [p1Id], summary: null, started_by: gm, undone: false, version: 1, created_at: '2026-12-10T09:00:00Z' });
      world.tables.places.push({ id: 'place-p1-inn', campaign_id: campaignId, name: 'The Heron Inn', description: '', terrain_id: null, image_asset_id: null, safety: null, settlement: null, version: 1, undone: false, created_by: gm, created_at: '2026-12-10T12:00:00Z', updated_at: '2026-12-10T12:00:00Z' });
      world.tables.group_places.push({ id: 'group-place-p1-inn', campaign_id: campaignId, expedition_id: 'expedition-p1-done', group_number: 1, place_id: 'place-p1-inn', shown: true, moved_on: false, undone: false, created_at: '2026-12-10T12:00:00Z' });
    }
    // `gm-short` (review of PR 1441, Important 1): as `gm`, with 210 herons in the purse, so the GM's Allow is refused
    // while the card is still on screen (the cost is 600) and says so from Allow (92-8).
    if (trainingFlag === 'running' || trainingFlag === 'gm' || trainingFlag === 'gm-town' || trainingFlag === 'gm-short') {
      const requestId = 'request-p1-training';
      const allowed = trainingFlag === 'running';
      world.tables.requests.push({
        id: requestId, campaign_id: campaignId, expedition_id: null, group_number: null, requester_id: sam, actor_id: p1Id, kind: 'training', direction: 'playerAsks', text: '', cost_text: '',
        prompt: { training: 'training-p1', level: 4, weeks: 3, cost: { heron: 600 }, mentor: 'mentor-orrin', mentorName: 'Dame Orrin' }, entry: null,
        status: allowed ? 'answered' : 'waiting', answer_kind: 'yesNo', answer: allowed ? { kind: 'yesNo', yes: true, turns: 0, note: '' } : null, answered_at: allowed ? '2026-12-11T08:05:00Z' : null,
        reply: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-11T08:00:00Z',
      });
      world.tables.trainings.push({
        id: 'training-p1', campaign_id: campaignId, actor_id: p1Id, level: 4, mentor_id: 'mentor-orrin', mentor_name: 'Dame Orrin', weeks: 3, cost: { heron: 600 },
        started_clock: allowed ? Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaignId)?.seconds ?? 0) : null, state: allowed ? 'allowed' : 'asked', request_id: requestId, undone: false, version: 1, created_by: sam, created_at: '2026-12-11T08:00:00Z',
      });
    }
  }
  // &light=error: the character's own light can't be read (⚑ 6 of plan light-tap, B; page 37, 37C), as when offline.
  if (new URLSearchParams(window.location.search).get('light') === 'error') {
    const stand = world.db as unknown as { from: (table: string) => unknown };
    const read = stand.from.bind(world.db);
    stand.from = (table: string) => {
      const query = read(table) as { select: (c: string) => { eq: (col: string, v: unknown) => unknown } };
      if (table !== 'character_lights') return query;
      const select = query.select.bind(query);
      query.select = (c: string) => {
        const q = select(c);
        const eq = q.eq.bind(q);
        q.eq = (col: string, v: unknown) => (col === 'actor_id' ? { maybeSingle: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) } : eq(col, v));
        return q;
      };
      return query;
    };
  }
}

// The GM's place page (dec-7 piece 5b, page 11), only with ?placePage=…: an invented adventure, "The Reed Marches",
// with a harbour that holds five spots, its own check (in place of the setting's) and a rule with an icon button, made
// through the app's own commands as the GM before the screens start.
//   ?placePage=spots  the party at the harbour (frames 1a and 2a: no map), two of its pieces shown;
//   ?placePage=spot   the party at the jetty, inside it (frame 1b), the jetty with a table of its own, nothing shown
//                     (frame 5's sentences);
//   ?placePage=hand   the party at a place typed by hand (frame 2b, left);
//   ?placePage=none   an expedition with no place yet (frame 2b, right).
//   &map=wanted|added|shown with spots or spot: the pack's map for the harbour, not added yet, added, or added and shown
//               to the players (S13; the players' map, P5; see below).
//   &picture=1 with spots or spot: the place has a picture (TW13: the picture row, a tap opening it); with &ways=… too,
//               shown to the players (the Location's card's small picture button, ppf-6 c).
//   &shared=1|2  with spot: one or two sections of the jetty's knowledge shared with group 1 (sf-10: the players'
//               "What everyone knows").
//   &rows=none, &nameless=1, &elsewhere=1  with spot and &ways=… on a player's Scene (#1688): no row of the jetty's book text shown;
//               a section shared of a place the group does not know; one of the wreck, where it has been.
//   &ids=1  with spot: the jetty's pieces name the pack's entries by id (Q7: the GM's small line names them).
//   &bare=1  with spot: the jetty made with no words for the players and no treasure, so it has no pieces and its fold
//               keeps the book's words (fx3-10; page 77, 77-H: a place with pieces drops them).
//   &mapTitle=long  with &map: the map's title long (the card's title on its own line above the tools).
//   &session=running|paused  the band's session states (S9; see below).
//   &check=table  the harbour's own check, 1 in 6 on every move, on its own table (#1678)
//   &check=resolved  the same check on a table of 20 rows with its own line, a creature in bold, rows 4 and 11–12 resolved
//               and row 7's end undone (#2368)
//   &check=none  the harbour without its own encounter check (the facts row's one fact, Light; see the harbour).
//   &explored=dungeon  the harbour marked as a dungeon by its pack (SB1), so a group with no light has "No light".
//   &open=1            with it: the pack marks the harbour outdoors too (#2438); &daylight=1 and &sky= give its weather.
//   &strip=long  the harbour's own procedure of seven long-named steps (S7; see the harbour).
//   &strip=words  the harbour's own procedure of seven steps, one named in two words and one in a single 14-letter word
//                (scene-test-small-fixes: a label wraps between words only; see the harbour).
//   &stripAt=setting  with &strip: the same steps as the setting's procedure too, the quay's (?town=…) as well: the
//                strip stands between expeditions only (#1670).
//   &name=long|word  the harbour's name at length, or with one over-long word (the place card's head, 5b's round).
//   &kinds=p2p  the places typed as p2p-1 names them (an Area holding Locations), for the trail's panel (B2; see below).
//   &dropped=1  with spots or spot (#969): the reads of the places' lines, the pack's tables and the watch's stat block
//              fail, as on a dropped link, so the page says "Couldn’t load …" with Try again where each would show.
//              (Not `&unread=1`: that is #844's, the hidden part never kept; gmHiddenFacts.spec.ts uses it on this page.)
//   &bookEyes=unread  with spots or spot (#1962): every read of the book rows' eyes fails, so the card draws no eye and says so.
//   &arrival=1  with &kinds=p2p: the breakwater is the harbour's arrival place (`arrivalId`; FX3-2, page 77's 77-D1 stand-in);
//               with &ways=1 the party has stood there and moved on, so no one's Where to? lists it.
//   Each spot's book text for the GM's card (#1671) is its own (`gm.text`), or its pieces' words, then a box for each
//               creature, person, hoard and item it holds, whose tap opens that one (`markPlace`, bookPlaces.ts).
//   ?placePage=wreck  the party at the wreck (B15, page 30, HM1 to HM5; approved 2026-11-20): a hoard with its own words
//                (the Strongbox, as page 30 draws it: 240 herons, moon opals ×2, swords ×4, daggers ×5 and a hooded
//                lantern) and the lantern's truth as a piece of its own (Lantern of the Drowned); the description shown,
//                nothing else, nothing sent (HM1; a tap on the Strongbox opens HM2's sheet).
//   &b15=sent    with wreck: the GM has sent the hoard, the herons, the opals and the lantern to Wren, the swords to Ash,
//                the daggers to the party stash (the card's "✓ All sent: …", HM5's sheet; the lantern's eye still
//                closed, for HM3's tap).
//   &b15=shown   with wreck: sent, and the GM's eye on the lantern's piece has named Wren's lantern (HM3's card; with
//                ?as=player, HM4: Wren's Pack and the item's sheet read "Lantern of the Drowned").
//   &sf8=1|sent  with wreck (sf-8, page 44, TR1 and TR2): also a Bronze ring, one thing with its own words, and a
//                Crate of lamp oil ×8, a count; `sent`: the ring sent to Wren (TR1's sent piece).
//   &kg6=bundle  with wreck (KG-6, P-7): also a Quiver, a hoard of one row: one bundle of the pack's arrows, ten to a
//                bundle (its Give… opens the count sheet, as the row sends ten pieces).
//   &fx2=messy   with wreck (fixes loop FX2, #656; page 67): also a hoard with a 44-letter name beside its Give…, of
//                iron nails ×999.
//   &magicItem=1|messy  with wreck (#1674; page 97, 97-G30, 97-G31): also a dagger the pack marks with four rows, a name
//                and three properties, and a plain lantern, each in a box of the book's words; `messy`: the dagger with a
//                name of 60 letters and twelve properties, one of them long. &magicShown=1: Wren has the dagger, and its
//                name and first two properties are shown (with ?as=player, her player's Pack).
//   &carries=1|sent|all|before|messy|before-messy  with wreck (dec5-gaps F, #192; page 50): Mother Sedge on the wreck, carrying a
//                Warden's lantern and an iron key (`1`, 50-1); `sent`: the lantern sent to Wren (50-1's sheet after a
//                send, 50-2 D); `all`: the lantern to Wren and the key to the party stash (50-4 B, D); `before`: the
//                lantern sent to Wren at the jetty, before the party came here (50-3 A); `messy`: a long-named lantern,
//                oil flask ×999, the iron key and one thing no attached pack has (50-4 A, C); `before-messy` (#228):
//                `messy`'s things, the long-named lantern and the oil flask ×999 sent to Wren at the jetty.
//   &carries=coin|coin-only|coin-unlisted|coin-messy  with wreck (EB4, #801; 69-13 B, 74-C1 to 74-C3, 74-P7): her lantern,
//                key, 240 herons and a string of rings worth 160 (`coin`); her 240 herons alone (`coin-only`); 2 herons and
//                7 zz, a coin the setting doesn't list (`coin-unlisted`, #805 round 2, ruled (a)); 999,999 herons with a
//                long note, 0 herons, the rings and a long name (`coin-messy`).
//   &details=1|own|messy  with wreck (spec scene-pack, piece B, #205; page 44, DT1, DT2): the Ferryman ×3 and the Mud
//                crab ×4 on their pieces, the lamp oil's crate, an Eel no piece shows and Old Harl, who lives here on the
//                Ferryman's block (the fold's short row); `own`: Old Harl with a block of his own; `messy`: a long name,
//                ×999 and a creature no attached pack has. The crate is shown (no label over its row since fxl-2).
//                With &sf8 too, the Crate's lamp oil ×8 and the Bronze ring are the pack's items, on their hoards' pieces.
//   &fx1=1       with details=1 (fixes loop FX1, #655; page 67, 67-3, 67-4, 67-10, 67-11 B): in the crate's place a
//                Treasure piece whose words are only its thing's name, "Lamp oil." ×12 (its row keeps the name,
//                "Lamp oil ×12", fx3-13), and a Crate of six flasks of marsh-fire, a weapon with a bonus of +1 (77-G1's
//                stand-in, fx3-9), Damage and Range and its words in `notes` (fxl-7); both shown. `&fx1=messy`: the
//                lamp oil ×999, and the flask a bonus of +999, a long name and long notes.
//   &eb5=1|messy with details=1 (EB5, #802; 69-14 B and D): the hold's creature, a coil of rope and Old Harl's block
//                named from the setting ("river-rules:…"); the hold's line with its own hit points (9; `messy`: a long
//                name, ×999 and 999); a Loft whose creature is of a pack not attached, which draws no row.
const placePageFlag = new URLSearchParams(window.location.search).get('placePage');
// The jetty's own book text for the GM (gt-1, page 15 BT1; the whole Scene's S14): paragraphs, a list, a boxed aside.
const JETTY_BOOK_TEXT = {
  blocks: [
    { p: 'The ferrymen moor here and nowhere else, and they notice who does not. Anyone who ties up on the windward side is a stranger, and by nightfall every ferryman on the water knows it.' },
    { p: 'Three things on the jetty are worth a look:' },
    {
      list: [
        'The fourth mooring ring is new iron; the other three are green. Someone replaced it this month.',
        'The planks of the seaward half are nailed, not pegged: a hurried job, and it gives a hand’s breadth under a loaded cart.',
        'Under the third plank from the landward end is a tarred box.',
      ],
    },
    { box: [{ p: 'They say the old one “went into the water with a boat on it”, and no more than that for less than a week’s wages.' }], title: 'If the party asks the ferrymen about the ring.' },
    { p: 'At low water the mud under the piles will bear a person for about as long as it takes to say a prayer.' },
  ],
};
if (placePageFlag === 'spots' || placePageFlag === 'spot' || placePageFlag === 'hand' || placePageFlag === 'none' || placePageFlag === 'wreck') {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', version: '0.1', kind: 'adventure', format_version: 4, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-14T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'campaign-pack-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 5 });
  // &name=long: the harbour named at length (frame 6's messy data); &name=word: one word longer than the name's column.
  const nameFlag = new URLSearchParams(window.location.search).get('name');
  const harbourName =
    nameFlag === 'long'
      ? 'The Long Stair of the Drowned Customs House below the Old Lantern, seaward side'
      : nameFlag === 'word'
        ? 'Saltmarshwatchtowerstairs of Fenwick'
        : 'The Drowned Harbour';
  // &kinds=p2p (plan scene-point-to-point B2; p2p-1): the places typed as the rulings name them, the island a Region,
  // the harbour an Area (`area`) and its spots Locations (`location`), with a sixth Location named at length (LA2's messy
  // data), so the trail's Locations panel and reading ahead can be drawn. Without it the harbour stays a Region.
  const p2pKinds = new URLSearchParams(window.location.search).get('kinds') === 'p2p';
  const checkFlag = new URLSearchParams(window.location.search).get('check');
  const regionsFlag = checkFlag?.startsWith('regions') ? checkFlag : null;
  // &open=1 with &explored=dungeon (#2438): the pack marks the harbour outdoors too, a dungeon's courtyard.
  const openCourt = new URLSearchParams(window.location.search).get('open') === '1';
  const harbour = {
    id: 'drowned-harbour',
    name: harbourName,
    type: p2pKinds ? 'area' : 'region',
    parentId: 'saltwick-island',
    // &explored=dungeon: the pack's mark (SB1), so "No light" shows; without it the harbour is explored as a wilderness.
    ...(new URLSearchParams(window.location.search).get('explored') === 'dungeon' ? { exploration: 'dungeon' } : {}),
    ...(openCourt ? { outdoors: true } : {}),
    ...(new URLSearchParams(window.location.search).get('arrival') === '1' ? { arrivalId: 'the-breakwater' } : {}),
    identity: 'A silted harbour of five spots, crossed by boat or by swimming.',
    playerView: {
      text: 'A silted harbour: black water, a dry bar, a mast that shows at every tide.',
      people: [{ description: 'A ferryman watches from the far bank.' }],
    },
    hazards: [{ name: 'The bar’s mud', appearance: 'The bar’s mud takes a boot to the knee.', trigger: 'a save, or stuck' }],
    facts: [{ lead: 'Tides', text: 'Two a day; the bar dries at low water.' }],
    gm: { sections: [{ heading: 'The Tidewife', text: 'She keeps her word to the letter, and expects the same.' }], notes: 'The Tidewife keeps her word to the letter.' },
    // The pack's own sentence for its check (p2p-14; B3), shown on the place page's check card. &check=none: the harbour
    // has no check of its own, so the Scene's facts row draws Light alone (Q4's one fact; the review of #110). &check=roll:
    // its check is a roll on its table, "On the water" (p2p-19), so a due check is EN1 A's card (sf-4; #126's review, 3).
    // &check=table (#1678; 97-G11): its check has a chance and a table of its own, "Harbour encounters", with a long row and
    // one that leads to "On the water".
    // &check=regions|regions-lost|regions-long|regions-unread (#2434): no check here; the wreck lies in two regions (below).
    // &check=quiet (G-27; page 48): the harbour says "none", so the spot inside it has no encounters ("None here").
    ...(new URLSearchParams(window.location.search).get('check') === 'none' || regionsFlag
      ? {}
      : new URLSearchParams(window.location.search).get('check') === 'quiet'
        ? { encounterCheck: { none: true, note: 'The harbour watch keeps the quay quiet.' } }
        : new URLSearchParams(window.location.search).get('check') === 'roll'
          ? { encounterCheck: { name: 'Encounter check', when: 'eachMove', replacesScheduled: true, onHit: { tableId: 'on-the-water' }, note: 'Roll d8 for an encounter each time the party rows to a new Location.' } }
          : ['table', 'resolved'].includes(new URLSearchParams(window.location.search).get('check') ?? '')
            ? { encounterCheck: { name: 'Encounter check', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'harbour-encounters' } } }
          : { encounterCheck: { name: 'Encounter check', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, note: 'Roll d6 for an encounter each time the party rows to a new Location.' } }),
    rules: [{ id: 'falling-in', name: 'Falling into the harbour', button: { icon: 'water-splash', words: 'Someone fell in' }, text: 'A character in the harbour’s water is cold at once.' }],
    tableIds: ['tide-left', 'on-the-water'],
    // &strip=long|words: the harbour's own procedure of seven steps (harnessStrip.ts).
    ...stripProcedure(),
  };
  const island = { id: 'saltwick-island', name: 'Saltwick Island', type: 'region' };
  const spots = [
    // Two aspects led by their own words, which the description names ("mooring ring", "weed": marked on the GM's card, B3).
    { id: 'the-jetty', key: '1', name: 'The jetty', identity: 'Where the bog road gives out.', source: 'p. 38', playerView: { text: 'Black piles, a mooring ring, weed to the waterline.', aspects: [{ lead: 'Mooring ring', text: 'Green copper; the fourth ring along is new iron, set this month.' }, { lead: 'Weed', text: 'Bladderwrack, cut back hard on the seaward side.' }], exits: [{ text: 'A ladder down to a tarred skiff.' }] }, treasure: [{ text: 'A green copper chest, wedged under the planks.', value: '40 herons' }], tableIds: ['tide-left'], gm: { text: JETTY_BOOK_TEXT } },
    { id: 'the-wreck', key: '2', name: 'The wreck', identity: 'A cog on her side on the bar, decks awash.' },
    {
      id: 'the-breakwater',
      key: '3',
      name: 'The breakwater',
      identity: 'A drowned wall with a gap a boat can thread.',
      // Read ahead with &kinds=p2p (B2, LA3): its own pieces.
      ...(p2pKinds ? { playerView: { text: 'A drowned wall of fitted stone, awash at high water; a boat can thread the gap at its middle.', aspects: [{ lead: 'Gap', text: 'Two oars wide. The tide runs hard through it on the ebb.' }, { lead: 'Iron rings', text: 'Six of them; the fourth is new iron.' }] } } : {}),
    },
    { id: 'customs-shed', key: '4', name: 'The customs shed', identity: 'Stilted, shuttered, a light some nights.' },
    { id: 'sea-cave', key: '5', name: 'The sea cave', identity: 'Only at low water, and only through the gap.' },
    ...(p2pKinds
      ? [
          {
            id: 'landing-stage',
            key: '9',
            name: 'The Harbourmaster’s Landing Stage below the Old Lantern Tower, Seaward Side',
            identity: 'Worn steps down into the water, a bell rope hanging, and a smell of tar that the wind does not shift.',
          },
        ]
      : []),
  ].map((s) => ({ ...s, type: p2pKinds ? 'location' : 'area', parentId: 'drowned-harbour' }));
  // &ids=1 with spot (plan dec-scene-quickfix Q7): the jetty's pieces name the pack's entries by id (an item beside a
  // value, an item alone with a long name, a creature with a count and a note, a character, and an id no pack has), so
  // the GM's small line can be seen naming them. Invented.
  if (new URLSearchParams(window.location.search).get('ids') === '1') {
    Object.assign(spots[0]!, {
      treasure: [
        { text: 'A green copper chest, wedged under the planks.', value: { herons: 40 }, itemId: 'reed-silver-arrows' },
        { text: 'A long oilcloth bundle lashed to a pile.', itemId: 'reed-lantern-pole' },
        { text: 'A pouch of something that clinks.', value: { sp: 3 }, itemId: 'reed-no-such-thing' },
      ],
      contents: [{ statBlockId: 'reed-bog-lurker', count: 6, note: 'asleep under the planks', appearance: 'Six humps in the mud, breathing.' }],
      playerView: { ...spots[0]!.playerView, people: [{ description: 'A ferryman mends a net on the end post.', npcId: 'reed-npc-oswy' }] },
    });
    for (const [kind, id, name] of [
      ['item', 'reed-silver-arrows', 'Silver-tipped arrows'],
      ['item', 'reed-lantern-pole', 'Lantern Warden’s hooked pole of the drowned customs house, with its spare wick'],
      ['statBlock', 'reed-bog-lurker', 'Bog lurker'],
      ['npc', 'reed-npc-oswy', 'Oswy the ferryman'],
    ] as const) world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name } });
  }
  // &own=1 (SC5 of the scene loop, #915; frames 81-1, 81-P1): the harbour's own activities (where the party stands; a
  // Region or an Area, so its own list only), which the players' Scene lists nowhere (#1688). Invented.
  const ownFlag = new URLSearchParams(window.location.search).get('own');
  if (ownFlag === '1') {
    Object.assign(harbour, {
      playerActions: [
        { id: 'jetty-skiff', name: 'Haul up the skiff', text: 'Two of you, a turn; the skiff comes up dripping.' },
        { id: 'jetty-post', name: 'Climb the end post', text: 'Slick with weed; from the top you see the whole bar.', source: 'p. 38' },
      ],
    });
  }
  // ?placePage=wreck (B15, page 30): the wreck's hoard in the book's words, its things with their counts (b15f-1), and a
  // magic item's truth (b15f-2 to b15f-4: a name, what it does, what the senses tell; no source). Invented.
  if (placePageFlag === 'wreck') {
    Object.assign(spots[1]!, {
      // Named as page 30 draws it, "2. The Wreck" (impeccable audit 7); the other place pages keep "The wreck".
      name: 'The Wreck',
      playerView: {
        text: 'A cog on her side on the bar, decks awash, her mast showing at every tide. In the stern cabin a strongbox is jammed under the fallen beams.',
        aspects: [{ lead: 'Mast', text: 'Gulls quarrel on it; they lift off whenever something moves below.' }],
      },
      hoards: [{ name: 'Strongbox', text: '240 herons, two moon opals, nine swords and daggers and a hooded lantern, under a rotted sailcloth.' }],
      treasure: [
        { text: '240 herons', coins: { heron: 240 }, hoard: 'Strongbox' },
        { text: 'Moon opals', qty: 2, hoard: 'Strongbox' },
        { text: 'Swords', qty: 4, hoard: 'Strongbox' },
        { text: 'Daggers', qty: 5, hoard: 'Strongbox' },
        {
          text: 'Hooded lantern',
          hoard: 'Strongbox',
          magicItem: {
            name: 'Lantern of the Drowned',
            text: 'Lit, it burns no oil and shows whatever lies under water within ten paces, as plainly as if the water were air. The drowned can see its bearer from as far.',
            noticed: 'Cold to the touch; the glass smells of the sea.',
          },
        },
      ],
    });
    // The setting's herons, so the hoard's coin is a row like any other (pf-6) that can be sent.
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
    if (!Array.isArray(rules.currency)) rules.currency = [{ key: 'heron', label: 'herons', valueInBase: 1 }];
    // &carries (page 50): Mother Sedge on the wreck, and what she carries. Invented.
    const carries = new URLSearchParams(window.location.search).get('carries');
    if (carries) {
      const wreckView = (spots[1] as unknown as { playerView: Record<string, unknown> }).playerView;
      wreckView.people = [{ npcId: 'reed-mother-sedge', description: 'A tall woman in a salt-stiff coat, a lantern on a pole at her side.' }];
      const messy = carries === 'messy' || carries === 'before-messy';
      // EB4 (#801; 69-13 B, 74-C1 to 74-C3, 74-P7): her coin and a priced lump; `coin-only` her coin alone; `coin-messy`
      // 999,999 herons with a long note, 0 herons and a long name.
      const purse = { text: '240 herons', coins: { heron: 240 }, note: 'In a purse at her belt' };
      const rings = { text: 'A string of rings', value: { heron: 160 } };
      const coinHolds: Record<string, unknown[]> = {
        coin: [{ itemId: 'reed-wardens-lantern', note: 'A lantern on a pole' }, { itemId: 'reed-iron-key', note: 'On a cord at her neck' }, purse, rings],
        'coin-only': [purse],
        // #805 round 2's ⚑, ruled (a): 2 herons and 7 of a coin the setting doesn't list; once the herons are sent, the
        // "7 zz" row's sheet offers no send and says why.
        'coin-unlisted': [{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }],
        'coin-messy': [
          { text: '999,999 herons', coins: { heron: 999_999 }, note: 'In nine iron-bound chests on the cart, each sealed with the Reeve’s own wax and the mark of the Outer Bar' },
          { text: '0 herons', coins: { heron: 0 }, note: 'An empty purse' },
          rings,
        ],
      };
      const holds = coinHolds[carries] ?? [
        { itemId: 'reed-wardens-lantern', note: messy ? 'Carried on a pole; it never goes out' : 'A lantern on a pole' },
        ...(messy ? [{ itemId: 'reed-oil-flask', qty: 999, note: 'In a crate under the desk' }] : []),
        { itemId: 'reed-iron-key', note: 'On a cord at her neck' },
        ...(messy ? [{ itemId: 'reed-moon-bell' }] : []),
      ];
      const sedgeName = carries === 'coin-messy' ? 'Mother Sedge of the Customs Shed, Keeper of the Outer Bar’s Tally' : 'Mother Sedge';
      for (const [kind, id, name, data] of [
        ['npc', 'reed-mother-sedge', sedgeName, { id: 'reed-mother-sedge', name: sedgeName, holds }],
        ['item', 'reed-wardens-lantern', messy ? 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay' : 'Warden’s lantern', {}],
        ['item', 'reed-iron-key', 'Iron key', {}],
        ['item', 'reed-oil-flask', 'Oil flask', {}],
      ] as const)
        world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { ...data } });
    }
    // &sf8 (page 44, TR1): one thing with its own words, and a count. Invented.
    if (new URLSearchParams(window.location.search).get('sf8')) {
      const wreckData = spots[1] as unknown as { hoards: unknown[]; treasure: unknown[] };
      wreckData.hoards.push({ name: 'Bronze ring', text: 'A plain band of old bronze, on a hook by the cabin door.' }, { name: 'Crate', text: 'Eight flasks of lamp oil, dry.' });
      wreckData.treasure.push({ text: 'Bronze ring', hoard: 'Bronze ring' }, { text: 'Lamp oil', qty: 8, hoard: 'Crate' });
    }
    // &kg6=bundle (KG-6, P-7; review of PR 1062, Important 4): a Quiver hoard of one row, one bundle of the pack's
    // arrows, ten to a bundle. A single bundled row sends ten pieces, so its Give… opens the count sheet, not "One
    // thing". Invented.
    if (new URLSearchParams(window.location.search).get('kg6') === 'bundle') {
      const wreckData = spots[1] as unknown as { hoards: unknown[]; treasure: unknown[] };
      wreckData.hoards.push({ name: 'Quiver', text: 'A quiver of reed arrows, dry under an oilskin.' });
      wreckData.treasure.push({ text: 'A quiver of reed arrows', itemId: 'reed-arrow', qty: 1, hoard: 'Quiver' });
      world.tables.library_entries.push({ id: 'entry-reed-arrow', pack_id: 'pack-reed', kind: 'item', pack_entry_id: 'reed-arrow', name: 'Arrow', data: { id: 'reed-arrow', name: 'Arrow', category: 'gear', bundle: 10 } });
    }
    // &magicItem (#1674; page 97, 97-G30 and 97-G31): the frame's dagger with its rows, and its lantern. Invented.
    const magicItem = new URLSearchParams(window.location.search).get('magicItem');
    if (magicItem) {
      const messy = magicItem === 'messy';
      const long = 'Whoever holds it at low water hears the ferrymen of the Outer Bar call the count of the drowned, from 0 to 999, and may ask them one question before the tide turns. ';
      const runes = Array.from({ length: 9 }, (_, at) => ({ id: `rune-${at}`, lead: `Rune ${at + 1}`, text: at === 0 ? long.repeat(2).trim() : 'It glows at the turn of the tide.' }));
      (spots[1] as unknown as { treasure: unknown[] }).treasure.push(
        {
          text: messy ? 'Green glass dagger in a sharkskin sheath with a cracked bone clasp' : 'Green glass dagger',
          itemId: 'reed-tideglass',
          magicItem: {
            name: messy ? 'Tideglass of the Nine Drowned Wardens and the Long Sedge Bell' : 'Tideglass dagger',
            properties: [
              { id: 'keen', lead: 'Keen', text: '+1 to hit and damage.' },
              { id: 'gill-breath', lead: 'Gill-breath', text: 'Once a day, the holder breathes water for one turn.' },
              { id: 'curse', lead: 'Curse', text: 'The holder can never swim. In deep water they sink like a stone.' },
              ...(messy ? runes : []),
            ],
          },
        },
        { text: 'Drowned lantern', itemId: 'reed-drowned-lantern' },
      );
      for (const [id, name, description] of [
        ['reed-tideglass', 'Glass dagger', 'A blade of cloudy green glass, cold to the touch.'],
        ['reed-drowned-lantern', 'Drowned lantern', 'Burns under water for one hour a day. While lit, no one within 10 ft can drown.'],
      ] as const)
        world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'gear', description } });
    }
    // &fx2=messy (fixes loop FX2, #656; page 67, 67-11 B's overflow): a hoard whose name is 44 letters long beside its
    // Give…, of iron nails ×999. Invented.
    if (new URLSearchParams(window.location.search).get('fx2') === 'messy') {
      const wreckData = spots[1] as unknown as { hoards: unknown[]; treasure: unknown[] };
      const name = 'Strongbox of the Drowned Wardens of Saltwick';
      wreckData.hoards.push({ name, text: 'A keg of iron nails, rusted to one lump, and a ledger nobody can read.' });
      wreckData.treasure.push({ text: 'Iron nail', qty: 999, hoard: name });
    }
    // &details (spec scene-pack, piece B, #205; page 44, DT1, DT2): pieces that name creatures and a thing, a creature
    // no piece shows, Old Harl who lives here on the Ferryman's block (`own`: a block of his own), the book's text.
    // `messy`: long names, ×999 and a creature no attached pack has. Invented.
    const details = new URLSearchParams(window.location.search).get('details');
    if (details) {
      const messy = details === 'messy';
      const fx1Flag = new URLSearchParams(window.location.search).get('fx1');
      const fx1 = fx1Flag === '1' || fx1Flag === 'messy';
      const fx1Messy = fx1Flag === 'messy';
      const longFerry = 'Ferryman of the Nine Drowned Tides and the Long Sedge Causeway';
      // &ownHp=1|messy (#2010, chp-1; #2096): the crabs are two entries with hit points of their own (9; 4 and 4), and the
      // eels two groups that the pack marks apart, of one size. `messy`: 31 crabs, each with its number. `mixed` (chp-3,
      // chp-4): the second crab entry has no number, and a third is a dice count with its own.
      const ownHp = new URLSearchParams(window.location.search).get('ownHp');
      // &groupNotes=1|long|said with &ownHp (#2693; 108-3, 108-3b): each group of eels has a note that tells it from the other;
      // `said`: and the eel has words of its own.
      const groupNotes = new URLSearchParams(window.location.search).get('groupNotes');
      const notes = groupNotes === 'long' ? ['by day, under the jetty', 'at night, in the flooded hold when the tide is out'] : ['by day', 'at night'];
      Object.assign(spots[1]!, {
        contents: [
          { statBlockId: 'reed-ferryman', count: messy ? 999 : 3, appearance: 'Three men sleep under the sailcloth, a boat hook beside them.' },
          { statBlockId: 'reed-mud-crab', count: ownHp ? 1 : 4, appearance: 'Black water to the knee. Something moves in it.', ...(ownHp && { hp: 9 }) },
          ...(ownHp ? [{ statBlockId: 'reed-mud-crab', count: ownHp === 'messy' ? 30 : 2, ...(ownHp !== 'mixed' && { hp: ownHp === 'messy' ? 104 : 4 }) }] : []),
          ...(ownHp === 'mixed' ? [{ statBlockId: 'reed-mud-crab', count: '1d4', hp: 6 }] : []),
          ...(ownHp ? ['by-day', 'by-night'].map((id, i) => ({ id, statBlockId: 'reed-eel', count: 2, ...(groupNotes && { note: notes[i] }) })) : [{ statBlockId: 'reed-eel', count: 1 }]),
          ...(messy ? [{ statBlockId: 'reed-no-such-beast', count: 2, appearance: 'Something big turns over in the silt.' }] : []),
        ],
        // The book as the pieces say it, then lines no piece says: the fold keeps every block whole (bk-1), over its rows.
        gm: {
          text: {
            blocks: [
              { p: 'A cog on her side on the bar, decks awash, her mast showing at every tide.' },
              { lead: 'Hold', text: 'Black water to the knee. Something moves in it.' },
              { lead: 'Sailcloth', text: 'Three men sleep under the sailcloth, a boat hook beside them.' },
              { list: ['Wants: the wreck stripped before the tide turns.', 'Fears: Old Harl at dusk.'] },
              { source: 'p. 41' },
            ],
          },
        },
      });
      // With &sf8 (44-5 B, 44-7): the Crate's lamp oil and the Bronze ring are the pack's items, carried on their hoard's
      // pieces; without it, a crate of its own.
      const treasure = (spots[1] as unknown as { treasure: Record<string, unknown>[] }).treasure;
      const sf8Oil = treasure.find((t) => t.hoard === 'Crate');
      if (sf8Oil) {
        sf8Oil.itemId = 'reed-lamp-oil';
        treasure.find((t) => t.hoard === 'Bronze ring')!.itemId = 'reed-bronze-ring';
      } else if (fx1) {
        (spots[1] as unknown as { hoards: unknown[] }).hoards.push({ name: 'Crate', text: 'Six flasks of marsh-fire, stoppered with wax.' });
        treasure.push({ text: 'Lamp oil.', qty: fx1Messy ? 999 : 12, itemId: 'reed-lamp-oil' }, { text: 'Flask of marsh-fire', qty: 6, hoard: 'Crate', itemId: 'reed-marsh-fire' });
      } else treasure.push({ text: 'Eight flasks of lamp oil, dry, in a crate.', itemId: 'reed-lamp-oil' });
      const level = (l: string, a: string, hp: string, attacks: string, speed: string, morale: string) => ({ fields: { Level: l, Armour: a, Attacks: attacks, Speed: speed, Morale: morale }, hp, hpAverage: 3 });
      for (const [kind, id, name, data] of [
        ['statBlock', 'reed-ferryman', messy ? longFerry : 'Ferryman', level('1', '9', '1d6', 'Boat hook (+0, 1d6)', '40', '7')],
        ['statBlock', 'reed-mud-crab', 'Mud crab', level('1', '8', '1d8', 'Pinch (+0, 1d4)', '20', '6')],
        ['statBlock', 'reed-eel', 'Eel', { ...level('2', '7', '2d8', 'Bite (+1, 1d6)', '30', '8'), ...(groupNotes === 'said' && { description: 'A long grey fish with teeth like needles.' }) }],
        ['statBlock', 'reed-old-harl-stats', 'Old Harl', level('2', '8', '2d6', 'Boat hook (+1, 1d6)', '40', '9')],
        ['item', 'reed-lamp-oil', 'Lamp oil', { description: 'One flask fills a lantern once. Thrown and lit, it burns where it lands.' }],
        ['item', 'reed-bronze-ring', 'Bronze ring', { description: 'A plain band of old bronze.' }],
        [
          'item',
          'reed-marsh-fire',
          fx1Messy ? 'Stoppered Flask of Green Marsh-fire from the Drowned Stills of Saltwick' : 'Flask of marsh-fire',
          {
            weapon: { damage: '1d8', range: '10 / 30 / 50 ft', qualities: ['Thrown'], magicBonus: fx1Messy ? 999 : 1 },
            notes: fx1Messy
              ? 'Thrown and lit, it bursts where it lands and burns for two rounds; water does not put it out, and anyone standing in the burning ground at the start of their turn takes the damage again until they leave it or the fire dies.'
              : 'Thrown and lit, it bursts where it lands and burns for two rounds.',
          },
        ],
        ['npc', 'reed-old-harl', 'Old Harl', { role: 'a ferryman', locationId: 'the-wreck', statBlockId: details === 'own' ? 'reed-old-harl-stats' : 'reed-ferryman', playerView: { description: 'Works the ferry at the jetty.' } }],
      ] as const)
        world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name, ...data } });
      // &eb5=1|messy (EB5, #802; 69-14 B and D): the hold's creature, a find and Old Harl's block named from the setting
      // (River Rules, "river-rules:…"), the hold's line with its own hit points (9; messy: a long name, ×999 and 999),
      // and a Loft whose creature is of a pack not attached (no row). Invented.
      const eb5 = new URLSearchParams(window.location.search).get('eb5');
      if (eb5 === '1' || eb5 === 'messy') {
        const eb5Messy = eb5 === 'messy';
        const wreckData = spots[1] as unknown as { contents: Record<string, unknown>[]; treasure: Record<string, unknown>[] };
        wreckData.contents[1] = { statBlockRef: 'river-rules:bar-lurker', count: eb5Messy ? 999 : 1, hp: eb5Messy ? 999 : 9, appearance: 'Black water to the knee. Something moves in it.' };
        wreckData.contents.push({ statBlockRef: 'farshore:rag-nester', appearance: 'The loft: a nest of rags. Its maker is out.' });
        wreckData.treasure.push({ text: 'A coil of tarred rope, dry.', itemRef: 'river-rules:river-rope' });
        world.tables.library_entries.push(
          { id: 'entry-river-bar-lurker', pack_id: 'pack-river', kind: 'statBlock', pack_entry_id: 'bar-lurker', name: eb5Messy ? 'Bar lurker of the Outer Sands and the Drowned Bell' : 'Bar lurker', data: { id: 'bar-lurker', name: 'Bar lurker', ...level('2', '7', '2d8', 'Bite (+1, 1d6)', '60 swimming', '8') } },
          { id: 'entry-river-rope', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'river-rope', name: 'Tarred rope', data: { id: 'river-rope', name: 'Tarred rope', weight: 2, description: 'Fifty feet, tarred against the wet.' } },
        );
        const harl = world.tables.library_entries.find((e) => e.id === 'entry-reed-old-harl')!;
        const { statBlockId: _own, ...harlData } = harl.data as Record<string, unknown>;
        void _own;
        harl.data = { ...harlData, statBlockRef: 'river-rules:bar-lurker' };
      }
    }
  }
  // &dungeon=1|long with spot (DT6, #952; frame 82-1): the expedition's mode is a dungeon's (`forArea`, a turn's distance,
  // an encounter check every 2 turns on d8), the setting has the four common player actions, and the jetty is a
  // numbered room with read-aloud words and one creature, three bog lurkers ("Start encounter: Bog lurker ×3"). `long`:
  // the room named in 45 letters. Use with &session=running for the band's Next turn, and &check=none so the setting's
  // check is the one on the tile (else the harbour's own, on every move, stands in).
  const dungeonFlag = placePageFlag === 'spot' ? new URLSearchParams(window.location.search).get('dungeon') : null;
  if (dungeonFlag === '1' || dungeonFlag === 'long' || dungeonFlag === 'drawn') {
    // No load tracked here, so every character moves at the setting's speed (120) and the map's foot shows its feet,
    // "120 of 120 ft left" (review of #973, Important 2).
    const own = world.tables.campaigns.find((c) => c.id === campaign)!;
    own.settings = { ...(own.settings as Record<string, unknown>), encumbrance: { mode: 'none' } };
    world.tables.library_entries.push({
      id: 'entry-fen-delve',
      pack_id: 'pack-fen',
      kind: 'rulesSet',
      pack_entry_id: 'fen-delve',
      name: 'Fen delving',
      data: {
        id: 'fen-delve',
        name: 'Fen delving',
        defaultSpeed: 120,
        exploration: {
          modes: [
            {
              id: 'dungeon',
              name: 'Dungeon',
              forArea: 'dungeon',
              step: { value: 1, unit: 'turn' },
              procedure: [],
              movement: { kind: 'perStep', formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' },
              checks: [{ id: 'wandering', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd8', on: [1] }, onHit: { tableId: 'on-the-water' } }],
            },
          ],
          playerActions: [
            { id: 'search', name: 'Search', group: 'Searching', chance: { die: 'd8', on: [1, 2] } },
            { id: 'listen', name: 'Listen', group: 'Doors', chance: { die: 'd6', on: [1] } },
            { id: 'find-traps', name: 'Find traps', group: 'Searching', chance: { die: 'd6', on: [1] } },
            { id: 'force', name: 'Force a door', group: 'Doors', chance: { die: 'd6', on: [1, 2] } },
          ],
        },
      },
    });
    world.tables.library_entries.push({ id: 'entry-reed-bog-lurker', pack_id: 'pack-reed', kind: 'statBlock', pack_entry_id: 'reed-bog-lurker', name: 'Bog lurker', data: { id: 'reed-bog-lurker', name: 'Bog lurker' } });
    Object.assign(spots[0]!, {
      ...(dungeonFlag === 'long' ? { name: 'The Flooded Gatehouses of the Drowned Wardens' } : {}), // words: names
      // The pack's mark (SB1): a room whose Area goes by another method is a Dungeon's only when marked.
      exploration: 'dungeon',
      playerView: { text: 'The corridor runs east from the gate hall. Water drips from the vault; somewhere ahead, iron scrapes on stone.' },
      gm: { text: { blocks: [{ id: 'corridor', aloud: true, p: 'The corridor runs east from the gate hall. Water drips from the vault; somewhere ahead, iron scrapes on stone.' }] } },
      contents: [{ statBlockId: 'reed-bog-lurker', count: 3, appearance: 'Three grey humps in the water, breathing.' }],
      treasure: [],
    });
  }
  // &bookRows=1|folds|long with spot (#1671; 97-G1, 97-H2): the jetty's book text marked for the Scene; `folds` with headings (#2038; page 102), `long` its messy one;
  // `pictures`, `picturesLong`: the last two with pictures in their text (#2043).
  const bookRowsFlag = new URLSearchParams(window.location.search).get('bookRows');
  if (bookRowsFlag && Object.hasOwn(BOOK_PLACES, bookRowsFlag)) {
    // &traps=1 (#1697; 97-G70 to 97-G75): the jetty's traps too, the messy one's, or a heading of the folds; with &caught=1, whom they catch.
    const picked = bookRowsFlag as keyof typeof BOOK_PLACES;
    const { place, entries: booked } = new URLSearchParams(window.location.search).has('traps') ? withTraps(picked) : BOOK_PLACES[picked];
    // &heldMagic=1|messy with bookRows (97-G31 on a person's sheet): the person there carries a magic dagger with its rows.
    const heldMagic = new URLSearchParams(window.location.search).get('heldMagic');
    const entries = heldMagic ? withHeldMagic(booked, heldMagic === 'messy') : booked;
    Object.assign(spots[0]!, place);
    // &caught=1|ten with bookRows=1 (#1912; 97-G33): Slick planks asks "Who slipped?" of the party and of a hireling and
    // an animal with it; `ten`, ten of them with long names, a rule that takes hit points, its words long.
    const caught = new URLSearchParams(window.location.search).get('caught');
    if (caught === 'ten') Object.assign(spots[0]!, { rules: [{ id: 'slick-planks', name: 'Slick planks', text: 'Anyone who runs on the jetty saves or slides into the water.', hits: LONG_HITS }] });
    const others = caught === 'ten' ? [['Bartholomew Reedwater-Finch of the Lower Fens', 'pc'], ['Saltmarshwatchtowerstairsofthedrownedwarden', 'hireling'], ['Dell', 'hireling'], ['Old Mother Heronfoot’s second-best mule', 'animal']] : caught ? [['Dell', 'hireling'], ['Mutt', 'animal']] : [];
    for (const [name, kind] of others) {
      const id = world.addCharacter(campaign, name!, { ownerId: jo, approval: 'approved' });
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { kind, hp_current: 4, hp_max: 4 });
    }
    // The sheet's failed read: from now on who is in which group can't be read, or can again.
    if (caught) (window as unknown as { __partyUnread: (on: boolean) => void }).__partyUnread = (on) => world.failTable('party_group_members', on ? 'Failed to fetch' : null);
    // `rest` (#1954): as `1`, and the rule's condition lasts until a rest.
    const untilRest = (kind: string) => (caught === 'rest' && kind === 'condition' ? { duration: { value: 1, unit: 'rest' } } : {});
    for (const { kind, id, name, data } of entries) world.tables.library_entries.push({ id: `entry-reed-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name, ...data, ...untilRest(kind) } });
    // The creature's picture, kept with the pack (#1673; 97-G32); `&picture=missing`: its file isn't there.
    if (new URLSearchParams(window.location.search).get('picture') !== 'missing') {
      world.signInAs(gm);
      await world.db.storage.from('pack-files').upload('pack-reed/art-crab', await (await import('./shownPictures.ts')).crabPng());
    }
    // The pictures of the place's text (#2043), kept with the pack; the one that `pictures` names and has no drawing of has no file.
    if (bookRowsFlag.startsWith('pictures')) {
      const { PLACE_PICTURE_SVGS, pngOf } = await import('./shownPictures.ts');
      world.signInAs(gm);
      for (const [id, svg] of Object.entries(PLACE_PICTURE_SVGS)) await world.db.storage.from('pack-files').upload(`pack-reed/${id}`, await pngOf(svg));
    }
  }
  const nameOf = (kind: string, id: string) => world.tables.library_entries.find((e) => e.kind === kind && e.pack_entry_id === id)?.name as string | undefined;
  for (const spot of spots) if (!(bookRowsFlag && spot === spots[0])) markPlace(spot, nameOf);
  // &areas=1 with &kinds=p2p (#1676; page 97, 97-G35, 97-G36): four more Areas beside the harbour, lettered as its map is,
  // the first with two Locations; in the harbour the numbers 10 and 999 and a Location with none. Invented.
  const more =
    new URLSearchParams(window.location.search).get('areas') === '1'
      ? [
          { id: 'saltmarsh', key: 'E', name: 'Saltmarsh', type: 'area', parentId: 'saltwick-island' },
          { id: 'old-lighthouse', key: 'D', name: 'The Old Lighthouse', type: 'area', parentId: 'saltwick-island' },
          { id: 'smugglers-caves', key: 'C', name: 'Smugglers’ Caves', type: 'area', parentId: 'saltwick-island' },
          { id: 'gull-cliffs', key: 'B', name: 'Gull Cliffs', type: 'area', parentId: 'saltwick-island' },
          { id: 'cliff-ledge', key: '2', name: 'The ledge', type: 'location', parentId: 'gull-cliffs' },
          { id: 'cliff-foot', key: '1', name: 'The cliff foot', type: 'location', parentId: 'gull-cliffs' },
          { id: 'far-buoy', key: '999', name: 'The far buoy', type: 'location', parentId: 'drowned-harbour' },
          { id: 'sunken-bell', key: '10', name: 'Sunken bell', type: 'location', parentId: 'drowned-harbour' },
          { id: 'eel-pool', name: 'Eel pool', type: 'location', parentId: 'drowned-harbour' },
        ]
      : [];
  if (more.length > 0) Object.assign(harbour, { key: 'A' });
  for (const data of [island, harbour, ...spots, ...more]) world.tables.library_entries.push({ id: `entry-reed-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  for (const t of [
    { id: 'tide-left', name: 'What the tide left', die: 'd6', rows: [{ min: 1, max: 6, result: 'A drowned lantern' }] },
    ...(new URLSearchParams(window.location.search).get('check') === 'table'
      ? [
          {
            id: 'harbour-encounters',
            name: 'Harbour encounters',
            die: 'd6',
            rows: [
              { min: 1, max: 1, result: 'Two tide crabs, hungry' },
              { min: 2, max: 2, result: '1d4 smugglers with a hooded lantern, who say they are looking for a lost boat and are not' },
              { min: 3, max: 3, result: 'A harbour watch patrol of 1d6' },
              { min: 4, max: 4, result: 'A flock of shrieking gulls' },
              { min: 5, max: 5, result: 'Bog lurkers' },
              { min: 6, max: 6, result: 'Something on the water', tableId: 'on-the-water' },
            ],
          },
        ]
      : []),
    ...(new URLSearchParams(window.location.search).get('check') === 'resolved'
      ? [
          {
            id: 'harbour-encounters',
            name: 'Harbour encounters',
            die: 'd20',
            description: 'Roll 1d20 for an encounter each time the party rows to a new [[mark:i|Location]].',
            rows: [
              ...['A cold mist', '[[mark:b|Two tide crabs]], hungry', 'A flock of shrieking gulls', 'A harbour watch patrol of 1d6, who ask for [[mark:u|a pass]]', 'An empty skiff', 'A bell under the water'].map((result, i) => ({ min: i + 1, max: i + 1, result })),
              { min: 7, max: 7, result: '1d4 smugglers with a hooded lantern, who say they are looking for a lost boat and are not' },
              ...['A drowned lantern', 'Oars in the dark', 'A raft of weed'].map((result, i) => ({ min: i + 8, max: i + 8, result })),
              { min: 11, max: 12, result: '[[mark:b|Bog lurkers]] under the jetty, with a net', note: 'They let go of anyone who sings.' },
              ...['A seal', 'Rain', 'A ship’s cat', 'The Harbourmaster’s launch', 'Lamp oil on the water', 'A chain across the gap'].map((result, i) => ({ min: i + 13, max: i + 13, result })),
              { min: 19, max: 19, result: 'Something on the water', tableId: 'on-the-water' },
              { min: 20, max: 20, result: 'Nothing at all' },
            ],
          },
        ]
      : []),
    // &check=regions (#2434): the wreck's two regions, each with its table; `regions-lost` without the second; `regions-long`
    // with long names.
    ...(regionsFlag
      ? [
          { id: 'marsh-beasts', name: regionsFlag === 'regions-long' ? 'Beasts of the Drowned Marches below the Old Lantern' : 'Marsh beasts', die: 'd6', rows: [{ min: 1, max: 3, result: 'Two tide crabs, hungry' }, { min: 4, max: 6, result: 'A flock of shrieking gulls' }] },
          ...(regionsFlag === 'regions-lost' ? [] : [{ id: 'hill-beasts', name: regionsFlag === 'regions-long' ? 'Beasts of the Hill Country above Saltwick Quay' : 'Hill beasts', die: 'd8', rows: [{ min: 1, max: 5, result: 'A lean grey dog and her pups' }, { min: 6, max: 8, result: 'A shepherd, lost' }] }]),
        ]
      : []),
    { id: 'on-the-water', name: 'On the water', die: 'd8', description: 'The harbour’s encounters.', rows: [{ min: 1, max: 8, result: 'Bog lurkers' }] },
  ])
    world.tables.library_entries.push({ id: `entry-reed-${t.id}`, pack_id: 'pack-reed', kind: 'table', pack_entry_id: t.id, name: t.name, data: t });
  if (regionsFlag) {
    Object.assign(spots[1]!, { encounterCheck: { tableRef: 'pack-reed:marsh-beasts', alsoTableRefs: ['pack-reed:hill-beasts'] } });
    world.tables.library_entries.push({
      id: 'entry-reed-regions', pack_id: 'pack-reed', kind: 'rulesSet', pack_entry_id: 'reed-regions', name: 'Reed regions',
      data: {
        id: 'reed-regions', name: 'Reed regions',
        wildEncounters: { regionalTables: { marsh: 'marsh-beasts', hills: 'hill-beasts' } },
        exploration: { modes: [{ id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, procedure: [{ id: 'wander', name: 'Wandering beasts', icon: 'monster', kind: 'check', checkId: 'wander' }], checks: [{ id: 'wander', name: 'Wandering beasts', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { regionTables: true } }] }] },
      },
    });
  }
  // &check=table (#1678; 97-G14 to 97-G18): the setting's words for each step of an encounter too, its reaction table and
  // the modifier its rows take, with Charm scores for the caller (Wren) and Ash.
  if (new URLSearchParams(window.location.search).get('check') === 'table') {
    const fen = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
    fen('table', 'fen-reaction', 'Reaction', {
      die: '2d8',
      rows: [
        { min: 2, max: 4, result: 'Hostile', meaning: 'Attacks, or drives the party off' },
        { min: 5, max: 7, result: 'Wary', meaning: 'Keeps its distance; may talk' },
        { min: 8, max: 10, result: 'Neutral', meaning: 'Waits to see what the party does' },
        { min: 11, max: 13, result: 'Curious', meaning: 'Comes closer; will trade words' },
        { min: 14, max: 16, result: 'Friendly', meaning: 'Offers help or company' },
      ],
    });
    fen('hook', 'fen-fill-charm', 'Charm modifiers', { kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers', target: 'abilityModifiers' });
    fen('rulesSet', 'fen-meetings', 'Fen meetings', {
      abilities: [{ key: 'CHARM', name: 'Charm' }],
      abilityModifiers: { CHARM: [{ range: '3-8', parley: -1 }, { range: '9-12', parley: 0 }, { range: '13-18', parley: 1 }] },
      exploration: { modes: [{ id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, distanceRoll: '1d6 * 10', distanceRollSurprised: '1d4 * 10' }] },
      encounterSequence: [
        { id: 'surprise', kind: 'surprise', name: 'Surprise', source: 'Fen Rules, p. 41', text: { blocks: [{ p: 'Roll 1d10 for each side.' }, { p: 'On 1 to 3 that side is surprised, and may not act for one round.' }] } }, // words: names
        { id: 'distance', kind: 'distance', name: 'Encounter distance', source: 'Fen Rules, p. 41', text: 'In a dungeon 1d6 × 10 feet, outdoors 4d6 × 10 yards.' }, // words: names
        { id: 'initiative', kind: 'initiative', name: 'Initiative', source: 'Fen Rules, p. 42', text: { blocks: [{ p: 'Roll 1d8 for each side.' }, { lead: 'Higher.', text: 'That side acts first.' }, { lead: 'Tie.', text: 'Both sides act at once.' }] } }, // words: names
        { id: 'reaction', kind: 'actions', name: 'Reaction', source: 'Fen Rules, p. 42', tableId: 'fen-reaction', modifier: { column: 'parley' }, text: { blocks: [{ p: 'Roll 2d8 for how they take to you.' }, { p: 'The one with the most Charm speaks for the party. Add their modifier to the roll.' }, { lead: 'Other.', text: 'A gift offered: +1. Weapons drawn: −1.' }] } }, // words: names
      ],
    });
    for (const [id, charm] of [[wren, 11], [ash, 15]] as const) {
      const actor = world.tables.actors.find((a) => a.id === id)!;
      actor.fields = { ...((actor.fields as Record<string, unknown> | null) ?? {}), CHARM: charm };
      actor.classes = [{ classRef: 'lantern-warden', level: 1, xp: 0 }];
    }
    const own = world.tables.campaigns.find((c) => c.id === campaign)!;
    own.settings = { ...((own.settings as Record<string, unknown> | null) ?? {}), caller: wren };
  }
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { loadGroupPlaces, setPlace, showPiece } = await import('../modules/expedition/placePlay.ts');
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  // The band's session states (plan dec-9-the-whole-scene S9, page 16 T1 and T3b): &session=running starts a session
  // before the expedition; &session=paused ends it again. Without it, no session has been played ("No session yet").
  // &daylight=1 (the whole Scene's S16; page 16, T8a): the setting gives daylight from 06:00 to 18:00 and the clock
  // stands at 16:00 on day 1, so the band's date line carries what is left of the light ("2 hours of light left.").
  // &hour=<n> with it stands the clock at that hour instead (#2357: 20 is night); with &outdoors=1 the walk then goes by
  // the hour, or by &hours=<n> of them ("Next 4 hours").
  if (new URLSearchParams(window.location.search).get('daylight') === '1') {
    world.tables.library_entries.push({ id: 'entry-fen-daylight', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-daylight', name: 'Fen daylight', data: { id: 'fen-daylight', name: 'Fen daylight', daylight: { sunrise: '06:00', sunset: '18:00' } } });
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = Number(new URLSearchParams(window.location.search).get('hour') ?? 16) * HOUR;
    // The date line's light is the sun's (the setting's daylight and the clock); the Light fact is the party's own,
    // and a turn mode is dark with nobody's light lit. So the party carries a lit torch here: without one the band said
    // "2 hours of light left." beside "No light" (the approval's fix 1, 2026-11-18: the fixture, not the readers).
    world.tables.inventory_lines.push({ id: 'line-daylight-torch', campaign_id: campaign, actor_id: ash, location_id: null, name: 'Torches', category: 'light', qty: 3, stack: 10, approval: 'approved', item_data: { lightTypeId: 'torch' }, source_entry_id: null, version: 1 });
    await world.db.rpc('light_light' as never, { actor: ash, line: 'line-daylight-torch', light_type: 'torch', light_name: 'Torch', burn_seconds: 3600, warn_seconds: 600, consumed: true, fuel_item: null } as never);
  }
  // &activities=1 (P6 of plan dec-9-the-players-scene; mc-45a): the setting's common player actions, three with rule text
  // (the last in two paragraphs, with a source) and one without. The players' Scene lists none of them (#1688, #1691).
  if (new URLSearchParams(window.location.search).get('activities') === '1') {
    const playerActions = [
      { id: 'search', name: 'Search', group: 'Searching', text: 'One character searches a part of the room for a turn.' },
      { id: 'listen', name: 'Listen', group: 'Doors', text: 'Hold still at a door and listen for what is behind it.' },
      { id: 'shout', name: 'Shout', group: 'Noise' },
      { id: 'force', name: 'Force a door', group: 'Doors', text: 'A stuck or barred door may be forced by one character at a time.\n\nEach try takes a turn and is loud.', source: 'Fen Rules, p. 88' },
    ];
    world.tables.library_entries.push({ id: 'entry-fen-actions', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-actions', name: 'Fen actions', data: { id: 'fen-actions', name: 'Fen actions', exploration: { playerActions } } });
  }
  const sessionFlag = new URLSearchParams(window.location.search).get('session');
  if (sessionFlag === 'running' || sessionFlag === 'paused') {
    const session = (await world.db.rpc('start_session' as never, { campaign } as never)) as unknown as { data: { id: string; version: number } | null };
    if (sessionFlag === 'paused' && session.data) await world.db.rpc('end_session' as never, { session: session.data.id, seen_version: session.data.version } as never);
  }
  // &lights=low (92-5; review Important 7): Wren's rushlight lit with two turns left, so the GM's "!" holds the light's
  // item "Rushlight: Wren’s goes out next turn".
  if (new URLSearchParams(window.location.search).get('lights') === 'low') {
    await world.db.rpc('light_light' as never, { actor: wren, line: 'line-rushlights', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 1200, warn_seconds: 600, consumed: true, fuel_item: null } as never);
  }
  // &caller=1 (sl-1, #914): Wren, Sam's, is the caller, so a player's Move on sends the ask; &caller=other: Ash is, so
  // Sam's tap names the caller (81-3 B; review of PR 1056, finding 4).
  const callerFlag = new URLSearchParams(window.location.search).get('caller');
  if (callerFlag === '1' || callerFlag === 'other') {
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    row.settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), caller: callerFlag === 'other' ? ash : wren };
  }
  // &party=five (S12, the marching order as circles): five in the party, in two ranks; Ash's statuses as above, Tam
  // Exhausted ×2, Pell's hit points not set (— of 9), and Wren the caller (the campaign's settings, clr-1).
  if (new URLSearchParams(window.location.search).get('party') === 'five') {
    const more = [
      ['Tam', 11, 11],
      ['Bram the Lamplighter of the Lower Sluices', 4, 14],
      ['Pell', null, 9],
    ] as const;
    const ids = more.map(([name, now, most]) => {
      const id = world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' });
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: now, hp_max: most });
      return id;
    });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 6, hp_max: 8 });
    Object.assign(world.tables.actors.find((a) => a.id === ash)!, { hp_current: 9, hp_max: 12 });
    // &bonus=1 (pp-33, #637; page 66, 66-C6): Ash holds +4 bonus hit points and the long-named Bram +999, said under
    // the circles' small bars.
    if (new URLSearchParams(window.location.search).get('bonus') === '1') {
      Object.assign(world.tables.actors.find((a) => a.id === ash)!, { bonus_hp: 4, bonus_hp_source: { name: 'Moss hide' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
      Object.assign(world.tables.actors.find((a) => a.id === ids[1])!, { bonus_hp: 999, bonus_hp_source: { name: 'Moss hide' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
    }
    // Tam's status carries a symbol of the approved set (T10 draws Exhausted with the stone); Ash's typed ones have none,
    // so they show the Status ring's letter fallback.
    status('status-tam', { actor_id: ids[0], name: 'Exhausted', icon: 'stone', stacks: 2, stacking: true });
    world.tables.marching_orders.push({ id: 'marching-five', campaign_id: campaign, group_number: 1, rows: [[ash, wren], [ids[0]!, ids[1]!, ids[2]!]], presets: [], last_preset: null, locked: false, version: 1 });
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    row.settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), caller: wren };
    // Wren carries a lit rushlight: the ring, the halo, the badge and "One light lit" show.
    world.tables.inventory_lines.push({ id: 'line-five-rush', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Rushlights', category: 'light', qty: 2, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
    await world.db.rpc('light_light' as never, { actor: wren, line: 'line-five-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 3600, warn_seconds: 600, consumed: true, fuel_item: null } as never);
  }
  // &party=eight (P8 of plan dec-9-the-players-scene; page 18, PL10's messy data): eight in four ranks of two, a long
  // name, 0 of 12, 40 of 40, and 999 of 999 (the bar PL10's lead found running off the card when drawn by hand).
  if (new URLSearchParams(window.location.search).get('party') === 'eight') {
    const more = [
      ['Tam', 4, 4],
      ['Bram', 11, 11],
      ['Fenna of the Long Causeway', 0, 12],
      ['Moss', 40, 40],
      ['Old Sedge', 3, 21],
      ['Pip', 999, 999],
    ] as const;
    const ids = more.map(([name, now, most]) => {
      const id = world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' });
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: now, hp_max: most });
      return id;
    });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 9, hp_max: 14 });
    Object.assign(world.tables.actors.find((a) => a.id === ash)!, { hp_current: 6, hp_max: 8 });
    world.tables.marching_orders.push({ id: 'marching-eight', campaign_id: campaign, group_number: 1, rows: [[ash, wren], [ids[0]!, ids[1]!], [ids[2]!, ids[3]!], [ids[4]!, ids[5]!]], presets: [], last_preset: null, locked: false, version: 1 });
  }
  // &party=six (LA-T7 #899; la-13, frame 79-12): the usual table of six in three ranks, Wren and Tam at the front, Ash
  // alone, then Pell, Orrin and Briar; Wren's rushlight lit. &ranks=single puts each of the six in a rank of their own
  // (the phone's wrap, a departure the frame did not draw); &ranks=four, four ranks (93-P9: one line at 375).
  if (new URLSearchParams(window.location.search).get('party') === 'six') {
    const more = [
      ['Tam', 9, 9],
      ['Orrin', 6, 11],
      ['Pell', 3, 9],
      ['Briar', 7, 10],
    ] as const;
    const ids = more.map(([name, now, most]) => {
      const id = world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' });
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: now, hp_max: most });
      return id;
    });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 14, hp_max: 18 });
    Object.assign(world.tables.actors.find((a) => a.id === ash)!, { hp_current: 12, hp_max: 12 });
    const [tam, orrin, pell, briar] = ids as [string, string, string, string];
    const ranksFlag = new URLSearchParams(window.location.search).get('ranks');
    const rows = ranksFlag === 'single' ? [[wren], [tam], [ash], [pell], [orrin], [briar]] : ranksFlag === 'four' ? [[wren, tam], [ash], [pell, orrin], [briar]] : [[wren, tam], [ash], [pell, orrin, briar]];
    world.tables.marching_orders.push({ id: 'marching-six', campaign_id: campaign, group_number: 1, rows, presets: [], last_preset: null, locked: false, version: 1 });
    world.tables.inventory_lines.push({ id: 'line-six-rush', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Rushlights', category: 'light', qty: 2, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
    await world.db.rpc('light_light' as never, { actor: wren, line: 'line-six-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 3600, warn_seconds: 600, consumed: true, fuel_item: null } as never);
  }
  // &party=names (FX2-16, item 21; page 72, D1 and P4): page 72's marching order. Rank one: Ash and a 45-letter name,
  // carrying the lit rushlight; rank two: Tam (Exhausted ×2), Old Mother Heronfoot at 0 of 999, and Pell.
  if (new URLSearchParams(window.location.search).get('party') === 'names') {
    const more = [
      ['Bartholomew Reedwater-Finch of the Lower Fens', 19, 22],
      ['Tam', 11, 11],
      ['Old Mother Heronfoot', 0, 999],
      ['Pell', 4, 9],
    ] as const;
    const ids = more.map(([name, now, most]) => {
      const id = world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' });
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: now, hp_max: most });
      return id;
    });
    Object.assign(world.tables.actors.find((a) => a.id === ash)!, { hp_current: 9, hp_max: 12 });
    // Wren, not placed, walks in a rank of her own at the rear.
    world.tables.marching_orders.push({ id: 'marching-names', campaign_id: campaign, group_number: 1, rows: [[ash, ids[0]!], [ids[1]!, ids[2]!, ids[3]!]], presets: [], last_preset: null, locked: false, version: 1 });
    status('status-names-tam', { actor_id: ids[1], name: 'Exhausted', icon: 'stone', stacks: 2, stacking: true });
    world.tables.inventory_lines.push({ id: 'line-names-rush', campaign_id: campaign, actor_id: ids[0], location_id: null, name: 'Rushlights', category: 'light', qty: 2, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
    await world.db.rpc('light_light' as never, { actor: ids[0], line: 'line-names-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 3600, warn_seconds: 600, consumed: true, fuel_item: null } as never);
  }
  // The party's lights on the GM's Scene, in the marching order (#2357; tests/layout/gp5Light.spec.ts), each light's row
  // written as the database keeps it, at the clock now (a turn is 10 minutes):
  //   &lights=party (with &party=six, 93-21p): Wren's rushlight as &party=six lights it, Tam's reed lamp 22 turns left
  //               of 30, Ash's rushlight on its last turn (of 5), Orrin's rushlight burnt out (invented lights and lengths);
  //   &lights=out (93-21pb): nothing lit, Wren's reed lamp put out with 3 turns kept, Ash's rushlight burnt out;
  //   &lights=ten (messy data): ten more in the party, each with a lit rushlight, one with a 45-letter name.
  const lightsFlag = new URLSearchParams(window.location.search).get('lights');
  if (lightsFlag === 'party' || lightsFlag === 'out' || lightsFlag === 'ten') {
    const at = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
    const turn = 600;
    const idOf = (name: string) => world.tables.actors.find((a) => a.campaign_id === campaign && a.name === name)?.id as string | undefined;
    const lightRow = (actor: string | undefined, name: string, row: Record<string, unknown>) => {
      if (!actor) return;
      // One light row a character (the database's): one already there takes these values.
      const kept = world.tables.character_lights.findIndex((l) => l.actor_id === actor);
      if (kept >= 0) world.tables.character_lights.splice(kept, 1);
      world.tables.character_lights.push({
        id: `light-gp5-${actor}`, actor_id: actor, campaign_id: campaign, line_id: null, type_id: 'rushlight', name, lit_at: null, burn_seconds: null, full_seconds: null,
        warn_seconds: turn, left_seconds: null, consumed: name === 'Rushlight', fuel_item: null, keep_lit: false, out_at: null, spell_id: null, before_cast: null, version: 1, ...row,
      });
    };
    if (lightsFlag === 'party') {
      lightRow(idOf('Tam'), 'Reed lamp', { lit_at: at, burn_seconds: 22 * turn, full_seconds: 30 * turn });
      lightRow(ash, 'Rushlight', { lit_at: at, burn_seconds: turn, full_seconds: 5 * turn });
      lightRow(idOf('Orrin'), 'Rushlight', { out_at: at });
    } else if (lightsFlag === 'out') {
      lightRow(wren, 'Reed lamp', { left_seconds: 3 * turn, full_seconds: 30 * turn });
      lightRow(ash, 'Rushlight', { out_at: at });
    } else {
      const names = ['Bartholomew Reedwater-Finch of the Lower Fens', 'Tam', 'Orrin', 'Pell', 'Briar', 'Mossa', 'Fen', 'Bram', 'Ide', 'Corr'];
      names.forEach((name, i) => {
        const id = world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' });
        lightRow(id, 'Rushlight', { lit_at: at, burn_seconds: (i + 1) * turn, full_seconds: 10 * turn });
      });
    }
  }
  // &hurt=none (LA-T8 #903; review of #1280, Important 6): Wren at her most hit points, so nobody in the party is hurt
  // and the GM's party tile has no line.
  if (new URLSearchParams(window.location.search).get('hurt') === 'none') {
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 14, hp_max: 14 });
  }
  // &split=1 (P8; page 18, PL6): Ash goes off to a group of their own, so Sam's Wren is in the party's group alone and
  // the player's order reads "Your group. Ash is elsewhere."
  if (new URLSearchParams(window.location.search).get('split') === '1') {
    const { chooseGroup } = await import('../modules/expedition/groupPlay.ts');
    await runCommand(registry, world.db, asGm, chooseGroup, { character: { id: ash, campaignId: campaign, ownerUserId: gm }, group: null });
  }
  // &reorder=off (B11, flag 5 ruled 2026-11-18): "Players can reorder marching order" is off, so a player's hold on a
  // rank opens the pop-up that says why. &lock=old: a lock stored before the lock went, which stops nobody.
  if (new URLSearchParams(window.location.search).get('reorder') === 'off') {
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    row.settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), playersReorderMarching: false };
  }
  if (new URLSearchParams(window.location.search).get('lock') === 'old') {
    // The GM's old lock function, as the switch used to call it (the GM is signed in here).
    await world.db.rpc('lock_marching_order' as never, { campaign, lock_it: true } as never);
  }
  // &outdoors=1 (⚑ 1 on #958, "yes, b", 2026-11-18): the expedition goes day by day, not a dark mode, so the band's
  // date line keeps the sun's light left (in a dungeon it is hidden and Light is the only light fact).
  const outdoors = new URLSearchParams(window.location.search).get('outdoors') === '1';
  const daylightRules = world.tables.library_entries.find((e) => e.id === 'entry-fen-daylight');
  const hourly = new URLSearchParams(window.location.search).has('hour');
  // &travel=1 with &outdoors=1 (review of #1280, round 2, Important 6): the walk has a travel budget, so the GM's Scene
  // is the wilderness day's view, its place page in one column beside the day's controls.
  const travelDay = new URLSearchParams(window.location.search).get('travel') === '1';
  // &walkCheck=1 with &outdoors=1 (the same review): the walk has a check of its own, so with &check=none the GM's place
  // page's Checks here holds the setting's line only, no switch: a static tile.
  const walkCheck = new URLSearchParams(window.location.search).get('walkCheck') === '1';
  if (outdoors && daylightRules)
    (daylightRules.data as Record<string, unknown>).exploration = {
      modes: [
        {
          id: 'fen-walk',
          name: 'Walking the fen',
          step: hourly ? { value: Number(new URLSearchParams(window.location.search).get('hours') ?? 1), unit: 'hour' } : { value: 1, unit: 'day' },
          procedure: [],
          checks: walkCheck ? [{ id: 'fen-wander', name: 'Wandering things', every: { value: 1, unit: 'day' }, chance: { die: 'd6', on: [1] } }] : [],
          ...(travelDay ? { movement: { kind: 'budget', name: 'Travel points', unit: 'points' } } : {}),
        },
      ],
    };
  // &stripAt=setting with &strip=long or words (#1385): the same seven steps as the setting's own procedure too, as a
  // player's device never reads the GM's place (S7).
  if (new URLSearchParams(window.location.search).get('stripAt') === 'setting' && 'procedure' in harbour)
    world.tables.library_entries.push({ id: 'entry-fen-strip', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-strip', name: 'Fen strip', data: { id: 'fen-strip', name: 'Fen strip', procedure: harbour.procedure } });
  // &weather=due (B12, p2p-20; the review of #1048): outdoors, the setting has a weather rule and today's weather is not
  // rolled yet, so the Weather fact is due ("To roll") and the folded band shows its one line.
  if (outdoors && daylightRules && new URLSearchParams(window.location.search).get('weather') === 'due')
    (daylightRules.data as Record<string, unknown>).weather = { tables: { any: 'fen-sky' } };
  // &marks=all with &daylight=1 (sf-18; page 44, PS2 D): the setting's own turn mode with a camp and a rest every 6
  // turns, so the GM's ⋯ has its Rest and its Camp (97-G2, #1670). The leaving rule is there too: nothing is drawn for it.
  // &camp=quick with it (#1130): the camp's quick-camp rule is on (an option the campaign has chosen), so Make camp opens
  // its sheet, Make camp · Quick camp.
  const quickCamp = new URLSearchParams(window.location.search).get('camp') === 'quick' ? { quick: { option: 'ac-style=desc' } } : {};
  if (!outdoors && daylightRules && new URLSearchParams(window.location.search).get('marks') === 'all')
    Object.assign(daylightRules.data as Record<string, unknown>, {
      exploration: { modes: [{ id: 'dungeon', name: 'Down the wells', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: { every: { value: 6, unit: 'turn' } }, camp: { procedure: [], ...quickCamp } }] },
      dungeonExit: { safePaths: 'Back the way the party came, one turn a level.' },
    });
  // &sky=none with &outdoors=1 (#2357): weather rules for a boat trip alone, so on this walk there is none to roll.
  if (outdoors && daylightRules && new URLSearchParams(window.location.search).get('sky') === 'none')
    (daylightRules.data as unknown as { exploration: { modes: unknown[] } }).exploration.modes.push({ id: 'fen-boat', name: 'Boating the fen', step: { value: 1, unit: 'day' }, procedure: [], checks: [], weather: { tables: { any: 'harbour-sky' } } });
  const modeId = outdoors ? 'fen-walk' : 'dungeon';
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: modeId } as never)) as unknown as { data: { id: string } | null };
  // &scene=messy (scene-build, #1669): the spec's messy data, the caller's long name, session 12, turn 148; with &outdoors=1
  // and &daylight=1, day 999 and "Freezing fog".
  if (started.data && new URLSearchParams(window.location.search).get('scene') === 'messy') {
    const { messyScene } = await import('./messyScene.ts');
    messyScene(world, campaign, started.data.id, wren, outdoors && daylightRules ? (daylightRules.data as Record<string, unknown>) : null);
  }
  // &sky=due|in|session|messy|none with &outdoors=1 and &daylight=1, and &gmNotes=1 (#1677): the GM's top tiles' weather and notes.
  const sky = new URLSearchParams(window.location.search).get('sky');
  if (started.data && (outdoors || openCourt) && daylightRules && sky && sky !== 'none') (await import('./gmTopScene.ts')).harbourSky(world, campaign, started.data.id, daylightRules.data as Record<string, unknown>, sky, new URLSearchParams(window.location.search).get('special') === '1');
  const gmNotesFlag = new URLSearchParams(window.location.search).get('gmNotes');
  if (gmNotesFlag) (await import('./gmTopScene.ts')).harbourNotes(world, campaign, gmNotesFlag);
  if (placePageFlag === 'hand') await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: 'Fenwick Hole', placeId: null, packEntry: null });
  if (placePageFlag === 'wreck' && started.data) {
    // B15's pictures (page 30): the party at the wreck; &b15=sent or shown, the hoard sent to Wren, then the lantern named.
    const wreck = spots[1]!;
    // &carries (page 50): her things sent before the party reached the wreck, at the jetty (`before`), or here (below).
    const carries = new URLSearchParams(window.location.search).get('carries');
    const { giveFind: giveHeld, heldKey } = await import('../modules/expedition/findSend.ts');
    const sendHeld = async (placeId: string, to: string | null, item: string, qty = 1) =>
      runCommand(registry, world.db, asGm, giveHeld, { campaignId: campaign, to, placeId, things: [{ libraryEntryId: `entry-${item}`, qty }], coins: {}, rows: [heldKey('reed-mother-sedge', item)!] });
    if (carries === 'before' || carries === 'before-messy') {
      const jetty = spots[0]!;
      await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: jetty.id, name: jetty.name, data: jetty } });
      const atJetty = (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1);
      if (atJetty?.place) await sendHeld(atJetty.place.id, wren, 'reed-wardens-lantern');
      if (atJetty?.place && carries === 'before-messy') await sendHeld(atJetty.place.id, wren, 'reed-oil-flask', 999);
    }
    await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: wreck.id, name: wreck.name, data: wreck }, ...(regionsFlag ? { regionalTables: { marsh: 'marsh-beasts', hills: 'hill-beasts' } } : {}) });
    // &twoLines=unread|slow (#2672): a new, hidden line of the Strongbox and of each person here, and what was shown before can't
    // be read, or is read without end.
    const twoLines = new URLSearchParams(window.location.search).get('twoLines');
    if (twoLines) {
      const older = world.tables.place_pieces.filter((p) => p.lead === 'Strongbox' || p.kind === 'person');
      world.tables.place_pieces.push(...older.map((p) => ({ ...p, id: `new-${String(p.id)}`, body: 'New words from the book.', position: -1 })));
      if (twoLines === 'unread') world.failTable('town_piece_shows', 'Failed to fetch');
      const real = world.db.from.bind(world.db) as unknown as (table: string) => object;
      const slow = (table: string) => (table === 'town_piece_shows' ? Object.assign(real(table), { then: () => new Promise(() => undefined) }) : real(table));
      if (twoLines === 'slow') (world.db as unknown as { from: unknown }).from = slow;
    }
    const b15 = new URLSearchParams(window.location.search).get('b15');
    const row = (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1);
    // HM1: the description shown, every other piece hidden.
    const description = row?.pieces.find((p) => p.kind === 'description');
    if (row && description) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece: description });
    // &details (#205): the crate shown too, a shown piece whose row stands under no label (fxl-2); with &fx1, the
    // lamp oil and the marsh-fire's Crate (page 67, 67-4).
    const shownPieces = new URLSearchParams(window.location.search).get('details') ? (row?.pieces ?? []).filter((p) => p.text.startsWith('Eight flasks') || p.text === 'Lamp oil.' || p.lead === 'Crate') : [];
    for (const crate of shownPieces) {
      const shownRow = (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1);
      if (shownRow) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row: shownRow, piece: crate });
    }
    if ((b15 === 'sent' || b15 === 'shown') && row?.place) {
      const { hoardRows } = await import('../modules/expedition/hoard.ts');
      const { giveFind, sendOf } = await import('../modules/expedition/findSend.ts');
      const { denominationsOf } = await import('../modules/inventory/coinWords.ts');
      const coins = denominationsOf([world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>]);
      const hoard = hoardRows(row.pieces.find((p) => p.lead === 'Strongbox')!, wreck, coins, new Set());
      // As HM5 C draws it: the herons, the opals and the lantern to Wren, the swords to Ash, the daggers to the stash.
      const rowsOf = (...texts: string[]) => hoard.rows.filter((r) => texts.includes(r.text));
      for (const [to, rows] of [[wren, rowsOf('240 herons', 'Moon opals', 'Hooded lantern')], [ash, rowsOf('Swords')], [null, rowsOf('Daggers')]] as const) {
        const send = sendOf(rows, new Map());
        await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to, placeId: row.place.id, things: send.things, coins: send.coins, rows: send.rows });
      }
      if (b15 === 'shown') {
        const { showItemTruth } = await import('../modules/expedition/itemTruth.ts');
        const lantern = world.tables.inventory_lines.find((l) => l.actor_id === wren && l.name === 'Hooded lantern')!;
        const truth = row.pieces.find((p) => p.kind === 'other' && p.lead === 'Lantern of the Drowned')!;
        await runCommand(registry, world.db, asGm, showItemTruth, { campaignId: campaign, row, piece: truth, lines: [String(lantern.id)] });
      }
    }
    // &magicItem=1|messy&magicShown=1 (#1674): the dagger given to Wren, its name and its first two properties shown.
    if (new URLSearchParams(window.location.search).get('magicShown') && row?.place) {
      const { giveFind } = await import('../modules/expedition/findSend.ts');
      const { showMagicRow } = await import('../modules/expedition/magicItemRows.ts');
      const entry = (wreck.treasure as { itemId?: string; text: string }[]).findIndex((t) => t.itemId === 'reed-tideglass');
      await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: wren, placeId: row.place.id, things: [{ libraryEntryId: 'entry-reed-tideglass', qty: 1 }], coins: {}, rows: [{ key: `${entry}:thing`, qty: 1, of: 1 }] });
      for (const rowId of ['', 'keen', 'gill-breath']) await runCommand(registry, world.db, asGm, showMagicRow, { campaignId: campaign, placeId: row.place.id, itemKey: `${entry}:thing`, rowId });
    }
    if ((carries === 'sent' || carries === 'all') && row?.place) await sendHeld(row.place.id, wren, 'reed-wardens-lantern');
    if (carries === 'all' && row?.place) await sendHeld(row.place.id, null, 'reed-iron-key');
    // &sf8=sent (page 44, TR1): the Bronze ring sent to Wren.
    if (new URLSearchParams(window.location.search).get('sf8') === 'sent' && row?.place) {
      const { hoardRows } = await import('../modules/expedition/hoard.ts');
      const { giveFind, sendOf } = await import('../modules/expedition/findSend.ts');
      const ring = hoardRows(row.pieces.find((p) => p.lead === 'Bronze ring')!, wreck, [], new Set());
      const send = sendOf(ring.rows, new Map());
      await runCommand(registry, world.db, asGm, giveFind, { campaignId: campaign, to: wren, placeId: row.place.id, things: send.things, coins: send.coins, rows: send.rows });
    }
  }
  // &ways=1|none|messy with spot (plan dec-9-the-players-scene P2; PL1, PL9, PL10): the jetty's ways on, and one of its
  // pieces shown, so a player has them (mc-28b). `1`: the wreck (row, swim) and the breakwater (row), both visited and
  // shown before; the customs shed by walking, never shown ("Not yet explored."); the sea cave by a hidden way (sent to
  // nobody). `none`: no ways at all (d5-1: "Where to?" is left out). `messy`: the customs shed named at length and shown,
  // climbing 999 turns and swimming 12. `areas` (sf-9; WT1 B): as `1`, and a way rowing to the landing on the Shingle
  // Beach, an Area nobody has been to, so it reads "Elsewhere" with no number.
  const waysFlag = placePageFlag === 'spot' ? new URLSearchParams(window.location.search).get('ways') : null;
  // On a player's Scene with &ways=… (Sam's own, or the GM's view of it), the GM has shown every row of the book text of
  // the jetty and of the places visited, but what a fight or a table opens (#1688): the players' card. &rows=none: no row
  // of the jetty's. Shown to the group at the place that `spotId`'s pack entry made, the party being there.
  const playersSee = !!waysFlag && (new URLSearchParams(window.location.search).get('as') === 'player' || new URLSearchParams(window.location.search).get('viewScene') === '1');
  if (playersSee && bookRowsFlag) {
    // A box or a list with no id has no eye: here each has one, so that it can be shown.
    const text = (spots[0] as { gm?: { text?: { blocks: Record<string, unknown>[] } } }).gm?.text;
    if (text) text.blocks = text.blocks.map((block, i) => ({ id: `row-${i + 1}`, ...block }));
  }
  // The places visited, which have no book text of their own, say their one line, so there is something to read again.
  if (playersSee) {
    const ledge = more.find((m) => m.id === 'cliff-ledge');
    if (ledge) Object.assign(ledge, { identity: 'A shelf of gull-white rock over the breakers.' });
    for (const spot of [...spots.slice(1), ...more] as { identity?: string; gm?: { text?: unknown } }[]) if (!spot.gm?.text && spot.identity) spot.gm = { ...spot.gm, text: { blocks: [{ id: 'seen', aloud: true, p: spot.identity }] } };
  }
  const { showBookRow } = await import('../modules/expedition/bookRowShows.ts');
  const showRows = async (spotId: string) => {
    const place = playersSee ? world.tables.places.find((p) => p.pack_entry_id === spotId && !p.undone) : undefined;
    const text = ([...spots, ...more].find((s) => s.id === spotId) as { gm?: { text?: { blocks: { id?: string; tap?: { fight?: unknown }; tableRef?: string }[] } } } | undefined)?.gm?.text;
    if (!place || !text) return;
    for (const { id, tap, tableRef } of text.blocks) if (id && !tap?.fight && !tableRef) await runCommand(registry, world.db, asGm, showBookRow, { campaignId: campaign, placeId: String(place.id), group: 1, rowId: id });
  };
  if (waysFlag) {
    const route = (id: string, to: string, travel: unknown, hidden = false) =>
      world.tables.library_entries.push({ id: `entry-reed-${id}`, pack_id: 'pack-reed', kind: 'route', pack_entry_id: id, name: id, data: { id, from: 'the-jetty', to, travel, hidden } });
    if (waysFlag === '1' || waysFlag === 'messy' || waysFlag === 'areas') {
      route('jetty-wreck', 'the-wreck', [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }]);
      route('jetty-breakwater', 'the-breakwater', [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }]);
      route('jetty-cave', 'sea-cave', [{ by: 'row', name: 'Rowing', value: 2, unit: 'turn' }], true);
    }
    if (waysFlag === '1' || waysFlag === 'areas') route('jetty-shed', 'customs-shed', [{ by: 'walk', name: 'Walking', value: 2, unit: 'turn' }]);
    if (waysFlag === 'areas') {
      for (const data of [
        { id: 'shingle-beach', name: 'The Shingle Beach', type: 'area', parentId: 'saltwick-island' },
        { id: 'the-landing', key: '0', name: 'The landing', type: 'location', parentId: 'shingle-beach', identity: 'Shingle and a capstan.' },
      ])
        world.tables.library_entries.push({ id: `entry-reed-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
      route('jetty-landing', 'the-landing', [{ by: 'row', name: 'Rowing', value: 4, unit: 'turn' }]);
    }
    if (waysFlag === 'messy') route('jetty-shed', 'customs-shed', [{ by: 'climb', name: 'Climbing', value: 999, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 12, unit: 'turn' }]);
    if (waysFlag === 'messy') {
      const shed = world.tables.library_entries.find((e) => e.id === 'entry-reed-customs-shed');
      const long = 'The water stair under the customs house, by the tarred door';
      spots[3]!.name = long;
      if (shed) Object.assign(shed, { name: long, data: { ...(shed.data as Record<string, unknown>), name: long } });
    }
    // &areas=1 on a player's Scene (#1688): the group has been to the ledge on Gull Cliffs too, so two Areas are read again.
    const cliffs = playersSee ? (more.filter((m) => m.id === 'cliff-ledge') as (typeof spots)[number][]) : [];
    const visited = waysFlag === 'none' ? [] : [...cliffs, spots[1]!, spots[2]!, ...(waysFlag === 'messy' ? [spots[3]!] : [])];
    for (const spot of visited) {
      const data = { ...spot, playerView: { text: spot.identity } };
      await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
      const there = started.data ? (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1) : undefined;
      if (there?.pieces[0]) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row: there, piece: there.pieces[0] });
      await showRows(spot.id);
    }
  }
  // &nameless=1 on a player's Scene (#1688; #1924): Ash's group is at the bell house, a place Wren's has never been told
  // of, and the GM has shared a section of it, which is everyone's: Wren's card has it with no place's name.
  if (playersSee && new URLSearchParams(window.location.search).get('nameless') === '1') {
    const bellHouse = { id: 'bell-house', name: 'The bell house', type: 'location', parentId: 'ebb-moor' };
    for (const data of [{ id: 'ebb-moor', name: 'Ebb Moor', type: 'area', parentId: 'saltwick-island' }, bellHouse])
      world.tables.library_entries.push({ id: `entry-reed-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    await world.db.rpc('choose_party_group', { actor: ash });
    await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 2, name: '', packEntry: { packId: 'pack-reed', packEntryId: bellHouse.id, name: bellHouse.name, data: bellHouse } });
    world.tables.knowledge_shares.push({ id: 'layout-share-bell', campaign_id: campaign, group_number: 2, pack_id: 'pack-reed', entry_id: 'bell-house', section_at: 0, heading: 'The drowned bell', body: 'It rings on the ebb, for those the sea has kept.', shared: true, shared_clock: 0, place_name: 'The bell house', undone: false });
  }
  // &elsewhere=1 on a player's Scene (#1688): a section of the wreck, which the party has left, stands under its name.
  if (playersSee && new URLSearchParams(window.location.search).get('elsewhere') === '1')
    world.tables.knowledge_shares.push({ id: 'layout-share-wreck', campaign_id: campaign, group_number: 1, pack_id: 'pack-reed', entry_id: 'the-wreck', section_at: 0, heading: 'The cog’s last cargo', body: 'She went down with a hold of salt and one iron chest.', shared: true, shared_clock: 0, place_name: 'The wreck', undone: false });
  if (placePageFlag === 'spots' || placePageFlag === 'spot') {
    const bare = placePageFlag === 'spot' && new URLSearchParams(window.location.search).get('bare') === '1';
    // &dungeon=drawn (#1864; 98-4): the jetty as a room of a level that the app draws; &marker=1: the party's marker in it; &level=file|feet: the
    // page of the level itself, whose pack names a map file, or gives no size.
    const drawn = dungeonFlag === 'drawn' ? await import('./drawnMapLayout.tsx') : null;
    const cellar = drawn?.onTheCellar(world, 'pack-reed', spots[0]!, new URLSearchParams(window.location.search).get('level'));
    const data = cellar ?? (placePageFlag === 'spots' ? harbour : bare ? { ...spots[0]!, playerView: {}, treasure: [] } : spots[0]!);
    await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
    if (drawn && new URLSearchParams(window.location.search).has('marker')) await drawn.standInTheStore(world, world.db, gm, campaign, { packId: 'pack-reed', entryId: 'the-jetty' });
    const row = started.data ? (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1) : undefined;
    if (placePageFlag === 'spots' && row) for (const piece of row.pieces.slice(0, 2)) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece });
    if (waysFlag && row?.pieces[0]) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece: row.pieces[0] });
    if (placePageFlag === 'spot' && !bare && new URLSearchParams(window.location.search).get('rows') !== 'none') await showRows('the-jetty');
    // &shared=1|2 with spot (sf-10): the GM has shared one, or two, sections of the jetty's knowledge with group 1, so
    // the players' card has "What everyone knows" beside "Rules" (written straight into the stand-in table, as the
    // GM's eye would).
    const sharedFlag = placePageFlag === 'spot' ? Number(new URLSearchParams(window.location.search).get('shared') ?? 0) : 0;
    for (let at = 0; at < sharedFlag; at++)
      world.tables.knowledge_shares.push({ id: `layout-share-${at}`, campaign_id: campaign, group_number: 1, pack_id: 'pack-reed', entry_id: 'the-jetty', section_at: at, heading: at === 0 ? 'What everyone knows' : 'The ferry guild', body: at === 0 ? 'Nobody crosses at slack water.' : 'The piles were driven by the old ferry guild.', shared: true, shared_clock: 0, place_name: 'The jetty', undone: false });
    // The map (the whole Scene's S13, page 11's frames 1a, 1b, 2c, 4a, 4b, 4d), only with &map=…: the pack names a map
    // for the harbour; `wanted` leaves it to be added ("+ Map"); `added` stores the campaign's copy, hidden, tied to the
    // place the party is at (the layout spec serves its file, the invented harbour drawing).
    // &picture=1: the place's picture, a stand-in drawing (TW13, the picture piece: its row, then its pop-up; the
    // layout spec serves the file).
    if (new URLSearchParams(window.location.search).get('picture') === '1' && row?.place) {
      const { setPlacePicture } = await import('../modules/expedition/placePicture.ts');
      world.tables.assets.push({ id: 'asset-jetty-picture', campaign_id: campaign, kind: 'place', name: 'The jetty', visibility: 'gm' });
      await world.db.storage.from('campaign-files').upload(`${campaign}/asset-jetty-picture`, new Blob(['a picture'], { type: 'image/png' }));
      await runCommand(registry, world.db, asGm, setPlacePicture, { campaignId: campaign, place: row.place, assetId: 'asset-jetty-picture' });
      // With &ways=… (a player's Scene) the GM shows the picture too, so the Location's card has its small picture
      // button (ppf-6 c).
      const pictured = waysFlag && started.data ? (await loadGroupPlaces(world.db, campaign, started.data.id))?.get(1) : undefined;
      if (pictured?.picture) await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row: pictured, piece: { id: pictured.picture.id } });
    }
    const mapFlag = new URLSearchParams(window.location.search).get('map');
    if (mapFlag === 'wanted' || mapFlag === 'added' || mapFlag === 'shown') {
      // &mapTitle=long: a long title, so the card's title takes its own line above the tools (#851's round).
      const chartTitle = new URLSearchParams(window.location.search).get('mapTitle') === 'long' ? 'The Drowned Harbour and the Saltwick Breakwater at the turn of the tide' : 'The Drowned Harbour, the harbour chart';
      const chart = { file: 'harbour-chart.png', title: chartTitle, alt: 'A silted harbour, its bar and five spots', locationIds: ['drowned-harbour'], pins: HARBOUR_PINS };
      world.tables.library_entries.push({ id: 'entry-reed-harbour-chart', pack_id: 'pack-reed', kind: 'map', pack_entry_id: 'harbour-chart', name: chart.title, data: chart });
      if ((mapFlag === 'added' || mapFlag === 'shown') && row) {
        world.tables.assets.push({ id: 'asset-harbour-chart', campaign_id: campaign, kind: 'map', name: chart.title, visibility: mapFlag === 'shown' ? 'all' : 'gm', map_entry_id: 'entry-reed-harbour-chart' });
        await world.db.storage.from('campaign-files').upload(`${campaign}/asset-harbour-chart`, new Blob(['a chart'], { type: 'image/png' }));
        const tied = world.tables.places.find((p) => p.id === row.place?.id);
        if (tied) tied.map_asset_id = 'asset-harbour-chart';
      }
    }
  }
  // &waiting=4|6: encounters waiting in "Waiting for you" (S8a; page 16, T2 and T6b): four (the first whole, three rows),
  // or six (the first whole, two rows, "3 more"); the second with a long name. Each read the table's one row, so the
  // one card (sf-4) has its picked line and "Change…".
  const waitingFlag = Number(new URLSearchParams(window.location.search).get('waiting') ?? 0);
  const names = ['Bog lurkers', 'The Long-Drowned Customs Officers of the Lantern Coast and their Hounds', 'Reed wraiths', 'Eel-wives', 'A ferryman with no boat', 'Gulls, a great many'];
  if (started.data && waitingFlag > 0) {
    for (const [i, name] of names.slice(0, waitingFlag).entries()) {
      const check = `check-reed-${i}`;
      world.tables.check_results.push({
        id: check, campaign_id: campaign, expedition_id: started.data.id, check_key: `place:drowned-harbour:${i}`, name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
        table_id: 'on-the-water', roll: '1–8', row_text: name, secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: `2026-11-14T10:0${i}:00Z`,
      });
      world.tables.waiting_encounters.push({ id: `waiting-reed-${i}`, campaign_id: campaign, expedition_id: started.data.id, check_result_id: check, watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: `2026-11-14T10:0${i}:00Z` });
    }
  }
  // &encounter=before|after|skipped (the encounter loop, EN4; page 65, 65-1, 65-7 A and B, 65-8, 65-11 A and B, 65-13 B,
  // 65-14): an "An encounter" card whose row names the bog lurker ("Lurkers", its short name; its kinds for page 94's
  // 94-1R, ff-2; with invented figures, so
  // its creature row shows a stat line, as 65-1 draws it; sitting C, C1), so it has Start
  // encounter; with `after`, a whole run logged through the real commands (Lurkers surprised, 40 feet, the party first,
  // Neutral), so the card has its results and Again and the log its four lines; with `skipped`, only Surprise
  // (Both) and Initiative (Tie); with `long` (encounter steps, ES3; 78-5 C), the whole run with a 45-letter other side
  // who won the initiative, 0 feet and a long reaction. A reaction table rides along for the run's last sheet. Invented names.
  const encounterFlag = new URLSearchParams(window.location.search).get('encounter');
  if (started.data && (encounterFlag === 'before' || encounterFlag === 'after' || encounterFlag === 'skipped' || encounterFlag === 'long')) {
    world.tables.library_entries.push(
      { id: 'entry-reed-loop-lurker', pack_id: 'pack-reed', kind: 'statBlock', pack_entry_id: 'reed-loop-lurker', name: 'Bog lurker', data: { id: 'reed-loop-lurker', name: 'Bog lurker', shortName: 'Lurkers', description: 'A grey shape under the duckweed.', hp: '2d8', hpAverage: 9, kinds: ['beast', 'fen'], fields: { AC: '7', Move: '30 ft', Attacks: '1 grab (1d4)' } } },
      {
        id: 'entry-reed-loop-harbour', pack_id: 'pack-reed', kind: 'table', pack_entry_id: 'reed-loop-harbour', name: 'Encounters in the harbour',
        data: { id: 'reed-loop-harbour', name: 'Encounters in the harbour', die: 'd20', rows: [{ min: 1, max: 14, result: 'A cold mist' }, { min: 15, max: 16, result: 'Two bog lurkers rise from the weed and reach for the oars.', statBlockIds: [{ statBlockId: 'reed-loop-lurker', count: 2 }] }] },
      },
      {
        id: 'entry-reed-loop-reaction', pack_id: 'pack-reed', kind: 'table', pack_entry_id: 'reed-loop-reaction', name: 'Reaction',
        data: { id: 'reed-loop-reaction', name: 'Reaction', die: '2d8', uses: ['encounters.reaction'], rows: [{ min: 2, max: 7, result: 'Wary', meaning: 'Keeps its distance' }, { min: 8, max: 10, result: 'Neutral', meaning: 'Waits to see what the party does' }, { min: 11, max: 16, result: 'Friendly', meaning: 'Offers help or company' }] },
      },
    );
    world.tables.check_results.push({
      id: 'check-reed-loop', campaign_id: campaign, expedition_id: started.data.id, check_key: 'place:drowned-harbour:loop', name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: 'reed-loop-harbour', roll: '15–16', row_text: 'Encounters in the harbour: Two bog lurkers rise from the weed and reach for the oars.', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-14T10:30:00Z',
    });
    world.tables.waiting_encounters.push({ id: 'waiting-reed-loop', campaign_id: campaign, expedition_id: started.data.id, check_result_id: 'check-reed-loop', watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-14T10:30:00Z' });
    if (encounterFlag !== 'before') {
      const { answerSurprise, answerDistance, answerInitiative, answerReaction } = await import('../modules/expedition/encounterSteps.ts');
      const step = { campaignId: campaign, encounterId: 'waiting-reed-loop', run: 1, otherName: 'Lurkers' };
      if (encounterFlag === 'long') {
        const long = { ...step, otherName: 'Bartholomew Reedwater-Finch of the Lower Fens' };
        await runCommand(registry, world.db, asGm, answerSurprise, { ...long, answer: 'neither' });
        await runCommand(registry, world.db, asGm, answerDistance, { ...long, distance: 0, unit: 'feet' });
        await runCommand(registry, world.db, asGm, answerInitiative, { ...long, answer: 'others' });
        await runCommand(registry, world.db, asGm, answerReaction, { ...long, result: 'Friendly, offers help or company and a seat by the fire' });
      } else if (encounterFlag === 'after') {
        await runCommand(registry, world.db, asGm, answerSurprise, { ...step, answer: 'others' });
        await runCommand(registry, world.db, asGm, answerDistance, { ...step, distance: 40, unit: 'feet' });
        await runCommand(registry, world.db, asGm, answerInitiative, { ...step, answer: 'party' });
        await runCommand(registry, world.db, asGm, answerReaction, { ...step, result: 'Neutral' });
      } else {
        await runCommand(registry, world.db, asGm, answerSurprise, { ...step, answer: 'both' });
        await runCommand(registry, world.db, asGm, answerInitiative, { ...step, answer: 'tie' });
      }
    }
  }
  // &give=1 with &encounter (#1679; page 97, 97-G81 and 97-G21): the row reads "Two tide crabs, hungry." and has treasure
  // to give, and the setting has encounter rules for the open book: buttons, a magic comb, coins and a thing named at length. Invented names.
  if (started.data && encounterFlag && new URLSearchParams(window.location.search).get('give') === '1') {
    const lurker = world.tables.library_entries.find((e) => e.id === 'entry-reed-loop-lurker')!;
    Object.assign(lurker, { name: 'Tide crab', data: { ...(lurker.data as Record<string, unknown>), name: 'Tide crab', description: 'A clicking shore scavenger.', xp: 10 } });
    const harbour = world.tables.library_entries.find((e) => e.id === 'entry-reed-loop-harbour')!;
    const data = harbour.data as { rows: Record<string, unknown>[] };
    const treasure = [
      { text: 'Pearl button', qty: 3, value: { heron: 2 } },
      { text: 'Shell comb', magicItem: { name: 'Comb of the Slack Water', noticed: 'Cold to the touch.', properties: [{ id: 'calm', lead: 'Slack water', text: 'Calms one wave a day.' }] } },
      { text: '22 herons', coins: { heron: 22 } },
      { text: 'A bundle of tallow candles wrapped in oilcloth for the Lantern Warden', qty: 999 },
    ];
    harbour.data = { ...data, rows: data.rows.map((r, i) => (i === 1 ? { ...r, result: 'Two tide crabs, hungry.', treasure } : r)) };
    const check = world.tables.check_results.find((c) => c.id === 'check-reed-loop')!;
    check.row_text = 'Encounters in the harbour: Two tide crabs, hungry.';
    world.tables.library_entries.push({
      id: 'entry-fen-encounter-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-encounter-rules', name: 'Fen encounters',
      data: { id: 'fen-encounter-rules', name: 'Fen encounters', encounter: { text: 'Roll for surprise first, then how far off they are, who acts first and how they take to you.', source: 'p. 41' } },
    });
  }
  // &foesXp=1|messy with &encounter=after (LU13, #1090; page 86, 86-A1 to A4, P1): the bog lurker gives 35 XP each, and
  // the setting's words on which endings pay, with their page; `messy` (86-A4): the lurkers at "1d4", 999 of a 45-letter
  // foe at 1,250 each, and a foe with no XP in the pack. Invented names.
  const foesXpFlag = new URLSearchParams(window.location.search).get('foesXp');
  if (started.data && encounterFlag === 'after' && (foesXpFlag === '1' || foesXpFlag === 'messy')) {
    const lurker = world.tables.library_entries.find((e) => e.id === 'entry-reed-loop-lurker')!;
    lurker.data = { ...(lurker.data as Record<string, unknown>), xp: 35 };
    world.tables.library_entries.push({
      id: 'entry-fen-foes-xp', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-foes-xp', name: 'Fen foes XP',
      data: {
        id: 'fen-foes-xp', name: 'Fen foes XP',
        xp: { sources: [{ id: 'foes', note: 'Foes slain, driven off or outwitted are worth their experience. Foes the party flees from are worth nothing.' }] },
        levelUp: { gates: [{ kind: 'place', note: 'Experience is given out back in safety.', source: 'p. 31' }] },
      },
    });
    if (foesXpFlag === 'messy') {
      world.tables.library_entries.push(
        { id: 'entry-reed-loop-finch', pack_id: 'pack-reed', kind: 'statBlock', pack_entry_id: 'reed-loop-finch', name: 'Bartholomew Reedwater-Finch of the Lower Fens', data: { id: 'reed-loop-finch', name: 'Bartholomew Reedwater-Finch of the Lower Fens', fields: { XP: '1,250' } } },
        { id: 'entry-reed-loop-sedge', pack_id: 'pack-reed', kind: 'statBlock', pack_entry_id: 'reed-loop-sedge', name: 'Mother Sedge', data: { id: 'reed-loop-sedge', name: 'Mother Sedge', fields: { AC: '9' } } },
      );
      const harbour = world.tables.library_entries.find((e) => e.id === 'entry-reed-loop-harbour')!;
      const data = harbour.data as { rows: Record<string, unknown>[] };
      harbour.data = {
        ...data,
        rows: data.rows.map((r, i) => (i === 1 ? { ...r, statBlockIds: [{ statBlockId: 'reed-loop-lurker', count: '1d4' }, { statBlockId: 'reed-loop-finch', count: 999 }, { statBlockId: 'reed-loop-sedge', count: 1 }] } : r)),
      };
    }
  }
  // &asks=1|long (TC13 piece B; TW8g): Wren's asks waiting for the GM in "Waiting for you", each on "?": the eel trap
  // with its chance (3-in-6), a reed rope that reads "Always", and a spyglass not on the list (no chance); `long` adds a
  // thing named at length, not listed either. Names and prices are invented.
  const asksFlag = new URLSearchParams(window.location.search).get('asks');
  if (started.data && (asksFlag === '1' || asksFlag === 'long')) {
    world.tables.library_entries.push({ id: 'entry-reed-rope', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'reed-rope', name: 'Reed rope', data: { id: 'reed-rope', name: 'Reed rope', category: 'gear', weightCoin: 10, value: { heron: 1 }, availability: { chance: 'always' } } });
    const asks: [string, string | null, string][] = [
      ['Eel trap', 'eel-trap', '5 herons'],
      ['Reed rope', 'reed-rope', '1 heron'],
      ['A spyglass', null, ''],
      ...(asksFlag === 'long' ? ([['A bundle of tallow candles wrapped in oilcloth for the Lantern Warden', null, '']] as [string, string | null, string][]) : []),
    ];
    for (const [i, [item, itemId, price]] of asks.entries()) {
      world.tables.requests.push({
        id: `ask-${i}`, campaign_id: campaign, expedition_id: started.data.id, group_number: 1, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
        text: `${item}, The Reed Market`, cost_text: '', prompt: { serviceId: 'reed-market', shop: 'The Reed Market', itemId, item, price }, entry: null, status: 'waiting',
        answer_kind: 'hitMissChoice', answer: null, answered_at: null, reply: null, undone: false, version: 1, created_by: sam, created_at: `2026-11-14T11:0${9 - i}:00Z`,
      });
    }
  }
  // &callerAsk=1|long with ways=1|messy (sl-1, #911; 81-3 C): Wren, the caller, has asked the GM to move on: `1` rowing
  // to the wreck, `long` climbing 999 turns to the water stair named at length (ways=messy). As #909's send_request
  // stores it: the players' route row id and the way's `by` name the way.
  const callerAskFlag = new URLSearchParams(window.location.search).get('callerAsk');
  if (started.data && (callerAskFlag === '1' || callerAskFlag === 'long')) {
    const long = callerAskFlag === 'long';
    const prompt = long
      ? { to: 'entry-reed-jetty-shed', place: 'Unexplored', way: 'entry-reed-jetty-shed|climb', word: 'Climbing', time: '999 turns', by: 'climb' }
      : { to: 'entry-reed-jetty-wreck', place: 'The wreck', way: 'entry-reed-jetty-wreck|row', word: 'Rowing', time: '1 turn', by: 'row' };
    world.tables.requests.push({
      id: 'caller-ask', campaign_id: campaign, expedition_id: started.data.id, group_number: 1, requester_id: sam, actor_id: wren, kind: 'moveOn', direction: 'playerAsks',
      text: prompt.place, cost_text: '', prompt, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1,
      created_by: sam, created_at: '2026-11-14T11:20:00Z',
    });
  }
  // &revealed=1|long: a hit whose words the GM showed the players (sf-7b; EN5), so the player's slot holds the revealed
  // card: EN5's words, or a reveal of forty-odd words that wraps.
  const revealedFlag = new URLSearchParams(window.location.search).get('revealed');
  if (started.data && (revealedFlag === '1' || revealedFlag === 'long')) {
    const words =
      revealedFlag === 'long'
        ? 'Two grey shapes rise from the weed and reach for the oars; behind them, further out where the water turns black, a third waits under the surface, and the gulls that mobbed the boat all morning have gone quiet and flown inland over the drowned customs house.'
        : 'Two grey shapes rise from the weed and reach for the oars.';
    world.tables.check_results.push({
      id: 'check-reed-revealed', campaign_id: campaign, expedition_id: started.data.id, check_key: 'place:drowned-harbour:revealed', name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: 'on-the-water', roll: '1–8', row_text: 'Bog lurkers', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-14T11:00:00Z',
    });
    world.tables.check_reveals.push({ id: 'reveal-reed', campaign_id: campaign, check_result_id: 'check-reed-revealed', words, shown_at: '2026-11-14T11:01:00Z', taken_back: false, created_at: '2026-11-14T11:01:00Z', updated_at: '2026-11-14T11:01:00Z' });
  }
  // &check=resolved (#2368): rows 4 and 11–12 played and ended, and row 7's end undone, so its encounter waits again.
  if (started.data && new URLSearchParams(window.location.search).get('check') === 'resolved') {
    for (const [i, [roll, state]] of ([['4', 'started'], ['11–12', 'started'], ['7', 'waiting']] as const).entries()) {
      world.tables.check_results.push({
        id: `check-reed-played-${i}`, campaign_id: campaign, expedition_id: started.data.id, check_key: `place:drowned-harbour:played-${i}`, name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
        table_id: 'entry-reed-harbour-encounters', roll, row_text: 'Harbour encounters', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: `2026-11-14T10:0${i}:00Z`,
      });
      world.tables.waiting_encounters.push({ id: `waiting-reed-played-${i}`, campaign_id: campaign, expedition_id: started.data.id, check_result_id: `check-reed-played-${i}`, watch: null, state, started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: `2026-11-14T10:0${i}:00Z` });
    }
  }
  // &revealed=arrive (ST5, spd-4; page 90): the same hit, not yet shown; `window.__revealArrives()` is the GM's "Show
  // players" while the player's Scene is open, so the card lands with the reveal glow.
  if (started.data && revealedFlag === 'arrive') {
    world.tables.check_results.push({
      id: 'check-reed-revealed', campaign_id: campaign, expedition_id: started.data.id, check_key: 'place:drowned-harbour:revealed', name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: 'on-the-water', roll: '1–8', row_text: 'Bog lurkers', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-14T11:00:00Z',
    });
    const { showCheckWords } = await import('../modules/expedition/reminderPlay.ts');
    (window as unknown as { __revealArrives: () => Promise<boolean> }).__revealArrives = async () => {
      world.signInAs(gm);
      const shown = await runCommand(registry, world.db, asGm, showCheckWords, { campaignId: campaign, resultId: 'check-reed-revealed', words: 'Two grey shapes rise from the weed and reach for the oars.' });
      world.signInAs(sam);
      return shown.ok;
    };
  }
}

// &endbonus=1 (FX2-13, #716; page 72, 72-E2): the end card's rows with bonus hit points that outlast a full rest (a
// timed bonus, not until rest): Wren 3 of 999 with +999 (the long name and the messy case), Ash 6 of 8 with +4.
if (new URLSearchParams(window.location.search).get('endbonus') === '1') {
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 3, hp_max: 999, bonus_hp: 999, bonus_hp_source: { name: 'Oath of the reeds' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
  Object.assign(world.tables.actors.find((a) => a.id === ash)!, { hp_current: 6, hp_max: 8, bonus_hp: 4, bonus_hp_source: { name: 'Bark hide' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
}

// The players' town (loop 5b piece K1, TC14; page 54, 54-1, 54-3 to 54-6), only with ?playersTown=N (0 to 12): Reedmouth,
// a pack town marked Safe, its description shown, during an expedition, with N places in its list shown to the players
// (the setting's stall among them from 2 on), each pack place's description shown on the visit. The fifth is closed; the
// first also has its lantern shown. `&name=long` gives the first place a 72-character name numbered 999 and a 300-character description;
// `&placePicture=1` shows the first place's picture (the layout spec serves the file); `&fail=list` fails the list's
// read of the places' pieces, `&fail=sheet` every read while a sheet is open (the sheet opens and fails). Open with ?as=player.
const playersTownFlag = new URLSearchParams(window.location.search).get('playersTown');
if (playersTownFlag !== null) {
  const query = new URLSearchParams(window.location.search);
  const count = Math.max(0, Math.min(12, Number(playersTownFlag) || 0));
  const town = { id: 'p-town', name: 'Reedmouth', type: 'area', settlement: { size: 'town' }, playerView: { text: 'Smoke over reed roofs and a bell at the water gate. The quay smells of tar and eels.' } };
  world.tables.library_entries.push({ id: 'entry-p-town', pack_id: 'pack-river', kind: 'location', pack_entry_id: town.id, name: town.name, data: town });
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { setPlace } = await import('../modules/expedition/placePlay.ts');
  world.signInAs(gm);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' as const } }, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-river', packEntryId: town.id, name: town.name, data: town } });
  const here = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === town.id && !p.undone)!;
  here.safety = 'safe';
  const visit = world.tables.group_places.find((g) => g.campaign_id === campaign && g.place_id === here.id && !g.moved_on && !g.undone)!;
  const shown = (id: string, placeId: unknown, kind: string, body: string, lead = '', assetId: string | null = null, town = false) => {
    world.tables.place_pieces.push({ id, campaign_id: campaign, place_id: placeId, kind, body, lead, asset_id: assetId, position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
    (town ? world.tables.piece_shows : world.tables.town_piece_shows).push({ id: `show-${id}`, campaign_id: campaign, group_place_id: visit.id, piece_id: id, group_number: 1, shown: true, undone: false, shown_at: `2026-11-30T10:00:${String(world.tables.town_piece_shows.length).padStart(2, '0')}Z` });
  };
  shown('piece-p-town', here.id, 'description', town.playerView.text, '', null, true);
  const longName = query.get('name') === 'long';
  const places: [string, string, string, string][] = [
    ['p-chapel', '1', longName ? 'The Chapel of the Seven Drowned Lanterns, Below the Old Water Gate' : 'The Lantern Chapel', 'A squat stone chapel with a brass lantern over its door.'],
    ['p-hall', '2', 'Wardens’ Hall', 'On stilts above the flood line.'],
    ['p-market', '3', 'The Reed Market', 'Open stalls under a thatched roof, loud until noon.'],
    ['p-eel', '4', 'The Eel and Lantern (inn)', 'Three storeys of tarred timber over the quay.'],
    ['p-tanner', '5', 'Hob Tanner’s (bladesmith)', 'A forge that never seems to go out.'],
    ['p-ferry', '6', 'The Ferry Stair', 'Green steps down to the boats.'],
    ['p-lofts', '7', 'The Net Lofts', 'Tarred nets hung to dry over the lane.'],
    ['p-marrow', '8', 'Old Marrow’s (chandler)', 'Rope, pitch and lamp oil.'],
    ['p-bell', '9', 'The Bell Tower', 'It rings for the tide, not the hour.'],
    ['p-weir', '10', 'The Weir', 'Eel traps in a row across the river.'],
    ['p-customs', '11', 'The Customs Steps', 'Every bale is weighed twice here.'],
  ];
  if (longName) {
    places[0]![1] = '999';
    places[0]![3] = 'A squat stone chapel with a brass lantern over its door, lit at dusk by whoever is nearest, its walls green to the knee from the spring floods, its bell rope cut short above the font so that no child can ring it, and a slate by the door where the ferry families write the names of the drowned each year.';
  }
  const list: Record<string, unknown> = {};
  for (const [index, [id, key, name, line]] of places.slice(0, count >= 2 ? count - 1 : count).entries()) {
    list[`place:${id}`] = { name, kind: id === 'p-market' ? 'shop' : 'other', shown: true, open: index !== 4 };
    // Its own entry in the pack: players are told no number of a place that the pack does not hold (#1924, #2042).
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-river', kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', parentId: town.id, key } });
    world.tables.places.push({ id: `place-${id}`, campaign_id: campaign, name, description: '', version: 1, undone: false, players_name: '', pack_id: 'pack-river', pack_entry_id: id, pack_type: 'location', pack_parent_id: town.id, pack_key: key, region_id: null, terrain_id: null, safety: null, town: {}, settlement: null });
    shown(`piece-${id}`, `place-${id}`, 'description', line);
  }
  if (count >= 1) shown('piece-p-lantern', 'place-p-chapel', 'other', 'Brass, green with age, never let go out.', 'The lantern');
  if (count >= 1 && query.get('placePicture') === '1') {
    world.tables.assets.push({ id: 'asset-p-chapel', campaign_id: campaign, kind: 'place', name: 'The Lantern Chapel', visibility: 'all' });
    await world.db.storage.from('campaign-files').upload(`${campaign}/asset-p-chapel`, new Blob(['a picture'], { type: 'image/png' }));
    shown('piece-p-picture', 'place-p-chapel', 'picture', '', '', 'asset-p-chapel');
  }
  // The setting's stall, a plain row (trb-2).
  if (count >= 2) {
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
    rules.settlement = { ...((rules.settlement as object) ?? {}), services: [{ id: 'river-stall', name: 'The Ferry Stall', kind: 'buy', note: '' }] };
    list['service:river-stall'] = { name: 'The Ferry Stall', kind: 'shop', shown: true, open: true };
  }
  here.town = list;
  const fail = query.get('fail');
  if (fail === 'list' || fail === 'sheet') {
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    // `sheet`: only the reads made while a sheet is open fail. The read that fails is the town's own on a player's
    // Scene since perf P3c (#733): its pictures (the pieces come in the campaign store's one read).
    (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
      name === 'scene_town_pictures' && (fail === 'list' || document.querySelector('[role="dialog"]')) ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name, args);
  }
}

// ?importFails=1 (FX2-15; the #764 review, V3): the pack's save (`import_pack`) is refused, so the Rules library's import
// card shows its failed state. ?importFails=lost (#2206): no answer comes (status 0), as on a dropped connection.
const importFails = new URLSearchParams(window.location.search).get('importFails');
if (importFails) {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
    name === 'import_pack' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' }, status: importFails === 'lost' ? 0 : 500 }) : real(name, args);
}

// ?asksFail=1 (#1681, SB16): the players' suggestions can't be read, as on a dropped link, so the GM's Travel says so.
if (new URLSearchParams(window.location.search).get('asksFail') === '1') {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
    name === 'scene_suggestions_now' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name, args);
}

// &waysRead=failed (#2387): the ways on from the party's place can't be read, as on a dropped link.
if (new URLSearchParams(window.location.search).get('waysRead') === 'failed') world.failTable('door_states', 'Failed to fetch');

// &lineWay=fails|slow with bookRows=1 (#2437): the jetty's Straw describes a hidden way to the wreck, and the way can't be
// shown, as on a dropped link, so the tap on Straw's eye shows the line alone and says so. `slow`, with
// bookRows=folds: the crack's line, which stands under a heading, and the answer comes a second later.
const lineWay = new URLSearchParams(window.location.search).get('lineWay');
if (lineWay === 'fails' || lineWay === 'slow') {
  world.tables.library_entries.push({ id: 'entry-reed-under-the-straw', pack_id: 'pack-reed', kind: 'route', pack_entry_id: 'under-the-straw', name: 'under-the-straw', data: { id: 'under-the-straw', from: 'the-jetty', to: 'the-wreck', type: 'secret', hidden: true, rows: { from: lineWay === 'slow' ? 'crack' : 'straw' } } });
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
    name === 'reveal_way' ? new Promise((go) => setTimeout(() => go({ data: null, error: { message: 'Failed to fetch' } }), lineWay === 'slow' ? 1000 : 0)) : real(name, args);
}

// &notes=fail|elsewhere (#1692; the GM's Notes on a place too, #1958): each save of a player's Notes gets no answer; or
// the first one finds the page written on another device since.
const notesFlag = new URLSearchParams(window.location.search).get('notes');
if (notesFlag === 'fail' || notesFlag === 'elsewhere') {
  const real = world.db.rpc.bind(world.db) as unknown as (name: string, args: Record<string, unknown>) => PromiseLike<unknown>;
  let written = false;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: Record<string, unknown>) => {
    if (name !== 'write_player_notes') return real(name, args);
    if (notesFlag === 'elsewhere') {
      if (!written) void real(name, { ...args, body: 'The reeve keeps two ledgers.' }).then(() => undefined);
      written = true;
      return real(name, args);
    }
    const failed = Object.assign(Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }), { setHeader: () => failed });
    return failed;
  };
  type Saves = { update: (patch: Record<string, unknown>) => { failing: (error: { message: string }) => unknown } };
  const realFrom = world.db.from.bind(world.db) as unknown as (table: string) => Saves;
  (world.db as unknown as { from: unknown }).from = (table: string) => {
    const query = realFrom(table);
    if (table !== 'place_notes') return query;
    const update = query.update.bind(query);
    query.update = (patch) => {
      if (notesFlag === 'fail') return update(patch).failing({ message: 'Failed to fetch' }) as ReturnType<Saves['update']>;
      if (!written) for (const row of world.tables.place_notes) Object.assign(row, { traps: 'The reeve keeps two ledgers.', version: Number(row.version) + 1 });
      written = true;
      return update(patch);
    };
    return query;
  };
}

// &dropped=1 with ?placePage=spots|spot (#969): the place page's reads of the pack's lines (their `identity`), tables and
// stat blocks fail as a dropped link does; every other read of the entries answers.
if ((placePageFlag === 'spots' || placePageFlag === 'spot') && new URLSearchParams(window.location.search).get('dropped') === '1') {
  type Chain = { select: (columns?: string) => Chain; in: (column: string, values: unknown[]) => Chain; failing: (error: { message: string }) => Chain };
  const realFrom = world.db.from.bind(world.db) as unknown as (table: string) => Chain;
  const failed = { message: 'Failed to fetch' };
  (world.db as unknown as { from: unknown }).from = (table: string) => {
    const query = realFrom(table);
    if (table !== 'library_entries') return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      const chain = select(columns);
      if (columns?.includes('f_identity')) return chain.failing(failed);
      const within = chain.in.bind(chain);
      chain.in = (column: string, values: unknown[]) => (column === 'kind' && (values.includes('table') || values.includes('statBlock')) ? within(column, values).failing(failed) : within(column, values));
      return chain;
    };
    return query;
  };
}

if (new URLSearchParams(window.location.search).get('bookEyes') === 'unread') world.failTable('place_row_shows', 'Failed to fetch');

// &check=regions-unread (#2434): the wreck lies in two regions, and every read of a place in the setting rules fails, so
// the page can't know of its second table.
if (new URLSearchParams(window.location.search).get('check') === 'regions-unread') {
  const realFrom = world.db.from.bind(world.db) as unknown as (table: string) => { select: (columns?: string) => import('./fakeDb.ts').FailingRead };
  (world.db as unknown as { from: unknown }).from = (table: string) => {
    const query = realFrom(table);
    if (table !== 'library_entries') return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      const chain = select(columns);
      const within = chain.in.bind(chain);
      chain.in = (column: string, values: unknown[]) => (column === 'kind' && values.includes('location') ? within(column, values).failing({ message: 'Failed to fetch' }) : within(column, values));
      return chain;
    };
    return query;
  };
}

// &unread=party|lines|linesSlow|standing (review of PR 2182; layoutUnread.ts).
const unreadFlag = new URLSearchParams(window.location.search).get('unread');
if (unreadFlag) (await import('./layoutUnread.ts')).addUnread(world, unreadFlag);
// &refusable=1 (#2280; layoutUnread.ts): `window.__refused` names the reads that fail from then on.
if (new URLSearchParams(window.location.search).has('refusable')) (await import('./layoutUnread.ts')).refuseNamed(world, new URLSearchParams(window.location.search));

// &log=blank|one|unread|many (#2506; layoutLog.ts).
const logFlag = new URLSearchParams(window.location.search).get('log');
if (logFlag) (await import('./layoutLog.ts')).addLog(world, logFlag, { campaign, gm, wren });

// &messages=thread|picture|many|failed|two (#2507; layoutMessages.ts).
const messagesFlag = new URLSearchParams(window.location.search).get('messages');
if (messagesFlag) (await import('./layoutMessages.ts')).addMessages(world, messagesFlag, { campaign, gm, sam, wren });

// &removes=1 (#2453; layoutRemovePlayer.ts).
if (new URLSearchParams(window.location.search).get('removes') === '1') (await import('./layoutRemovePlayer.ts')).addRemovals(world, { gm, people: { Sam: sam, Jo: jo } });

// &reference=one|five|levels (#2516; layoutReferenceBooks.ts), on the GM's and the player's campaign, not the Player tab's page.
const referenceFlag = new URLSearchParams(window.location.search).get('reference');
if (referenceFlag === 'one' || referenceFlag === 'five' || referenceFlag === 'levels') (await import('./layoutReferenceBooks.ts')).addReferenceBooks(world, referenceFlag, { campaign, gm });

// &stillShown=1|many (#2083; layoutStillShown.ts).
const stillShownFlag = new URLSearchParams(window.location.search).get('stillShown');
if (stillShownFlag) (await import('./layoutStillShown.ts')).addStillShown(world, { campaign, flag: stillShownFlag });

// &vote=open|long|last|mine|ready|over|paused|result (#1686; layoutPlayersVote.ts).
const voteFlag = new URLSearchParams(window.location.search).get('vote');
if (voteFlag) await (await import('./layoutPlayersVote.ts')).addPlayersVote(world, { campaign, sams: wren, flag: voteFlag });

// &suggest=way|wait|rest|long|several (#1690; layoutPlayersSuggest.ts).
const suggestFlag = new URLSearchParams(window.location.search).get('suggest');
if (suggestFlag) await (await import('./layoutPlayersSuggest.ts')).addPlayersSuggestion(world, campaign, suggestFlag);

// &night=1|noon|split|rolls|asked|line|long (#1805; layoutNight.ts): an evening on the Weary Causeway.
const nightFlag = new URLSearchParams(window.location.search).get('night');
if (nightFlag) await (await import('./layoutNight.ts')).addNight(world, { campaign: causeway, caller: bram, asks: causewayTamsin, askedBy: jo, flag: nightFlag });

// &hooksRumours=1|messy|none|unread (#1685; layoutHooksRumours.ts).
const hooksRumours = new URLSearchParams(window.location.search).get('hooksRumours');
if (hooksRumours) await (await import('./layoutHooksRumours.ts')).addHooksRumours(world, { gm, campaign, wren, flag: hooksRumours });

// &timer=running|paused|last|up|refused (#1687; layoutTimer.ts).
const timerFlag = new URLSearchParams(window.location.search).get('timer');
if (timerFlag) (await import('./layoutTimer.ts')).addTimer(world, campaign, timerFlag);

// &added=1|spent|points|long|many (#1843; layoutAddedNotes.ts).
const addedFlag = new URLSearchParams(window.location.search).get('added');
if (addedFlag) await (await import('./layoutAddedNotes.ts')).addAddedNotes(world, { campaign, gm, sam, wren, flag: addedFlag });

// &asks=1|long (#1847; layoutSwitches.ts): a player asks to play another character, for the GM's Scene.
const asksFlag = new URLSearchParams(window.location.search).get('asks');
if (asksFlag) await (await import('./layoutSwitches.ts')).addAsks(world, { campaign, player: sam, flag: asksFlag });

const people: Record<string, string> = { gm, player: sam, new: jo };
const as = new URLSearchParams(window.location.search).get('as');
if (as && people[as]) world.signInAs(people[as]);

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in layout.html');
// &share=1|messy (LU4, #827; frames 75-B1, B2, M2): 255 party XP waiting in the Drowned Marches (180 from foes, 50
// from treasure, 25 from the GM); Wren (a class, 2,950 XP) and Odo (a class) share, Ash has no class yet, and Tamsin is
// a hireling; `messy`: 99,999 XP from a long-named foe and a long-named hireling; `training` (LU10, lu-18; no frame,
// review of #1049, Important 7): the setting's training loses XP shared while training, and Odo is in training.
const shareFlag = new URLSearchParams(window.location.search).get('share');
if (shareFlag === '1' || shareFlag === 'messy' || shareFlag === 'training') {
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: null, level: 3, xp: 2950 }] });
  const odo = world.addCharacter(campaign, 'Odo', { ownerId: jo, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === odo)!, { classes: [{ classRef: null, level: 2, xp: 1500 }], level: 2 });
  const tamsin = world.addCharacter(campaign, shareFlag === 'messy' ? 'Tamsin Underbough-Fenwick, lamp-carrier of the Seventh Sluice-Gate' : 'Tamsin', { approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === tamsin)!, { kind: 'hireling' });
  const xp = (n: number, source: string, amount: number, what: string) => ({
    id: `share-xp-${n}`, campaign_id: campaign, source, amount, what, from_kind: null, from_ref: null, shared_in: null, removed: false, undone: false, version: 1, created_by: gm, created_at: `2026-12-11T06:0${n}:00Z`,
  });
  world.tables.party_xp_lines.push(
    ...(shareFlag === 'messy'
      ? [xp(1, 'foes', 99999, 'The drowned king of the long reed marches and all of his eel-bitten court')]
      : [xp(1, 'foes', 180, 'Bog lurkers'), xp(2, 'treasure', 50, 'Silver chalice'), xp(3, 'gm', 25, 'Saved the ferryman')]),
  );
  if (shareFlag === 'training') {
    const training = {
      kind: 'requirement', id: 'training', name: 'Training', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 }, xpWhile: 'lost',
      note: 'A warden in training wins no experience.', source: 'p. 44',
    };
    world.tables.library_entries.push({ id: 'entry-fen-training', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-training', name: 'Fen training', data: { id: 'fen-training', name: 'Fen training', levelUp: { gates: [training] } } });
    world.tables.trainings.push({
      id: 'training-odo', campaign_id: campaign, actor_id: odo, level: 3, mentor_id: null, mentor_name: '', weeks: 3, cost: {}, started_clock: 0, state: 'allowed', request_id: null, undone: false, version: 1, created_by: gm, created_at: '2026-12-11T05:00:00Z',
    });
  }
}
// &share=1 (review of #1049, nit 14; frame 75-M2): `window.__partyXpTakenOut()` takes every waiting line out of party XP
// as the GM, as another device of the GM's would while the sheet is open, so the open sheet comes to "Nothing waiting".
if (shareFlag === '1') {
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  const { removePartyXpLine } = await import('../modules/characters/partyXp.ts');
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  (window as unknown as { __partyXpTakenOut: () => Promise<string> }).__partyXpTakenOut = async () => {
    for (const line of world.tables.party_xp_lines.filter((l) => l.campaign_id === campaign && !l.removed && !l.shared_in)) {
      const done = await runCommand(registry, world.db, asGm, removePartyXpLine, { campaignId: campaign, lineId: String(line.id) });
      if (!done.ok) return done.message;
    }
    return 'ok';
  };
}
// ?townPage=town|inn|trade: the GM's page of a town (#2246; layoutTownPage.ts).
// &townStart=gm|player: Start expedition from that town (#2254, #2255; townStartScenes.tsx).
if (new URLSearchParams(window.location.search).has('townStart')) (await import('./townStartScenes.tsx')).addTownStart(world, { campaign, gm }, new URLSearchParams(window.location.search));
if (new URLSearchParams(window.location.search).has('townPage')) await (await import('./layoutTownPage.ts')).addTownPage(world, { campaign, gm }, new URLSearchParams(window.location.search));
// &sky=…, &wait=…, &living=…: that town's weather, what waits at its inn, its ways of living (#2246; layoutTownDays.tsx).
if (new URLSearchParams(window.location.search).has('townPage')) (await import('./layoutTownDays.tsx')).addTownDays(world, { campaign, sam, wren }, new URLSearchParams(window.location.search));
// ?changer=player|gm: a town with a money changer, and its pop-up over the page (#2266, #2268; layoutMoneyChanger.tsx).
const changerScene = new URLSearchParams(window.location.search).has('changer') ? await import('./layoutMoneyChanger.tsx') : null;
await changerScene?.addMoneyChanger(world, { campaign, gm, sam, wren }, new URLSearchParams(window.location.search));
if (new URLSearchParams(window.location.search).get('townStart') === 'gm') (await import('./townStartScenes.tsx')).holdPlaces(world, new URLSearchParams(window.location.search).get('places'));
if (new URLSearchParams(window.location.search).get('townStart') === 'gm' && new URLSearchParams(window.location.search).has('visited')) await (await import('./townStartScenes.tsx')).addVisited(world, { campaign, gm, sam, wren }, new URLSearchParams(window.location.search).get('visited') === 'asked');
// ?arrival=art|skyline|…: the arrival in a town (#2252; layoutTownArrival.ts); &arrival=1 is another flag (the harbour's arrival place, above).
const townArrival = new URLSearchParams(window.location.search).get('arrival');
if (townArrival !== null && townArrival !== '1') await (await import('./layoutTownArrival.ts')).addTownArrival(world, { campaign, gm }, new URLSearchParams(window.location.search));
// #1133 group d's pictures (reviews of PR 1436): their scenes are in layoutGroupD.ts.
if ((await import('./layoutGroupD.ts')).wantsGroupD(new URLSearchParams(window.location.search))) {
  (await import('./layoutGroupD.ts')).addGroupDScenes(world, { campaign, gm, sam, wren }, new URLSearchParams(window.location.search));
}
// &share=capped (LU5, #828; frame 75-M1): a big share-out under the one-level limit. 28,000 party XP (6,000 from foes,
// 22,000 from treasure); the setting caps a share-out at one level (Fen XP: `maxOneLevelPerSession`) and the Lantern
// Warden has an XP table; Wren, a level 3 warden with 6,380 XP, is capped; Odo and a 45-letter character take full
// shares; Tamsin is a hireling.
if (shareFlag === 'capped') {
  world.tables.library_entries.push(
    { id: 'entry-fen-xp', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-xp', name: 'Fen XP', data: { id: 'fen-xp', name: 'Fen XP', xp: { maxOneLevelPerSession: true } } },
    { id: 'entry-fen-warden-xp', pack_id: 'pack-fen', kind: 'xpTable', pack_entry_id: 'warden-xp', name: 'Warden XP', data: { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 8000 }, { level: 5, xp: 13000 }] } },
  );
  for (const warden of world.tables.library_entries.filter((e) => e.kind === 'class' && e.pack_entry_id === 'lantern-warden')) warden.data = { ...(warden.data as Record<string, unknown>), xpTableId: 'warden-xp' };
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 3, xp: 6380 }], level: 3 });
  const odo = world.addCharacter(campaign, 'Odo', { ownerId: jo, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === odo)!, { classes: [{ classRef: null, level: 2, xp: 1500 }], level: 2 });
  const bart = world.addCharacter(campaign, 'Bartholomew Reedwater-Finch of the Lower Fens', { approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === bart)!, { classes: [{ classRef: null, level: 1, xp: 0 }] });
  const tamsin = world.addCharacter(campaign, 'Tamsin', { approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === tamsin)!, { kind: 'hireling' });
  const xp = (n: number, source: string, amount: number, what: string) => ({
    id: `share-xp-${n}`, campaign_id: campaign, source, amount, what, from_kind: null, from_ref: null, shared_in: null, removed: false, undone: false, version: 1, created_by: gm, created_at: `2026-12-11T06:0${n}:00Z`,
  });
  world.tables.party_xp_lines.push(xp(1, 'foes', 6000, 'The drowned king and 40 others'), xp(2, 'treasure', 22000, 'The drowned hoard, counted in Brindle'));
}
// &givexp=1|messy (LU6, #829; frames 75-G1, G2, P5, P6): Wren (level 3), Odo (level 2) and Sister Hale (level 9), each
// with a class, and Pip, a hireling; `messy`: a long-named character with 99,999 XP and a long-named hireling.
const giveXpFlag = new URLSearchParams(window.location.search).get('givexp');
if (giveXpFlag === '1' || giveXpFlag === 'messy') {
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: null, level: 3, xp: 2950 }], level: 3 });
  const odo = world.addCharacter(campaign, 'Odo', { ownerId: jo, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === odo)!, { classes: [{ classRef: null, level: 2, xp: 1500 }], level: 2 });
  const hale = world.addCharacter(campaign, giveXpFlag === 'messy' ? 'Sister Hale of the Seventh Sluice-Gate and the Long Reed Stair' : 'Sister Hale', { approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === hale)!, { classes: [{ classRef: null, level: 9, xp: 99999 }], level: 9 });
  const pip = world.addCharacter(campaign, giveXpFlag === 'messy' ? 'Pipistrelle Underbough-Fenwick, lamp-carrier' : 'Pip', { approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === pip)!, { kind: 'hireling', classes: [{ classRef: null, level: 1, xp: 0 }] });
  // &page124=kindred|last (#2635): Odo stands at the highest level; with &two=1 Wren too (layoutPage124.ts).
  addPage124(world, campaign, new URLSearchParams(window.location.search).get('two') === '1' ? [odo, wren] : [odo]);
  givenState(world, campaign, odo);
}
// &hireling=1 (SB25; #1797): Wren is a hireling, who has no Player tab: the GM's tap on her circle keeps the details,
// with + Status.
if (new URLSearchParams(window.location.search).get('hireling') === '1') Object.assign(world.tables.actors.find((a) => a.id === wren)!, { kind: 'hireling' });
// Give to a player (page 13 of the December mockups), only with ?give=…: a character the GM made, waiting to be given
// (its row says "Yours"); ?give=long names it at length and adds a player with a long name.
const giveFlag = new URLSearchParams(window.location.search).get('give');
if (giveFlag === '1' || giveFlag === 'long') {
  world.addCharacter(campaign, giveFlag === 'long' ? 'Ashwin Thistlewood of the Long Stair, called the Lantern-Bearer' : 'Ash');
  if (giveFlag === 'long') world.addMember(campaign, world.addPerson('bart@lantern.example', 'Bartholomew Featherstone-Quillfeather the Younger'), 'player');
}
// The GM's view as the player with long names (page 32, M3b, M3d, M3k), only with ?view=long: a player with a long name
// and their approved character with a long name, so the Players row wraps and the View band cuts its name line, on a
// tablet held sideways too, in every browser's text widths (the band's line holds about 1050 px there).
if (new URLSearchParams(window.location.search).get('view') === 'long') {
  const bart = world.addPerson('bart@lantern.example', 'Bartholomew Featherstone-Quillfeather the Younger, Keeper of the Lamps of the Seventh Sluice-Gate');
  const ashwin = world.addCharacter(campaign, 'Ashwin Thistlewood of the Long Stair, called the Lantern-Bearer', { ownerId: bart });
  world.addMember(campaign, bart, 'player', ashwin);
}
// The Pack in the GM's view as the player (page 32, M3g, M3g2), only with ?viewPack=1: on Wren, a ring whose long
// curse only the GM reads (a hidden field), so its sheet carries the GM's line and "Reveal…"; a cursed sword (M3g2's
// line); and a wand whose charge count is hidden, so its row reads as the player's.
if (new URLSearchParams(window.location.search).get('viewPack') === '1') {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.magicItems = { charges: { 'magic-wand': '2d6', hidden: true, rechargeable: false } };
  const ring = { id: 'mooring-ring', name: 'Mooring ring', category: 'ring', description: 'A plain band of old bronze, green at the seam.' };
  world.tables.library_entries.push({
    id: 'entry-mooring-ring',
    pack_id: 'pack-river',
    kind: 'item',
    pack_entry_id: 'mooring-ring',
    name: 'Mooring ring',
    data: { ...ring, fields: { Curse: 'Whoever wears it cannot step off a boat until the next full moon, and hears the bell of the drowned lock-keeper at every dusk' }, gmOnly: ['fields'] },
  });
  line('line-mooring-ring', wren, 'Mooring ring', { category: 'ring', library_entry_id: 'entry-mooring-ring', source_pack_id: 'pack-river', source_entry_id: 'mooring-ring', item_data: ring });
  // A cursed sword (M3g2): its −1 hidden from the player, its curse a hidden field; Wren a level 1 Lantern Warden with an
  // invented attack figure, so the sword has a to-hit roll ("the true figure is d20 …").
  for (const id of ['entry-lantern-warden', 'entry-fen-warden']) (world.tables.library_entries.find((e) => e.id === id)!.data as Record<string, unknown>).progression = [{ level: 1, attackBonus: 0 }];
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  const sword = { id: 'sluice-sword', name: 'Old bronze sword', category: 'weapon', weapon: { damage: '1d8', magicBonus: -1 } };
  world.tables.library_entries.push({ id: 'entry-sluice-sword', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'sluice-sword', name: 'Old bronze sword', data: { ...sword, cursed: true, gmOnly: ['cursed'] } });
  line('line-sluice-sword', wren, 'Old bronze sword', { category: 'weapon', library_entry_id: 'entry-sluice-sword', source_pack_id: 'pack-river', source_entry_id: 'sluice-sword', item_data: sword });
  Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-wand')!, { charges_hidden: true, charges_used: 1 });
  world.tables.inventory_line_secrets.push({ id: 'line-wand', campaign_id: campaign, charges_total: 999, spent: false });
}
// K22's screens (page 33; batch K2), only with ?k22=1: on Wren, the Bronze ring (the Ring of the Drowned Bell, stored
// unidentified as its face, K22a) and the Hooded lantern with nine hidden facts, a long true name and 999 charges.
if (new URLSearchParams(window.location.search).get('k22') === '1') {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.itemCategories = [
    { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
    { id: 'lantern', name: 'Lanterns', singular: 'Lantern', unidentified: true },
  ];
  const ring = {
    id: 'drowned-bell', name: 'Ring of the Drowned Bell', category: 'ring', slot: 'ring', looks: 'A plain band of old bronze.', appearsAs: 'Bronze ring', noticed: 'Cold to the touch, even by the fire.',
    bonus: '+1 to saves', cursed: true, description: 'Cast from the bronze of a sunken bell. Its wearer is steadier against harm, and cannot take it off within sight of the sea.', source: 'p. 14', gmOnly: ['bonus'],
  };
  const lantern = {
    id: 'nine-tides', name: 'The Old Lantern of the Drowned and of the Nine Tides', category: 'lantern', looks: 'A hooded lantern of green glass, with a ring for the hand.', appearsAs: 'Hooded lantern',
    noticed: 'Cold to the hand, and no smell of oil. The glass is sea-green and thick as a bottle’s foot; held to the ear it hums, low, like a shell.',
    bonus: '+1 to saves against fear', cursed: true, properties: ['Burns without oil', 'Shows what lies under water within ten paces', 'The drowned can see its bearer from as far'],
    fields: { 'Maker’s mark': 'Three waves under a bell' }, description: 'Lit, it burns no oil and shows whatever lies under water within ten paces.', source: 'p. 22', gmOnly: ['bonus', 'fields.Maker’s mark'],
  };
  for (const item of [ring, lantern]) world.tables.library_entries.push({ id: `entry-${item.id}`, pack_id: 'pack-river', kind: 'item', pack_entry_id: item.id, name: item.name, data: item });
  const face = (item: typeof ring | typeof lantern) => ({
    category: item.category, library_entry_id: `entry-${item.id}`, source_pack_id: 'pack-river', source_entry_id: item.id, identified: false, appears_as: item.appearsAs, noticed: item.noticed, revealed_fields: [], version: 1,
    item_data: { id: item.id, category: item.category, looks: item.looks, ...('slot' in item ? { slot: item.slot } : {}) },
  });
  line('line-bronze-ring', wren, 'Bronze ring', face(ring));
  line('line-hooded-lantern', wren, 'Hooded lantern', { ...face(lantern), charges_hidden: true });
  // With &k22charges=unset its hidden count was never rolled (Home Two's audit of #50, findings 4 and 5).
  const unset = new URLSearchParams(window.location.search).get('k22charges') === 'unset';
  world.tables.inventory_line_secrets.push({ id: 'line-hooded-lantern', campaign_id: campaign, charges_total: unset ? null : 999, spent: false });
}
// The spark after the GM tells it (MG-4, #1034; page 85, frames 85-F1 and 85-F1b), only with ?mg4=hidden or ?mg4=told:
// on Wren, worn, the Plain silver ring that is truly the Ring of the still pool (a magic ring), untold (85-F1) or with
// "magic" and its true name told (85-F1b); and a magic vial never hidden, with a 45-letter name and 999 of it.
const mg4Scene = new URLSearchParams(window.location.search).get('mg4');
if (mg4Scene === 'hidden' || mg4Scene === 'told') {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.itemCategories = [
    { id: 'magic-ring', name: 'Magic rings', singular: 'Ring', unidentified: true },
    { id: 'magic-misc', name: 'Wondrous items', singular: 'Wondrous item' },
  ];
  const still = {
    id: 'still-pool', name: 'Ring of the still pool', category: 'magic-ring', slot: 'ring', appearsAs: 'Plain silver ring',
    looks: 'A thin band of tarnished silver, cool to the touch.', description: 'The wearer walks on calm water as on wet sand.',
  };
  world.tables.library_entries.push({ id: 'entry-still-pool', pack_id: 'pack-river', kind: 'item', pack_entry_id: still.id, name: still.name, data: still });
  const told = mg4Scene === 'told';
  // Untold, the line carries its face's category ("ring"), as the database stores it while "magic" is hidden
  // (…_pack10b_1034_1033_category_and_sent_back_word.sql); the GM's device lays the true one back over it.
  const shown = told ? still.category : 'ring';
  line('line-still-pool', wren, told ? still.name : still.appearsAs, {
    category: shown, library_entry_id: 'entry-still-pool', source_pack_id: 'pack-river', source_entry_id: still.id, equipped: true,
    identified: told, appears_as: still.appearsAs, revealed_fields: told ? ['magic', 'name'] : [],
    item_data: told ? { id: still.id, category: shown, slot: still.slot, description: still.description } : { id: still.id, category: shown, slot: still.slot, looks: still.looks },
  });
  line('line-still-air', wren, 'Lantern Warden’s green glass vial of calm air', {
    category: 'magic-misc', weight_coin: 1, stack: 999, qty: 999, item_data: { description: 'Unstopped, it holds a breath of calm air for a short while.' },
  });
  // With &apart=1 (second delta review of PR 1060, finding 5): a hidden thing kept apart, the Reed barge, a vehicle that
  // is truly a "magic-misc" thing, untold, carrying its face's category ("misc") as the database stores it; a player's
  // Pack puts it in the last "Other things" group, the GM's under "Wondrous items".
  if (new URLSearchParams(window.location.search).get('apart') === '1') {
    const barge = { id: 'reed-barge', name: 'Barge of the slow current', category: 'magic-misc', appearsAs: 'Reed barge', vehicle: {} };
    world.tables.library_entries.push({ id: 'entry-reed-barge', pack_id: 'pack-river', kind: 'item', pack_entry_id: barge.id, name: barge.name, data: barge });
    line('line-reed-barge', wren, barge.appearsAs, {
      category: 'misc', library_entry_id: 'entry-reed-barge', source_pack_id: 'pack-river', source_entry_id: barge.id,
      identified: false, appears_as: barge.appearsAs, revealed_fields: [], item_data: { id: barge.id, category: 'misc', vehicle: {}, looks: 'A flat barge of bound reeds.' },
    });
  }
}
// An item's details in words (fixes loop FX3, #657; fxl-5; page 67, frames 67-7 B and C, 67-12 D), only with ?fx3=1: on
// Wren, a Reed cutter whose copy carries the pack's `part` and `replaces` ids, its slot "hand" and its category "weapon";
// and a bell with a long name whose two-word category ("magic-misc") the setting calls "Wondrous item", worn, of no weight.
if (new URLSearchParams(window.location.search).get('fx3') === '1') {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.itemCategories = [
    { id: 'weapon', name: 'Weapons', singular: 'Weapon' },
    { id: 'magic-misc', name: 'Wondrous items', singular: 'Wondrous item' },
  ];
  line('line-reed-cutter', wren, 'Reed cutter', {
    category: 'weapon',
    weight_coin: 30,
    // In 67-7 B's order: Slot, Hands, Category, Weight, then the two ids.
    item_data: { id: 'reed-cutter', name: 'Reed cutter', description: 'A hooked blade on a short haft.', slot: 'hand', hands: 1, category: 'weapon', weightCoin: 30, part: 'rz-arms-and-armour', replaces: ['rz-reed-hook', 'reed-hook-2'] },
  });
  const bell = 'The Bell of the Nine Drowned Lock-keepers of the Lower Sluice';
  line('line-drowned-bell', wren, bell, {
    category: 'magic-misc',
    weight_coin: 0,
    item_data: { id: 'drowned-bell', name: bell, description: 'A green bronze bell no bigger than a thumb, worn on a cord.', slot: 'worn', category: 'magic-misc', weightCoin: 0 },
  });
}

// The Pack's item rows (FX3-16, #867; pir-1, pir-2; page 76, frames 76-B1, 76-P1), only with ?pir=1: Wren's things with
// a short description each (the coat's own notes stand for its description), the sack weighing what it holds, and the
// stash's ewer with one. With ?pir=messy (76-B2, 76-P2) as well: 999 reed arrows, and a magic cloak with a long name,
// 999 coins' weight and a long description. Invented words and figures.
const pirScene = new URLSearchParams(window.location.search).get('pir');
if (pirScene === '1' || pirScene === 'messy') {
  const describe = (id: string, description: string, extra: Record<string, unknown> = {}) => {
    const row = world.tables.inventory_lines.find((l) => l.id === id)!;
    Object.assign(row, extra);
    row.item_data = { ...(row.item_data as Record<string, unknown>), description };
  };
  describe('line-pearls', 'Small grey pearls from the reed beds.');
  describe('line-chalk', 'For marking walls, doors and the way back.');
  describe('line-wand', 'A reed wand that gives a pale light when shaken.');
  describe('line-arrows', 'Light arrows fletched with heron feathers.', pirScene === 'messy' ? { qty: 999 } : {});
  describe('line-sack', 'A plain hemp sack with a drawstring.', { item_data: { container: { capacityCoin: 200, weightEmpty: 5, weightFull: 600 } } });
  describe('line-ewer', 'A tall ewer with a heron for its spout.');
  if (pirScene === 'messy') {
    line('line-storm-cloak', wren, 'Lantern Warden’s oiled storm cloak of the far marsh', {
      category: 'magic-wand',
      weight_coin: 999,
      item_data: { description: 'A heavy cloak of oiled wool that sheds the marsh rain and keeps a lantern’s flame alive in any wind.' },
    });
  }
}

// The magic marker on a told piece (FB-10, #1395; Francis 19 Dec 05:18 UTC), only with ?fb10=1: on Wren, a Notched cutlass
// in the plain weapon category, still unidentified, whose bonus the GM has told (and with it "That it's magic", pick 6);
// and a Dented horn whose magic is untold. Invented names and figures.
if (new URLSearchParams(window.location.search).get('fb10') === '1') {
  line('line-notched-cutlass', wren, 'Notched cutlass', {
    category: 'weapon',
    weight_coin: 30,
    identified: false,
    revealed_fields: ['magic', 'bonus'],
    item_data: { id: 'notched-cutlass', category: 'weapon', description: 'A sailor’s cutlass, its edge nicked in a dozen places.', weapon: { damage: '1d6', magicBonus: 1 } },
  });
  line('line-dented-horn', wren, 'Dented horn', {
    category: 'misc',
    weight_coin: 10,
    identified: false,
    revealed_fields: [],
    item_data: { id: 'dented-horn', category: 'misc', description: 'A brass horn with a dent in its bell.' },
  });
}

// The item's pop-up (FX2-8, #749; fx2-6, fx2-7; page 72, frames 72-B4, B5, B5b, B5c and P2), only with ?fx2item=1: on
// Wren, the four kinds as the frames draw them (a reed sling with its pouch of 12 sling stones, a reed-plate coat, a storm
// lantern and a silver heron brooch), and the messy case, a 45-letter spear with eight qualities, three of them with no
// words. River rules names the qualities' words, the categories' words, the heron coin and the brooch's category as
// treasure. Invented names, words and figures.
if (new URLSearchParams(window.location.search).get('fx2item') === '1') {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  const enc = rules.encumbrance as Record<string, unknown>;
  rules.encumbrance = { ...enc, treasureWeights: { ...(enc.treasureWeights as Record<string, unknown>), jewellery: null } };
  if (!Array.isArray(rules.currency)) rules.currency = [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 1 }];
  rules.itemCategories = [
    { id: 'weapon', name: 'Weapons', singular: 'Weapon' },
    { id: 'light', name: 'Lights', singular: 'Light' },
    { id: 'jewellery', name: 'Jewellery' },
  ];
  rules.itemQualities = [
    { name: 'Missile', text: 'Close: +1 to hit. Far: −2 to hit.' },
    { name: 'Blunt', text: 'Strikes without an edge.' },
    { name: 'Quiet', text: 'Makes no sound.' },
    { name: 'Snag', text: 'Catches in brush.' },
    { name: 'Floats', text: 'Worn in water, it keeps its wearer up.' },
    { name: 'Melee', text: 'Used hand to hand.' },
  ];
  const stones = { id: 'sling-stone', name: 'Sling stones', category: 'ammunition', unitName: 'sling stone', pluralName: 'sling stones', weightCoin: 1 };
  line('line-sling-stones', wren, 'Sling stones', { category: 'ammunition', qty: 12, stack: 20, weight_coin: 1, source_entry_id: 'sling-stone', item_data: stones });
  line('line-reed-sling', wren, 'Reed sling', {
    category: 'weapon',
    weight_coin: 15,
    equipped: true,
    item_data: {
      id: 'reed-sling', name: 'Reed sling', category: 'weapon', slot: 'hand', hands: 1, weightCoin: 15, value: { heron: 3 }, source: 'Fen Almanac, p. 58',
      blurb: 'A fen child’s sling.',
      description: 'A cord of twisted reed and a leather cup; a fen child’s first weapon, and a poacher’s last.',
      weapon: { damage: '1d3', qualities: ['Missile (30/60/90)', 'Blunt', 'Quiet', 'Snag'], modes: { button: 'pouch', list: [{ id: 'stones', name: 'Sling stones', draws: { itemId: 'sling-stone' } }] } },
      weaponTags: ['Missile', 'Blunt'],
    },
  });
  line('line-reed-coat', wren, 'Reed-plate coat', {
    category: 'armour',
    weight_coin: 150,
    item_data: { id: 'reed-coat', name: 'Reed-plate coat', category: 'armour', slot: 'armour', armourType: 'light', armour: { aac: 13, type: 'light' }, qualities: ['Floats'], weightCoin: 150, value: { heron: 30 }, description: 'Bundled reeds lacquered hard and laced in rows.' },
  });
  line('line-storm-lantern', wren, 'Storm lantern', {
    category: 'light',
    weight_coin: 30,
    item_data: { id: 'storm-lantern', name: 'Storm lantern', category: 'light', weightCoin: 30, value: { heron: 10 }, description: 'Shuttered on three sides; it keeps its flame in fen wind.', fields: { Burns: '4 turns a refill of oil' } },
  });
  line('line-heron-brooch', wren, 'Silver heron brooch', {
    category: 'jewellery',
    weight_coin: 1,
    item_data: { id: 'heron-brooch', name: 'Silver heron brooch', category: 'jewellery', weightCoin: 1, value: { heron: 40 }, description: 'A heron in flight, its eye a chip of green glass.' },
  });
  const spear = 'The long hooked eel-spear of the drowned ferry';
  line('line-eel-spear', wren, spear, {
    category: 'weapon',
    weight_coin: 999,
    item_data: {
      id: 'eel-spear', name: spear, category: 'weapon', slot: 'hand', hands: 2, weightCoin: 999, value: { heron: 999 },
      description: 'Black bog-oak, iron-shod, with a barbed hook behind the blade for pulling eels and ferrymen out of the water.',
      weapon: { damage: '1d10', qualities: ['Melee', 'Snag', 'Missile (10/20/30)', 'Blunt', 'Hooked', 'Reach of the long pole', 'Slow'] },
      weaponTags: ['Melee', 'Missile'],
    },
  });
}

// The item's sheet and the container's sheet (LR-7, #1028; page 85, frames 85-B1 and 85-B2, approved 2026-12-10), only
// with ?lr7=1: Wren wears a backpack holding a coil of rope, dry rations and a waterskin; an empty belt pouch, and a
// quiver that holds only arrows; with ?lr7=messy the backpack holds a 45-letter thing and 999 rations, which fill it
// past its most. Invented names and figures.
const lr7 = new URLSearchParams(window.location.search).get('lr7');
if (lr7 === '1' || lr7 === 'messy' || lr7 === 'quiver') {
  line('line-backpack', wren, 'Backpack', { weight_coin: 20, equipped: true, item_data: { slot: 'worn', container: { capacityCoin: 400 }, description: 'Waxed canvas on a willow frame.' } });
  // The rope's category has the pack's own name, "Adventuring gear", which its sheet's Type says (85-B1; ruling 8 of
  // sitting C on PR 1053); its word for one, "Piece of gear", is not what Type says.
  const lr7Rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  lr7Rules.itemCategories = [...(Array.isArray(lr7Rules.itemCategories) ? lr7Rules.itemCategories : []), { id: 'lr7-gear', name: 'Adventuring gear', singular: 'Piece of gear' }];
  line('line-rope', wren, 'Coil of rope', { category: 'lr7-gear', weight_coin: 25, container_line_id: 'line-backpack', item_data: { description: 'Fifty feet of hemp rope, tarred at both ends.', value: { heron: 1 } } });
  line('line-rations', wren, 'Dry rations', { weight_coin: 5, qty: lr7 === 'messy' ? 999 : 3, stack: 999, container_line_id: 'line-backpack' });
  line('line-waterskin', wren, 'Waterskin', { weight_coin: 10, container_line_id: 'line-backpack' });
  line('line-pouch', wren, 'Belt pouch', { weight_coin: 1, item_data: { container: { capacityCoin: 50 } } });
  line('line-quiver', wren, 'Quiver', { weight_coin: 5, item_data: { container: { capacityCount: 24, holds: ['ammunition'] } } });
  if (lr7 === 'messy') line('line-long-net', wren, 'Long weighted eel net of the drowned ferrymen', { weight_coin: 60, container_line_id: 'line-backpack' });
}
// The quiver's kind in use (pt-29; 85-A1; review of PR 1053, finding 6), only with ?lr7=quiver: the same pack, and Wren
// holds a bow that fires either of two kinds of arrow, both in the quiver; the bow fires the heron-fletched ones now, so
// they read "In use ✓" and the silver-tipped ones offer "Fire these". Invented names and figures.
if (lr7 === 'quiver') {
  const quiverMode = (id: string, name: string, itemId: string) => ({ id, name, draws: { itemId } });
  line('line-lr7-bow', wren, 'Fen bow', {
    category: 'weapon', weight_coin: 30, equipped: true, mode_id: 'heron',
    item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d6', modes: { button: 'quiver', list: [quiverMode('heron', 'Heron-fletched arrows', 'lr7-heron-arrows'), quiverMode('silver', 'Silver-tipped arrows', 'lr7-silver-arrows')] } } },
  });
  line('line-lr7-heron', wren, 'Heron-fletched arrows', { category: 'ammunition', weight_coin: 1, qty: 18, stack: 20, source_entry_id: 'lr7-heron-arrows', container_line_id: 'line-quiver' });
  line('line-lr7-silver', wren, 'Silver-tipped arrows', { category: 'ammunition', weight_coin: 1, qty: 4, stack: 20, source_entry_id: 'lr7-silver-arrows', container_line_id: 'line-quiver' });
}

// Two weapons and the hands rule (#1021; sc-3, sc-4), only with ?hands=1: Wren holds two one-handed weapons and carries a
// two-handed one, all with long names, so In hand on its sheet puts both away and the toast names them. Invented.
if (new URLSearchParams(window.location.search).get('hands') === '1') {
  const held = (id: string, name: string, hands: number, equipped: boolean) => line(id, wren, name, { category: 'weapon', weight_coin: 30, equipped, item_data: { slot: 'hand', hands, weapon: { damage: '1d6' } } });
  held('line-hands-hook', 'Boat hook of the seven drowned lantern cairns', 1, true);
  held('line-hands-spear', 'Reed spear of the old water gates at the weir', 1, true);
  held('line-hands-maul', 'Bog maul of the last keeper of the long marsh', 2, false);
}

// Add item (LR-8, #1029; page 85, 85-C1, 85-G3, 85-P2), only with ?lr8=1: lanterns from both packs (the River's storm
// lantern, the Fen's bullseye), so the table and the packs sheet show two packs; with ?lr8=messy also a lantern with a
// 45-letter name and one that weighs 999. Invented names and figures.
const lr8 = new URLSearchParams(window.location.search).get('lr8');
if (lr8 === '1' || lr8 === 'messy') {
  world.tables.library_entries.push(
    { id: 'entry-lr8-storm-lantern', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'storm-lantern', name: 'Storm lantern', data: { id: 'storm-lantern', name: 'Storm lantern', category: 'gear', weightCoin: 30, value: { heron: 4 }, blurb: 'Hooded; burns oil' } },
    { id: 'entry-lr8-bullseye', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'bullseye-lantern', name: 'Bullseye lantern', data: { id: 'bullseye-lantern', name: 'Bullseye lantern', category: 'gear', weightCoin: 35, blurb: 'Throws a beam 60 ft' } },
  );
}
if (lr8 === 'messy') {
  world.tables.library_entries.push(
    { id: 'entry-long-lantern', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'long-lantern', name: 'Long hooded lantern of the drowned ferrymen', data: { id: 'long-lantern', name: 'Long hooded lantern of the drowned ferrymen', category: 'gear', weightCoin: 40, value: { heron: 12 }, blurb: 'Hung from the prow; burns fish oil all night' } },
    { id: 'entry-iron-lantern', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'iron-lantern', name: 'Iron lighthouse lantern', data: { id: 'iron-lantern', name: 'Iron lighthouse lantern', category: 'gear', weightCoin: 999, value: { heron: 999 } } },
  );
}

// The GM's Rules tile, Region and Adventure with something to read (#1742), only with &region=1 or &region=messy.
const regionFlag = new URLSearchParams(window.location.search).get('region');
if (regionFlag === '1' || regionFlag === 'messy' || regionFlag === 'run') (await import('./layoutRegion.ts')).addRegion(world, regionFlag);
// The setting's rules on a pursuit in Adventure (#1679), only with &pursuit=1.
if (new URLSearchParams(window.location.search).get('pursuit') === '1') (await import('./layoutRegion.ts')).addPursuit(world);

// Equipment rules and Equipment lists (LR-9, #1030; page 85, 85-G1, 85-G2, 85-P1), only with ?lr9=1: gear's rules in
// both packs (the River's two pages, the Fen's one) and two weapons, so the lists hold a Weapons table across both
// packs; with ?lr9=messy also a weapon with a 45-letter name that weighs 999, and a page with a 45-letter heading;
// with ?lr9=types also eight more types, one with a long name, so Equipment lists has eleven (F-074; 94-8B, 94-P4).
// Invented names, words and figures.
const lr9 = new URLSearchParams(window.location.search).get('lr9');
if (lr9 === '1' || lr9 === 'messy' || lr9 === 'types') {
  const gearEntry = (pack: string, kind: string, id: string, name: string, data: Record<string, unknown>) => ({ id: `entry-lr9-${id}`, pack_id: pack, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  world.tables.library_entries.push(
    gearEntry('pack-river', 'gmReferencePanel', 'river-gear', 'Equipment', {
      title: 'Equipment',
      rulesFor: 'gear',
      entries: [
        { heading: 'Buying gear', text: 'A character starts with the coin they rolled and buys from the lists.', source: 'p. 12' },
        { heading: 'Weight', text: 'Every thing’s weight is given in coins. Small things a character carries without counting are marked "small".' },
      ],
    }),
    gearEntry('pack-river', 'gmReferencePanel', 'river-treasure', 'Treasure’s weight', { title: 'Treasure’s weight', rulesFor: 'gear', entries: [{ heading: 'Coins and gems', text: 'A coin weighs one; a gem weighs one; a ring weighs ten.' }] }),
    gearEntry('pack-fen', 'gmReferencePanel', 'fen-loads', 'Loads by the thing', { title: 'Loads by the thing', rulesFor: 'gear', entries: [{ heading: 'Counting', text: 'Each thing counts as one.' }] }),
    gearEntry('pack-river', 'item', 'eel-knife', 'Eel knife', { category: 'weapon', weightCoin: 10, value: { heron: 3 }, weapon: { damage: '1d4', qualities: ['Melee', 'Thrown'] }, description: 'A thin blade for gutting eels.' }),
    gearEntry('pack-fen', 'item', 'marsh-spear', 'Marsh spear', { category: 'weapon', weightCoin: 30, value: { heron: 4 }, weapon: { damage: '1d6', qualities: ['Melee', 'Thrown', 'Brace'] } }),
  );
  if (lr9 === 'types') {
    const typeRules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
    const more = [
      ['lr9-blades', 'Blades and staves', 'Willow staff'],
      ['lr9-shot', 'Shot and bolts', 'Clay shot'],
      ['lr9-armour', 'Armour', 'Reed vest'],
      ['lr9-beasts', 'Beasts', 'Marsh pony'],
      ['lr9-tack', 'Harness, saddles and riding tack', 'Reed saddle'],
      ['lr9-carts', 'Carts and wagons', 'Peat cart'],
      ['lr9-boats', 'Boats and barges', 'Punt'],
      ['lr9-lantern', 'Lantern goods', 'Fish oil flask'],
    ] as const;
    typeRules.itemCategories = [...(Array.isArray(typeRules.itemCategories) ? typeRules.itemCategories : []), ...more.map(([id, name]) => ({ id, name }))];
    for (const [id, , thing] of more) world.tables.library_entries.push(gearEntry('pack-river', 'item', `${id}-thing`, thing, { category: id, weightCoin: 10, value: { heron: 2 } }));
  }
  if (lr9 === 'messy') {
    world.tables.library_entries.push(
      gearEntry('pack-river', 'item', 'long-hook', 'Long barbed eel hook of the drowned ferrymen', { category: 'weapon', weightCoin: 999, value: { heron: 999 }, weapon: { damage: '1d8', qualities: ['Melee', 'Reach', 'Two-handed'] } }),
      gearEntry('pack-fen', 'gmReferencePanel', 'fen-long', 'Long', { title: 'Carrying the boats of the drowned ferrymen', rulesFor: 'gear', entries: [{ heading: 'Portage', text: 'Two carry a boat; it counts as 999 coins.' }] }),
      // F-072 (#1367): a rule written as plain words, a line each, with bare heading lines and a "|" table.
      gearEntry('pack-river', 'gmReferencePanel', 'river-plain', 'Burden by the line', {
        title: 'Burden by the line',
        rulesFor: 'gear',
        entries: [{ heading: 'Carrying', text: 'Tracking the load\nCount every coin a walker carries.\nTreasure weights\nTreasure | Weight in coins\nCoin (any kind) | 1\nPearl | 1\nSilver ring of the drowned ferrymen | 999\nThe table is for treasure only.', source: 'p. 13' }],
      }),
      // F-073 (#1367): a long name beside long qualities, which once left the Item column a few letters wide.
      gearEntry('pack-river', 'item', 'eel-oil', 'Eelbane tincture (1 command)', { category: 'weapon', weightCoin: 1, value: { heron: 25 }, weapon: { damage: '1d4', qualities: ['Splash (10 ft)', 'Thrown (10/20/30)', 'Two-handed', 'Brace', 'Slow to ready'] } }),
    );
  }
}

// &made=1|many (#2229; layoutMadeThings.ts): the modifiers and qualities the custom item's form offers.
const madeFlag = new URLSearchParams(window.location.search).get('made');
if (madeFlag) (await import('./layoutMadeThings.ts')).addMadeThings(world, madeFlag);

// &oneButton=camp|give|answer (#2457; layoutOneButton.ts): the states where one end button has the main color.
const oneButtonFlag = new URLSearchParams(window.location.search).get('oneButton');
if (oneButtonFlag) (await import('./layoutOneButton.ts')).addOneButton(world, oneButtonFlag, { gm, player: sam, campaign, character: wren, camp: reedCamp });

// &campSlept=hit|marked|miss|bad|unread|roll (#2793; layoutCampSlept.ts): the Sleep step of The Reed Camp after its night check.
const campSleptFlag = new URLSearchParams(window.location.search).get('campSlept');
if (campSleptFlag) (await import('./layoutCampSlept.ts')).addCampSlept(world, campSleptFlag, { gm, rulesSets: fenPack.rulesSets ?? [], camp: reedCamp });

// The Scene in the GM's view as the player (page 32, M3i; C15f), only with ?viewScene=1: Sam's request waiting on the
// GM ("Search the hold"), so the view's prompt slot shows it with its Cancel. Use with &placePage=spot&ways=1 for M3i's
// place and ways.
if (new URLSearchParams(window.location.search).get('viewScene') === '1') {
  world.tables.requests.push({
    id: 'request-view-scene', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'askGm', direction: 'playerAsks',
    text: 'Search the hold', cost_text: '', prompt: {}, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null,
    created_at: '2026-11-22T10:00:00Z', version: 1, undone: false,
  });
}
// ?bought=1|long (TC13 piece C; TW4a step 3, PK10b): the GM's "In stock" waiting for Wren's reply on the player's
// Scene, so Buy it and its toast can be drawn: a reed rope at 2 herons (the page's coins name no single heron), or
// (`long`) a thing named at length at 999 herons, or (`two`, sitting C's C8) the reed rope and a second answer, an eel
// trap at 3 herons, both waiting at once. Use with &coin=1, so the price reads as the setting's coins. Names and prices
// are invented.
const boughtFlag = new URLSearchParams(window.location.search).get('bought');
if (boughtFlag === 'two') {
  world.tables.requests.push({
    id: 'answer-bought-second', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
    text: 'Eel trap, The Reed Market', cost_text: '', prompt: { serviceId: 'reed-market', shop: 'The Reed Market', itemId: null, item: 'Eel trap', price: '3 herons' }, entry: null, status: 'answered',
    answer_kind: 'hitMissChoice', answer: { kind: 'buy', result: 'inStock', price: '3 herons', note: '' }, answered_at: '2026-11-14T11:20:00Z', reply: null, undone: false, version: 1, created_by: gm, created_at: '2026-11-14T11:15:00Z',
  });
}
if (boughtFlag === '1' || boughtFlag === 'long' || boughtFlag === 'two') {
  const [item, price] = boughtFlag === 'long' ? ['A bundle of tallow candles wrapped in oilcloth for the Lantern Warden', '999 herons'] : ['Reed rope', '2 herons'];
  world.tables.requests.push({
    id: 'answer-bought', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
    text: `${item}, The Reed Market`, cost_text: '', prompt: { serviceId: 'reed-market', shop: 'The Reed Market', itemId: null, item, price }, entry: null, status: 'answered',
    answer_kind: 'hitMissChoice', answer: { kind: 'buy', result: 'inStock', price, note: '' }, answered_at: '2026-11-14T11:10:00Z', reply: null, undone: false, version: 1, created_by: gm, created_at: '2026-11-14T11:00:00Z',
  });
}
// What the folded rail keeps (mn-2), only with ?railSigil=1: the retired campaign takes a 60-character name, and it and
// the Drowned Marches a sigil picture (the layout check serves files.example's pictures itself).
if (new URLSearchParams(window.location.search).get('railSigil') === '1') {
  world.tables.campaigns.find((c) => c.id === fen)!.name = 'The Old Fen Road to the Drowned Bell Tower of Saltwick Marsh';
  for (const id of [campaign, fen]) {
    world.tables.assets.push({ id: `asset-sigil-${id}`, campaign_id: id, kind: 'sigil', uploaded_by: gm, visibility: 'all' });
    world.files.set(`${id}/asset-sigil-${id}`, new Blob(['sigil']));
    world.tables.campaigns.find((c) => c.id === id)!.sigil_asset_id = `asset-sigil-${id}`;
  }
}

// The stand-in database as the screens get it (row test-creation-world). The in-memory database answers in the page,
// so a layout check's page.route can't make a send fail; these flags do it here instead:
//   &send=refuse   the send command (character.send) comes back refused, the device still online
//   &send=offline  the send fails as it does when the connection drops: the device reads offline, the send errors.
//                  The device stays offline for the page's life, so Try again never succeeds in this world.
//   &slow=1        every answer from the database waits 600 ms, past the 300 ms before creation's loading state shows
//   &reads=…       the campaign store's read functions (scene_for_players and its two small ones, player_tab_for_players, pack_for_players;
//                  page 71, perf P8) from the first: `none` gets no answer, `offline` too with the device offline (for
//                  the page's life), `refuse` is refused. A check that wants them answered first and then not sets
//                  `window.harnessReads` to `hold` (never answers: catching up), `none` or `refuse` and wakes the page
//                  (a `focus` event): the store reads again at once. Only with the flag (`&reads=live` for none at first).
//                  `window.harnessRelease()` lets the reads held so far answer as the database (page 80, DC2).
//   &net=hold      EVERY database call (each rpc and each read of a table) waits, from the first, until
//                  `window.harnessRelease()`; then all answer as the database, and so does every call after. `&net=live`:
//                  none held at first; a check sets `window.harnessNet` to `hold` later, or to one rpc's name to hold
//                  that write alone while every read answers; a table's name (`&net=campaigns`) holds the reads
//                  of that table alone (#2319). A check that claims "no network" uses `hold`, not `&reads=hold`, which holds only the three store reads and lets everything else answer
//                  at once (retro of device copy two, finding 1: 80-A1 passed while the real open waited for the
//                  setting rules).
//   &gone=<id>     that inventory line is not in the world (DC2, #886; page 80-A3): taken back since this device's copy
//                  was made. A check loads the page once without it, so the copy holds it, then again with it.
//   &taps=…        the taps shown at once (page 71, perf P7b; DC4, DC7): their writes (hit points' update of `actors`,
//                  the rpcs in TAP_RPCS below) `hold` (never answer: waiting, then no answer at 10 s),
//                  `refuse` (no right), `stale` (changed first) or `short` (the purse holds 8 herons). A check that
//                  wants the page opened first sets `window.harnessTaps` later (`&taps=live`: none at first).
//   &lost=<ids>    the pack pictures with these ids fail to upload while `window.harnessLost` names them (#2015).
//   &actors=live   every read of `actors` fails ("Failed to fetch") once a check sets `window.harnessActors` to `fail`:
//                  a sheet opened then shows its can't-read state (the GM's view, PR 1182 delta review, Important 3).
//   &unread=<name>  every read of that table, or call of that rpc, fails ("Failed to fetch"), from the first (#2524):
//                  `profiles` for the account that can't be loaded, `peek_invite` for an invite that can't be checked.
// With none of them, the database itself, untouched.
const STORE_READS = new Set(['scene_for_players', 'scene_now_for_players', 'scene_ways_for_players', 'player_tab_for_players', 'pack_for_players']);
// `advance_clock`: the GM's main advance, shown at once on his clock slice (DC4, #887; page 80, 80-C1 to C4, P3).
// `purse_give`, `purse_take` and the light's writes: a give, a stash's Take of coin and a light tap, shown at once (DC7,
// #892; review S5; page 71's states on these values). `use_ability`: a use spent or given back (#2210).
// The GM's eyes on the Region sheet, and Reveal in a door's pop-up (#2315).
const EYE_RPCS = ['set_knowledge_share', 'set_place_rule_switch', 'reveal_way'];
const TAP_RPCS = new Set(['move_line', 'purse_spend', 'advance_clock', 'purse_give', 'purse_take', 'light_light', 'douse_light', 'keep_light_lit', 'refill_and_light', 'refill_light', 'use_ability', ...EYE_RPCS]);
/** `&taps=…` (above): the taps' writes answered as `window.harnessTaps` says, from the moment each is sent. */
function tapsAnswered(db: typeof world.db, first: string) {
  const w = window as unknown as { harnessTaps?: string };
  w.harnessTaps = first === 'live' ? undefined : first;
  const refusal = (mode: string, args: unknown) =>
    mode === 'refuse'
      ? { code: '42501', message: "You don't have permission to do that." }
      : mode === 'stale'
        ? { code: 'GR409', message: 'Saved from an old copy.' }
        : { code: 'GR422', message: 'Short.', details: JSON.stringify({ name: world.tables.actors.find((a) => a.id === (args as { actor?: string }).actor)?.name ?? 'Wren', coin: 'heron', has: 8 }) };
  // A request's stand-in: its headers and signal taken and dropped, its answer the mode's (`hold`: none ever).
  const answered = (mode: string, args: unknown) => {
    const answer = mode === 'hold' ? new Promise<never>(() => undefined) : Promise.resolve({ data: null, error: refusal(mode, args) });
    const request = { setHeader: () => request, abortSignal: () => request, then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => answer.then(done, fail) };
    return request;
  };
  const rpc = db.rpc.bind(db) as (name: string, args: unknown) => unknown;
  (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => (TAP_RPCS.has(name) && w.harnessTaps ? answered(w.harnessTaps, args) : rpc(name, args));
  // Hit points: the update of `actors` (setHp's one write) is answered in its place.
  const from = db.from.bind(db) as (table: string) => { update: (patch: unknown) => unknown };
  (db as unknown as { from: unknown }).from = (table: string) => {
    const query = from(table);
    if (table !== 'actors') return query;
    const update = query.update.bind(query);
    query.update = (patch: unknown) => {
      const mode = w.harnessTaps;
      if (!mode) return update(patch);
      const stand = answered(mode === 'short' ? 'refuse' : mode, null);
      const chain: Record<string, unknown> = { then: stand.then, eq: () => chain, select: () => chain, setHeader: () => chain, abortSignal: () => chain };
      return chain;
    };
    return query;
  };
}

/** A call held back until its turn in `held`; the headers a command sets on it (its log tag) go with it then. */
function heldCall(held: (() => void)[], rpc: (name: string, args: unknown) => unknown, name: string, args: unknown) {
  const headers: [string, string][] = [];
  const answer = new Promise((done) =>
    held.push(() => done(headers.reduce((call, [key, value]) => (call as { setHeader: (k: string, v: string) => unknown }).setHeader(key, value), rpc(name, args)))),
  );
  const call = Object.assign(answer, { setHeader: (key: string, value: string) => (headers.push([key, value]), call) });
  return call;
}

/** `&net=hold` (above): every rpc and every read of a table waits while `window.harnessNet` is `hold`. */
function netHeld(db: typeof world.db, first: string) {
  const w = window as unknown as { harnessNet?: string; harnessRelease?: () => void };
  w.harnessNet = first === 'live' ? undefined : first;
  const held: (() => void)[] = [];
  const before = w.harnessRelease;
  w.harnessRelease = () => {
    w.harnessNet = undefined;
    before?.();
    for (const answer of held.splice(0)) answer();
  };
  const rpc = db.rpc.bind(db) as (name: string, args: unknown) => unknown;
  (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
    w.harnessNet === 'hold' || w.harnessNet === name ? heldCall(held, rpc, name, args) : rpc(name, args);
  type Query = { then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => PromiseLike<unknown> };
  const from = db.from.bind(db) as unknown as (table: string) => Query;
  (db as unknown as { from: unknown }).from = (table: string) => {
    const query = from(table);
    const answer = query.then.bind(query);
    // The builder returns itself from each step, so its `then` is the one awaited (as actorsFail relies on).
    query.then = (done, fail) =>
      w.harnessNet === 'hold' || w.harnessNet === table ? new Promise((resume) => held.push(() => resume(undefined))).then(() => answer(done, fail)) : answer(done, fail);
    return query;
  };
}

/** `&actors=live` (above): reads of `actors` fail while `window.harnessActors` is `fail`, from the moment it is set. */
function actorsFail(db: typeof world.db) {
  const w = window as unknown as { harnessActors?: string };
  type Query = { then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => PromiseLike<unknown> };
  const from = db.from.bind(db) as unknown as (table: string) => Query;
  (db as unknown as { from: unknown }).from = (table: string) => {
    const query = from(table);
    if (table !== 'actors') return query;
    // The builder returns itself from each step (`eq`, `maybeSingle`), so its `then` is the one awaited.
    const answer = query.then.bind(query);
    query.then = (done, fail) => (w.harnessActors === 'fail' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }).then(done, fail) : answer(done, fail));
    return query;
  };
}

/** `&unread=<name>` (above): every read of that one table, or call of that one rpc, fails. */
function firstReadFails(db: typeof world.db, name: string) {
  const failed = { data: null, error: { message: 'Failed to fetch' } };
  const rpc = db.rpc.bind(db) as (called: string, args: unknown) => unknown;
  (db as unknown as { rpc: unknown }).rpc = (called: string, args: unknown) => (called === name ? Promise.resolve(failed) : rpc(called, args));
  type Query = { then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => PromiseLike<unknown> };
  const from = db.from.bind(db) as unknown as (table: string) => Query;
  (db as unknown as { from: unknown }).from = (table: string) => {
    const query = from(table);
    if (table === name) query.then = (done, fail) => Promise.resolve(failed).then(done, fail);
    return query;
  };
}

/**
 * `&lost=<id>,<id>` (above): a pack's pictures with these ids don't reach Storage (#2015), answered at once with no
 * second try, while `window.harnessLost` names them; `hold` there leaves every one on its way.
 */
function picturesLost(db: typeof world.db, first: string) {
  const w = window as unknown as { harnessLost: string };
  w.harnessLost = first;
  const from = db.storage.from.bind(db.storage);
  db.storage.from = (bucket) => {
    const files = from(bucket);
    const upload = files.upload.bind(files);
    return Object.assign(files, {
      upload: (...sent: Parameters<typeof upload>) => {
        if (w.harnessLost === 'hold') return new Promise<never>(() => undefined);
        const lost = w.harnessLost.split(',').includes(sent[0].split('/').pop()!);
        return lost ? Promise.resolve({ data: null, error: { message: 'Bad Request', status: 400 } }) : upload(...sent);
      },
    });
  };
}

function harnessDb(db: typeof world.db): typeof world.db {
  const params = new URLSearchParams(window.location.search);
  const send = params.get('send');
  const slow = params.get('slow') === '1';
  const reads = params.get('reads');
  const gone = world.tables.inventory_lines.findIndex((l) => l.id === params.get('gone'));
  if (gone >= 0) world.tables.inventory_lines.splice(gone, 1);
  if (reads) {
    const w = window as unknown as { harnessReads?: string };
    w.harnessReads = reads === 'live' ? undefined : reads;
    if (reads === 'offline') Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const rpc = db.rpc.bind(db) as (name: string, args: unknown) => unknown;
    const held: (() => void)[] = [];
    (window as unknown as { harnessRelease?: () => void }).harnessRelease = () => {
      for (const answer of held.splice(0)) answer();
    };
    (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => {
      const mode = STORE_READS.has(name) ? w.harnessReads : undefined;
      // Held until `window.harnessRelease()` (DC2, #886: page 80's checks then let the held reads answer as the database).
      if (mode === 'hold') return new Promise((done) => held.push(() => done(rpc(name, args))));
      if (mode === 'none' || mode === 'offline') return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      if (mode === 'refuse') return Promise.resolve({ data: { refused: true }, error: null });
      return rpc(name, args);
    };
  }
  // `&eyes=unread` (#2191): the eyes of a magic item at a place are not read.
  if (params.get('eyes') === 'unread') {
    const rpc = db.rpc.bind(db) as (name: string, args: unknown) => unknown;
    (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
      name === 'magic_item_rows' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args);
  }
  // `&mentors=unread` (#2319): the mentors a player may train with are not read.
  if (params.get('mentors') === 'unread') {
    const rpc = db.rpc.bind(db) as (name: string, args: unknown) => unknown;
    (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) =>
      name === 'shown_mentors' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args);
  }
  if (params.get('unread')) firstReadFails(db, params.get('unread')!);
  if (params.get('net')) netHeld(db, params.get('net')!);
  if (params.get('taps')) tapsAnswered(db, params.get('taps')!);
  if (params.get('actors') === 'live') actorsFail(db);
  if (params.get('lost')) picturesLost(db, params.get('lost')!);
  if (send !== 'refuse' && send !== 'offline' && !slow) return db;
  const commandOf = (headers: Headers | undefined) => {
    const value = headers?.get(EVENT_HEADER);
    if (!value) return null;
    try {
      return (JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)))) as { type?: string }).type ?? null;
    } catch {
      return null;
    }
  };
  const later = <T,>(value: T) => (slow ? new Promise<T>((resolve) => window.setTimeout(() => resolve(value), 600)) : Promise.resolve(value));
  type Thenable = { headers?: Headers; then: (onDone?: (value: unknown) => unknown, onFail?: (reason: unknown) => unknown) => PromiseLike<unknown> };
  // Depends on the query builder's shape: `db.from(table)` returns one thenable object (with a `headers` Headers), so
  // replacing its `then` catches the request when it is awaited. A builder that returned a fresh object per step would escape it.
  const from = db.from.bind(db);
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property !== 'from') return Reflect.get(target, property, receiver) as unknown;
      return (table: Parameters<typeof db.from>[0]) => {
        const query = from(table) as unknown as Thenable;
        const answer = query.then.bind(query);
        // The command's name is in the request's header, set after this returns: read it when the query is awaited.
        query.then = (onDone, onFail) => {
          const command = commandOf(query.headers);
          if (command === 'character.send' && send === 'refuse') return later({ data: null, error: { message: "You don't have permission to do that.", code: '42501' } }).then(onDone, onFail);
          if (command === 'character.send' && send === 'offline') {
            Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
            return later(null).then(() => Promise.reject(new TypeError('Failed to fetch'))).then(onDone, onFail);
          }
          return slow ? later(null).then(() => answer(onDone, onFail)) : answer(onDone, onFail);
        };
        return query;
      };
    },
  });
}

// &presets=lost (#842, SP4; Francis, 9 Dec: "Each pack's own, everywhere"): River Rules' rules set names two presets,
// and Fen Rules, above it in the stack, has a rules set of the same id that wins it. Rules for this campaign still
// lists River Rules' own presets in its group.
if (new URLSearchParams(window.location.search).get('presets') === 'lost') {
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>, {
    optionPresets: [
      { id: 'river-gentle', name: 'Gentle river', notes: 'Lanterns burn without oil.' },
      { id: 'river-hard', name: 'Hard river', notes: 'Lanterns need oil.' },
    ],
  });
  world.tables.library_entries.push({ id: 'entry-fen-river-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'river-rules', name: 'Fen river rules', data: { id: 'river-rules', name: 'Fen river rules' } });
}

// &titled=1 (#842, SP4): River Rules names its book by a code ("rr") with the book's title in its sources map (G-212),
// and its Armour class rule cites a page of it, so set-up's step 3 names the rule's book by its title, not its code.
if (new URLSearchParams(window.location.search).get('titled') === '1') {
  const river = world.tables.packs.find((p) => p.id === 'pack-river')!;
  river.extra_meta = { ...((river.extra_meta ?? {}) as Record<string, unknown>), sourceTitles: { rr: 'The Ferryman’s Book' } };
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-ac-style')!.data as Record<string, unknown>, { source: 'rr p. 12' });
}

// &hidden=kind:field,… (#844, arch2-8): those fields of every entry of that kind kept in the entry's hidden part, as a
// pack that lists them in its gmOnly does (the database splits them into library_entry_secrets): the GM's screens read
// them back through the shared read of library entries; a player never does. As the database's split does
// (private.split_hidden_fields, 20261130200000_g70_one_hidden_field.sql), the gmOnly list itself goes to the hidden
// part with the fields it names, and the readable part keeps neither.
// &unread=1 with it: the hidden part is not kept at all, as a read that never lays it over would see the entry, so a
// layout spec can tell a fact the screen reads from the hidden part from one it holds elsewhere.
// A scene that adds its own pack below (`gmShop`) calls it once more.
function splitHiddenParts(): void {
  const hiddenFlag = new URLSearchParams(window.location.search).get('hidden');
  const hiddenUnread = new URLSearchParams(window.location.search).get('unread') === '1';
  for (const [kind, field] of (hiddenFlag ?? '').split(',').map((pair) => pair.split(':'))) {
    for (const entry of world.tables.library_entries) {
      const data = (entry.data ?? {}) as Record<string, unknown>;
      if (entry.kind !== kind || !field || !(field in data)) continue;
      const { [field]: kept, gmOnly: readableList, ...rest } = data;
      entry.data = rest;
      if (hiddenUnread) continue;
      const secret = world.tables.library_entry_secrets.find((s) => s.id === entry.id);
      const secretData = (secret?.data ?? {}) as Record<string, unknown>;
      const listed = [readableList, secretData.gmOnly].flatMap((list) => (Array.isArray(list) ? (list as string[]) : []));
      const hidden = { ...secretData, gmOnly: [...new Set([...listed, field])], [field]: kept };
      if (secret) secret.data = hidden;
      else world.tables.library_entry_secrets.push({ id: entry.id, pack_id: entry.pack_id, data: hidden });
    }
  }
}
splitHiddenParts();

// #1133 C, group a: `?la1133cA=empty|homebrew|options|rival|edit` sets the data for its pictures, in its own
// file (src/testing/la1133cAScenes.ts), so nothing else on this page changes.
const la1133cA = new URLSearchParams(window.location.search).get('la1133cA');
if (la1133cA) (await import('./la1133cAScenes.ts')).addLa1133cAScene(world, { gm, campaign }, la1133cA);

// Like the database (campaign_packs.pack_name is never empty): a link keeps its pack's name. The links pushed above
// by hand mostly leave it out, and a read that needs it then fails (the attach command's rule sources, review of #848).
for (const link of world.tables.campaign_packs) {
  link.pack_name ??= world.tables.packs.find((pack) => pack.id === link.pack_id)?.name ?? '';
}

// The device's theme and text size, as the app applies them before it starts (src/main.tsx).
applyThemeChoice(getThemeChoice());
applyTextSize(getTextSize());

// The map's parts alone (dec-7 piece 5a): no screen uses them yet, so the page shows them by themselves.
const mapParts = new URLSearchParams(window.location.search).get('mapParts');
const moveOn = new URLSearchParams(window.location.search).get('moveOn');
const knowledge = new URLSearchParams(window.location.search).get('knowledge');
const placeCard = new URLSearchParams(window.location.search).get('placeCard');
const viewPopUps = new URLSearchParams(window.location.search).get('viewPopUps');
const encounterRun = new URLSearchParams(window.location.search).get('encounterRun');
// &setOut=1, and any &training, &tables or &linkMarks scene: every campaign has been on an expedition before, so the GM's
// Scene is the page between expeditions, not a new campaign's first card (#2381).
if (['setOut', 'training', 'tables', 'linkMarks'].some((flag) => new URLSearchParams(window.location.search).get(flag))) {
  const { addPastExpedition } = await import('./pastExpedition.ts');
  for (const { id } of world.tables.campaigns) if (!world.tables.expeditions.some((e) => e.campaign_id === id)) addPastExpedition(world, String(id));
}
const popupsFit = new URLSearchParams(window.location.search).get('popupsFit');
const door = new URLSearchParams(window.location.search).get('door');
const playerTurn = new URLSearchParams(window.location.search).get('playerTurn');
// #1133 C, group f: five sheets no other scene opens, drawn alone (src/testing/la1133cScenes.tsx).
const la1133c = new URLSearchParams(window.location.search).get('la1133c');
const bigMap = new URLSearchParams(window.location.search).get('bigMap');
const crosshatch = new URLSearchParams(window.location.search).get('crosshatch');
const skyline = new URLSearchParams(window.location.search).get('skyline');
const playersMap = new URLSearchParams(window.location.search).get('playersMap');
const print = new URLSearchParams(window.location.search).get('print');
if (print) {
  // The Print pop-up (#1979; frames 101-5 to 101-10): alone on an empty page, on a stand-in database of its own.
  const { PrintLayoutPage, printScene } = await import('./printLayout.tsx');
  const scene = await printScene(print, as === 'gm', new URLSearchParams(window.location.search).get('net'));
  createRoot(root).render(
    <StrictMode>
      {print === 'app' ? <Root db={scene.db} /> : <PrintLayoutPage scene={scene} />}
    </StrictMode>,
  );
} else if (playersMap) {
  // The players' map in a dungeon (#959; frame 82-6): its card on an empty page, the party's copy of the ground floor
  // (src/testing/bigMapLayout.tsx); the spec taps it to open the map.
  const { openPlayersMap } = await import('./bigMapLayout.tsx');
  const card = await openPlayersMap(world, gm, campaign, playersMap, harnessDb(world.db));
  createRoot(root).render(
    <StrictMode>
      <main className="players-dungeon-layout">
        <h1>The Gull Tower</h1>
        {card}
      </main>
    </StrictMode>,
  );
} else if (bigMap) {
  // The GM's big map on a dungeon level (#957, #958; frames 82-2, 82-2 W, 82-2 D, 82-2 K, 82-12): the app's DungeonMap
  // opened at once on the invented Gull Tower (src/testing/bigMapLayout.tsx).
  const { openBigMap } = await import('./bigMapLayout.tsx');
  const map = bigMap.startsWith('drawn') ? await (await import('./drawnMapLayout.tsx')).openDrawnMap(world, gm, campaign, bigMap, harnessDb(world.db)) : await openBigMap(world, gm, campaign, bigMap, harnessDb(world.db));
  // The pop-up draws in a portal, so the page under it holds a heading (the layout checks wait for #root to draw).
  createRoot(root).render(
    <StrictMode>
      <main>
        <h1>The Gull Tower</h1>
        {map}
      </main>
    </StrictMode>,
  );
} else if (playerTurn) {
  // The players' time tile and top row in a dungeon, and the weather icons.
  const { PlayerTurnLayoutPage } = await import('../gallery/PlayerTurnSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <PlayerTurnLayoutPage state={playerTurn} />
    </StrictMode>,
  );
} else if (door) {
  // A door's pop-up alone (DT4, #950): the app opens it from the door on the map.
  const { DoorLayoutPage } = await import('../gallery/DoorSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <DoorLayoutPage state={door} />
    </StrictMode>,
  );
} else if (popupsFit) {
  // Pop-ups fit the screen (FX2-7, #748; frame 72-B3): every form of the pop-up opened on a scrolled page.
  const { PopupsFitLayoutPage } = await import('../gallery/PopupsFitSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <PopupsFitLayoutPage />
    </StrictMode>,
  );
} else if (encounterRun) {
  // The encounter run alone (the encounter loop, EN3a; page 65): no screen opens it until EN4's Start encounter, so the
  // page opens it over a plain page, the GM signed in, on a waiting encounter of its own.
  const { EncounterRunLayoutPage, LAYOUT_RUN_ENCOUNTER } = await import('../gallery/EncounterRunSpecimens.tsx');
  await import('../gallery/Gallery.css');
  world.signInAs(gm);
  world.tables.waiting_encounters.push({
    id: LAYOUT_RUN_ENCOUNTER, campaign_id: campaign, expedition_id: null, check_result_id: null, watch: null, state: 'waiting', started_at: null,
    dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
  });
  createRoot(root).render(
    <StrictMode>
      <EncounterRunLayoutPage state={encounterRun} db={world.db} gm={gm} campaignId={campaign} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('la1133cE')) {
  // #1133 C, group e's pictures (the review of PR 1443, finding 1; 1133cGroupE.spec.ts): states no other scene reaches,
  // drawn alone (src/testing/la1133cEScenes.tsx). Its own block, so nothing else on this page changes.
  const { La1133cEScene } = await import('./la1133cEScenes.tsx');
  createRoot(root).render(
    <StrictMode>
      <La1133cEScene scene={new URLSearchParams(window.location.search).get('la1133cE')!} db={harnessDb(world.db)} gm={gm} campaignId={campaign} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('stepperLimit')) {
  // The steppers' limits no other scene reaches (#1474; stepperLimits.spec.ts), drawn alone (src/testing/stepperLimitScenes.tsx).
  const { StepperLimitScene } = await import('./stepperLimitScenes.tsx');
  createRoot(root).render(
    <StrictMode>
      <StepperLimitScene scene={new URLSearchParams(window.location.search).get('stepperLimit')!} campaignId={campaign} />
    </StrictMode>,
  );
} else if (viewPopUps) {
  // The GM's view's player-only pop-ups opened from inside a sheet (C15d, C15f): a travel day's activity.
  const { GmViewPopUpsLayoutPage } = await import('../gallery/GmViewPopUpSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <GmViewPopUpsLayoutPage db={world.db} gm={gm} />
    </StrictMode>,
  );
} else if (placeCard) {
  // The players' place card (#1688) alone, as the gallery draws it; on the players' page with ?placePage=spot&ways=1.
  const { PlayersPlaceCardLayoutPage } = await import('../gallery/PlayersPlaceCardSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <PlayersPlaceCardLayoutPage state={placeCard} />
    </StrictMode>,
  );
} else if (la1133c) {
  // #1133 C, group f's pictures (la1133cF.spec.ts): its own block, so nothing else on this page changes.
  const { La1133cScene } = await import('./la1133cScenes.tsx');
  createRoot(root).render(
    <StrictMode>
      <La1133cScene scene={la1133c} db={harnessDb(world.db)} gm={gm} campaignId={campaign} />
    </StrictMode>,
  );
} else if (mapParts === 'levelFileRefuses') {
  // The tile's own "Feet in one square" (#2429) on a level of 1 ft that this database does not hold: the least size, a
  // size that is none, and a save that is refused. As the GM's Scene page holds it: the book's faces, the Scene's pop-ups.
  const [{ LevelSquareFeet }, { LevelFileTile }, { BookFaces }, { ScenePopUpScope }, { ToastHost: Toasts, BookToasts: InBook }] = await Promise.all([import('../app/PlaceMap.tsx'), import('../ui/MapParts.tsx'), import('../ui/BookFaces.tsx'), import('../ui/Dialog.tsx'), import('../ui/ToastHost.tsx')]);
  await import('../gallery/Gallery.css');
  const grid = { id: 'no-such-grid', feet: 1 };
  createRoot(root).render(
    <StrictMode>
      <Toasts>
        <InBook>
          <main className="gallery__map-page">
            <h1>Ground floor</h1>
            <ScenePopUpScope.Provider value>
              <BookFaces>
                <LevelFileTile file="gull-ground.uvtt" sending={false} feet={<LevelSquareFeet db={world.db} user={{ id: gm, roles: { [campaign]: 'gm' } }} campaignId={campaign} grid={grid} onChanged={() => undefined} />} onAdd={() => undefined} />
              </BookFaces>
            </ScenePopUpScope.Provider>
          </main>
        </InBook>
      </Toasts>
    </StrictMode>,
  );
} else if (mapParts) {
  const { MapPartsLayoutPage } = await import('../gallery/MapPartsSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <MapPartsLayoutPage state={mapParts} open={new URLSearchParams(window.location.search).get('open') === '1'} />
    </StrictMode>,
  );
} else if (crosshatch) {
  // A level that the app draws, alone (crosshatch-maps CM2, #1861): no screen draws one until #1864.
  const { CrosshatchLayoutPage } = await import('../gallery/CrosshatchSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <CrosshatchLayoutPage scene={crosshatch} phone={new URLSearchParams(window.location.search).get('phone') === '1'} />
    </StrictMode>,
  );
} else if (skyline !== null) {
  // The skyline of a town with no picture, alone (#2253): no screen draws one until the arrival (#2252).
  const { SkylineLayoutPage } = await import('../gallery/SkylineSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <SkylineLayoutPage name={skyline} word={new URLSearchParams(window.location.search).get('size') ?? ''} />
    </StrictMode>,
  );
} else if (knowledge) {
  // The Region sheet's Knowledge tab alone (#1742), as the gallery draws it.
  const { KnowledgeLayoutPage } = await import('../gallery/KnowledgeSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <KnowledgeLayoutPage state={knowledge} />
    </StrictMode>,
  );
} else if (moveOn) {
  // Moving on's parts alone (dec-7 piece 4a), as the map's: no screen uses them until the place page (5b).
  const { MoveOnLayoutPage } = await import('../gallery/MoveOnSpecimens.tsx');
  await import('../gallery/Gallery.css');
  createRoot(root).render(
    <StrictMode>
      <MoveOnLayoutPage state={moveOn} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('la1133cB')) {
  // #1133 C, group b's pictures (la1133cB.spec.ts; review of PR 1446): its own block, so nothing else here changes.
  const { La1133cBScene } = await import('./la1133cBScenes.tsx');
  createRoot(root).render(
    <StrictMode>
      <La1133cBScene scene={new URLSearchParams(window.location.search).get('la1133cB')!} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).has('townAsk')) {
  // Asking, ordering and selling at that shop, and the GM's answers (#2261 to #2263; townAskScenes.tsx), alone.
  const { TownAskScene, townAskScene } = await import('./townAskScenes.tsx');
  const asked = await townAskScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <TownAskScene db={harnessDb(world.db)} {...asked} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).has('gmShop')) {
  // The same shop as its GM keeps it (#2260; gmTownShopScenes.tsx), alone: the GM's town page opens it from #2256 on.
  const { GmTownShopScene, gmTownShopScene } = await import('./gmTownShopScenes.tsx');
  const shop = await gmTownShopScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  splitHiddenParts();
  createRoot(root).render(
    <StrictMode>
      <GmTownShopScene db={harnessDb(world.db)} {...shop} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).has('townShop')) {
  // A town's shop as a player's pop-up (#2259; townShopScenes.tsx), alone: the player's town page opens it from #2256 on.
  const { TownShopScene, townShopScene } = await import('./townShopScenes.tsx');
  const shop = await townShopScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <TownShopScene db={harnessDb(world.db)} {...shop} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('townStart') === 'player') {
  // A player's suggestion of a place from a town (#2255; townStartScenes.tsx), alone until the map opens it (#2250).
  const { TownSuggestScene, townSuggestScene } = await import('./townStartScenes.tsx');
  const suggest = townSuggestScene(world, { campaign, sam, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <TownSuggestScene db={harnessDb(world.db)} {...suggest} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).has('townServices')) {
  // The services in a town, the player's and the GM's pop-up (#2264; townServicesScenes.tsx), alone until the town's pages open them.
  const { TownServicesScene, townServicesScene } = await import('./townServicesScenes.tsx');
  const services = await townServicesScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <TownServicesScene db={harnessDb(world.db)} {...services} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).has('townRest')) {
  // A rest in a town: Rest here, the two tiles and the GM's rows (#2273, #2274; townRestScenes.tsx), alone until the town's pages mount them.
  const { TownRestScene, townRestScene } = await import('./townRestScenes.tsx');
  const rest = townRestScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <TownRestScene db={harnessDb(world.db)} {...rest} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('powerSheet')) {
  // A power's pop-up (#2132; 104-A8): no page of the app opens it until #1998 and #2142, so it is drawn alone.
  const { PowerSheetScene } = await import('./powerSheetScenes.tsx');
  createRoot(root).render(
    <StrictMode>
      <PowerSheetScene scene={new URLSearchParams(window.location.search).get('powerSheet')!} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('lifestyle')) {
  // The ways of living in a town, the player's and the GM's pop-up (#2275; lifestyleScenes.tsx), alone until the town's pages open them.
  const { LifestyleScene, lifestyleScene } = await import('./lifestyleScenes.tsx');
  const living = await lifestyleScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <LifestyleScene db={harnessDb(world.db)} {...living} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('innWait')) {
  // What waits about a room or a day of living (#2271, #2272, #2275; innWaitScenes.tsx), alone until the town's pages mount it.
  const { InnWaitScene, innWaitScene } = await import('./innWaitScenes.tsx');
  const waits = await innWaitScene(world, { campaign, gm, sam, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(
    <StrictMode>
      <InnWaitScene db={harnessDb(world.db)} {...waits} />
    </StrictMode>,
  );
} else if (new URLSearchParams(window.location.search).get('inn')) {
  // The two pop-ups of an inn (#2269; innPopUp.spec.ts): no page of the app opens them until #2256, so each is drawn alone.
  const { innScene } = await import('./innScenes.tsx');
  const drawn = await innScene(world, { campaign, gm, sam, jo, wren }, new URLSearchParams(window.location.search));
  createRoot(root).render(<StrictMode>{drawn}</StrictMode>);
} else

{
// A town the party already stands in was arrived at before the page opened: its arrival (#2252) is answered, or it would
// lie over the scene that a check opens. The stand-in notes an arrival as the GM's Scene is read.
if ((townArrival === null || townArrival === '1') && world.tables.expeditions.length > 0) {
  const reader = (await world.db.auth.getUser()).data.user?.id;
  for (const { campaign_id, user_id } of world.tables.members.filter((m) => m.base_role === 'gm')) {
    world.signInAs(String(user_id));
    await world.db.rpc('scene_for_gm' as never, { campaign: campaign_id } as never);
  }
  for (const row of world.tables.town_arrivals!) row.answered_at ??= new Date().toISOString();
  if (reader) world.signInAs(reader);
  else await world.db.auth.signOut();
}
// A fixed stand-in for the version at the ⋯ menu's foot (F55), so nothing here changes with each build.
createRoot(root).render(
  <StrictMode>
    <BuildContext.Provider value={STAND_IN_BUILD}>
      <Root db={harnessDb(world.db)} />
      {changerScene && <changerScene.MoneyChangerScene db={world.db} world={world} people={{ campaign, gm, sam, wren }} query={new URLSearchParams(window.location.search)} />}
    </BuildContext.Provider>
  </StrictMode>,
);
}
