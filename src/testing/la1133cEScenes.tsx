// The layout page's scenes for #1133 part C, group e (`?la1133cE=<scene>`): the rows the review of PR 1443 found with
// no picture, in states no other scene reaches, drawn alone so their icons and ⓘ can be pictured for Francis
// (tests/layout/1133cGroupE.spec.ts). Group f's way (la1133cScenes.tsx). Invented names and rules only (hard rule 2).
//   hit-secret       a secret check's result card: Done, Reveal to players and Message (C-7, C-41, C-42)
//   hit-shown        the same once shown: "Players see this result." (C-42, the driver's ruling of 19 Dec 2026)
//   weather-season   the GM's Weather with no season yet and Which season? (C-50)
//   weather-noseason the same with a calendar that names no seasons: the ⓘ beside Today's roll (C-50)
//   escape-enter     an escape roll to enter: Enter roll (C-17)
//   escape-sent      the same once sent: Change roll (C-17)
//   ask-gone         the GM's card for an activity the pack no longer offers: Yes and No, the fact's ⓘ (C-18, C-62)
//   ask-secret       the GM's card for a secret activity: "Gives" with its ⓘ (C-63)
//   base             Pick the base, its ⓘ beside the ask (C-64)
//   camp-sleep       the camp's sleep roll: Slept well with its icon, Slept badly without (C-4)
//   camp-quick       a quick camp's card: "Quick camp" with its ⓘ (C-35)
//   camp-fuel        a camp whose packs hold no firewood (its sheet opens from Add firewood from packs; C-36)
//   move-noterrain   Move the party with a pack that names no terrain (C-47)
//   reminder-foot    a due card of six lines: {n} more and All done in its foot (C-6; review 5 of PR 1443)
//   weather-roll     the players' weather roll: Enter roll with the dice (C-15)
//   force-march-owed the players' travel card with a move still owed: Force march beside the line (C-12; review 11)
//   rest-minimise    the rest panel where it stands in the page: Minimise with its icon (C-10)
import fenFixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CardLine } from '../modules/expedition/card.ts';
import type { CampRow } from '../modules/expedition/campPlay.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import type { WeatherNow } from '../modules/expedition/procedure.ts';
import type { RestFlow } from '../modules/expedition/restFlow.ts';
import { readTable } from '../modules/expedition/tables.ts';
import { weatherTagsFor } from '../modules/expedition/travel.ts';
import { gettingLostOf, toTravelGroup } from '../modules/expedition/travelPlay.ts';
import { SWITCHES_OFF } from '../modules/expedition/townSwitches.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import type { Request } from '../modules/requests/requests.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampCard } from '../app/CampCard.tsx';
import type { OpenCampaign } from '../app/Campaigns.tsx';
import { campInfo } from '../app/campView.ts';
import { HitPanel, ReminderCard } from '../app/ReminderCard.tsx';
import { RestPanel } from '../app/RestPrompt.tsx';
import { EscapeRollCard, GmBasePickCard, GmRequestCard } from '../app/RequestCard.tsx';
import type { SecretView } from '../app/secretActivity.ts';
import { MoveDialog, TravelCard } from '../app/TravelCard.tsx';
import type { TravelView } from '../app/travelView.ts';
import { RollForm, type WeatherView } from '../app/WeatherCard.tsx';
import { WeatherSheet } from '../app/WeatherSheet.tsx';
import { entryOf, settingOfEntries } from './settingFixture.ts';

const nothing = () => undefined;

export function La1133cEScene({ scene, db, gm, campaignId }: { scene: string; db: Db; gm: string; campaignId: string }) {
  return (
    <ToastHost>
      <main className="la1133c-e">
        <h1>The Drowned Marches</h1>
        <SceneAlone scene={scene} db={db} gm={gm} campaignId={campaignId} />
      </main>
    </ToastHost>
  );
}

