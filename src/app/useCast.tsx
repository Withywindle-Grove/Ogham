// Cast, on every screen that has one: the Magic tab's rows and pop-up, the pinned spells and the light ring.
import { useContext } from 'react';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { castClosesFirstSpells, castSpell } from '../modules/characters/magicState.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { registry } from './services.ts';
import type { spellFacts } from './spellFacts.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { WhoItGoesOnContext } from './whoItGoesOnContext.ts';

/** The one toast of a cast: the cast that closes the first spells (fsr-8; 46C): "Mire lamp cast. From now, …". */
export const castToastText = (name: string) => `${name} cast. From now, what you choose is ready after you rest.`;

/**
 * Cast, as the Magic tab casts (mp-6, fsr-8): spends one casting of `spell` at `level` at once. The spell's embers show
 * it, so no toast (page 92 part 2, 92-7) and Undo is the log's; the cast that closes the first spells changes what is
 * ready after a rest, a change elsewhere, so its warning toast with Undo stays (`castToastText`), and that Undo is the
 * log's too, so it takes back the statuses with the cast (#1005). A spell that puts a status on someone other than the
 * caster asks who first (mgt-71; `castAsks`), in the Player screen's own pop-up (`WhoItGoesOnContext`); one on the
 * caster alone goes on the caster. Shared by the tab's rows and sheet, the pinned spells and the light ring, so they
 * agree. `explain`: the caller's pop-up (`useBlockedSheet`), so an error back while the tapped Cast is on screen is its
 * pop-up (92-8); left out, the error toast.
 */
export function useCast({
  db,
  user,
  character,
  play,
  onChanged,
  facts,
  lightUnits,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  onChanged: () => void;
  facts: Pick<ReturnType<typeof spellFacts>, 'lightOf' | 'effectOf'>;
  /** The campaign's time units, for how long a light or a status lasts; null: a cast lights nothing, and a status has no time. */
  lightUnits: TimeUnits | null;
  explain?: (title: string, why: string, button?: Element | null) => void;
}) {
  const toast = useToast();
  const logChanged = useLogChanged();
  const askWho = useContext(WhoItGoesOnContext);
  async function undo(row: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, character.campaignId, castSpell.name, on), row));
    logChanged();
    onChanged();
    if (notUndone) toast({ text: notUndone, error: true });
  }
  /**
   * `usesPerDay`: an always-ready glimmer's uses a day (MG3, SB-5), passed to the database with the cast; else null.
   * `reversed`: the spell is cast its reversed way (RC-7): `name` is then the reversed name, and it lights nothing (07,
   * a spell that brings light: the reversed form lights nothing). `memorised`: that way was memorised (MP-3,
   * `reverseAt: "memorise"`), so the casting spent is the reversed entry's own (`castKey`'s "~").
   */
  return async function cast(spell: string, level: number, name: string, usesPerDay: number | null = null, reversed = false, memorised = false) {
    // The cast that closes the first spells says so, once (fsr-8): read before it, as the screen last read the play row.
    // An always-ready glimmer's cast closes nothing, so says nothing (sitting C, M3).
    const closes = castClosesFirstSpells(play, spell, level, memorised);
    // A spell that brings light lights the caster's light with the cast (MG6); its Undo gives the light before back.
    const light = reversed || !lightUnits ? null : facts.lightOf(spell, lightUnits);
    const effect = facts.effectOf(spell, level, lightUnits ?? {}, reversed);
    const send = async (targets: string[], requestId?: string) => {
      const input = { character, spell, level, name, usesPerDay, light, ...(effect ? { effect: { ...effect.sends, targets } } : {}), ...(memorised ? { reversed: true } : reversed ? { reversedAtCast: true } : {}) };
      const result = await runCommand(registry, db, user, castSpell, input, requestId ? { requestId } : {});
      if (!result.ok) return result.message;
      if (effect) logChanged();
      onChanged();
      if (closes) toast({ text: castToastText(name), onUndo: () => void undo(answeredRow(result)) });
      return null;
    };
    // Offline the cast is refused as any other: the party can't be read to ask about.
    if (effect?.asks.kind === 'ask' && askWho && navigator.onLine !== false) {
      return askWho({ campaignId: character.campaignId, casterId: character.id, offerCaster: effect.asks.offerCaster, conditionId: effect.sends.conditionId, name, line: effect.line, units: lightUnits ?? {}, cast: send });
    }
    const button = tappedButton();
    const refused = await send(effect?.asks.kind === 'self' ? [character.id] : []);
    if (refused === null) return;
    if (explain) sayFailed(explain, toast, refused, button);
    else toast({ text: refused, error: true });
  };
}
