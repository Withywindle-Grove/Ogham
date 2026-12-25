// An item's spell-like power pinned At hand (loop 9a, RC-10 #988; spec magic-tab-read-and-cast, Further Notes B2; mt-10;
// page 84, frame 84-I1, approved 2026-12-10): a carried item's power with uses (07 `items[].abilities`), pinned as a
// trait is (a `trait` pin keyed by "<item>: <power>"), shows At hand after the pinned spells and Turn the undead, as the
// Weapon in hand block's ability variant (`PinnedActionBlock`): the star and "Thornhilt blade: Bolster courage", the
// its uses as plain embers beside the name (lsc-6), the line "Casts Unmake fear" (heard "…, 1 of 1 left today"), and Use. Use spends one
// through the built `character.useAbility`, no toast (the embers show it; Undo in the log); with none left it stays a button and says why in a pop-up (hard rule 10).
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { itemPowerUsesWords } from '../../modules/characters/itemPowers.ts';
import { livePins, useAbility, type CharacterPlay, type LimitedAbility } from '../../modules/characters/playState.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Embers } from '../../ui/Embers.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import { registry } from '../services.ts';
import { PinnedActionBlock } from './PinnedTurn.tsx';
import { plainLinks } from '../../modules/library/linkMarks.ts';

/** The item powers pinned, in the player's own order (euf-4); a pin whose item is gone is ignored (`livePins`). */
export function pinnedItemPowersOf(powers: readonly LimitedAbility[], play: Pick<CharacterPlay, 'pins'>): LimitedAbility[] {
  return livePins(play.pins, { spell: () => false, trait: (key) => powers.some((p) => p.name === key) }).flatMap((pin) => powers.filter((p) => p.name === pin.key));
}

/** Why Use can't use it (hard rule 10): the blocked-action pop-up's line, with when the uses come back. */
function noUsesWords(power: Pick<LimitedAbility, 'name' | 'refill'>): string {
  const per = power.refill.trim();
  return `There are no uses of ${power.name} left. ${per ? `They come back each ${per}.` : 'Your GM says when they come back.'}`;
}

/** The pinned item powers' blocks At hand (84-I1), each with Use and its Undo. */
export function PinnedItemPowers({
  db,
  user,
  character,
  play,
  powers,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  /** The pinned ones, in order (`pinnedItemPowersOf`). */
  powers: readonly LimitedAbility[];
  onChanged: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const spentOf = (p: LimitedAbility) => Math.min(p.uses, play.usesSpent[p.name] ?? 0);

  /**
   * Use: one more spent, at once (06: undo over confirm); the embers show it, so no toast (page 92 part 2, 92-7), and
   * Undo is the log's. None left, or an error back while Use is on screen: the pop-up from Use (92-8).
   */
  async function use(p: LimitedAbility) {
    const button = tappedButton();
    const spent = spentOf(p);
    if (spent >= p.uses) return blocked.explain(`Can't use ${p.name}`, noUsesWords(p), button);
    const result = await runCommand(registry, db, user, useAbility, { character, ability: p.name, spent: spent + 1, of: p.uses });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    onChanged();
  }

  /**
   * The block's line (84-I1; lsc-6): its note; a screen reader then hears "…, 1 of 1 left today"
   * (`itemPowerUsesWords`), on screen the uses are the plain embers beside the name (`marks`).
   */
  const line = (p: LimitedAbility) => (
    <>
      {p.note && plainLinks(p.note)}
      <span className="visually-hidden">{`${p.note ? ', ' : ''}${itemPowerUsesWords(p, spentOf(p))}`}</span>
    </>
  );
  /**
   * Its uses as plain embers beside the name, as 91-E2 draws a pack thing's, wrapping with a long name (lsc-6; Francis,
   * 2026-12-17: "keep it next to the name, even if it carries to the next row"). No item stores a kind: every one is plain.
   */
  const marks = (p: LimitedAbility) => (
    <>
      {' '}
      <Embers left={p.uses - spentOf(p)} spent={spentOf(p)} kind="plain" />
    </>
  );

  return (
    <>
      <ul className="pack__rows pinned-spells" aria-label="Pinned item powers">
        {powers.map((p) => (
          <PinnedActionBlock key={p.name} name={p.name} line={line(p)} marks={marks(p)} icon="pointing" action="Use" onAction={() => void use(p)} onOpen={null} />
        ))}
      </ul>
      {blocked.sheet}
    </>
  );
}
