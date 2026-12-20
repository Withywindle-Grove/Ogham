// Turn the undead pinned At hand (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, At hand on the Player tab; mt-10;
// page 84, frame 84-I1, approved 2026-12-10): the turning ability, pinned as every trait is (a `trait` pin keyed by its
// name), shows At hand as a block in the Weapon in hand look, after the pinned spells: the small filled star and the
// name, the targets line, and Turn. `PinnedActionBlock` is that block for any pinned ability with one act, so an item's
// power (RC-10, #988) reuses it with its own line and button.
import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { chapterSection, magicChapter } from '../../modules/characters/magicChapter.ts';
import type { Turning } from '../../modules/characters/turning.ts';
import { tablesOf } from '../../modules/expedition/placeRules.ts';
import type { SetIconName } from '../../ui/iconSet.ts';
import { PinnedName, StackedButton } from '../../ui/parts.tsx';
import { MagicRulesSheet } from '../MagicRulesSheet.tsx';
import { turningFor, TurnTargets, useTurn } from '../turnUndead.tsx';
import type { PinnedSpellsInput } from './PinnedSpells.tsx';

/**
 * One pinned ability's block At hand, the **Weapon in hand** block's ability variant (06's inventory; 84-I1): the star
 * and the name (a tap that opens its rules where `onOpen` is given), its line under it, and its one act at the right,
 * the icon left of the word (Francis's app-wide rule, 11 Dec 2026). The spell variant is `PinnedSpells`'.
 */
export function PinnedActionBlock({
  name,
  line,
  icon,
  action,
  onAction,
  onOpen,
  marks,
}: {
  name: string;
  /** Marks after the name, inside it (lsc-6; Francis, 2026-12-17): an item power's embers, wrapping with a long name. */
  marks?: ReactNode;
  line: ReactNode;
  icon: SetIconName;
  action: string;
  onAction: () => void;
  /** Opens the ability's rules; null: the name is words only. */
  onOpen: (() => void) | null;
}) {
  const title = (
    <>
      <span className="pack__name">
        <PinnedName>{name}</PinnedName>
        {marks}
      </span>{' '}
      {line && <span className="auth__meta pack__sub">{line}</span>}
    </>
  );
  return (
    <li className="pack__item weapon-in-hand weapon-in-hand--ability">
      <div className="weapon-in-hand__top">
        {onOpen ? (
          <button type="button" className="pack__row-main" aria-haspopup="dialog" onClick={onOpen}>
            {title}
          </button>
        ) : (
          <div className="pack__row-main">{title}</div>
        )}
        <div className="weapon-in-hand__actions">
          <StackedButton beside icon={icon} label={action} aria-label={`${action} ${name}`} className="pack__use" onClick={onAction} />
        </div>
      </div>
    </li>
  );
}

/** The character's turning when its ability is pinned (a `trait` pin of its name); null: nothing to show At hand. */
export function pinnedTurningOf({ setting, figures, character, play }: Pick<PinnedSpellsInput, 'setting' | 'figures' | 'character' | 'play'>): Turning | null {
  const turning = turningFor(setting, figures, character.level);
  return turning && play.pins.some((p) => p.kind === 'trait' && p.key === turning.name) ? turning : null;
}

/** The pinned Turn block (84-I1): Turn as the Magic tab's tile turns; the name opens Magic rules at turning. */
export function PinnedTurn({ db, user, input, turning }: { db: Db; user: CurrentUser; input: PinnedSpellsInput; turning: Turning }) {
  const { setting, character, play, onChanged } = input;
  const [rules, setRules] = useState(false);
  const turnNow = useTurn({ db, user, character, play, onChanged });
  const chapter = magicChapter(setting.packs, setting.all);
  return (
    <>
      <ul className="pack__rows pinned-spells" aria-label="Pinned turning">
        <PinnedActionBlock
          name={turning.name}
          line={<TurnTargets turning={turning} />}
          icon="sun"
          action="Turn"
          onAction={() => turnNow.turn(turning)}
          onOpen={chapter.length > 0 ? () => setRules(true) : null}
        />
      </ul>
      {rules && <MagicRulesSheet chapter={chapter} at={chapterSection(chapter, 'turning')} tableOf={tablesOf(setting.all, null)} onClose={() => setRules(false)} />}
      {turnNow.sheet}
    </>
  );
}
