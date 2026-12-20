// The players' Player Actions (DT2 of docs/specs/dungeon-turn.md; #947, the screen half; frames 82-3 and 82-13 C of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10; sb-1, sb-2).
//   * The "What do you do?" button (bolt icon, the tile's whole width) in the players' turn tile, in a dungeon mode
//     only: it glows (the lit-light ring of 82-13) until the character has a line this turn; then it reads
//     "<action>, ready" (a comma for the drawn middle dot, words rule 11). Next turn closes every line, so it glows again.
//   * Its sheet, "What do you do?" under "<character>, turn <n>": the setting's actions, the place's own and its Area's,
//     Talk and plan and Something else… (the player's words) as buttons; the line telling the player to describe their
//     aim; Ready (the accent); under it "The party this turn", the other characters of the group, each its action and
//     place or "Choosing…", never a chance (sb-2).
//   * Ready runs `turnAction.set` (DT-A); the button then reads "<action>, ready", so no toast (page 92 part 2, 92-7:
//     a result the screen shows; nfg-7h); its Undo is the log's. A new choice replaces the old until Next turn. A
//     refusal (nothing picked, no words, still saving, the server's no while the sheet stands, the turn unread) is the
//     pop-up from the tapped button (92-8).
// The lines come from the campaign store (`useTurnActions`) on the player's own Scene; in the GM's view as a player
// (not on the store) they are read here, again at each change of the log.
// The pure parts are in src/modules/expedition/turnActions.ts.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { groupOf, type GroupOf } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { setTurnAction } from '../modules/expedition/dungeonTurn.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { lineFor, partyThisTurn, readTurnActions, turnButton, turnChoices, WHAT_DO_YOU_DO, type PartyTurnRow, type TurnCharacter, type TurnChoice, type TurnLine } from '../modules/expedition/turnActions.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { StatusIcon } from '../ui/icons.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { useTurnActions } from './useCampaignStore.ts';
import './PlayerTurnActions.css';
import { sayFailed } from '../ui/onScreen.ts';

export const TURN_SHEET_WORDS = {
  title: WHAT_DO_YOU_DO,
  line: "Select one of these actions and describe to the GM what you'd like to accomplish this turn.",
  ready: 'Ready',
  party: 'The party this turn',
  actions: 'Actions',
  words: 'What they do',
  pickFirst: 'Pick an action first',
  pickWhy: 'Tap one of the actions, then Ready.',
  wordsFirst: 'Say what they do first',
  wordsWhy: 'Write a few words under Something else, then Ready.',
  notRead: "Couldn't read this turn's choices. Check your connection and try again.",
} as const;

/** "<character>, turn 14": a comma for the drawn middle dot (words rule 11); the name alone where the mode has no count. */
export function sheetCounter(name: string, step: string | null): string {
  return step ? `${name}, ${step}` : name;
}

/**
 * The turn tile's button (82-13 C): the bolt and its words across the tile; `glows` the lit-light ring until Ready.
 * `name`: the character it is for, said to a screen reader where a player has more than one in play.
 */
export function TurnActionButton({ label, glows, name = null, onOpen }: { label: string; glows: boolean; name?: string | null; onOpen: (button: HTMLElement) => void }) {
  return (
    <button type="button" className={`button-secondary turn-actions__button${glows ? ' turn-actions__button--glow' : ''}`} onClick={(event) => onOpen(event.currentTarget)} {...(name ? { 'aria-label': `${name}: ${label}` } : {})}>
      <StatusIcon name="bolt" size={20} />
      <span className="turn-actions__button-words">{name ? `${name}: ${label}` : label}</span>
    </button>
  );
}

