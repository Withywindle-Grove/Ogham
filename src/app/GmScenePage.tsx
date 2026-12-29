// The GM's Scene page (scene-build SB2, "Layouts"; #1669; page 97, 97-G1 and 97-U1, approved 2026-12-21; the phone's
// 97-H1, 97-H2 and 97-H10 by Claude): the place's card at the left; at the right the top row of tiles, the map, the
// marching order and the bottom row. On a phone one column. Each tile opens what exists today, until its own ticket:
//   The GM's notices, above the card (97-G39; gmNotices.tsx).
//   GmTopTiles: Caller (Elect caller, Notes; #1677), Weather or in a Dungeon Light, Encounter (the check due, else a
//   check now).
//   GmBottomTiles: Rules (a place kept for later, Region, Adventure; pts-4, #1742), Move on (Next turn, Travel).
// Under the card stand today's parts that no tile opens yet. `GmPlacePage` fills the page; `PartyGroups` where the
// party is at no place.
import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { DieGlyph } from '../ui/dice.tsx';
import { Icon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { RaisedTile, RaisedTilePlaceholder, RaisedTiles } from '../ui/RaisedTile.tsx';
import { ElectCaller, type CallerChoice } from './CallerBanner.tsx';
import { changeCaller } from './callerChange.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { encountersWaiting } from './EncounterStage.tsx';
import { PlaceNotesSheet } from './GmNotes.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import { GmNoticeTiles, useGmNoticeShows } from './gmNotices.tsx';
import { useHeaderFoldSlots } from './headerFold.tsx';
import { LightTile } from './LightTile.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { usePartRefusal } from './refusal.tsx';
import { CampaignRuleReader } from './RuleReader.tsx';
import { factName } from './SceneBand.tsx';
import { useSceneLight } from './sceneLight.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { useWaitingPopUps } from './sceneWaiting.tsx';
import { usePhone } from './useWide.ts';
import './GmScenePage.css';

const TILE_ICON = 56;

/** The page's areas, in the phone's order; the stylesheet places them on a wider screen. An empty area takes no room. */
export function GmScenePage({ top, bottom, marching, card, map, mapHeld = false }: { top: ReactNode; bottom?: ReactNode; marching: ReactNode; card?: ReactNode; map?: ReactNode; /** The map only keeps its room, unseen, while the party moves (#2345). */ mapHeld?: boolean }) {
  const fold = useHeaderFoldSlots();
  // First of all on a phone, above the card elsewhere.
  const phone = usePhone();
  return (
    <div className="scene-page">
      {phone && (
        <div className="scene-page__area" data-area="notices">
          <GmNoticeTiles />
        </div>
      )}
      {/* Scrolled past them, the header folds to its strip (FB-6). */}
      <div ref={fold?.setFirst} className="scene-page__area" data-area="top">
        {top}
      </div>
      <div className="scene-page__area" data-area="bottom">
        {bottom}
      </div>
      <div className="scene-page__area" data-area="marching">
        {marching}
      </div>
      <div className="scene-page__area" data-area="card">
        {!phone && <GmNoticeTiles />}
        {card}
      </div>
      <div className="scene-page__area" data-area="map" data-held={mapHeld || undefined}>
        {map}
      </div>
    </div>
  );
}

/** Where the strip puts what moves a town's time on, under the card (`GmScenePageProvider`). */
export function GmSceneTime() {
  return <div ref={useGmScenePage()?.setTimeSlot} className="scene-page__time" />;
}

/** Who may be the caller, who is, and what to read again after a change. */
export interface CallerNow {
  people: readonly CallerChoice[];
  caller: string | null;
  onChanged: () => void;
}

export interface GmTopTilesProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  callerNow: CallerNow;
  /** The place on the page, for its Notes; null where there is none to write on (`onNoNotes` says why on the tile). */
  notesOn: Place | null;
  onNoNotes: (tile: Element) => void;
  /** The group explores a Dungeon: Light takes the weather's place (SB6). */
  dungeon: boolean;
  weather: Fact | null;
  onWeather: () => void;
  /** A check is due for this group: the tile glows, unless the encounter's own card does. */
  checkDue: boolean;
  onEncounter: (tile: Element) => void;
}

/**
 * Caller, Weather or Light, Encounter. Caller shows its two small tiles under the row (97-G5): Elect caller, whose pick
 * changes the caller at once (its Undo is in the log, #1342), and Notes. While the weather's roll is due its tile glows
 * and asks for it (97-G9).
 */
