// The players' Scene's two rows of tiles (scene-build SB14, "The same frame"; #1683; page 97, 97-P1, 97-P3, 97-Q1, 97-Q2,
// approved 2026-12-21; phone frames by Claude). Each tile opens what exists today; one with nothing behind it is not drawn:
//   PlayersTopTiles: Caller, Weather, Light.
//   PlayersBottomTiles: Adventure, Move on. Quest has nothing behind it until its own ticket (#1691), so it isn't here.
// The tiles left in a row share its width: with one missing the last takes its place.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Icon, StatusIcon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { CallerPicker, type CallerChoice } from './CallerBanner.tsx';
import { changeCaller } from './callerChange.ts';
import { CommonActivities, type PlayersSceneFactsView } from './PlayersScenePage.tsx';
import { PlayersMoveOn, type PlayersMoveOnProps } from './PlayersWhereTo.tsx';
import { usePartRefusal } from './refusal.tsx';
import { factName } from './SceneBand.tsx';
import { useCampaignRules } from './shellMenu.tsx';
import './PlayersSceneTiles.css';

const TILE_ICON = 56;

/** The Light tile's symbol: the flame in its ring, aglow while a light is lit, in the no-light colours in the dark. */
function LightRing({ dark }: { dark: boolean }) {
  return (
    <span className={`players-light-ring players-light-ring--${dark ? 'dark' : 'lit'}`}>
      <StatusIcon name="flame" size={30} />
    </span>
  );
}

/**
 * Caller, Weather, Light. The caller is the campaign's: a player's tap says who chooses; the GM's, in his view as a
 * player, opens the party's circles under the row, as his own Scene does. Weather and Light come with the Scene's
 * facts (`view`), and a fact the Scene doesn't have has no tile.
 */
export function PlayersTopTiles({
  db,
  user,
  campaignId,
  people,
  caller,
  gm,
  view,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  people: readonly CallerChoice[];
  caller: string | null;
  /** The campaign's GM looks (his view as a player): he may choose the caller here. */
  gm: boolean;
  view: PlayersSceneFactsView | null;
  /** After the caller changed: the Scene reads again. */
  onChanged: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const blocked = useBlockedSheet();
  const refusal = usePartRefusal();
  const factOf = (id: Fact['id']) => view?.facts.find((f) => f.id === id);
  const weather = factOf('weather');
  const light = factOf('light');
  const name = people.find((p) => p.id === caller)?.name ?? 'No caller';
  const count = 1 + (weather ? 1 : 0) + (light ? 1 : 0);

  async function choose(id: string | null) {
    setChoosing(false);
    if (id === caller) return;
    const failed = await changeCaller(db, user, campaignId, caller, id);
    onChanged();
    if (failed) refusal.failed(failed);
  }

  return (
    <div className="players-tiles" onClickCapture={refusal.heard}>
      {/* Named as the band's own row of facts, and Light by its class: the Scene's time part puts the focus back on it by both. */}
      <RaisedTiles columns={count === 3 ? 3 : 2} label={view ? 'Scene facts' : undefined}>
        <RaisedTile
          icon={<Icon name="knight-banner" size={TILE_ICON} />}
          word={name}
          name={`Caller: ${name}`}
          open={gm ? choosing : undefined}
          wide={count === 1}
          onClick={() => (gm ? setChoosing((on) => !on) : blocked.explain("Can't change the caller", 'The GM chooses the caller in this campaign.'))}
        />
        {weather && <RaisedTile icon={weather.icon ? <WeatherSymbol name={weather.icon} size={TILE_ICON} /> : <StepIcon name="weather" size={TILE_ICON} />} tone="info" word={weather.value} name={factName(weather)} onClick={() => view?.onOpen('weather')} />}
        {light && <RaisedTile icon={<LightRing dark={light.state === 'dark'} />} word="Light" name={factName(light)} className="scene-fact--light" onClick={() => view?.onOpen('light')} />}
      </RaisedTiles>
      {choosing && <CallerPicker db={db} campaignId={campaignId} people={people} caller={caller} onClose={() => setChoosing(false)} onChoose={(id) => void choose(id)} />}
      {blocked.sheet}
      {refusal.sheet}
    </div>
  );
}

/**
 * Adventure, Move on. Adventure opens the setting's common activities ("What anyone can do anywhere"), or, where the
 * setting has none, the campaign's rules; where neither can open there is no tile. `moveOn`: on an expedition only.
 */
export function PlayersBottomTiles({ common, moveOn }: { common: readonly PlayerAction[]; moveOn: PlayersMoveOnProps | null }) {
  const [open, setOpen] = useState(false);
  const rules = useCampaignRules();
  const adventure = common.length > 0 ? () => setOpen(true) : rules;
  if (!adventure && !moveOn) return null;
  return (
    <>
      <RaisedTiles columns={adventure && moveOn ? 3 : 2} label="What you can do">
        {adventure && <RaisedTile icon={<Icon name="mountain-climbing" size={TILE_ICON} />} tone="info" word="Adventure" wide={!moveOn} onClick={adventure} />}
        {moveOn && <PlayersMoveOn {...moveOn} />}
      </RaisedTiles>
      {open && <CommonActivities actions={common} onClose={() => setOpen(false)} />}
    </>
  );
}