function SceneAlone({ scene, db, gm, campaignId }: { scene: string; db: Db; gm: string; campaignId: string }) {
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const campaign: OpenCampaign = { id: campaignId, name: 'The Drowned Marches', role: 'gm', line: null };
  if (scene === 'hit-secret' || scene === 'hit-shown') {
    return <HitPanel line={wanderingCheck} rowText={null} hidden={scene === 'hit-secret'} onReveal={nothing} onSend={nothing} onClose={nothing} accent />;
  }
  if (scene === 'weather-season' || scene === 'weather-noseason') {
    return <WeatherSheet db={db} user={user} view={{ ...waitingWeather, campaignId } as WeatherView} tables={fenSky} over="14 Reedmonth" onChanged={nothing} onClose={nothing} {...(scene === 'weather-season' ? { onWhichSeason: nothing } : {})} />;
  }
  if (scene === 'escape-enter' || scene === 'escape-sent') {
    return <EscapeRollCard request={escapeRoll(scene === 'escape-sent')} onEnter={async () => undefined} />;
  }
  if (scene === 'ask-gone' || scene === 'ask-secret') {
    return (
      <ul className="pack__list">
        <GmRequestCard db={db} user={user} campaign={campaign} request={singLow} who="Wren" doomTable={null} onChanged={nothing} onLost={nothing} secret={scene === 'ask-secret' ? singLowSecret : null} />
      </ul>
    );
  }
  if (scene === 'base') {
    const line = { id: 'line-glimmer', name: 'Glimmer mail', baseArmourId: null } as unknown as InventoryLine;
    const carrier = { campaignId, actorId: 'actor-wren', locationId: null, ownerUserId: null, name: 'Wren of the Lantern Wardens' } as NamedCarrier;
    const names: Record<string, string> = { 'reed-coat': 'Reed coat', 'iron-shell': 'Iron shell' };
    return (
      <ul className="pack__list">
        <GmBasePickCard db={db} user={user} line={line} carrier={carrier} choices={['reed-coat', 'iron-shell']} nameOf={(id) => names[id] ?? id} onChanged={nothing} />
      </ul>
    );
  }
  if (scene === 'camp-sleep' || scene === 'camp-quick' || scene === 'camp-fuel') {
    const info = campInfo({ setting: campSetting, mode: campMode, modes: campExploration.modes, units: campUnits, choices: {}, gm: true })!;
    const camp: CampRow = { id: 'camp-la1133c-e', campaignId, expeditionId: 'e-la1133c-e', group: 1, day: 0, quick: scene === 'camp-quick', fireTypeId: 'reed-fire', fireName: 'Reed fire', fuelItem: 'bog-wood', appliedAt: null, createdBy: gm };
    return <CampCard db={db} user={user} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={[]} members={campMembers} now={0} hour={3600} onChanged={nothing} />;
  }
  if (scene === 'move-noterrain') {
    const row = toTravelGroup({ id: 'travel-la1133c-e', campaign_id: campaignId, expedition_id: 'e-la1133c-e', group_number: 1, day: 0, total: 12, gm_per_day: null, pace: 'foot', spent: 5, forced: 0, terrain_id: null, route_id: null, version: 1 });
    return <MoveDialog view={bareFenView} row={row} who="the party" recent={[]} db={db} campaignId={campaignId} current={null} onMove={nothing} onClose={nothing} />;
  }
  if (scene === 'reminder-foot') {
    const lines = ['Eat a ration', 'Check the lamps', 'Count the arrows', 'Mind the tide', 'Feed the mule', 'Mend the net'].map((name, i) => ({ ...wanderingCheck, key: `done:${i}`, decision: 'done', name }) as CardLine);
    const actions = { onHit: nothing, onMiss: nothing, onDone: nothing, onAllDone: nothing, onModifier: nothing, onRecharge: nothing, onRoll: nothing, onCheckAgain: nothing };
    return <ReminderCard title="Due now" card={lines} stepSeconds={null} startedAt={null} stepWord="turn" pace="turn" {...actions} />;
  }
  if (scene === 'weather-roll') return <RollForm label="Roll d6 for the weather" die="d6" onEnter={async () => false} />;
  if (scene === 'rest-minimise') {
    const flow = { answered: 1, members: ['actor-reed', 'actor-moss'] } as unknown as RestFlow;
    const lines = [
      { id: 'actor-reed', name: 'Reed of the Long Sedge Causeway', answer: 'resting' },
      { id: 'actor-moss', name: 'Moss', answer: 'waiting' },
    ] as Parameters<typeof RestPanel>[0]['lines'];
    return <RestPanel flow={flow} lines={lines} group={null} day={false} called={null} onFlip={nothing} onAll={nothing} onMinimise={nothing} onRule={nothing} />;
  }
  if (scene === 'force-march-owed') {
    // A player's card (Moss's owner) after the GM's move that cost more than was left: 4 more tomorrow.
    const row = toTravelGroup({ id: 'travel-la1133c-e', campaign_id: campaignId, expedition_id: 'e-la1133c-e', group_number: 1, day: 0, total: 9, gm_per_day: null, pace: 'foot', spent: 9, forced: 0, terrain_id: null, route_id: null, pending_owed: 4, pending_place_name: null, pending_place_id: null, version: 1 });
    const view = { ...fenView, day: 0, rows: new Map([[1, row]]), lost: new Map(), travellers: new Map([[1, []]]) } as unknown as TravelView;
    const player: CurrentUser = { id: gm, roles: { [campaignId]: 'player' } };
    return <TravelCard db={db} user={player} campaign={{ ...campaign, role: 'player' }} group={1} groupLabel={null} view={view} gm={false} mine recent={[]} onChanged={nothing} />;
  }
  return <p>No such scene: {scene}</p>;
}