export function GmTopTiles({ db, user, campaignId, group, callerNow, notesOn, onNoNotes, dungeon, weather, onWeather, checkDue, onEncounter }: GmTopTilesProps) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'elect' | 'notes' | null>(null);
  const refusal = usePartRefusal();
  const light = useSceneLight()?.groups.some((g) => g.group === group) ?? false;
  // Read, never claimed: `EncounterStage` is the one that holds the panels.
  const waiting = useWaitingPopUps();
  const encounterStands = !!waiting && encountersWaiting(waiting.all).length > 0;
  // One glow at a time: the notice's (97-G39).
  const noticeShows = useGmNoticeShows();
  const { people, caller, onChanged } = callerNow;
  const name = people.find((p) => p.id === caller)?.name ?? 'No caller';
  // In a Dungeon never the weather, whether or not the light is read yet (97-U1).
  const sky = dungeon ? null : weather;
  const rollDue = sky?.state === 'due';
  const tap = (which: 'elect' | 'notes') => {
    setOpen(false);
    setSheet(which);
  };

  async function choose(id: string | null) {
    setSheet(null);
    if (id === caller) return;
    const failed = await changeCaller(db, user, campaignId, caller, id);
    onChanged();
    if (failed) refusal.failed(failed);
  }

  return (
    <div className="scene-page__tiles" onClickCapture={refusal.heard}>
      <RaisedTiles columns={light || sky ? 3 : 2} label="The party now">
        <RaisedTile icon={<Icon name="knight-banner" size={TILE_ICON} />} word={name} name={`Caller: ${name}`} open={open} onClick={() => setOpen((on) => !on)} />
        {rollDue ? (
          <RaisedTile look={noticeShows ? 'quiet' : 'glowing'} icon={<DieGlyph die={6} size={TILE_ICON} />} word="Roll for weather" onClick={onWeather} />
        ) : sky ? (
          <RaisedTile icon={sky.icon ? <WeatherSymbol name={sky.icon} size={TILE_ICON} /> : <StepIcon name="weather" size={TILE_ICON} />} tone="info" word={sky.value} name={factName(sky)} onClick={onWeather} />
        ) : (
          light && <LightTile group={group} />
        )}
        <RaisedTile look={checkDue && !encounterStands && !noticeShows ? 'glowing' : 'quiet'} icon={<Icon name={ENCOUNTER_MARK} size={TILE_ICON} />} word="Encounter" name={checkDue ? 'Encounter: a check is due' : undefined} onClick={(event) => onEncounter(event.currentTarget)} />
      </RaisedTiles>
      {open && (
        <RaisedTiles columns={2} label="Caller">
          <RaisedTile icon={<Icon name="vote" size={TILE_ICON} />} word="Elect caller" onClick={() => tap('elect')} />
          <RaisedTile icon={<Icon name="quill-ink" size={TILE_ICON} />} word="Notes" onClick={(event) => (notesOn ? tap('notes') : onNoNotes(event.currentTarget))} />
        </RaisedTiles>
      )}
      {sheet === 'elect' && <ElectCaller db={db} campaignId={campaignId} people={people} caller={caller} onClose={() => setSheet(null)} onChoose={(id) => void choose(id)} />}
      {sheet === 'notes' && notesOn && <PlaceNotesSheet key={notesOn.id} db={db} user={user} place={notesOn} onClose={() => setSheet(null)} />}
      {refusal.sheet}
    </div>
  );
}

export interface GmBottomTilesProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Whose figures stand over a rule in Adventure (#1744). */
  party: readonly PartyMemberShown[];
  /** Opens Region's sheet, or says on its tile why there is nothing to open here (a place of no pack). */
  onRegion: (tile: Element) => void;
  /** The page's one accent is Move on's now. */
  accent: boolean;
  /** The step's words ("Next turn"); null where Move on has Travel alone behind it, which its tap then opens. */
  step: string | null;
  onStep: (tile: Element) => void;
  /** Why neither the step nor the way on can run now (the group's night, #2424): both look inactive, and a tap says it. */
  held?: string | undefined;
  /** "Travel"; "Set place" while the party is at no place yet. */
  travel: string;
  onTravel: () => void;
}

/**
 * Rules, Move on. While no session runs Move on is Resume (97-G40; Start before the first one), one tap. Each shows its small tiles under the row (97-G67, 97-G25), one row at a time; a second tap hides them.
 * The step leaves them open, for the next one. Rules' three places: one kept for later, Region, Adventure (pts-4).
 */
export function GmBottomTiles({ db, user, campaignId, party, onRegion, accent, step, onStep, held, travel, onTravel }: GmBottomTilesProps) {
  const [open, setOpen] = useState<'rules' | 'move' | null>(null);
  const [reading, setReading] = useState(false);
  const session = useGmScenePage()?.now?.session ?? null;
  const mover = useSceneMover();
  const flip = (which: 'rules' | 'move') => setOpen((was) => (was === which ? null : which));
  const shut = (act: () => void) => {
    setOpen(null);
    act();
  };
  const small = (icon: 'pointy-hat' | 'treasure-map' | 'mountain-climbing' | 'hourglass' | 'leather-boot' | 'campfire') => <Icon name={icon} size={TILE_ICON} />;
  return (
    <div className="scene-page__tiles">
      <RaisedTiles label="Where to">
        <RaisedTile icon={<DieGlyph die={20} size={TILE_ICON} />} word="Rules" open={open === 'rules'} onClick={() => flip('rules')} />
        {session ? (
          <RaisedTile look="accent" wide icon={small('campfire')} word={session === 'resume' ? 'Resume' : 'Start'} name={session === 'resume' ? 'Resume session' : 'Start session'} onClick={() => mover()?.beginSession()} />
        ) : (
          <RaisedTile look={accent ? 'accent' : 'quiet'} wide icon={<StepIcon name="travel" size={TILE_ICON} />} word="Move on" open={step === null ? undefined : open === 'move'} onClick={() => (step === null ? shut(onTravel) : flip('move'))} />
        )}
      </RaisedTiles>
      {open === 'rules' && (
        <RaisedTiles label="Rules">
          <RaisedTilePlaceholder icon={small('pointy-hat')} />
          <RaisedTile icon={small('treasure-map')} word="Region" onClick={(event) => onRegion(event.currentTarget)} />
          <RaisedTile icon={small('mountain-climbing')} word="Adventure" onClick={() => setReading(true)} />
        </RaisedTiles>
      )}
      {open === 'move' && step !== null && !session && (
        <RaisedTiles columns={2} label="Move on">
          <RaisedTile icon={small('hourglass')} word={step} unavailable={held ?? false} onClick={(event) => onStep(event.currentTarget)} />
          <RaisedTile icon={small('leather-boot')} word={travel} unavailable={held ?? false} onClick={() => shut(onTravel)} />
        </RaisedTiles>
      )}
      {reading && <CampaignRuleReader db={db} userId={user.id} campaignId={campaignId} gm party={party} onClose={() => setReading(false)} />}
    </div>
  );
}