/** "The party this turn" (82-3): each other character of the group, its line or "Choosing…", no chance (sb-2). */
export function PartyThisTurn({ rows }: { rows: readonly PartyTurnRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="turn-actions__party" aria-label={TURN_SHEET_WORDS.party}>
      <h3 className="turn-actions__party-head label">{TURN_SHEET_WORDS.party}</h3>
      <ul className="turn-actions__rows">
        {rows.map((row) => (
          <li key={row.actorId} className="turn-actions__row">
            <b className="turn-actions__name">{row.name}</b>
            <span className={row.ready ? 'turn-actions__line' : 'turn-actions__line turn-actions__line--choosing'}>{row.line}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The sheet as drawn (82-3): words in, taps out. `chosen` and `words` are the sheet's own until Ready; `onReady` gets
 * the choice and the player's words (Something else… alone needs them; the sheet explains a Ready tapped too soon).
 */
export function TurnActionsSheet({
  counter,
  choices,
  party,
  first = null,
  firstWords = '',
  onReady,
  onClose,
  preview = false,
  label = TURN_SHEET_WORDS.title,
  hint = TURN_SHEET_WORDS.line,
  readyLabel = TURN_SHEET_WORDS.ready,
  sheet = true,
}: {
  counter: string;
  choices: readonly TurnChoice[];
  party: readonly PartyTurnRow[];
  /** The character's live line's action, chosen as the sheet opens; null: nothing chosen yet. */
  first?: string | null;
  firstWords?: string;
  /** `button`: the tapped Ready, for a refusal's pop-up from it (92-8). */
  onReady: (choice: TurnChoice, words: string | null, button: HTMLElement) => void;
  onClose: () => void;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
  /** The GM's Set for (#948, 82-11): its own title ("Set for Orrin"), no line to the player, "Set" for Ready. */
  label?: string;
  hint?: string | null;
  readyLabel?: string;
  /** False: a card even on a phone, as a pop-up opened from inside the GM's sheet keeps its own form. */
  sheet?: boolean;
}) {
  const [chosen, setChosen] = useState<string | null>(first && choices.some((c) => c.id === first) ? first : null);
  const [words, setWords] = useState(firstWords);
  const blocked = useBlockedSheet();
  const choice = choices.find((c) => c.id === chosen) ?? null;
  const said = words.trim();
  const ready = (button: HTMLElement) => {
    if (!choice) return blocked.explain(TURN_SHEET_WORDS.pickFirst, TURN_SHEET_WORDS.pickWhy, button);
    if (choice.needsWords && !said) return blocked.explain(TURN_SHEET_WORDS.wordsFirst, TURN_SHEET_WORDS.wordsWhy, button);
    onReady(choice, choice.needsWords || said ? said || null : null, button);
  };
  return (
    <SheetScope.Provider value={sheet}>
      {/* #1133 C-33 (Francis, 2026-12-19): the sheet's how-to line behind an ⓘ beside its title. */}
      <Dialog label={label} over={counter} onClose={onClose} preview={preview} headAction={hint ? <InfoWords title={label} words={hint} /> : undefined}>
        <div className="turn-actions">
          <ButtonRow label={TURN_SHEET_WORDS.actions} options={choices.map((c) => ({ value: c.id, label: c.label }))} value={chosen} onChange={setChosen} small />
          {choice?.needsWords && (
            <div className="field turn-actions__words">
              <label className="label" htmlFor="turn-actions-words">
                {TURN_SHEET_WORDS.words}
              </label>
              <input id="turn-actions-words" className="field__input" maxLength={200} value={words} onChange={(e) => setWords(e.target.value)} />
            </div>
          )}
          <button type="button" className="button-primary turn-actions__ready" onClick={(event) => ready(event.currentTarget)}>
            {readyLabel}
          </button>
          <PartyThisTurn rows={party} />
        </div>
        {/* The blocked pop-up opened from the sheet keeps its own form. */}
        <SheetScope.Provider value={false}>{blocked.sheet}</SheetScope.Provider>
      </Dialog>
    </SheetScope.Provider>
  );
}

/** One of the player's characters in play, as the button and the command need it. */
export interface TurnActor extends TurnCharacter {
  ref: CharacterRef;
}

/** One of the marching order as the turn reads it (a character or a hireling); `kind` missing reads as a character. */
export type TurnMarcher = Pick<Marcher, 'id' | 'name' | 'ownerUserId'> & { kind?: string };

/**
 * Who acts this turn, from the marching order's characters (in its order, no hirelings) and their groups: `party`
 * every one with its group (the GM's tile and the players' "The party this turn"), `actors` the ones `me` plays. A
 * character in another group acts for its own group (story 19).
 */
export function turnPartyOf(marchers: readonly TurnMarcher[], members: GroupOf, me: string, campaignId: string): { party: TurnActor[]; actors: TurnActor[] } {
  // Characters only (as the caller, mc-76): a hireling never chooses an action, and the database keeps a line for a
  // character only (review of #973, Important 1).
  const party = marchers.filter((m) => (m.kind ?? 'pc') === 'pc').map((m) => turnActorOf(m, members, campaignId));
  const actors = party.filter((a) => a.ref.ownerUserId === me);
  return { party, actors };
}

/** One character in play as the turn's commands need it: its group, and the reference `turnAction.set` takes. */
export function turnActorOf(m: Pick<Marcher, 'id' | 'name' | 'ownerUserId'>, members: GroupOf, campaignId: string): TurnActor {
  return { id: m.id, name: m.name, group: groupOf(members, m.id), ref: { id: m.id, campaignId, ownerType: 'user' as const, ownerUserId: m.ownerUserId, approval: 'approved' as const, archived: false } };
}

/**
 * The turn's live lines for the players' tile: from the campaign store on the player's own Scene (`storeUser`), else
 * read here, again at each change of the log (the GM's view as a player). Null until read; `failed` after a failed read.
 */
export function useTurnLines(db: Db, storeUser: string | null, campaignId: string): { lines: TurnLine[] | null; failed: boolean; refresh: () => void } {
  const stored = useTurnActions(db, storeUser, campaignId);
  const logVersion = useLogVersion();
  const [own, setOwn] = useState<{ lines: TurnLine[] | null; failed: boolean }>({ lines: null, failed: false });
  const [again, setAgain] = useState(0);
  const onStore = storeUser !== null;
  useEffect(() => {
    if (onStore) return;
    let live = true;
    void readTurnActions(db, campaignId).then((read) => live && setOwn((was) => (read ? { lines: read.value, failed: false } : { lines: was.lines, failed: true })));
    return () => {
      live = false;
    };
  }, [db, campaignId, onStore, logVersion, again]);
  if (onStore) return { lines: stored.value, failed: stored.failed, refresh: stored.retry };
  return { ...own, refresh: () => setAgain((n) => n + 1) };
}

/**
 * The players' Player Actions, wired: a button for each of the player's characters in play (one for most players),
 * each opening its sheet. `party`: every character in play with its group, in the party's order; `placeName`: a place's
 * name as the player's device knows it (null leaves the action alone in "The party this turn").
 */
export function PlayerTurnActions({
  db,
  user,
  campaignId,
  storeUser,
  actors,
  party,
  setting,
  placeActivities,
  step,
  placeName,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The signed-in player on their own Scene: the lines come from their store. Null: read here. */
  storeUser: string | null;
  actors: readonly TurnActor[];
  party: readonly TurnCharacter[];
  /** The setting's common player actions, in the pack's order (readPlayerActions). */
  setting: readonly PlayerAction[];
  /** The place's own activities, then its Area's (#915: the players' card read, `ownActivitiesOf` in PartyGroups). */
  placeActivities: readonly PlayerAction[];
  /** The mode's count as the time strip writes it ("turn 14"). */
  step: string | null;
  placeName: (placeId: string) => string | null;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const logChanged = useLogChanged();
  const { lines, failed, refresh } = useTurnLines(db, storeUser, campaignId);
  const [open, setOpen] = useState<string | null>(null);
  const busy = useRef(false);
  const choices = turnChoices(setting, placeActivities);
  const now = lines ?? [];
  const many = actors.length > 1;
  const actor = actors.find((a) => a.id === open) ?? null;

  async function ready(who: TurnActor, choice: TurnChoice, words: string | null, button: HTMLElement) {
    if (busy.current) return blocked.explain('Still saving…', '', button);
    busy.current = true;
    const result = await runCommand(registry, db, user, setTurnAction, { character: who.ref, actionId: choice.id, actionName: choice.name, words });
    busy.current = false;
    // The sheet stands while Ready is answered: a refusal is the pop-up from Ready; gone by then, the error toast.
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    // No toast (92-7): the button reads "<action>, ready"; the log keeps the Undo (turnAction.set).
    setOpen(null);
    refresh();
    logChanged();
  }

  return (
    <div className="turn-actions__buttons">
      {actors.map((a) => {
        const button = turnButton(now, a);
        return <TurnActionButton key={a.id} label={button.label} glows={lines !== null && button.glows} name={many ? a.name : null} onOpen={(button) => (failed && lines === null ? blocked.explain(TURN_SHEET_WORDS.notRead, '', button) : setOpen(a.id))} />;
      })}
      {actor && (
        <TurnActionsSheet
          counter={sheetCounter(actor.name, step)}
          choices={choices}
          party={partyThisTurn(now, party, actor.id, placeName)}
          first={lineFor(now, actor)?.actionId ?? null}
          firstWords={lineFor(now, actor)?.words ?? ''}
          onReady={(choice, words, button) => void ready(actor, choice, words, button)}
          onClose={() => setOpen(null)}
        />
      )}
      {blocked.sheet}
    </div>
  );
}
