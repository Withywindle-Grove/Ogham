// The player's "!" (notices-for-the-gm, "The player's \"!\"", part 2; page 92, frames 92-11 and 92-P4; ⚑ 12). The
// player's Menu bar, and their phone's top row, hold the same `UrgentButton` as the GM's, left of ✉, on every tab: a
// grey hollow ring with nothing urgent, a solid red circle when something is. Urgent for a player is three things,
// read on every tab: their own light going out this turn or next, or burnt out (Light another), having no light at all
// (the "No light" line that left the Player tab, with its light), and a roll the GM asks for now (the weather due,
// Enter roll). A tap opens the Urgent pop-up with them, or "Nothing urgent."; the pop-up closes by itself once nothing
// is left. Everything else stays in the Player tab's Notices box. A light that burnt out has no toast (Francis, sitting
// C, 19 Dec: 92-T over lsc-b1): its item here is the one door to Light another off the Player tab, and its Light
// another opens the light ring's pop-up, as the burnout toast's did (lsc-b1).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { isCastLight, lightable, lightBlock, lightState, pluralName, refillsWords, secondsLeft, type CharacterLight, type LightOption } from '../../modules/expedition/lightPlay.ts';
import type { SceneState } from '../../modules/expedition/play.ts';
import { stepSeconds } from '../../modules/expedition/procedure.ts';
import type { RestAsk } from '../../modules/expedition/restFlow.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { BlockedSheet, useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { StackedButton } from '../../ui/parts.tsx';
import type { NoLightView } from '../Darkness.tsx';
import type { CharacterLightView } from '../LightSection.tsx';
import { REST_WORDS } from '../restWords.ts';
import { UrgentButton } from '../UrgentButton.tsx';
import { modeUnderWay } from './underWay.ts';
import '../WaitingPopUps.css';
import './PlayerUrgent.css';

/** The words of the player's "!" and its pop-up (page 92, 92-11). */
export const PLAYER_URGENT_WORDS = {
  title: 'Urgent',
  nothingUrgent: 'Nothing urgent.',
  yourLight: 'Your light',
  gmAsks: 'The GM asks',
  noLight: 'No light',
  nothingToLight: 'Nothing to light in your pack.',
  lightAnother: 'Light another',
  stillLit: (name: string) => `${yourName(name)} is still lit.`,
  stillLitWhy: 'Light another once it goes out: it burns from the same stack.',
  rest: 'Rest',
  restDue: 'Rest due now',
  answerRest: 'Answer',
  electWhy: 'Tell the GM your decision.',
  vote: 'Vote',
} as const;

/** One urgent item: its source line, its words, an optional line under them, and its action. */
export interface PlayerUrgentItem {
  key: string;
  source: string;
  title: ReactNode;
  /** The words under the title, muted ("Torches left: 2"). */
  sub?: string | null;
  /** Its action; given as a function, it is handed the pop-up's close (an action that opens a pop-up of its own). */
  action?: ReactNode | ((close: () => void) => ReactNode);
}

/** "Your torch", "Your reed lamp": the light's name after "Your", its first letter small. */
function yourName(name: string): string {
  const n = (name || 'light').trim();
  return `Your ${n.charAt(0).toLowerCase()}${n.slice(1)}`;
}

/** The length of one step of the expedition under way (a turn, a watch, a day), or null when none is under way or it can't be read. */
export function stepOf(scene: SceneState | null, setting: CampaignSetting | null, units: TimeUnits): number | null {
  const mode = modeUnderWay(scene, setting);
  return mode ? stepSeconds(mode, units) : null;
}

/**
 * Whether a lit light goes out this turn or next (notices-for-the-gm, "The player's \"!\""): its time left is within one
 * step ("this turn") or two ("next turn"). Null for a light not lit, one that never runs out, one already out, or with no
 * step known (no expedition under way): its warning colour in At hand says the rest.
 */
export function goingOut(light: CharacterLight | null, now: number, step: number | null): 'this' | 'next' | null {
  if (!light || light.litAt === null || step === null) return null;
  const left = secondsLeft(light, now);
  if (left === null || left <= 0) return null;
  if (left <= step) return 'this';
  return left <= 2 * step ? 'next' : null;
}

/** "Your torch goes out next turn" (92-11). */
export function goingOutWords(name: string, when: 'this' | 'next'): string {
  return `${yourName(name)} goes out ${when} turn`;
}

/** "Your rushlight burnt out"; a spell's light keeps its own capitals and "ended" ("Your Spark of the Fen ended"). */
export function burntOutWords(light: CharacterLight): string {
  const name = (light.name || 'light').trim();
  return isCastLight(light) ? `Your ${name} ended` : `${yourName(name)} burnt out`;
}

