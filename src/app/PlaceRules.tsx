// A place's rules (December dec-7 piece 3; docs/plans/dec-7-linked-spots-screens.md; rulings rg-4, rg-5, mc-51, mc-49a,
// pf-12d; mockups design-december-mockups: 02-20-players-rule-aid, 02-22-players-rule-sheet, approved 2026-11-12).
// The GM reads a place's rules, each with its eye, in the Region sheet (RegionSheet.tsx).
//   (A rule's words are drawn by RuleText, src/ui/RuleText.tsx: moved there with dec-8 B to be shared.)
//   RuleSheet: one rule opened, for the GM and for a player alike: the rule's name, the place it belongs to, its text.
//     The ✕ closes it; it runs, proposes and sends nothing (mc-49a).
import { useState } from 'react';
import { blocksUnderName, type PlayersRule, type RuleBlock } from '../modules/expedition/placeRules.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import './PlaceRules.css';

/**
 * One rule opened (mc-49a): its name, the place it belongs to, its words. Nothing on it runs anything. `line` stands in
 * for the place's line where the rule belongs to no place: a player's Activities say "Activities" there (01-08j, P6).
 */
export function RuleSheet({ placeName, line, name, blocks, onClose }: { placeName: string; line?: string; name: string; blocks: readonly RuleBlock[]; onClose: () => void }) {
  const over = line ?? (placeName ? `${placeName}. Rules` : '');
  return (
    <Dialog wide label={name} onClose={onClose}>
      {over && <p className="auth__meta rule-sheet__place">{over}</p>}
      {blocks.length > 0 ? <RuleText blocks={blocksUnderName(name, blocks)} /> : <p className="auth__meta">The pack gives no words for this rule.</p>}
    </Dialog>
  );
}

/**
 * The players' place rules as last read well (review of #726): a failed read (null) keeps the last good list, so an open
 * sheet never says "Your GM has closed this rule." because of a network blip. Only a good read changes it. (Known and
 * left as is, for the lead: when the party moves on, or the GM hides every piece, the good read drops the rules, so an
 * open sheet then says the rule is closed.)
 */
export function useLastGoodRules(rules: readonly PlayersRule[] | null): readonly PlayersRule[] {
  const [last, setLast] = useState<readonly PlayersRule[]>([]);
  // React's state from props during render: kept only when a good read brings a new list.
  if (rules && rules !== last) setLast(rules);
  return rules ?? last;
}
