// One item's row in the Pack (docs/06 "Pack groups"; plan m5b-players-screens-standard C): its name with its weight at
// the right, one quiet line under it (its state words, then its description; pir-1, page 76), then a chevron; a tap opens the item's sheet (ItemSheet.tsx), where every action
// on it lives. In At hand every row carries its action instead of the chevron (Francis, 2026-11-07, on #552): Use a
// charge, a light's Light or Put out, use one up (Fire, Drink, Eat, Use), or for a weapon with nothing to count Wield while
// it isn't in hand and Attack once it is (ruling m5b-at-hand-actions-2026-11-08, ah-1 and ah-2). A weapon with modes
// (ah-3, ah-4) carries its mode button (Quiver, Pouch, Grip, Stance) beside the action; its sheets are AtHandSheets.tsx.
import { useContext, useState, type ReactNode } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { chargeUnitOf, spendOneWords } from '../core/chargeUnit.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { chargesOf, type ChargeRules, type HiddenCharges } from '../modules/inventory/charges.ts';
import { useSpendCharge } from './spendCharge.ts';
import type { EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { equipItem, noteRuleSkipped, setWeaponMode, useItem } from '../modules/inventory/inventory.ts';
import { equipPlan } from '../modules/inventory/wieldHands.ts';
import { useHandsFull } from './useHandsFull.tsx';
import { carriedModes, drawnLines, emptyWords, hasModeButton, modeLine, modeVerb, MODE_BUTTON_WORDS, type InflictedCondition, type ModeState, type WeaponMode, type WeaponRange } from '../modules/inventory/weaponModes.ts';
import type { AttackRoll } from '../modules/characters/play.ts';
import { checkEquip, type EquipCheck } from './EquipWarning.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { AtHandFacts, AttackSheet, AttackView, LightPopupRows, ModeSheet, SpentSheet, type AtHandFact, type LightRefill } from './AtHandSheets.tsx';
import { atHandAction, countWords, isContainer, isWeapon, markerOf, packRowLine, rowWeight, shownName, stackable, typeHidden, withThe, wornText, type UseVerb } from '../modules/inventory/packView.ts';
import { itemRowParts } from './placeLinesAtHand.ts';
import { usedWords } from '../core/useWords.ts';
import { undoLatest } from '../core/undo.ts';
import { keepingRow, undoAnswered, undoRunResult } from './undoWords.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { SourceTitles } from '../modules/library/sourceTitles.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { Icon } from '../ui/icons.tsx';
import { PinnedMark, PinnedName, RowList, Spark, StackedGroup, WarningLine } from '../ui/parts.tsx';
import { Embers } from '../ui/Embers.tsx';
import { ChargeCount, ItemSheet, useItemSheetState } from './ItemSheet.tsx';
import { ItemAction } from './ItemAction.tsx';
import type { ItemPopUpPart } from './ItemPopUp.tsx';
import { usePlayerView } from './playerView.ts';
import type { ThingRules } from './thingRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useRevealGlow, withRevealGlow } from './revealGlow.ts';
import { RollFigures, RollLines, rollWords, WeaponTile } from './WeaponInHand.tsx';
import { HandRow, type HandRowAct } from '../ui/HandRow.tsx';
import { ThingRow } from '../ui/ThingRow.tsx';
import { bagIcon, itemKindIcon } from './itemKindIcon.ts';
import { actionIcon } from './ItemAction.tsx';
import { registry } from './services.ts';
import { chargeFact, chargeShown, chargeWords, runAtOnce, type Run } from './packHelpers.ts';
import { AtOnce } from './tapShown.tsx';
import { NewTag } from './PackParts.tsx';
import './PackScreen.css';
import { possessive } from '../core/nameWords.ts';

/** What the new Pack tab gives a row (#1873): its weight in words with the word heard before it, and what its place says of it. */
export interface PlaceRow {
  weight: string | null;
  weightWord: string;
  /** After "Worn" or "In hand": "lit", "both hands", "in use". */
  states: readonly string[];
  /** For its pop-up (#1875): the whole line's weight as a number, a bag's fill, and "Use these" on a quiver's other kind. */
  total: number;
  holds: { held: number; of: number } | null;
  useThese: HandRowAct | null;
  /** The setting's conditions for things, for its pop-up (#1877), with what holds their tables and links. */
  thingRules: ThingRules;
  setting: Pick<CampaignSetting, 'all'>;
  /** Keeps the pop-up on the line a command answered: a part marked off its stack, or the stack a mended thing joined. */
  follow: (lineId: string) => void;
  /**
   * In the Party Stash (#1881; 100-P18): the pop-up has a Weight line, and Take and Give alone; a stack's − and + say how
   * many to take. `onTake`: null where nobody takes (the GM's own stash).
   */
  stash?: { onTake: ((qty: number) => void) | null };
}

export function ItemRow({
  db,
  user,
  campaign,
  line,
  carrier,
  lines,
  mode,
  rules,
  others,
  may,
  open,
  onToggle,
  atHand = false,
  stackedButtons = false,
  playerAtHand = false,
  inHand = false,
  pageRow = false,
  placeRow = null,
  sheetOnly = false,
  sheetAlone = false,
  busy,
  run,
  entry,
  chargeRules,
  rechargeDefault,
  onNote,
  secret,
  gmFacts = [],
  categorySingular,
  rulesSets = [],
  packShortName,
  sourceTitles = {},
  problem,
  castingNote,
  ruleNote = null,
  blockedEquip,
  weapon = null,
  off = null,
  offReason = null,
  patchLines = [],
  weaponRows = [],
  weaponRolls = [],
  weaponNotes = [],
  attackRange = null,
  tiny = false,
  isNew = false,
  note = null,
  end = null,
  start = null,
  tag = null,
  lightAction = null,
  attackRules = [],
  inflicts = [],
  modeView = null,
  ruleDamage = null,
  lightFacts = [],
  lightActs = null,
  insideRows,
}: {
  /** A container's sheet: its things drawn as the Pack tab's rows (LR-7b, #1263; ItemSheet's `insideRows`). */
  insideRows?: ((inside: InventoryLine[]) => ReactNode) | undefined;
  /**
   * The Player tab's At hand pop-up (tfh-3; page M2, frame M2n): a burning light's facts for its pop-up ("Light", "Lit,
   * 4 turns left"; "Refills", "3 left"), from the character's light; empty for anything not burning.
   */
  lightFacts?: readonly AtHandFact[];
  /**
   * The Player tab's At hand pop-up of the light burning (lsc-3; page 91, frame 91-R5; `lightActsOf`): its Refill, for
   * the pop-up's first rows; null for anything not burning.
   */
  lightActs?: { refill: LightRefill | null } | null;
  /** At hand, a weapon (ah-1; Design on #569): what its attack inflicts (`applies.conditionId`), for the Attack sheet. */
  inflicts?: readonly InflictedCondition[];
  /** At hand, a weapon (ah-1): the rules that bear on its attack, for the Attack sheet. */
  attackRules?: readonly string[];
  /**
   * At hand, a weapon with modes (ah-3, G-211): the mode in use, from the line's stored choice (item.setMode; Design on
   * #569: shared and logged). The button shows only with two or more modes (ah-4).
   */
  modeView?: ModeState | null;
  /** The die a rule sets for every weapon (of-8: ruleWeaponDamage), for the mode sheet's rows; null when none. */
  ruleDamage?: string | null;
  /**
   * At hand, a light (Design on #552): the row's button is the Light section's own Light or Put out, the existing light
   * commands; null when the item isn't a light the character can light.
   */
  lightAction?: { label: 'Light' | 'Put out'; run: () => void } | null;
  /** In the Pack's Tiny things section (SC-5-2): weightless, it shows no weight, like other weightless rows. */
  tiny?: boolean;
  /**
   * New until Got it (K20b; FD1, FD3, FD8b, approved 2026-11-26): the "New" tag after the name, before a stack's count;
   * part of the row, not a target, glued to the name's last word when the name wraps.
   */
  isNew?: boolean;
  /** A line of its own under the row's line: on the stash's screen, who put it in and when (K11, pk-4). */
  note?: string | null;
  /** What ends the row in place of its chevron (the stash's Take, K12); the row's body still opens the item's sheet. */
  end?: ReactNode;
  /** What starts the row, before its body (the Pack tab's pin star, pt-6; LR-6): its own target, outside the body's. */
  start?: ReactNode;
  /** A tag after the name and its count (the quiver's "In use ✓", pt-29): part of the body, not a target. */
  tag?: ReactNode;
  /** At hand (sq-4, 2026-11-04): the weapon figure's parts, opened from the figure's row on the item's sheet. */
  weaponRows?: { label: string; value: string }[];
  /** At hand, a weapon (as-1): its rolls for the Attack sheet, to hit first (weaponRolls). */
  weaponRolls?: readonly AttackRoll[];
  /** At hand, a weapon (mw-1): notes under its line, never in it (a bonus against a kind of foe; the GM's ammunition note). */
  weaponNotes?: readonly string[];
  /** At hand, a weapon (as-2, G-219): the range its attack uses, for the Attack sheet; null: none the pack gives. */
  attackRange?: WeaponRange | null;
  /** At hand (M5 gate C3): the weapon's attack bonus and damage. */
  weapon?: string | null;
  /** "Off: Bronze" when the campaign's choices remove the item (an option, or a patch; bq3-17 (6)). */
  off?: string | null;
  /** Why the item can't be used while it's off, for a tap on Use a charge. */
  offReason?: string | null;
  /** Each figure a patch changed ("AC −1 · Bronze, Mire zine"), on the item's sheet (of-13). */
  patchLines?: string[];
  /** Why the class can't wear or hold it (A10), for Wear or Hold. */
  blockedEquip: string | null;
  /** Worn or held against the rules (ruled 2026-10-25): the reason. */
  problem: string | null;
  /** "Stops arcane casting", on gear that does (B25). */
  castingNote: string | null;
  /** "By the Thunder-tube rule", on a weapon the class's list lacks but a rules set's weapon rule allows (eq-7). */
  ruleNote?: string | null;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  line: InventoryLine;
  rechargeDefault: boolean;
  onNote: (text: string) => void;
  /** The setting rules' entry the line came from, if it's still there. */
  entry: ResolvedEntry | null;
  chargeRules: ChargeRules;
  /** The GM's hidden charge total for this line, if any. */
  secret: HiddenCharges | null;
  /** In the GM's view as the player: the weapon's hidden figures, for the sheet's GM line (pg32-4). */
  gmFacts?: readonly string[];
  /** The item's category's singular name, for "What players see" (K22c). */
  categorySingular?: string;
  /** The setting's rules sets, lowest first: the item's pop-up reads its qualities' words from them (FX2-8). */
  rulesSets?: readonly Record<string, unknown>[];
  /** The short name of the setting rules it came from, for the page reference. */
  packShortName: string | null;
  /** That pack's book titles by code (07 meta.sourceTitles): the page reference names the book, never its code. */
  sourceTitles?: SourceTitles;
  carrier: NamedCarrier;
  lines: InventoryLine[];
  mode: EncumbranceMode;
  rules: EncumbranceRules;
  others: NamedCarrier[];
  may: boolean;
  open: boolean;
  onToggle: () => void;
  /** A row in At hand (the Player screen): it carries its action (Use a charge) instead of the chevron (plan C). */
  atHand?: boolean;
  /** The Player screen's At hand (dec-13 C6): the row's buttons are stacked buttons with their icons (sb-2, ic-3). */
  stackedButtons?: boolean;
  /**
   * The Player screen's At hand as frame P1 draws it (Francis's fix 7 of 19 Nov 2026 and the review's nits): a weapon
   * not in hand reads its rolls with their die glyphs ("d20 +0", "d6") on their own line under the name, and a pinned
   * row's star leads its name ("★ Shortbow"). The Pack tab's At hand leaves it out.
   */
  playerAtHand?: boolean;
  /**
   * With `atHand`: the weapon in hand as its own block (dec-13 C14, frame P1; "the weapon in hand", 06's inventory): the
   * name and its line ("In hand", the mode in use, no figures), the row's buttons at its right, and the two roll lines
   * under it, read from `weaponRolls`. Its buttons, sheets and commands are the row's own.
   */
  inHand?: boolean;
  /**
   * The new Player tab's left (#1835; page 99, 99-P1, P2): with `inHand` the weapon's tile (`WeaponTile`), else the
   * pinned thing's row (`HandRow`) with its one button. The acts, the pop-up and the refusals are the row's own.
   */
  pageRow?: boolean;
  /** The new Pack tab's row (#1873; page 100, 100-P1): `ThingRow`, with what the page knows of the thing in its place. */
  placeRow?: PlaceRow | null;
  /** Its sheet only, with no row (dec-13 C9): the burning light's line in At hand, opened from the light's name. */
  sheetOnly?: boolean;
  /**
   * With `sheetOnly`: the line never draws a row. It isn't At hand itself, only added for its sheet; or it is the lit
   * light's line with Use a charge, whose row is the light's (Player sitting piece 9; its Use in this pop-up, lsc-4).
   */
  sheetAlone?: boolean;
  busy: boolean;
  run: Run;
}) {
  // In the GM's view as the player the row is the player's: no hidden count (pg32-3, pg32-4).
  const view = usePlayerView();
  const gmHere = isGm(user, campaign.id) && view === null;
  // The spark (MG-4, pt-25): a player sees it once the GM tells "magic", or on a magic item never hidden; the GM on a
  // magic category or a thing told magic (Francis, 20 Dec).
  const marker = markerOf(line, rules, { gm: gmHere });
  // ST5 (spd-4): an item told (its truth shown, B15) while the row shows arrives with the reveal glow, once; never on
  // the GM's own screen. The truth's piece names the telling.
  const truth = typeof line.details.truthPiece === 'string' ? line.details.truthPiece : null;
  const told = useRevealGlow(isGm(user, campaign.id) ? null : truth ? [truth] : [], line.id).size > 0;
  const charged = chargesOf(line, chargeRules, rechargeDefault);
  const chargeText = !charged ? '' : chargeWords(line, gmHere ? secret : null);
  // The count on the row (lsc-6 round 3; 91-F3, 91-F5): its embers alone, no unit word (R3-1), last on the line; the
  // words stay where there are no embers ("Portions: ?"). A screen reader hears `chargeText` in the row's name.
  const shownCount = !charged ? null : chargeShown(line, gmHere ? secret : null);
  const chargeMarks = shownCount && !('words' in shownCount) ? shownCount : null;
  const chargeWordsOnLine = shownCount === null ? chargeText : 'words' in shownCount ? shownCount.words : '';
  const waiting = line.approval === 'pending';
  const state = useItemSheetState(line);
  // Off At hand (pir-1, pir-2; page 76): the stack's weight at the right of the name's line ("small" for small gear, "—"
  // for a weightless tiny thing); a filling bag's "Holds 40 of 600, half full" leads the row's line.
  const { weight: rowWeightWords, holds } = rowWeight(line, mode, rules, lines, { tiny });
  // At hand (Design on #569, the mockup's order): the state first, then the figures, then the mode in use and what it
  // draws from ("In hand, +0, 1d6, Quiver: Reed arrows ×18"), with commas (no middle dot, plan
  // m5b-players-screens-standard A2); no weight, which the Pack row shows.
  const modeWords = modeView && hasModeButton(modeView.modes) ? modeLine(modeView) : '';
  // The weapon in hand's block (dec-13 C14): its roll lines carry the figures, but each figure the campaign's choices
  // changed keeps its line here ("Damage −1 · Bone, <pack>", of-13), so a lowered figure never shows without its reason.
  // On the Player screen's At hand (`playerAtHand`) a weapon not in hand reads its rolls with their die glyphs, as P1
  // draws them ("d20 +0", "d6"; Francis's fix 7 of 19 Nov 2026), on their own line under the name; the same rule keeps
  // a figure the campaign's choices changed in the line.
  const shortRolls = playerAtHand && atHand && !inHand && weaponRolls.length > 0;
  const figures = (inHand || shortRolls) && weaponRolls.length > 0 ? patchLines.join(', ') : (weapon ?? '');
  // Off At hand (pir-1): one quiet line, the state words then the item's description (its `description`, else its
  // `notes`, as the GM's item rows read it, fxl-7), cut at one line on screen only (`.pack__sub--line`).
  const subWords = atHand
    ? [off ?? '', wornText(line), figures, modeWords, castingNote ?? '', ruleNote ?? '', waiting ? 'Waiting for the GM' : '', marker === 'magic' ? 'Magic' : marker === 'treasure' ? 'Treasure' : '', chargeWordsOnLine]
        .filter(Boolean)
        .join(', ')
    : packRowLine(
        [
          holds ?? '',
          off ?? '',
          weapon ?? '',
          castingNote ?? '',
          ruleNote ?? '',
          waiting ? 'Waiting for the GM' : '',
          wornText(line),
          marker === 'magic' ? 'Magic' : marker === 'treasure' ? 'Treasure' : '',
          chargeWordsOnLine,
        ],
        null,
      );
  // Off At hand the item's description follows the state words and the count (pir-1), after a full stop.
  // The row opens the item's sheet, so a link in it is its words here (#2143).
  const description = atHand ? '' : plainLinks(itemRowParts(line.details).rule?.trim() ?? '');
  const sub: ReactNode =
    chargeMarks === null ? (
      [subWords, description].filter(Boolean).join('. ')
    ) : (
      <>
        {subWords}
        <ChargeCount shown={chargeMarks} said={subWords ? `, ${chargeText}` : chargeText} after={subWords !== ''} />
        {description && `. ${description}`}
      </>
    );
  const ref = { id: line.id, carrier, version: line.version };
  // An At hand row carries its action (Francis, 2026-11-07, on #552): Use a charge (once the count is known), a light's
  // Light or Put out, use one up (Fire, Drink, Eat, Use), or Attack. A row off At hand ends in a chevron instead: its body
  // opens the item's sheet.
  const kind = atHand && may ? atHandAction(line, chargeRules, rechargeDefault) : null;
  const action = kind === 'charge' && (line.chargesHidden || line.chargesLeft !== null);
  // The burning light's line in At hand (sheetOnly) never carries a light button: the light's rows hold its toggle.
  const light = kind === 'light' && !sheetOnly ? lightAction : null;
  const verb: UseVerb | null = kind === 'Fire' || kind === 'Drink' || kind === 'Eat' || kind === 'Use' ? kind : null;
  const attack = kind === 'Attack';
  const wield = kind === 'Wield';
  // The Player screen's stacked buttons (dec-13 C6; sb-2): every At hand row there, the weapon in hand's block (C14)
  // with Attack and its mode button too; the Pack tab keeps its word buttons (K25 has no frame yet).
  const stack = stackedButtons;
  const toast = useToast();
  const blocked = useBlockedSheet();
  const hands = useHandsFull();
  // The player's own Pack on the campaign store (perf P7b): Use and Wield are sent while another tap waits (review S3).
  const atOnce = useContext(AtOnce);
  const held = busy && !atOnce;
  const tapRun: Run = (write, close) => runAtOnce(atOnce !== null, run, write, close);
  // Use a charge (finding 9 of frame 47-3, ruled "A"): its toast with Undo, as the item's sheet has it.
  const spendCharge = useSpendCharge({ db, user, campaign, line, carrier, busy, run, offReason: offReason ?? null, onNote, gmHere });
  // The weapon's sheets (ah-1, ah-3): Attack's, the mode sheet, and a blocked Attack's when the mode's stack is spent.
  const [sheet, setSheet] = useState<'attack' | 'modes' | 'spent' | null>(null);
  const modes = modeView && hasModeButton(modeView.modes) ? modeView : null;
  /** Undo from a toast: the log's Undo of this person's newest change of that kind on the row its command answered (#711, FX3-15). */
  const undoNewest = (type: string, on: ChangeTarget | null) => () =>
    void run(async () => {
      return undoRunResult(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, type, row), on));
    });
  /**
   * Use one up (Fire, Drink, Eat, Use): its own command, `item.use` (Design on #552), logged with Undo; the last one
   * leaves play, with a toast and Undo, and the log keeps a copy (hard rule 4). A weapon mode's use (ah-3) spends
   * from its stack (`target`), the count it says being the mode's whole stack (`left`); when that was the last, the toast
   * says the mode is now disengaged. `close`: from the thing's pop-up, which a saved use closes (#1836).
   */
  async function spendOne(word: UseVerb, target: InventoryLine = line, left = line.qty - 1, close = false) {
    if (held) return;
    if (offReason) return onNote(offReason);
    // The mode's last one (ah-3; Design on #569, round 3): the mode stays disengaged ("nothing chosen"). A fresh
    // weapon's default is stored in the same request so it doesn't slide on to the next kind; one Undo brings back both.
    const spentMode = target !== line && left === 0 && modeView !== null;
    const keep = spentMode && modeView && !modeView.chosen && modeView.mode ? { keepModeOf: { id: line.id, modeId: modeView.mode.id } } : {};
    const used = keepingRow(() => runCommand(registry, db, user, useItem, { line: { id: target.id, carrier, version: target.version }, of: target.qty, verb: word, ...keep }));
    const done = await tapRun(used.write, close);
    if (!done) return;
    // The count on the row shows a use (page 92 part 2, 92-7: no toast, the log keeps its Undo); the last of a stack
    // leaves the view, so its toast and Undo stay (92-9).
    if (left > 0) return;
    const said = usedWords(word, target.name, target.details, left);
    const spent = spentMode && modeView ? `. ${modeLine({ ...modeView, engaged: false, why: 'spent' })}` : '';
    toast({ text: `${said.charAt(0).toUpperCase()}${said.slice(1)}${spent}`, onUndo: undoNewest(useItem.name, used.row()) });
  }
  /**
   * Wield (ah-2): in hand at once, through the item sheet's own equip check: a class that can't hold it says why; a
   * warning opens the item's sheet with its card. Logged (inventory.equip), with the log's Undo, which puts it back where
   * it was; a toast with that Undo only when it puts something away or stops casting (page 92 part 2). `close`: as
   * `spendOne`'s.
   */
  async function wieldIt(close = false) {
    if (held) return;
    const button = tappedButton();
    const cantWield = () => blocked.explain(`Can't wield ${withThe(line.name)}`, blockedEquip ?? offReason ?? '');
    // An item that is off keeps its own pop-up and line.
    if (offReason) return cantWield();
    if (!carrier.actorId) return blockedEquip ? cantWield() : undefined;
    const check = await checkEquip(db, user.id, campaign.id, carrier.actorId, line, lines);
    // Against the class's rules: the rule is the title, said once, with the pack's note under it and nothing else (tfw-4).
    const block = check.blocks[0];
    if (block) return blocked.explain(block.rule, block.note);
    if (blockedEquip) return cantWield();
    for (const hookId of check.skipped) void runCommand(registry, db, user, noteRuleSkipped, { campaignId: campaign.id, hookId });
    if (check.blocked.length > 0 || check.warnings.length > 0) {
      state.setWarned(check);
      if (!open) onToggle();
      return;
    }
    return inHandNow(check, button, close);
  }
  /**
   * In hand, with what it replaces put away in the same change: the command works that out from the lines (LR-12,
   * `equipPlan`), and the toast names each one put away (sc-4). With both hands full it asks from `button` which one goes
   * (#1876), and nothing changes until `replace` says so.
   */
  async function inHandNow(check: EquipCheck, button: Element | null, close: boolean, replace: string | null = null): Promise<void> {
    const plan = equipPlan(line, lines, [], replace);
    if (plan.ask.length > 0) return hands.ask(plan.ask, button, (id) => void inHandNow(check, button, close, id));
    // Sent at once behind a waiting tap too: the put-away's versions are taken at send time, as the wielded line's are
    // (#1064; RunMeta.seenVersions).
    const equipped = keepingRow(() => runCommand(registry, db, user, equipItem, { line: ref, equipped: true, lines, replace }));
    const done = await tapRun(equipped.write, close);
    if (!done) return;
    // In hand is a result the row shows (page 92 part 2, 92-7: no toast, the log keeps its Undo); what it put away leaves
    // the weapon's block, and stopping casting is a change elsewhere (the warning), so those keep the toast (92-9).
    if (plan.putAway.length === 0 && !check.stopsCasting) return;
    toast({ text: [plan.words, check.stopsCasting?.short].filter(Boolean).join('. '), onUndo: undoNewest(equipItem.name, equipped.row()) });
  }
  // The Player tab's At hand (tfh-1 to tfh-5, page M2): a row's name opens the short At hand pop-up, not the item's
  // sheet with its details; a weapon's name and its Attack open the same one. The Pack tab keeps the item's sheet and
  // the Attack sheet (row K4 of plan dec-6-the-whole-pack-tab).
  const popup = playerAtHand && atHand;
  /**
   * Attack (ah-1): its sheet; on the Player tab the weapon's pop-up, the same one its name opens (tfh-2). With the mode's
   * stack spent (ah-3), the blocked tap says why and offers the mode sheet, as before.
   */
  const onAttack = () => {
    if (modeView && !modeView.engaged) return setSheet('spent');
    if (!popup) return setSheet('attack');
    if (!open) onToggle();
  };
  /** The Attack view's "Fire one, 17 left after" (ah-3): spends one of the mode's stack, closing the sheet it is on. */
  const fireOne =
    modeView?.mode?.draws && modeView.stack
      ? (close: () => void) => ({
          label: `${modeVerb(modeView.modes.button)} one, ${modeView.left - 1} left after`,
          run: () => {
            const { stack, left, modes: all } = modeView;
            close();
            void spendOne(modeVerb(all.button), stack!, left - 1);
          },
        })
      : null;
  /**
   * A mode picked on its sheet (ah-3): chosen for everyone (item.setMode, logged, Undo in the log), unless it draws a
   * stack with none left (then why). The one already in use changes nothing.
   */
  async function pickMode(modeId: string) {
    if (!modeView || busy) return;
    const picked = modeView.modes.list.find((m) => m.id === modeId);
    if (!picked) return;
    // None of its stack in the pack: nothing to choose; the tap says so (never a disabled row).
    if (drawnLines(picked, modeView.modes, lines, carrier.actorId).length === 0 && picked.draws) {
      return blocked.explain(`No ${picked.name}`, `There are no ${picked.name} in ${possessive(carrier.name)} pack. Add some to the pack first.`);
    }
    setSheet(null);
    if (modeView.chosen && modeView.mode?.id === modeId) return;
    const set = keepingRow(() => runCommand(registry, db, user, setWeaponMode, { line: ref, modeId }));
    // A pick the row shows (page 92 part 2, 92-7): no toast; the log keeps its Undo.
    await run(set.write);
  }
  const pinned = line.pinned && carrier.actorId !== null;
  // The pop-up's top (tfh-1, tfh-3): a weapon's whole Attack view (page M2, frame M2l: "all of the Attack view stays"),
  // with what it does now under it when it has charges (the local review's nit 1); else what the thing does now, its
  // charges and its light (frame M2n), with its own description under it. AtHandFacts draws nothing when there are none.
  const asWeapon = weaponRolls.length > 0 || isWeapon(line);
  // The count beside its label, as embers (lsc-6 round 3; 91-F4: "Portions ●●○"); the burning light's own pop-up keeps
  // its counts in words (91-R5: the light's charges are not this ticket's).
  const chargeFacts = (): AtHandFact[] => {
    if (!charged) return [];
    const fact = chargeFact(line, gmHere ? secret : null);
    return [lightActs ? fact : { label: fact.label, value: <ChargeCount shown={shownCount} said={fact.value} /> }];
  };
  const facts: AtHandFact[] = [...chargeFacts(), ...lightFacts];
  // The burning light's own pop-up (lsc-3, 91-R5): Refill, then the item's Use a charge (no longer on the tile, lsc-4),
  // first, above Give to and Drop. Each closes the pop-up, then acts as the tile's button did.
  const lightUse = lightActs && action && !placeRow ? { words: spendOneWords(chargeUnitOf(line.details)), left: line.chargesHidden ? null : line.chargesLeft, run: () => void spendCharge({ countHidden: true }) } : null;
  const first = lightActs && (lightActs.refill || lightUse) ? <LightPopupRows refill={lightActs.refill} use={lightUse} onClose={() => open && onToggle()} /> : null;
  // The new Player tab's own button (#1836): one act, on the row and in the pop-up. From the pop-up (`close`) a saved act
  // closes it; one that can't be done says why and leaves it open.
  const pageAct = (close: boolean): HandRowAct | null => {
    const act = (word: string, run: () => void, of = line.name, spoken = word): HandRowAct => ({ icon: actionIcon(word), word, name: `${spoken} ${of}`, onAct: run });
    const spend = spendOneWords(chargeUnitOf(line.details));
    if (action) return { ...act('Use', () => void spendCharge({ close }), `of ${line.name}`, spend), ...(close ? { word: spend } : {}) };
    if (light) {
      return act(light.label, () => {
        if (busy) return;
        if (close) onToggle();
        light.run();
      });
    }
    if (verb) return act(verb, () => void spendOne(verb, line, line.qty - 1, close));
    // On the Pack tab the place In hand does this (100-P5).
    if (placeRow) return null;
    // A torch that can't be lit now (another light burns) is still a weapon to take in hand (99-P2).
    return wield || (kind === 'light' && !inHand && isWeapon(line)) ? act('Wield', () => void wieldIt(close)) : null;
  };
  /** The one pop-up of a thing (`ItemPopUp`), on the new Player tab: what this row knows of it. */
  const pagePart = (): ItemPopUpPart => {
    const drawing = modeView?.modes.list.some((m) => m.draws) ? modeView : null;
    const ways = modes ? carriedModes(modes.modes, lines, carrier.actorId) : [];
    const ownDie = (line.details.weapon as { damage?: unknown } | undefined)?.damage;
    // The way's own die, where it differs and no rule sets every weapon's ("Two hands, d8").
    const wayName = (m: WeaponMode) => (m.damage && m.damage !== ownDie && !ruleDamage ? `${m.name}, ${m.damage.replace(/^1(?=d\d)/i, '')}` : m.name);
    const fire = drawing?.engaged && drawing.stack ? drawing.stack : null;
    const word = drawing && modeVerb(drawing.modes.button);
    // The burning light's acts are its rows (91-R5); a bow's is to spend one of what it draws.
    const handed = inHand || (placeRow !== null && wornText(line) === 'In hand');
    const own = lightActs && !placeRow ? null : (placeRow?.useThese ?? pageAct(true) ?? (word && fire && handed ? { icon: actionIcon(word), word, name: `${word} one from ${line.name}`, onAct: () => void spendOne(word, fire, drawing.left - 1, true) } : null));
    const drawn = !drawing ? '' : fire ? countWords(fire, drawing.left) : drawing.why === 'empty' ? emptyWords(drawing.modes) : 'Nothing chosen';
    // On the Pack tab a stack's count is its − and +, where the reader may change it (100-P8).
    const counts = placeRow && stackable(line) ? !may : verb || (charged && stackable(line));
    const said = [lightFacts[0]?.value, chargeText, counts ? `${line.qty} left` : '', drawn].filter(Boolean).join(', ');
    const icon = placeRow && isContainer(line) ? bagIcon(line) : inHand ? 'broadsword' : itemKindIcon(line, { rules, typeHidden: typeHidden(line, gmHere) });
    return {
      icon,
      inHand,
      ...(placeRow ? { look: icon === 'crystal-wand' ? ('spell' as const) : asWeapon ? ('weapon' as const) : ('item' as const) } : {}),
      left: said && (
        <>
          {chargeMarks && <Embers left={chargeMarks.left} spent={chargeMarks.spent} kind="plain" />} {said}
        </>
      ),
      act: placeRow?.stash ? null : own,
      // In the stash a weapon is a thing to take: its die stands with its words.
      weapon: asWeapon && !placeRow?.stash
        ? {
            // One way is a choice only while none is chosen (a quiver whose last kind ran out).
            choice:
              modes && ways.length > (modes.engaged ? 1 : 0)
                ? { label: MODE_BUTTON_WORDS[modes.modes.button], options: ways.map((m) => ({ value: m.id, label: wayName(m) })), value: modes.engaged ? (modes.mode?.id ?? null) : null, onPick: (id) => void pickMode(id) }
                : null,
            rolls: weaponRolls,
            figure: weapon,
            range: attackRange,
            // Why it is held against the rules has its own line in the pop-up.
            qualities: attackRules.filter((rule) => rule !== problem),
            inflicts,
          }
        : null,
      rows: first && <RowList label="Item actions">{first}</RowList>,
    };
  };
  const popupTop = !popup
    ? null
    : asWeapon
      ? {
          top: (
            <>
              <AttackView figure={weapon} rolls={weaponRolls} range={attackRange} patchLines={patchLines} rules={attackRules} inflicts={inflicts} spend={fireOne ? fireOne(() => open && onToggle()) : null} />
              <AtHandFacts facts={facts} />
            </>
          ),
          describe: false,
          first,
        }
      : { top: <AtHandFacts facts={facts} />, describe: true, first };

  const itemSheet = open && (
        <ItemSheet
          onClose={onToggle}
          state={state}
          db={db}
          user={user}
          campaign={campaign}
          line={line}
          carrier={carrier}
          lines={lines}
          mode={mode}
          rules={rules}
          others={others}
          may={may}
          busy={busy}
          run={run}
          entry={entry}
          chargeRules={chargeRules}
          rechargeDefault={rechargeDefault}
          secret={secret}
          gmFacts={gmFacts}
          categorySingular={categorySingular}
          rulesSets={rulesSets}
          packShortName={packShortName}
          sourceTitles={sourceTitles}
          problem={problem}
          blockedEquip={blockedEquip}
          patchLines={patchLines}
          weapon={weapon}
          weaponRows={weaponRows}
          weaponRolls={weaponRolls}
          offReason={offReason}
          onNote={onNote}
          atHand={popupTop}
          page={(pageRow || placeRow) && open ? pagePart() : null}
          place={placeRow}
          insideRows={insideRows}
        />
  );
  // Use a charge's button on this row (the lit light's is in its pop-up, lsc-4).
  const useButton = action && (
    <ItemAction
      key="use"
      word="Use"
      wordAsButton={spendOneWords(chargeUnitOf(line.details))}
      hidden={`of ${line.name}`}
      stacked={stack}
      // Never a disabled button: an item a choice removes (bq3-17 (6)), or with nothing left, says why instead.
      onClick={() => spendCharge()}
    />
  );
  // The burning light's line in At hand: the sheet alone (it portals out), the light's rows standing for the row. It
  // keeps its row (without a light button) only when it is At hand itself and has Use a charge (not lit: C2).
  if (sheetOnly && (sheetAlone || !action)) return <>{itemSheet}</>;

  // The row's body (its name and line; a tap opens the item's sheet) and its buttons, laid out as a row or, for the
  // weapon in hand, as its block (dec-13 C14).
  const nameWords = (
    <>
      {/* The row reads the face (K22e); the GM's own Pack outside the view, the true name (⚑ 10, the driver's call). */}
      {marker === 'magic' && <Spark />}
      {shownName(gmHere && line.identified === false && entry ? entry.name : line.name)}
      {isNew && <NewTag />}
      {stackable(line) && <span className="pack__qty"> ×{line.qty}</span>}
      {tag}
    </>
  );
  // The row's weight (pir-1): off At hand, where the mode gives the line one.
  const weighed = !atHand && rowWeightWords !== '';
  const main = (
    <button type="button" className={weighed ? 'pack__row-main pack__row-main--weighed' : 'pack__row-main'} aria-haspopup="dialog" aria-expanded={open} onClick={onToggle}>
      <span className="pack__name">
        {/* On the Player screen's At hand the star leads the name, as frame P1 draws "★ Shortbow" (the review's nit); "pinned"
            is heard after the name and its count. */}
        {pinned && playerAtHand ? <PinnedName>{nameWords}</PinnedName> : nameWords}
      </span>{' '}
      {/* The weight at the right of the name's line (pir-1): part of the row's one target, heard after the name. */}
      {weighed && (
        <>
          <span className="pack__weight">{rowWeightWords}</span>{' '}
        </>
      )}
      {problem && (
        // Not allowed takes its own line, the sign first (WarningLine, as the language rows do); the row's line under it.
        <span className="pack__sub pack__not-allowed">
          <WarningLine>Not allowed</WarningLine>
        </span>
      )}
      {shortRolls ? (
        <>
          {/* The rolls' line under the name (P1: "d20 +0  d6"; the star is before the name), the rest of the line
              under it (the quiver's arrows). */}
          <span className="auth__meta pack__sub pack__sub--rolls">
            <RollFigures rolls={weaponRolls} />
          </span>
          {sub && <span className="auth__meta pack__sub">{sub}</span>}
        </>
      ) : (
        (sub || (pinned && !playerAtHand)) && (
          <span className={atHand ? 'auth__meta pack__sub' : 'auth__meta pack__sub pack__sub--line'}>
            {/* Pinned: the small filled star alone at the start of the line; a screen reader hears "pinned" (plan C). On
                the Player screen's At hand it leads the name instead (frame P1). */}
            {pinned && !playerAtHand && <PinnedMark />}
            {sub}
          </span>
        )
      )}
      {note && <span className="auth__meta pack__sub">{note}</span>}
      {weaponNotes.map((n) => (
        // A magic weapon's notes (mw-1): each on its own line under the figure, never in it.
        <span key={n} className="auth__meta pack__sub">
          {n}
        </span>
      ))}
      {!action && !light && !verb && !attack && !wield && !end && (
        <span className="pack__chevron" aria-hidden="true">
          <Icon name="chevron" size={20} />
        </span>
      )}
    </button>
  );
  // The row's buttons, built once; how many there are sets the row's layout below.
  const buttons = [
    useButton,
    light && <ItemAction key="light" word={light.label} hidden={line.name} stacked={stack} onClick={() => (busy ? undefined : light.run())} />,
    verb && <ItemAction key="verb" word={verb} hidden={line.name} stacked={stack} onClick={() => void spendOne(verb)} />,
    modes && (attack || wield) && (
      // The mode button (ah-3, ah-4; md-1): the pack's word, beside the action; it opens the mode sheet. On the weapon in
      // hand's tile it takes Attack's shape, its icon at the left of its word (one shape on the tile; sitting C).
      <ItemAction key="mode" word={MODE_BUTTON_WORDS[modes.modes.button]} hidden={`of ${line.name}`} stacked={stack} opensSheet beside={inHand} onClick={() => setSheet('modes')} />
    ),
    wield && (
      // Wield (ah-2): a pinned weapon not in hand; once in hand the row shows Attack.
      <ItemAction key="wield" word="Wield" hidden={line.name} stacked={stack} onClick={() => void wieldIt()} />
    ),
    attack && (
      // Attack (ah-1): until M6 wires the attack, it opens the Attack sheet; never disabled (a spent mode explains).
      // On the weapon in hand's tile its icon stands at the left of its word (Francis, sitting C, 11 Dec 2026).
      <ItemAction key="attack" word="Attack" hidden={`with ${line.name}`} stacked={stack} opensSheet beside={inHand} onClick={onAttack} />
    ),
  ].filter(Boolean);

  if (placeRow) {
    const place = [wornText(line), ...placeRow.states, waiting ? 'Waits for the GM' : ''].filter(Boolean).join(', ');
    const words = [place && place.charAt(0).toUpperCase() + place.slice(1), chargeText, ...(line.conditions ?? []).map((c) => c.name), off ?? '', castingNote ?? '', ruleNote ?? ''];
    const icon = itemKindIcon(line, { rules, typeHidden: typeHidden(line, gmHere) });
    return (
      <li className={withRevealGlow('thing-row-item', told)}>
        <ThingRow
          star={start}
          icon={icon}
          tone={icon === 'crystal-wand' ? 'magic' : 'quiet'}
          name={
            <>
              {marker === 'magic' && <Spark />}
              {shownName(gmHere && line.identified === false && entry ? entry.name : line.name)}
              {isNew && <NewTag />}
            </>
          }
          count={stackable(line) ? line.qty : null}
          line={words.filter(Boolean).join(', ')}
          warning={problem ? 'Not allowed' : null}
          weight={placeRow.weight}
          weightWord={placeRow.weightWord}
          onOpen={onToggle}
        />
        {blocked.sheet}
        {hands.question}
        {itemSheet}
      </li>
    );
  }

  if (pageRow) {
    const own = pageAct(false);
    // The name alone: a stack's count is in its line ("2 left").
    const face = (
      <>
        {marker === 'magic' && <Spark />}
        {shownName(gmHere && line.identified === false && entry ? entry.name : line.name)}
      </>
    );
    // What a choice or a rule changes on it, always said; then what it is for now.
    const changed = [off ?? '', ...(weaponRolls.length > 0 ? patchLines : []), modeWords, castingNote ?? '', ruleNote ?? '', ...weaponNotes, waiting ? 'Waiting for the GM' : ''];
    const words = [inHand ? '' : rollWords(weaponRolls), verb || (charged && stackable(line)) ? `${line.qty} left` : '', chargeText, ...changed].filter(Boolean).join(', ');
    return (
      <li className={withRevealGlow('player-left__item', told)}>
        {inHand ? (
          <WeaponTile name={face} rolls={weaponRolls} line={[problem ? 'Not allowed' : '', words].filter(Boolean).join(', ')} onOpen={onToggle} />
        ) : (
          <HandRow icon={itemKindIcon(line, { rules, typeHidden: typeHidden(line, gmHere) })} name={face} warning={problem ? 'Not allowed' : null} line={words || wornText(line)} act={own} onOpen={onToggle} />
        )}
        {blocked.sheet}
        {hands.question}
        {itemSheet}
      </li>
    );
  }

  return (
    <li className={withRevealGlow(inHand ? 'pack__item weapon-in-hand' : 'pack__item', told)}>
      {inHand ? (
        <>
          <div className="weapon-in-hand__top">
            {main}
            {/* The row's buttons at the right of the name: the place C6's stacked buttons go (frame P1). Two or more
                share the widest one's width and height (the stacked button's Group variant; sb-2, "every one one size"). */}
            <div className="weapon-in-hand__actions">{stack && buttons.length >= 2 ? <StackedGroup>{buttons}</StackedGroup> : buttons}</div>
          </div>
          <RollLines rolls={weaponRolls} />
        </>
      ) : (
        // Two buttons or more (dec-14 row 6, frame 38-6): on a phone the words take the row's full width and the
        // buttons sit under them, at the right (`.pack__row--two-buttons`, PackScreen.css); a tablet keeps them beside.
        <div className={buttons.length >= 2 ? 'pack__row pack__row--two-buttons' : 'pack__row'}>
          {start}
          {main}
          {buttons}
          {end}
        </div>
      )}
      {blocked.sheet}
      {hands.question}
      {sheet === 'attack' && (
        <AttackSheet
          name={line.name}
          figure={weapon}
          rolls={weaponRolls}
          range={attackRange}
          patchLines={patchLines}
          rules={attackRules}
          inflicts={inflicts}
          spend={fireOne ? fireOne(() => setSheet(null)) : null}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'modes' && modeView && (
        <ModeSheet
          weaponName={line.name}
          state={modeView}
          lines={lines}
          actorId={carrier.actorId}
          weaponDamage={typeof (line.details.weapon as { damage?: unknown } | undefined)?.damage === 'string' ? String((line.details.weapon as { damage: string }).damage) : null}
          ruleDamage={ruleDamage}
          onPick={(id) => void pickMode(id)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'spent' && modeView && <SpentSheet weaponName={line.name} state={modeView} onOpenModes={() => setSheet('modes')} onClose={() => setSheet(null)} />}
      {itemSheet}
    </li>
  );
}