/**
 * Whether the light burnt out (or a spell's light ended) and something can light it again: a refill for it, or another
 * light in the pack. With nothing to light there is nothing to do, so nothing urgent. As the burnout toast did, it
 * holds with or without an expedition under way (the clock burns a light in downtime too); it goes once the light is
 * lit again.
 */
export function burntOut(view: CharacterLightView): CharacterLight | null {
  const light = view.light && view.light !== 'error' ? view.light : null;
  if (!light || lightState(light, view.now) !== 'out') return null;
  const block = lightBlock(light, view.now, view.options, view.lines, view.fuel);
  return block?.kind === 'burnt' && (block.refill || block.another) ? light : null;
}

/**
 * Light another on a light that burnt out: it shuts the Urgent pop-up and opens the light ring's pop-up (lsc-b1), whose
 * rows light, or refill, and say so in a toast with Undo (the act begun away from the tile, review-fixes-3). With no
 * ring (the gallery) it lights the next light at once.
 */
function LightAgainButton({ view, close }: { view: CharacterLightView; close: () => void }) {
  return (
    <StackedButton
      icon="torch"
      label={PLAYER_URGENT_WORDS.lightAnother}
      wide
      onClick={() => {
        close();
        if (view.ring) view.ring.show('urgent');
        else void view.lightAnother();
      }}
    />
  );
}

/**
 * What Light another does on a light still lit (the built light act; the ring's pop-up of lsc-b1 is not built yet): a
 * light from another line of the pack, the same kind first, lit at once ("light"); only more of the same stack, which the
 * database refuses while one burns ("same"); or nothing to light ("none").
 */
export function anotherWhileLit(options: readonly LightOption[], light: CharacterLight): { kind: 'light'; option: LightOption } | { kind: 'same' } | { kind: 'none' } {
  const can = lightable(options);
  const others = can.filter((o) => o.line.id !== light.lineId);
  const next = others.find((o) => o.type.id === light.typeId) ?? others[0];
  if (next) return { kind: 'light', option: next };
  return can.some((o) => o.line.id === light.lineId && o.line.qty - burning(light, o) > 0) ? { kind: 'same' } : { kind: 'none' };
}

/** A light used up as it burns is still counted on its line until it burns out: the one burning is not spare. */
function burning(light: CharacterLight, option: LightOption): number {
  return light.consumed && light.litAt !== null && option.line.id === light.lineId ? 1 : 0;
}

/** The line under the light's words: a holder's refills, or the spare lights of its kind ("Torches left: 2"). */
export function spareWords(light: CharacterLight, options: readonly LightOption[], fuelLeft: number): string | null {
  if (light.spellId) return null;
  if (light.fuelItem) return refillsWords(fuelLeft);
  const spare = lightable(options)
    .filter((o) => o.type.id === light.typeId)
    .reduce((sum, o) => sum + Math.max(0, o.line.qty - burning(light, o)), 0);
  const plural = pluralName(light.name);
  return `${plural.charAt(0).toUpperCase()}${plural.slice(1)} left: ${spare}`;
}

/** Light another (92-11): lights the next at once; with only more of the same stack, it stays and says why (hr10-1). */
function LightAnotherButton({ view, light }: { view: CharacterLightView; light: CharacterLight }) {
  const blocked = useBlockedSheet();
  const place = useRef<HTMLSpanElement>(null);
  const next = anotherWhileLit(view.options, light);
  if (next.kind === 'none') return null;
  return (
    <span ref={place} className="player-urgent__button">
      <StackedButton
        icon="torch"
        label={PLAYER_URGENT_WORDS.lightAnother}
        wide
        onClick={() => {
          if (next.kind === 'same') return blocked.explain(PLAYER_URGENT_WORDS.stillLit(light.name), PLAYER_URGENT_WORDS.stillLitWhy, place.current?.querySelector('button'));
          void view.lightIt(next.option);
        }}
      />
      {blocked.sheet}
    </span>
  );
}

/** The roll the GM asks for now, as the weather notice gives it (its title, and its own box with Enter roll). */
export type AskedRoll = { title: ReactNode; action?: ReactNode } | null;

/** An item's button that shuts the pop-up and goes where the item is answered. */
const goToButton = (word: string, goTo: () => void) => (close: () => void) => (
  <button
    type="button"
    className="button-secondary"
    onClick={() => {
      close();
      goTo();
    }}
  >
    {word}
  </button>
);

/**
 * The player's urgent items, in order: the light going out, No light, the roll asked for, the checks the GM sends
 * (`asks`), a vote they have not answered (`vote`, which goes to its tile; #1686), a rest that waits for the caller's
 * answer, which goes to its tile, or for the party to elect a caller (`rest`; #1684). `light` is the screen's own light
 * (read for the whole screen); `noLight` the dark's (null while the group has light); `step` the expedition's.
 */
