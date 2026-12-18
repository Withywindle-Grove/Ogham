// A place's rules (December dec-7 piece 3; docs/plans/dec-7-linked-spots-screens.md; rulings rg-4, rg-5, mc-51, mc-49a,
// pf-12d; mockups design-december-mockups: 01-04-rules, 01-04b-rules-toggle-off, 02-20-players-rule-aid,
// 02-22-players-rule-sheet, 02-23-rules-open-and-closed, approved 2026-11-12).
//   (A rule's words are drawn by RuleText, src/ui/RuleText.tsx: moved there with dec-8 B to be shared.)
//   RuleSheet: one rule opened, for the GM and for a player alike: the rule's name, the place it belongs to, its text.
//     The ✕ closes it; it runs, proposes and sends nothing (mc-49a).
//   PlaceRulesSheet (the GM's): the stand-in check first, with its toggle (rg-5: on by default; off puts the setting's
//     check back in force here, at once, with Undo) and the sentence saying whose rule it is and what it stands in
//     for; then the place's other rules, each a tap that opens it, each with its eye (mc-51: open to players unless the
//     pack marks it the GM's alone, which says "The book keeps this for the GM."; a tap opens or closes it, at once,
//     with Undo).
//   PlaceRuleButtons (a player's): the open rules that carry a button of their own, at the left under the place's
//     description on today's place line (rp-10), a row that wraps;
//     a tap opens the rule's sheet. Where the rule's button names an icon of the app's set (pf-12c, pf-12e; dec-7
//     piece 2), the button is that icon alone, its words the screen reader's (mc-49); else the generic mark with its
//     words. (No long-press reveal of the words: no part has one yet.)
import { useEffect, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import {
  GM_ONLY_RULE_WHY,
  loadRuleSwitches,
  noEncountersWords,
  placeCheckOf,
  placeRulesOf,
  setCheckInForce,
  setRuleEye,
  type ChainEntry,
  type PlaceCheck,
  type PlaceRuleRow,
  type PlayersRule,
  type RuleBlock,
  type RuleButton,
  type RuleSwitch,
} from '../modules/expedition/placeRules.ts';
import { rulesByPlace } from '../modules/expedition/placeKnowledge.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { isSetIconName, type SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import { OpenCard, Switch } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { REVEAL_GLOW } from './revealGlow.ts';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import './PlaceRules.css';
import { possessive } from '../core/nameWords.ts';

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
export const RULE_CLOSED_WORDS = 'Your GM has closed this rule.';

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
 * RC1b); opened again, the words come back. Shared by the rule buttons and the Rules row (P4). The ✕ is the way out.
 */
