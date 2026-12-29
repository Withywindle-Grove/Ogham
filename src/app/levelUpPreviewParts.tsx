// The level-up preview's smaller parts (split from LevelUpPreview.tsx for cs-10): a made choice's words and its
// description line (75-E2), and Read on an ability (75-E1).
import type { PreviewAbility, PreviewChoice } from '../modules/characters/levelUpPreview.ts';
import { traitPickWords } from '../modules/characters/traitLists.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import type { LevelUpPickers, LevelUpPicks } from './levelUpPickers.tsx';

/** Whether a choice is made, and its words once it is ("Fen knack: Reed-step"). */
export function madeWords(choice: PreviewChoice, picks: LevelUpPicks, pickers: LevelUpPickers, names: (id: string) => string): string | null {
  if (choice.kind === 'trait') {
    const list = pickers.traitList(choice.listId);
    const chosen = picks.traits[choice.listId] ?? [];
    return list && chosen.length >= choice.count ? `${choice.name}: ${chosen.map((p) => traitPickWords(list, p)).join(', ')}` : null;
  }
  if (choice.kind === 'spell') return picks.spells.length >= choice.count ? `${choice.name}: ${picks.spells.map(names).join(', ')}` : null;
  if (choice.kind === 'known') return picks.cantrips.length >= choice.count ? `${choice.name}: ${picks.cantrips.map(names).join(', ')}` : null;
  return picks.expertise ? `${choice.name}: ${choice.count === 1 ? '1 point' : `${choice.count} points`} spent` : null;
}

/** The word at a choice's right: Roll for a power rolled on its class's own table (106-7), else Choose; Change once made. */
export function choiceAct(choice: PreviewChoice, made: boolean): 'Change' | 'Roll' | 'Choose' {
  if (made) return 'Change';
  return choice.kind === 'known' && choice.rolled ? 'Roll' : 'Choose';
}

/**
 * A made choice's description line (75-E2): one picked entry with words of its own gives them ("Walk the soft fen at
 * full speed"); else the choice keeps its own line.
 */
export function madeSub(choice: PreviewChoice, picks: LevelUpPicks, pickers: LevelUpPickers): string | undefined {
  if (choice.kind === 'trait') {
    const chosen = picks.traits[choice.listId] ?? [];
    const only = chosen.length === 1 ? chosen[0] : undefined;
    const blurb = only && 'entryId' in only ? pickers.traitList(choice.listId)?.entries.find((e) => e.id === only.entryId)?.blurb : undefined;
    if (blurb) return blurb;
  }
  return choice.sub || undefined;
}

/** Read on an ability (75-E1): its words, its uses, its source; a garb tier's words and that it goes into the pack. */
export function ReadAbility({ ability, source, onClose }: { ability: PreviewAbility; source: string | null; onClose: () => void }) {
  return (
    <Dialog label={ability.name} reading onClose={onClose}>
      {ability.from === 'garb' ? <p className="reading">{ability.sub}.</p> : null}
      {ability.note ? <p className="reading">{ability.note}</p> : <p className="reading level-up__quiet">Your setting doesn't describe this ability.</p>}
      {ability.change && <p className="reading">{`From this level: ${ability.change}.`}</p>}
      {ability.uses && <p className="reading">{`${ability.uses.count === 1 ? '1 use' : `${ability.uses.count} uses`}${ability.uses.per ? `, back each ${ability.uses.per}.` : '. Your GM says when they come back.'}`}</p>}
      {source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${source}`} end />}
    </Dialog>
  );
}