export function playerUrgentItems({ view, noLight, roll, asks = [], rest = null, vote = null, step }: { view: CharacterLightView; noLight: NoLightView | null; roll: AskedRoll; asks?: readonly (NonNullable<AskedRoll> & { key: string })[]; rest?: { ask: RestAsk; goTo: () => void } | null; vote?: { title: string; goTo: () => void } | null; step: number | null }): PlayerUrgentItem[] {
  const items: PlayerUrgentItem[] = [];
  const light = view.light && view.light !== 'error' ? view.light : null;
  const when = goingOut(light, view.now, step);
  if (light && when) {
    items.push({
      key: 'light',
      source: PLAYER_URGENT_WORDS.yourLight,
      title: goingOutWords(light.name, when),
      sub: spareWords(light, view.options, view.fuel.left),
      action: <LightAnotherButton view={view} light={light} />,
    });
  }
  // A light that burnt out (92-T: no toast): "Your rushlight burnt out", with Light another (the ring's pop-up).
  const out = burntOut(view);
  if (out) {
    items.push({
      key: 'light-out',
      source: PLAYER_URGENT_WORDS.yourLight,
      title: burntOutWords(out),
      sub: spareWords(out, view.options, view.fuel.left),
      action: (close: () => void) => <LightAgainButton view={view} close={close} />,
    });
  }
  if (noLight) {
    items.push({
      key: 'no-light',
      source: PLAYER_URGENT_WORDS.yourLight,
      title: PLAYER_URGENT_WORDS.noLight,
      sub: noLight.option ? null : PLAYER_URGENT_WORDS.nothingToLight,
      action: noLight.option && noLight.words ? <StackedButton icon="torch" label={noLight.words} onClick={noLight.lightIt} wide /> : null,
    });
  }
  if (roll) items.push({ key: 'roll', source: PLAYER_URGENT_WORDS.gmAsks, title: roll.title, action: roll.action });
  // A check the GM sends (review Important 2; 92-11), each under "The GM asks", with its own Enter roll.
  for (const ask of asks) items.push({ key: `ask:${ask.key}`, source: PLAYER_URGENT_WORDS.gmAsks, title: ask.title, action: ask.action });
  // An open vote without the player's ballot (#1686): the clock runs, so it stands before the rest.
  if (vote) items.push({ key: 'vote', source: PLAYER_URGENT_WORDS.vote, title: vote.title, action: goToButton(PLAYER_URGENT_WORDS.vote, vote.goTo) });
  if (rest?.ask === 'due') items.push({ key: 'rest', source: PLAYER_URGENT_WORDS.rest, title: PLAYER_URGENT_WORDS.restDue, action: goToButton(PLAYER_URGENT_WORDS.answerRest, rest.goTo) });
  // Told to the GM aloud: nothing to tap.
  if (rest?.ask === 'elect') items.push({ key: 'elect', source: PLAYER_URGENT_WORDS.rest, title: REST_WORDS.elect, sub: PLAYER_URGENT_WORDS.electWhy });
  return items;
}

/**
 * The "!" and what it opens (92-11, 92-P4): on while anything is urgent, named "Urgent, N waiting"; a tap opens the
 * Urgent pop-up (the app's Wide pop-up, the whole screen on a phone), or quiet, "Nothing urgent.". Neither opens by
 * itself.
 */
export function PlayerUrgentDoor({ items }: { items: readonly PlayerUrgentItem[] }) {
  const [open, setOpen] = useState<'list' | 'quiet' | null>(null);
  // Something urgent arriving behind "Nothing urgent." closes it.
  if (open === 'quiet' && items.length > 0) setOpen(null);
  return (
    <>
      <UrgentButton count={items.length} onOpen={() => setOpen(items.length > 0 ? 'list' : 'quiet')} />
      {open === 'quiet' && <BlockedSheet title={PLAYER_URGENT_WORDS.nothingUrgent} why="" onClose={() => setOpen(null)} />}
      {open === 'list' && <PlayerUrgentPopUp items={items} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The Urgent pop-up (92-11, 92-P4): head "Urgent", "N waiting", ✕; each item its source line, then its words and action. */
function PlayerUrgentPopUp({ items, onClose }: { items: readonly PlayerUrgentItem[]; onClose: () => void }) {
  const empty = items.length === 0;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  return (
    <Dialog label={PLAYER_URGENT_WORDS.title} wide onClose={onClose} headAction={<span className="waiting-pop__count">{`${items.length} waiting`}</span>}>
      <div className="waiting-pop">
        {items.map((item) => (
          <section key={item.key} className="waiting-pop__item player-urgent__item" aria-label={item.source} data-kind={item.key}>
            <p className="waiting-pop__source">{item.source}</p>
            <p className="player-urgent__title">{item.title}</p>
            {item.sub && <p className="player-urgent__sub">{item.sub}</p>}
            {item.action && <div className="player-urgent__action">{typeof item.action === 'function' ? item.action(onClose) : item.action}</div>}
          </section>
        ))}
      </div>
    </Dialog>
  );
}
