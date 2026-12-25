// The players' Scene's two rows of tiles (scene-build SB14, "The same frame"; #1683; page 97, 97-P1, 97-P3, 97-Q1, 97-Q2,
// approved 2026-12-21; phone frames by Claude). A tile stands only where it can open something; Adventure always:
//   PlayersTopTiles: Caller, Weather, Light; under them, Caller open, Vote and Notes (97-P5; #1686, #1692).
//   PlayersBottomTiles: Quest, Adventure (SB17; #1691), Move on; under them, Move on open, Rest, Wait and Travel to
//   suggest (SB16; #1690; 97-P13, 97-Q5).
// The tiles left in a row share its width: with one missing the last takes its place.
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { SUGGEST_ICONS } from '../modules/expedition/suggestionRows.ts';
import { callSceneVote, ONLY_THE_CALLER } from '../modules/expedition/sceneVotes.ts';
import { Icon, StatusIcon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { CallerPicker, type CallerChoice } from './CallerBanner.tsx';
import { changeCaller } from './callerChange.ts';
import { OwnCharacterContext } from './ownChances.ts';
import { PlayersNoticesContext } from './playersNotices.ts';
import type { PlayersSceneFactsView } from './PlayersScenePage.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import type { SuggestPerson } from './PlayersSuggestions.tsx';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { PLAYERS_VOTE_WORDS, PlayersVoteContext } from './playersVote.ts';
import { usePartRefusal } from './refusal.tsx';
import { factName } from './SceneBand.tsx';
import type { CharacterLightView } from './LightSection.tsx';
import { lightState, type CharacterLight } from '../modules/expedition/lightPlay.ts';
import { PlayerNotesSheet } from './player/PlayerNotesSheet.tsx';
import { QuestSheet } from './QuestSheet.tsx';
import { CampaignRuleReader } from './RuleReader.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { useToast } from '../ui/ToastHost.tsx';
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

/** The player's own light while it burns, else null: what a tap on Light puts out. The tile's glow is the whole group's. */
function burning(own: CharacterLightView | null): CharacterLight | null {
  const light = own?.light && own.light !== 'error' ? own.light : null;
  return own && ['lit', 'low'].includes(lightState(light, own.now)) ? light : null;
}

/**
 * Caller, Weather, Light. Caller opens its own small tiles under the row: Vote and Notes (97-P5); in the GM's view of a player
 * the party's circles stand over them, because the GM chooses the caller. Light acts on the player's own light (SB17):
 * lit, it goes out, with Undo in the toast; not lit, "Light which?". Weather and Light come with the Scene's facts
 * (`view`), and a fact the Scene doesn't have has no tile.
 */
export function PlayersTopTiles({
  db,
  user,
  campaignId,
  people,
  caller,
  callerRow,
  gm,
  view,
  ownLight = null,
  notesOf,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  people: readonly CallerChoice[];
  caller: string | null;
  /** The caller with their player, who alone calls a vote; null for no caller. */
  callerRow: Pick<SuggestPerson, 'id' | 'ownerUserId'> | null;
  /** The campaign's GM looks (his view as a player): he may choose the caller here. */
  gm: boolean;
  view: PlayersSceneFactsView | null;
  /** The player's own light; null where the page has none, and Light then opens the group's lights to read. */
  ownLight?: CharacterLightView | null;
  /** Whose Notes open: 'own' to write, a player's id for the GM to read; null where there are none to open. */
  notesOf: 'own' | { player: string } | null;
  /** After the caller changed: the Scene reads again. */
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const refusal = usePartRefusal();
  const playerOnly = usePlayerOnly();
  const votes = useContext(PlayersVoteContext);
  const calling = useRef(false);
  const show = useToast();
  const factOf = (id: Fact['id']) => view?.facts.find((f) => f.id === id);
  const weather = factOf('weather');
  const light = factOf('light');
  const name = people.find((p) => p.id === caller)?.name ?? 'No caller';
  const lit = burning(ownLight);
  const tiles = useRef<HTMLDivElement>(null);
  // "Light which?" shut: focus is on Light again (#1228), though its tap focused nothing (Safari focuses no tapped button).
  const asked = !!ownLight?.ring?.open && ownLight.ring.from === 'scene';
  const wasAsked = useRef(false);
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (wasAsked.current && !asked && (!at || at === document.body)) tiles.current?.querySelector<HTMLElement>('.scene-fact--light')?.focus({ preventScroll: true });
    wasAsked.current = asked;
  }, [asked]);
  const count = 1 + (weather ? 1 : 0) + (light ? 1 : 0);

  function onLight() {
    if (!ownLight?.ring) return view?.onOpen('light');
    if (lit) void ownLight.douse(true);
    else ownLight.ring.show('scene');
  }

  // The tap on Vote (SB15): the caller's player calls one of their group; anyone else hears why not.
  async function callVote() {
    if (playerOnly.blocked('callVote')) return;
    if (!callerRow) return refusal.refuse(ONLY_THE_CALLER, 'The GM chooses a caller.');
    if (callerRow.ownerUserId !== user.id) return refusal.refuse(ONLY_THE_CALLER);
    if (votes?.vote) return refusal.refuse(PLAYERS_VOTE_WORDS.openAlready);
    if (calling.current) return;
    calling.current = true;
    // The party's row of the caller: marching with it, so approved and not archived. The database decides.
    const result = await runCommand(registry, db, user, callSceneVote, { campaignId, caller: { id: callerRow.id, campaignId, ownerType: 'user', ownerUserId: callerRow.ownerUserId, approval: 'approved', archived: false } });
    calling.current = false;
    if (!result.ok) return refusal.failed(result.message);
    votes?.refresh();
    setOpen(false);
    const row = answeredRow(result);
    show({
      text: PLAYERS_VOTE_WORDS.called,
      onUndo: () =>
        void undoAnswered((on) => undoLatest(registry, db, user, campaignId, callSceneVote.name, on), row).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) show({ text: why, error: true });
          votes?.refresh();
        }),
    });
  }

  async function choose(id: string | null) {
    setOpen(false);
    if (id === caller) return;
    const failed = await changeCaller(db, user, campaignId, caller, id);
    onChanged();
    if (failed) refusal.failed(failed);
  }

  return (
    <div ref={tiles} className="players-tiles" onClickCapture={refusal.heard}>
      {/* Named as the band's own row of facts, and Light by its class: the Scene's time part puts the focus back on it by both. */}
      <RaisedTiles columns={count === 3 ? 3 : 2} label={view ? 'Scene facts' : undefined}>
        <RaisedTile
          icon={<Icon name="knight-banner" size={TILE_ICON} />}
          word={name}
          name={`Caller: ${name}`}
          open={open}
          wide={count === 1}
          onClick={() => setOpen((on) => !on)}
        />
        {weather && <RaisedTile icon={weather.icon ? <WeatherSymbol name={weather.icon} size={TILE_ICON} /> : <StepIcon name="weather" size={TILE_ICON} />} tone="info" word={weather.value} name={factName(weather)} onClick={() => view?.onOpen('weather')} />}
        {light && <RaisedTile icon={<LightRing dark={light.state === 'dark'} />} word="Light" name={ownLight ? `${factName(light)}. ${lit ? `Put out your ${lit.name.trim() || 'light'}` : 'Light which?'}` : factName(light)} className="scene-fact--light" onClick={onLight} />}
      </RaisedTiles>
      {open && gm && <CallerPicker db={db} campaignId={campaignId} people={people} caller={caller} onClose={() => setOpen(false)} onChoose={(id) => void choose(id)} />}
      {open && notesOf && (
        <RaisedTiles columns={2} label="Caller">
          <RaisedTile icon={<Icon name="vote" size={TILE_ICON} />} tone="accent" word="Vote" onClick={() => void callVote()} />
          <RaisedTile icon={<Icon name="quill-ink" size={TILE_ICON} />} tone="info" word="Notes" onClick={() => setWriting(true)} />
        </RaisedTiles>
      )}
      {writing && notesOf && <PlayerNotesSheet db={db} user={user} campaignId={campaignId} reads={notesOf === 'own' ? null : notesOf.player} onClose={() => setWriting(false)} />}
      {refusal.sheet}
      {playerOnly.sheet}
    </div>
  );
}

