// A place's rules (December dec-7 piece 3; docs/plans/dec-7-linked-spots-screens.md; rulings rg-4, rg-5, mc-51, mc-49a,
// pf-12d; mockups design-december-mockups: 02-20-players-rule-aid, 02-22-players-rule-sheet, approved 2026-11-12).
// The GM reads a place's rules, each with its eye, in the Region sheet (RegionSheet.tsx).
//   (A rule's words are drawn by RuleText, src/ui/RuleText.tsx: moved there with dec-8 B to be shared.)
//   RuleSheet: one rule opened, for the GM and for a player alike: the rule's name, the place it belongs to, its text.
//     The ✕ closes it; it runs, proposes and sends nothing (mc-49a).
//   PlaceRuleButtons (a player's): the open rules that carry a button of their own, at the left under the place's
//     description on today's place line (rp-10), a row that wraps;
//     a tap opens the rule's sheet. Where the rule's button names an icon of the app's set (pf-12c, pf-12e; dec-7
//     piece 2), the button is that icon alone, its words the screen reader's (mc-49); else the generic mark with its
//     words. (No long-press reveal of the words: no part has one yet.)
import { useState } from 'react';
import type { PlayersRule, RuleBlock, RuleButton } from '../modules/expedition/placeRules.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { isSetIconName, type SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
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
      {blocks.length > 0 ? <RuleText blocks={blocks} /> : <p className="auth__meta">The pack gives no words for this rule.</p>}
    </Dialog>
  );
}

/**
 * How a rule's button looks (pf-12c, pf-12e, mc-49): an icon from the app's set, drawn alone, with `words` as its label
 * for a screen reader; or, where no icon resolves, the generic mark with `words` showing. Words that name a set icon
 * are that icon; the label is the button's words, else the rule's name.
 */
export function ruleButtonLook(button: RuleButton, ruleName: string): { icon: SetIconName | null; words: string } {
  if (typeof button === 'string') return isSetIconName(button) ? { icon: button, words: ruleName } : { icon: null, words: button };
  return { icon: isSetIconName(button.icon) ? button.icon : null, words: button.words || ruleName };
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

/** The line a player's open sheet shows once the GM has closed its rule (rp-8). */
const RULE_CLOSED_WORDS = 'Your GM has closed this rule.';

/**
 * A player's rule buttons: one per open rule that carries a button, at the left under the description (rp-10); a tap
 * opens the rule.
 * rp-8 (mockup december/10-rule-closed-while-open, RC1b): the opened sheet stays while the GM closes the rule. It looks
 * the rule up in the rules the database gives now (by its place and name, the read sends no id), so the closed rule's
 * words go at once and "Your GM has closed this rule." shows with the information mark; if the GM opens it again while
 * the sheet is up, the words come back. Opened from a button, the X is the one way out (no Back).
 */
export function PlaceRuleButtons({ rules }: { rules: readonly PlayersRule[] }) {
  const [open, setOpen] = useState<{ placeName: string; name: string } | null>(null);
  const withButton = rules.filter((r) => r.button);
  return (
    <>
      {withButton.length > 0 && (
        <div className="place-rule-buttons">
          {withButton.map((rule, at) => {
            const look = ruleButtonLook(rule.button!, rule.name);
            // The label names the rule too ("Someone fell in: Falling into the harbour"), past pf-12e's bare words, so a
            // screen reader hears which rule it opens, as #726's words button did (Departures, piece 2).
            const label = look.words === rule.name ? rule.name : `${look.words}: ${rule.name}`;
            const opens = () => setOpen({ placeName: rule.placeName, name: rule.name });
            // mc-49: where the icon resolves, the icon alone, its words the screen reader's; else the mark and the words.
            return look.icon ? (
              <button key={`${at}/${rule.name}`} type="button" className="button-secondary place-rule-buttons__icon" aria-label={label} onClick={opens}>
                <Icon name={look.icon} size={28} />
              </button>
            ) : (
              <button key={`${at}/${rule.name}`} type="button" className="button-secondary place-rule-buttons__button" aria-label={label} onClick={opens}>
                <Icon name="scales" size={20} />
                <span aria-hidden="true">{look.words}</span>
              </button>
            );
          })}
        </div>
      )}
      {open && <PlayersRuleSheet open={open} rules={rules} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * A rule a player opened, looked up in the rules the database gives now (by its place and name: the read sends no id),
 * so a rule the GM closes while it is open loses its words at once and says "Your GM has closed this rule." (rp-8,
 * RC1b); opened again, the words come back. The ✕ is the way out.
 */
function PlayersRuleSheet({ open, rules, onClose }: { open: { placeName: string; name: string }; rules: readonly PlayersRule[]; onClose: () => void }) {
  const now = rules.find((r) => r.placeName === open.placeName && r.name === open.name);
  return now ? (
    <RuleSheet placeName={now.placeName} name={now.name} blocks={now.blocks} onClose={onClose} />
  ) : (
    <Dialog wide label={open.name} onClose={onClose}>
      <p className="auth__meta rule-sheet__place">{`${open.placeName}. Rules`}</p>
      <p className="rule-sheet__closed">
        <Icon name="info" size={20} />
        <span>{RULE_CLOSED_WORDS}</span>
      </p>
    </Dialog>
  );
}