/** A check that queues no encounter, hit, with no table: its result card stands alone. */
const wanderingCheck = {
  key: 'check:bog-lights',
  group: 'procedure',
  decision: 'check',
  name: 'Bog lights',
  icon: 'encounter',
  count: 1,
  stepId: null,
  note: null,
  check: null,
  tableId: null,
  recharge: null,
  nextAt: null,
} as unknown as CardLine;

const fenSky = new Map([
  ['fen-sky', readTable('fen-sky', 'Fen sky', { id: 'fen-sky', name: 'Fen sky', die: 'd8', rows: [{ roll: '1-3', result: 'Clear', tags: [] }, { roll: '4-6', result: 'Drizzle', tags: [] }, { roll: '7+', result: 'Fog', tags: [] }] })!],
]);
const weatherNowWaiting: WeatherNow = { period: 0, startsAt: 0, endsAt: 86400, tableId: null, tableChoices: ['fen-sky'], season: null, waitingForSeason: true, daily: true, tags: {} };
const waitingWeather = {
  kind: 'waiting',
  campaignId: 'c-la1133c-e',
  expeditionId: 'e-la1133c-e',
  now: weatherNowWaiting,
  rolledBy: 'players',
  weather: null,
  lines: [],
  parts: [],
  die: 'd8',
  enteredBy: null,
  enteredByGm: false,
  changedBy: null,
} as unknown as WeatherView;

const request = (id: string, kind: string, text: string, prompt: Record<string, unknown>, entry: Record<string, unknown> | null): Request =>
  ({
    id, campaignId: 'c-la1133c-e', expeditionId: 'e-la1133c-e', group: 1, requesterId: 'sam', actorId: 'actor-wren', kind, direction: kind === 'escapeRoll' ? 'gmAsks' : 'playerAsks',
    text, costText: kind === 'secretActivity' ? '1 point' : '', prompt, entry, status: 'waiting', answerKind: 'yesNo', answer: null, answeredAt: null, reply: null, createdAt: '2026-11-03T10:00:00Z', version: 1,
  }) as unknown as Request;