export function PlayersRuleSheet({ open, rules, onClose }: { open: { placeName: string; name: string }; rules: readonly PlayersRule[]; onClose: () => void }) {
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

/**
 * "Rules" on a player's place card (rp-7; frames 09-PR1 to PR5b; on the place's card since sf-10, page 44, PS1; under its words, sc-2):
 * `open` is the button's tap, null with no rule (no button). One rule opens at once; more open the list in the panel
 * a rule opens in, each rule by its name with the information mark, under each place's name only when two shown places
 * have rules (the place the party is at first). `here` is the place's name as the read gives it (the rules of a place
 * never shown come under it, rp-4). Every rule the player may read is listed, those with a button of their own too.
 * The sheets are the caller's to place where they stay while the button leaves (rp-8).
 */
export function usePlayersRules({ rules, here, over = null }: { rules: readonly PlayersRule[]; here: string; over?: string | null }): { open: (() => void) | null; sheets: ReactNode } {
  const [list, setList] = useState(false);
  const [open, setOpen] = useState<{ placeName: string; name: string } | null>(null);
  // The button follows what the read gives now; the sheets stay open while their rule (or the last rule, and with it the
  // button) leaves the read (rp-8).
  const places = rulesByPlace(rules, here);
  const onTap = rules.length === 0 ? null : () => (rules.length === 1 ? setOpen({ placeName: rules[0]!.placeName, name: rules[0]!.name }) : setList(true));
  const sheets = (
    <>
      {list && (
        <Dialog wide label="Rules" over={over ?? here} onClose={() => setList(false)}>
          {rules.length === 0 && <p className="auth__meta">No rules open to you here now.</p>}
          {places.map(([place, ofPlace]) => (
            <section key={place} className="players-rules__place" aria-label={places.length > 1 ? place : undefined}>
              {places.length > 1 && <h4 className="players-rules__heading">{place}</h4>}
              {ofPlace.map((rule, at) => (
                <OpenCard key={`${at}/${rule.name}`} icon="info" title={rule.name} summary="" label={rule.name} onOpen={() => setOpen({ placeName: rule.placeName, name: rule.name })} />
              ))}
            </section>
          ))}
        </Dialog>
      )}
      {open && <PlayersRuleSheet open={open} rules={rules} onClose={() => setOpen(null)} />}
    </>
  );
  return { open: onTap, sheets };
}

/**
 * The GM's Rules sheet for the place the group is at: the chain's stand-in check and rules, the GM's switches read here
 * and again after each change. `settingCheck` names the setting's encounter check the place's stands in for.
 */
export function PlaceRulesSheet({
  db,
  user,
  campaignId,
  chain,
  settingCheck,
  onChanged,
  onClose,
  onBlocked,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  chain: readonly ChainEntry[];
  settingCheck: string | null;
  onChanged: () => void;
  onClose: () => void;
  /**
   * Reading ahead on the GM's place page (plan scene-point-to-point B2): the rules stay readable, and a tap on an eye or
   * on the stand-in check's switch calls this (the page's pop-up) and writes nothing.
   */
  onBlocked?: () => void;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const [opened, setOpened] = useState<PlaceRuleRow | null>(null);
  const { switches, failed, busy, setBusy, reread, stillSaving, standIn, toggleCheck, setting, glowClass: checkGlow, tip } = useStandInCheck({ db, user, campaignId, chain, settingCheck, onChanged });
  const { glow, glowClass } = useTapGlow();

  const here = chain[0]?.name ?? '';
  const rows = switches ? placeRulesOf(chain, switches) : [];
  const owners = new Set(rows.map((r) => r.owner.entryId));

  // A rule's eye (page 92 part 2, nfg-7g): no toast, it glows once and a second tap closes it again (92-6); the log keeps
  // its Undo. Refused, or still saving: the pop-up from the eye (92-8).
  async function toggleEye(row: PlaceRuleRow, button: Element) {
    // A rule the pack keeps for the GM can't be opened: the tap explains (never a disabled button).
    if (row.rule.gmOnly) return blocked.explain(row.rule.name, GM_ONLY_RULE_WHY);
    if (onBlocked) return onBlocked();
    if (busy) return stillSaving(button);
    setBusy(true);
    const result = await runCommand(registry, db, user, setRuleEye, { campaignId, packId: row.owner.packId, entryId: row.owner.entryId, ruleId: row.rule.id, open: !row.open });
    setBusy(false);
    reread();
    if (!result.ok) return button.isConnected ? blocked.explain(result.message, '', button) : show({ text: result.message, error: true });
    glow(`${row.owner.entryId}/${row.rule.id}`);
  }

  return (
    <>
      <Dialog wide label="Rules" onClose={onClose}>
        {here && <p className="auth__meta rule-sheet__place">{here}</p>}
        {failed && <p className="auth__meta">Couldn't read the rules' switches. Close this and try again.</p>}
        {!switches && !failed && <p className="auth__meta">Loading the rules…</p>}
        {switches && (
          <div className="place-rules">
            {standIn?.none && <NoEncountersCard home="sheet" standIn={standIn} setting={setting} glow={checkGlow('', 'check') !== ''} onChange={(on) => (onBlocked ? onBlocked() : void toggleCheck(on))} />}
            {standIn && !standIn.none && (
              <div className={checkGlow('place-rules__stand-in', 'check')}>
                <Switch label={standIn.name} on={standIn.inForce} onChange={(on) => (onBlocked ? onBlocked() : void toggleCheck(on))} />
                <StandInSentence standIn={standIn} setting={setting} />
              </div>
            )}
            {rows.length > 0 && standIn && <h4 className="label place-rules__heading">This place's other rules</h4>}
            {rows.length > 0 && (
              <ul className="place-rules__list">
                {rows.map((row) => (
                  <li key={`${row.owner.entryId}/${row.rule.id}`} className="place-rules__row">
                    <button type="button" className="place-rules__name" onClick={() => setOpened(row)}>
                      <span className="place-rules__words">{row.rule.name}</span>
                      {owners.size > 1 && <span className="auth__meta">{row.owner.name}</span>}
                      {row.rule.gmOnly && !row.open && <span className="auth__meta">The book keeps this for the GM.</span>}
                    </button>
                    <button
                      type="button"
                      className={glowClass(`button-secondary place-card__eye${row.open ? ' place-card__eye--shown' : ''}`, `${row.owner.entryId}/${row.rule.id}`)}
                      aria-label={row.rule.gmOnly ? `The GM's alone: ${row.rule.name}` : row.open ? `Close to players: ${row.rule.name}` : `Open to players: ${row.rule.name}`}
                      aria-pressed={row.open}
                      onClick={(e) => void toggleEye(row, e.currentTarget)}
                    >
                      <Icon name={row.open ? 'eye' : 'eye-off'} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {rows.length === 0 && !standIn && <p className="auth__meta">This place has no rules of its own.</p>}
          </div>
        )}
      </Dialog>
      {blocked.sheet}
      {tip}
      {opened && <RuleSheet placeName={opened.owner.name} name={opened.rule.name} blocks={opened.rule.blocks} onClose={() => setOpened(null)} />}
    </>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The place's own check that stands in for the setting's (rg-5), and its toggle: read with the GM's switches, and read
 * again after each change. Shared by the Rules sheet and the place page's "Checks here" line (5b), so both switch it
 * the same way: at once, with Undo.
 */
export function useStandInCheck({
  db,
  user,
  campaignId,
  chain,
  settingCheck,
  onChanged,
  outside = 0,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  chain: readonly ChainEntry[];
  settingCheck: string | null;
  onChanged: () => void;
  /** Bumped when the switches may have changed elsewhere (the page's Rules sheet, the log): read them again. */
  outside?: number;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const [switches, setSwitches] = useState<RuleSwitch[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void loadRuleSwitches(db, campaignId).then((found) => {
      if (!live) return;
      setSwitches(found);
      setFailed(found === null);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, version, outside]);

  const reread = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  /**
   * Undoes this person's newest change of a kind on one switch row (#711): one rule's switch, not another's; the row the
   * command answered (FX3-15, #938). None: nothing to undo, never any row's.
   */
  const undoNewest = async (type: string, on: ChangeTarget | null) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, type, on) : { kind: 'nothing' });
    reread();
    if (notUndone) show({ text: notUndone, error: true });
  };
  // A tap while the last change is still being saved says so, rather than doing nothing (review of a5e54923): the pop-up
  // from the tapped button, else centred (page 92 part 2, 92-8; render `tip`).
  const stillSaving = (button?: Element | null) => blocked.explain('Still saving…', '', button);

  const check = switches ? placeCheckOf(chain, switches) : null;
  const standIn = check?.replaces ? check : null;
  const setting = settingCheck ? `the setting's ${settingCheck}` : "the setting's encounter check";

  async function toggleCheck(on: boolean) {
    if (!standIn) return;
    if (busy) return stillSaving();
    setBusy(true);
    const result = await runCommand(registry, db, user, setCheckInForce, { campaignId, packId: standIn.owner.packId, entryId: standIn.owner.entryId, on });
    setBusy(false);
    reread();
    if (!result.ok) return show({ text: result.message, error: true });
    // On/off (page 92 part 2, 92-6): no toast; the switch's row glows once and its sentence changes; the log keeps the Undo.
    glow('check');
  }

  return { switches, failed, busy, setBusy, reread, undoNewest, stillSaving, check, standIn, setting, toggleCheck, glowClass, tip: blocked.sheet };
}

/**
 * A "none" check's card (G-27, dg-3, dg-17; page 48): its words and the switch, on the place page's "Checks here" and
 * the Rules sheet alike. The same switch as any stand-in check (rg-5), at once, with Undo.
 */
export function NoEncountersCard({ standIn, setting, onChange, home, glow = false }: { standIn: Pick<PlaceCheck, 'owner' | 'inForce' | 'sentence'>; setting: string; onChange: (on: boolean) => void; home: 'page' | 'sheet'; /** After its switch's tap: the reveal glow, once (92-6). */ glow?: boolean }) {
  const words = noEncountersWords(standIn, setting);
  // Each home keeps its own stand-in card's look: the place page's box (LA1) or the Rules sheet's.
  return (
    <div className={`${home === 'page' ? 'place-page__check' : 'place-rules__stand-in'}${glow ? ` ${REVEAL_GLOW}` : ''}`}>
      <Switch label={words.title} on={standIn.inForce} onChange={onChange} />
      <p className={home === 'page' ? 'place-page__check-sentence' : 'place-rules__sentence'}>{words.line}</p>
    </div>
  );
}

/** The sentence under the stand-in check: whose rule it is and what it stands in for, or that it is not in force. */
export function StandInSentence({ standIn, setting }: { standIn: { owner: { name: string }; inForce: boolean }; setting: string }) {
  return (
    <p className="place-rules__sentence">
      {standIn.inForce ? (
        `${possessive(standIn.owner.name)} own rule. It stands in for ${setting} while the party is here.`
      ) : (
        <>
          <strong>Not in force.</strong>
          {` ${capital(setting)} applies here again, until you switch this back.`}
        </>
      )}
    </p>
  );
}