/**
 * Quest, Adventure, Move on. Quest opens the hooks and the rumours this player was given; it stands where the Scene has the
 * player's notices (their own, or the GM's view of it). Adventure opens the packs' rules for adventuring, with the
 * player's own chances over a rule. Move on stands where something can be suggested, on an expedition only (scn-8): it opens
 * its three small tiles, a sheet each, and moves nobody. `accent`: false while something else holds the screen's one accent. `initials`: the letters of each circle on the page
 * (two where the first clash, mc-5), for the player's own over a rule.
 */
export function PlayersBottomTiles({ db, userId, campaignId, initials, accent }: { db: Db; userId: string; campaignId: string; initials: ReadonlyMap<string, string>; accent: boolean }) {
  const [open, setOpen] = useState<'quest' | 'adventure' | null>(null);
  const quest = useContext(PlayersNoticesContext)?.quest;
  const own = useContext(OwnCharacterContext);
  const moveOn = useContext(PlayersSuggestionsContext);
  const close = () => setOpen(null);
  const count = 1 + (quest ? 1 : 0) + (moveOn ? 1 : 0);
  return (
    <div className="players-tiles">
      <RaisedTiles columns={count === 3 ? 3 : 2} label="What you can do">
        {quest && (
          <RaisedTile
            icon={<Icon name="stabbed-note" size={TILE_ICON} />}
            tone="accent"
            word="Quest"
            onClick={() => {
              quest.open();
              setOpen('quest');
            }}
          />
        )}
        <RaisedTile icon={<Icon name="mountain-climbing" size={TILE_ICON} />} tone="info" word="Adventure" wide={count === 1} onClick={() => setOpen('adventure')} />
        {moveOn && <RaisedTile look={accent ? 'accent' : 'quiet'} icon={<StepIcon name="travel" size={TILE_ICON} />} word="Move on" open={moveOn.choosing} onClick={() => moveOn.setChoosing(!moveOn.choosing)} />}
        {/* In the same row of tiles, so that the words of both lines are one size (97-Q5). */}
        {moveOn?.choosing && (
          <div className="raised-tiles__under" role="group" aria-label="Move on">
            <RaisedTile icon={<Icon name={SUGGEST_ICONS.rest} size={TILE_ICON} />} tone="info" word="Rest" onClick={() => moveOn.open('rest')} />
            <RaisedTile icon={<Icon name={SUGGEST_ICONS.wait} size={TILE_ICON} />} tone="gold" word="Wait" onClick={() => moveOn.open('wait')} />
            <RaisedTile icon={<Icon name={SUGGEST_ICONS.travel} size={TILE_ICON} />} tone="brown" word="Travel" onClick={() => moveOn.open('travel')} />
          </div>
        )}
      </RaisedTiles>
      {open === 'quest' && quest && <QuestSheet quest={quest} onClose={close} />}
      {open === 'adventure' && <CampaignRuleReader db={db} userId={userId} campaignId={campaignId} gm={false} own={own && { ...own, initials: initials.get(own.id) ?? own.initials }} onClose={close} />}
    </div>
  );
}
