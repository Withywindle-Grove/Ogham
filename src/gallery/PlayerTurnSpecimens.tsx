// The players' page in a dungeon, on the layout page (`layout.html?playerTurn=tile`, `icons`;
// src/testing/layoutHarness.tsx): the weather and the light in the page's top row (#1683), and the weather's icons. The
// header says the turn, so no tile does (SB14, reading 9; #2178). An invented setting. Not in the gallery:
// the gallery's pictures are unchanged. The players' Player Actions (#947) left with the old Scene (#1693).
//   tile    the weather and the light in the top row
//   icons   the weather tile with each icon of the set, and one with none (the built cloud)
import { WEATHER_ICONS, type WeatherIcon } from '../modules/expedition/modes.ts';
import { weatherFact, type Fact } from '../modules/expedition/sceneTop.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { PlayersScenePage, type PlayersSceneFactsView } from '../app/PlayersScenePage.tsx';
import { PlayersTopTiles } from '../app/PlayersSceneTiles.tsx';

/** The layout page's states this file draws. */
export const PLAYER_TURN_STATES_DRAWN: readonly string[] = ['tile', 'icons'];

function facts(icon: WeatherIcon | null): Fact[] {
  const light: Fact = { id: 'light', label: 'Light', value: 'Storm lantern', sub: 'Lit, 4 turns left', state: 'quiet', warn: false, die: null };
  return [weatherFact({ kind: 'in', result: 'Drizzle', line: null, icon })!, light];
}

const view = (icon: WeatherIcon | null) => ({ facts: facts(icon), onOpen: () => undefined, claim: () => undefined });

const USER: CurrentUser = { id: 'gallery-user', roles: { gallery: 'player' } };

/** The page's top row over a view's facts; nobody is the caller and nothing is read. */
function TopTiles({ view }: { view: PlayersSceneFactsView }) {
  return <PlayersTopTiles db={{} as Db} user={USER} campaignId="gallery" people={[]} caller={null} callerRow={null} gm={false} view={view} notesOf="own" onChanged={() => undefined} />;
}

export function PlayerTurnLayoutPage({ state }: { state: string }) {
  if (state === 'icons') {
    return (
      <PlayersScenePage
        top={[...WEATHER_ICONS, null].map((icon) => (
          <TopTiles key={icon ?? 'none'} view={{ facts: [weatherFact({ kind: 'in', result: icon ? `${icon.charAt(0).toUpperCase()}${icon.slice(1)}` : 'Murk', line: null, icon })!], onOpen: () => undefined, claim: () => undefined }} />
        ))}
      />
    );
  }
  return <PlayersScenePage top={<TopTiles view={view('rain')} />} />;
}
