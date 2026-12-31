// The Weather tile (#2357, #2452), one for every page: the GM's Scene (GmScenePage.tsx), the players' (PlayersSceneTiles.tsx)
// and both pages of a town (GmTownPage.tsx, PlayersTownPage.tsx; #2246, M57, M58). Today's weather by its icon and its name,
// the dice while a roll is due, or the word alone (`NO_WEATHER`). A tap opens the Weather sheet.
import { ROLL_FOR_WEATHER, type Fact } from '../modules/expedition/sceneTop.ts';
import { WeatherSymbol } from '../ui/icons.tsx';
import { RaisedTile } from '../ui/RaisedTile.tsx';
import { factName } from './SceneBand.tsx';
import { WeatherDice } from './WeatherCard.tsx';

const TILE_ICON = 56;

/** `asks`: the GM's, which glows while the roll is due; 'quiet' while something else on the page glows. A player's never does: their card asks. */
export function WeatherTile({ weather, asks, onTap }: { weather: Fact; asks?: 'glowing' | 'quiet'; onTap: () => void }) {
  const due = weather.state === 'due';
  const words = due && asks ? ROLL_FOR_WEATHER : null;
  return (
    <RaisedTile
      look={(due && asks) || 'quiet'}
      icon={due ? <WeatherDice die={weather.die} size={TILE_ICON} /> : <WeatherSymbol name={weather.icon} size={TILE_ICON} />}
      word={words ?? weather.value}
      name={words ?? factName(weather)}
      onClick={onTap}
    />
  );
}