const escapeRoll = (sent: boolean) =>
  request('escape-la1133c-e', 'escapeRoll', 'Leave the dungeon', { roll: { save: 'Doom' }, modifiers: [{ id: 'map', name: 'Has a map', value: 2 }], depth: -1, levelsDown: 1 }, sent ? { roll: 14, on: ['map'] } : null);
const singLow = request('sing-la1133c-e', 'secretActivity', 'Sing low', { activityId: 'sing-low' }, null);
const singLowSecret = { plan: { instructions: 'Roll a WIT check.', modifiers: [] }, usable: null, table: null, yields: '1d3 Reed bundle', activity: { chance: null } } as unknown as SecretView;

/** A camp with a sleep roll: no fire lit, so the night is Hard and each sleeper rolls. */
const campRules = {
  id: 'la1133c-e-camp',
  name: 'Reedwalk rules',
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 },
  exploration: {
    modes: [
      {
        id: 'roam',
        name: 'Roaming',
        step: { value: 1, unit: 'day' },
        procedure: [],
        camp: {
          procedure: [
            { id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' },
            { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'roll', onGoodRest: [{ heal: 1 }] },
          ],
          fire: { lightTypeId: 'reed-fire' },
          quick: { option: 'ac-style=desc' },
          sleep: { difficulties: [{ id: 'easy', name: 'Easy', result: 'good' }, { id: 'hard', name: 'Hard', result: 'check', add: -1 }], rows: [{ fire: true, difficulty: 'easy' }, { difficulty: 'hard' }], checkAbility: 'WIS' },
        },
      },
    ],
  },
};
const campSetting = settingOfEntries([
  entryOf('rulesSet', campRules),
  entryOf('lightType', { id: 'reed-fire', name: 'Reed fire', duration: 2, unit: 'hour', fuelItemId: 'bog-wood' }),
  entryOf('item', { id: 'bog-wood', name: 'Bog-wood bundle' }),
]);
const campExploration = readExploration([campRules]);
const campMode = campExploration.modes[0]!;
const campUnits = campaignUnits(null, [campRules]);
const campMembers = [
  { id: 'actor-reed', name: 'Reed of the Long Sedge Causeway', ownerUserId: 'sam', hpCurrent: 3, hpMax: 8 },
  { id: 'actor-moss', name: 'Moss', ownerUserId: null, hpCurrent: 5, hpMax: 6 },
];

/** The fixture pack's Fen trek as it is, for a player's travel card. */
const fullExploration = readExploration((JSON.parse(fenFixture) as { rulesSets: Record<string, unknown>[] }).rulesSets);
const fullMode = fullExploration.modes.find((m) => m.id === 'fen-trek')!;
const fenView = {
  expeditionId: 'e-la1133c-e',
  mode: fullMode,
  rules: fullExploration,
  travel: fullMode.wild.travel!,
  weatherTags: [],
  tags: weatherTagsFor(fullMode, fullExploration),
  gettingLost: gettingLostOf(null),
  units: campaignUnits(null, []),
  season: null,
  switches: SWITCHES_OFF,
  party: new Map(),
  choices: {},
};

/** The fixture pack's Fen trek with its terrain taken out: a pack that names none. */
const fenRules = (JSON.parse(fenFixture) as { rulesSets: Record<string, unknown>[] }).rulesSets.map((r) => {
  const exploration = r.exploration as { modes?: Record<string, unknown>[] } | undefined;
  return exploration?.modes ? { ...r, exploration: { ...exploration, modes: exploration.modes.map((m) => ({ ...m, terrain: [] })) } } : r;
});
const bareExploration = readExploration(fenRules);
const bareMode = bareExploration.modes.find((m) => m.id === 'fen-trek')!;
const bareFenView = {
  mode: bareMode,
  rules: bareExploration,
  travel: bareMode.wild.travel!,
  weatherTags: [],
  switches: SWITCHES_OFF,
  party: new Map(),
  choices: {},
} as unknown as TravelView;
