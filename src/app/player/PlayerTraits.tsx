// The pins of the Player tab's abilities and traits: which have uses, the star that pins one, and the moves in a pinned
// one's own pop-up (euf-4, pg28-7).
import { runCommand, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { movePin, pinToAtHand } from '../../modules/characters/pins.ts';
import { PIN_LIMIT, PIN_LIMIT_WORDS, traitsWithUsesOf, type LimitedAbility, type Pin, type PinKind } from '../../modules/characters/playState.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Icon } from '../../ui/icons.tsx';
import { PinStar } from '../../ui/parts.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import type { characterFigures } from '../fromSetting.ts';
import { registry } from '../services.ts';
import { useTapGlow } from '../tapGlow.ts';

/** A pin's toast, kept only for a first pin (`noPlayRow`): "Steady flame pinned to the top", "Steady flame unpinned". */
const pinnedWords = (name: string, pinned: boolean) => (pinned ? `${name} pinned to the top` : `${name} unpinned`);

/** The character's traits with uses: the class's and race's, then the picked trait-list entries' (G-213). */
export function traitsWithUses(figures: ReturnType<typeof characterFigures>, level: number, more: readonly LimitedAbility[] = []): LimitedAbility[] {
  return traitsWithUsesOf(figures.klass, figures.race, level, more);
}

/**
 * Move a pinned ability or trait from one place to another in the player's order (euf-4, pg28-7; `character.movePin`,
 * the detailed log): `live` is the order shown (`pinnedNames`), `from` and `to` places in it. The command's `at` is the
 * place in the stored list of the one it lands beside, so a pin whose thing is gone, or a spell's, keeps its own place.
 */
export async function movePinTo(db: Db, user: CurrentUser, character: MyCharacter, pins: readonly Pin[], live: readonly string[], from: number, to: number): Promise<CommandResult<Pin[]>> {
  const key = live[from]!;
  const at = pins.findIndex((p) => p.kind === 'trait' && p.key === live[to]);
  return runCommand(registry, db, user, movePin, { character, kind: 'trait', key, at });
}

/**
 * The moves at the foot of a pinned one's own pop-up (pg28-7; fx2-1 item 4, page 72, frame 72-B1): one row, "Order in
 * At hand" at its left and two 44 px square icon buttons at its right, 8 px apart, named for the entry ("Move Steady
 * flame up in At hand"). Each moves it at once and the pop-up stays open; the first has no up button, the last no down
 * button (no disabled button). Nothing when it isn't pinned or is the only one.
 */
export function PinMoves({ name, live, onMove }: { name: string; live: readonly string[]; onMove: (from: number, to: number) => void }) {
  const at = live.indexOf(name);
  if (at < 0 || live.length < 2) return null;
  const move = (to: number, way: 'up' | 'down') => (
    <button type="button" className="button-secondary button-secondary--small pin-moves__button" aria-label={`Move ${name} ${way} in At hand`} onClick={() => onMove(at, to)}>
      <Icon name={way === 'up' ? 'chevron-up' : 'chevron-down'} />
    </button>
  );
  return (
    <div className="pin-moves" role="group" aria-label="Order in At hand">
      <span className="pin-moves__words" aria-hidden="true">
        Order in At hand
      </span>
      {at > 0 && move(at - 1, 'up')}
      {at < live.length - 1 && move(at + 1, 'down')}
    </div>
  );
}

/**
 * The **Pin star** on an ability's or a trait's entry, beside its ✕ (row P4 of plans/test-feedback-2026-11-19; euf-2;
 * page 26's fix 1, drawn on page 28's frame M4e): pin or unpin at once, no toast (page 92 part 2, 92-6: the star
 * changes and glows once; a second tap undoes, and the log keeps the Undo), the entry staying open. At 24 pins it stays a button and says why (pg28-5). A spell's sheet on the Magic tab carries it
 * too (pss-6, psb-4; ticket #164): `kind` spell, `pinKey` the spell's id, `name` the words its pop-ups say.
 */
export function EntryPinStar({
  db,
  user,
  character,
  name,
  kind = 'trait',
  pinKey = name,
  pins,
  noRow = false,
  onChanged,
  named = false,
  plain = false,
}: {
  /** The star names its thing ("Pin Mend wounds to top"), where stars stand in a list: a Magic tab row's (RC-5). */
  named?: boolean;
  /** A spell's or a power's star (page 104): red, with no wash (`PinStar`'s `plain`). */
  plain?: boolean;
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  name: string;
  /** What is pinned: a trait (keyed by its name, the default) or a spell (keyed by its id). */
  kind?: PinKind;
  pinKey?: string;
  pins: readonly Pin[];
  /** The character has no play row yet (`noPlayRow`): a first pin makes it, so it keeps its toast with Undo. */
  noRow?: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  // The star's glow after its tap (page 92 part 2, 92-6): no toast; the star changes and glows once.
  const { glow, glowClass } = useTapGlow();
  const pinned = pins.some((p) => p.kind === kind && p.key === pinKey);
  async function pin(next: boolean) {
    const button = tappedButton();
    if (next && pins.length >= PIN_LIMIT) return blocked.explain(`Can't pin ${name}`, PIN_LIMIT_WORDS, button);
    const result = await runCommand(registry, db, user, pinToAtHand, { character, kind, key: pinKey, pinned: next });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    onChanged();
    glow('star');
    // A first pin makes the play row: no Undo in the log, so its toast with Undo stays (review of #1337, Important 1).
    if (noRow) toast({ text: pinnedWords(name, next), onUndo: () => void runCommand(registry, db, user, pinToAtHand, { character, kind, key: pinKey, pinned: !next }).then(onChanged) });
  }
  const glowing = glowClass('', 'star').trim();
  return (
    <>
      <PinStar pinned={pinned} onToggle={() => void pin(!pinned)} plain={plain} {...(named ? { of: name } : {})} {...(glowing ? { className: glowing } : {})} />
      {blocked.sheet}
    </>
  );
}
