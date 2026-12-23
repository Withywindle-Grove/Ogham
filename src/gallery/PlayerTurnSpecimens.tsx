// The players' Player Actions (DT2, #947; frames 82-3 and 82-13 C of december/82, approved 2026-12-10), on the layout
// page (`layout.html?playerTurn=tile`, `ready`, `sheet`, `messy`, `icons`; src/testing/layoutHarness.tsx). An invented
// party, place and actions; nothing is sent (Ready closes the sheet here only). Not in the gallery: the gallery's
// pictures are unchanged.
//   tile    the time tile with "What do you do?" glowing (82-13 C), the weather and the light in the page's top row (#1683)
//   ready   after Ready: "Search, ready", no glow
//   sheet   82-3: the sheet open, Search chosen, "The party this turn" under Ready
//   messy   long names and words: a long place activity, Something else… with its field, a long line in the party, and
//           two characters of one player in the tile
//   icons   the weather tile with each icon of the set, and one with none (the built cloud)
import { useState } from 'react';
import { WEATHER_ICONS, type WeatherIcon } from '../modules/expedition/modes.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { weatherFact, type Fact } from '../modules/expedition/sceneTop.ts';
import { CHOOSING, turnChoices, type PartyTurnRow } from '../modules/expedition/turnActions.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { PlayersSceneFacts, PlayersScenePage, type PlayersSceneFactsView } from '../app/PlayersScenePage.tsx';
import { PlayersTopTiles } from '../app/PlayersSceneTiles.tsx';
import { TurnActionButton, TurnActionsSheet } from '../app/PlayerTurnActions.tsx';

/** The layout page's states this file draws. */
export const PLAYER_TURN_STATES_DRAWN: readonly string[] = ['tile', 'ready', 'sheet', 'messy', 'icons'];

const action = (id: string, name: string): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance: null });
const SETTING = [action('search', 'Search'), action('listen', 'Listen'), action('find-traps', 'Find traps'), action('door', 'Door…')];
const PARTY: PartyTurnRow[] = [
  { actorId: 'tamsin', name: 'Tamsin', ready: true, line: 'Listen, 1. Gate hall' },
  { actorId: 'orrin', name: 'Orrin', ready: false, line: CHOOSING },
  { actorId: 'pell', name: 'Pell', ready: true, line: 'Find traps, the corridor' },
];
const MESSY_PARTY: PartyTurnRow[] = [
  { actorId: 'long', name: 'Bartholomew of the long drowned marsh road', ready: true, line: 'Ring the drowned bell of the long-forgotten wardens, 12. The Hall of the Drowned Bell-Ringers' },
  { actorId: 'orrin', name: 'Orrin', ready: false, line: CHOOSING },
];

function facts(icon: WeatherIcon | null, value = 'Drizzle'): Fact[] {
  const light: Fact = { id: 'light', label: 'Light', value: 'Storm lantern', sub: 'Lit, 4 turns left', state: 'quiet', warn: false, die: null };
  return [weatherFact({ kind: 'in', result: value, line: null, icon })!, light];
}

const view = (icon: WeatherIcon | null, value?: string) => ({ time: { label: 'Dungeon', figure: 'Turn 14' }, facts: facts(icon, value), onOpen: () => undefined, claim: () => undefined });

const USER: CurrentUser = { id: 'gallery-user', roles: { gallery: 'player' } };

/** The page's top row over a view's facts; nobody is the caller and nothing is read. */
function TopTiles({ view }: { view: PlayersSceneFactsView }) {
  return <PlayersTopTiles db={{} as Db} user={USER} campaignId="gallery" people={[]} caller={null} callerRow={null} gm={false} view={view} notesOf="own" onChanged={() => undefined} />;
}

function TurnTile({ label, glows, names }: { label: string; glows: boolean; names?: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="turn-actions__buttons">
        {(names ?? [null]).map((name) => (
          <TurnActionButton key={name ?? 'one'} label={label} glows={glows} name={name} onOpen={() => setOpen(true)} />
        ))}
      </div>
      {open && <TurnActionsSheet counter="Wenna, turn 14" choices={turnChoices(SETTING, [action('ring-bell', 'Ring the drowned bell')])} party={PARTY} onReady={() => setOpen(false)} onClose={() => setOpen(false)} />}
    </>
  );
}

export function PlayerTurnLayoutPage({ state }: { state: string }) {
  if (state === 'sheet' || state === 'messy') {
    const messy = state === 'messy';
    const place = messy ? [action('ring-bell', 'Ring the drowned bell of the long-forgotten wardens three times at dusk')] : [action('ring-bell', 'Ring the drowned bell')];
    return (
      <main className="gallery__move-page">
        <TurnActionsSheet
          counter={messy ? 'Bartholomew of the long drowned marsh road, turn 999' : 'Wenna, turn 14'}
          choices={turnChoices(SETTING, place)}
          party={messy ? MESSY_PARTY : PARTY}
          first={messy ? 'other' : 'search'}
          firstWords={messy ? 'Pry the loose stone by the hearth and look beneath it for the warden’s key' : ''}
          onReady={() => undefined}
          onClose={() => undefined}
        />
      </main>
    );
  }
  if (state === 'icons') {
    return (
      <PlayersScenePage
        top={[...WEATHER_ICONS, null].map((icon) => (
          <TopTiles key={icon ?? 'none'} view={{ time: null, facts: [weatherFact({ kind: 'in', result: icon ? `${icon.charAt(0).toUpperCase()}${icon.slice(1)}` : 'Murk', line: null, icon })!], onOpen: () => undefined, claim: () => undefined }} />
        ))}
      />
    );
  }
  const ready = state === 'ready';
  return (
    <PlayersScenePage
      top={<TopTiles view={view('rain')} />}
      card={
        <>
          <PlayersSceneFacts view={view('rain')} turn={<TurnTile label={ready ? 'Search, ready' : 'What do you do?'} glows={!ready} />} />
          <PlayersSceneFacts view={view(null)} turn={<TurnTile label="What do you do?" glows names={['Wenna', 'Bartholomew of the drowned marsh']} />} />
        </>
      }
    />
  );
}
