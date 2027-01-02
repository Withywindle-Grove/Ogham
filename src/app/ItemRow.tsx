// One thing's row on the Pack tab, the Party Stash and the Player tab's left (`ThingRow`, `HandRow`, `WeaponTile`), and
// what a tap on it opens: the one pop-up of a thing (`ItemPopUp`, through ItemSheet.tsx). What the thing does (Use a
// charge, Light, Drink, Wield, a shot) is worked out here once, for the row's button and the pop-up's.
import { useContext, type ReactNode } from 'react';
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
import { LightPopupRows, type AtHandFact, type LightRefill } from './AtHandSheets.tsx';
import { atHandAction, countWords, isContainer, isWeapon, isWeaponByKind, markerOf, shownName, stackable, typeHidden, withThe, wornText, type UseVerb } from '../modules/inventory/packView.ts';
import { usedWords } from '../core/useWords.ts';
import { undoLatest } from '../core/undo.ts';
import { keepingRow, undoAnswered, undoRunResult } from './undoWords.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { LightRule } from '../modules/library/lightRule.ts';
import type { SourceTitles } from '../modules/library/sourceTitles.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { RowList, Spark } from '../ui/parts.tsx';
import { Embers, embersAsCounts } from '../ui/Embers.tsx';
import { ItemSheet, useItemSheetState } from './ItemSheet.tsx';
import type { ItemPopUpPart } from './ItemPopUp.tsx';
import { usePlayerView } from './playerView.ts';
import type { ThingRules } from './thingRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useRevealGlow, withRevealGlow } from './revealGlow.ts';
import { QuietLine, rollFace, WeaponTile } from './WeaponInHand.tsx';
import { HandRow, type HandRowAct } from '../ui/HandRow.tsx';
import { ThingRow } from '../ui/ThingRow.tsx';
import { bagIcon, itemKindIcon } from './itemKindIcon.ts';
import { actionIcon } from './ItemAction.tsx';
import { registry } from './services.ts';
import { chargeShown, chargeWords, runAtOnce, type Run } from './packHelpers.ts';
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
  /** This campaign can have a town (`mayHaveTowns`): its pop-up asks what a service answered on it. */
  towns?: boolean;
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
  inHand = false,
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
  acStyle = null,
  lightRule = null,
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
  isNew = false,
  start = null,
  lightAction = null,
  attackRules = [],
  inflicts = [],
  modeView = null,
  ruleDamage = null,
  lightFacts = [],
  lightActs = null,
}: {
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
  /**
   * New until Got it (K20b; FD1, FD3, FD8b, approved 2026-11-26): the "New" tag after the name, before a stack's count;
   * part of the row, not a target, glued to the name's last word when the name wraps.
   */
  isNew?: boolean;
  /** What starts the row, before its body (the Pack tab's pin star, pt-6; LR-6): its own target, outside the body's. */
  start?: ReactNode;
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
  /** The campaign's choice of armour class style (#2036). */
  acStyle?: string | null;
  /** The book's words on the light this thing is (#2463). */
  lightRule?: LightRule | null;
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
  /** The row's thing can be used from here (the Pack tab and the Player tab's left): its act is worked out. */
  atHand?: boolean;
  /** The weapon in hand, drawn as its tile. */
  inHand?: boolean;
  /** Left out: the Player tab's left (#1835; page 99, 99-P1, P2), a pinned thing's row or the weapon's tile. Given: the
   * Pack tab's row (#1873; page 100, 100-P1): `ThingRow`, with what the page knows of the thing in its place. */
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
  const waiting = line.approval === 'pending';
  // The way in use and what it draws from ("Quiver: Reed arrows ×18"), for a weapon with more than one.
  const modeWords = modeView && hasModeButton(modeView.modes) ? modeLine(modeView) : '';
  const state = useItemSheetState(line);
  const ref = { id: line.id, carrier, version: line.version };
  // An At hand row carries its action (Francis, 2026-11-07, on #552): Use a charge (once the count is known), a light's
  // Light or Put out, use one up (Fire, Drink, Eat, Use), or Attack. A row off At hand ends in a chevron instead: its body
  // opens the item's sheet.
  const kind = atHand && may ? atHandAction(line, chargeRules, rechargeDefault) : null;
  const action = kind === 'charge' && (line.chargesHidden || line.chargesLeft !== null);
  // The burning light's line in At hand (sheetOnly) never carries a light button: the light's rows hold its toggle.
  const light = kind === 'light' && !sheetOnly ? lightAction : null;
  const verb: UseVerb | null = kind === 'Fire' || kind === 'Drink' || kind === 'Eat' || kind === 'Use' ? kind : null;
  const wield = kind === 'Wield';
  const toast = useToast();
  const blocked = useBlockedSheet();
  const hands = useHandsFull();
  // The player's own Pack on the campaign store (perf P7b): Use and Wield are sent while another tap waits (review S3).
  const atOnce = useContext(AtOnce);
  const held = busy && !atOnce;
  const tapRun: Run = (write, close) => runAtOnce(atOnce !== null, run, write, close);
  // Use a charge (finding 9 of frame 47-3, ruled "A"): its toast with Undo, as the item's sheet has it.
  const spendCharge = useSpendCharge({ db, user, campaign, line, carrier, busy, run, offReason: offReason ?? null, onNote, gmHere });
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
    // Said from the tapped Wield while it is on screen (92-8), as every refusal of a button.
    const button = tappedButton();
    const cantWield = () => blocked.explain(`Can't ${isWeaponByKind(line) ? 'wield' : 'hold'} ${withThe(line.name)}`, blockedEquip ?? offReason ?? '', button);
    // An item that is off keeps its own pop-up and line.
    if (offReason) return cantWield();
    if (!carrier.actorId) return blockedEquip ? cantWield() : undefined;
    const check = await checkEquip(db, user.id, campaign.id, carrier.actorId, line, lines);
    // Against the class's rules: the rule is the title, said once, with the pack's note under it and nothing else (tfw-4).
    const block = check.blocks[0];
    if (block) return blocked.explain(block.rule, block.note, button);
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
    if (modeView.chosen && modeView.mode?.id === modeId) return;
    const set = keepingRow(() => runCommand(registry, db, user, setWeaponMode, { line: ref, modeId }));
    // A pick the row shows (page 92 part 2, 92-7): no toast; the log keeps its Undo.
    await run(set.write);
  }
  const asWeapon = weaponRolls.length > 0 || isWeapon(line);
  // The burning light's own pop-up (lsc-3, 91-R5): Refill, then the item's Use a charge (no longer on the tile, lsc-4),
  // first, above Give to and Drop. Each closes the pop-up, then acts as the tile's button did.
  const lightUse = lightActs && action && !placeRow ? { words: spendOneWords(chargeUnitOf(line.details)), left: line.chargesHidden ? null : line.chargesLeft, run: () => void spendCharge({ countHidden: true }) } : null;
  const first = lightActs && (lightActs.refill || lightUse) ? <LightPopupRows refill={lightActs.refill} use={lightUse} onClose={() => open && onToggle()} /> : null;
  const kindIcon = itemKindIcon(line, { rules, typeHidden: typeHidden(line, gmHere) });
  // The new Player tab's own button (#1836): one act, on the row and in the pop-up. From the pop-up (`close`) a saved act
  // closes it; one that can't be done says why and leaves it open.
  const pageAct = (close: boolean): HandRowAct | null => {
    const act = (word: string, run: () => void, of = line.name, spoken = word): HandRowAct => ({ icon: actionIcon(word), word, name: `${spoken} ${of}`, onAct: run });
    const spend = spendOneWords(chargeUnitOf(line.details));
    if (action) {
      const use = { ...act('Use', () => void spendCharge({ close }), `of ${line.name}`, spend), ...(close ? { word: spend } : {}) };
      // A wand's own icon on the Pack tab (100-P26); any other thing with charges keeps the ruled hand (ic-3).
      return placeRow && kindIcon === 'crystal-wand' ? { ...use, icon: kindIcon } : use;
    }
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
    // A torch that can't be lit now (another light burns) can still be taken in hand (99-P2); gear says Hold (#2579).
    return wield || (kind === 'light' && !inHand && isWeapon(line)) ? act(isWeaponByKind(line) ? 'Wield' : 'Hold', () => void wieldIt(close)) : null;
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
    const icon = placeRow && isContainer(line) ? bagIcon(line) : inHand && isWeaponByKind(line) ? 'broadsword' : kindIcon;
    return {
      icon,
      inHand,
      ...(placeRow ? { look: icon === 'crystal-wand' ? ('spell' as const) : isWeaponByKind(line) ? ('weapon' as const) : ('item' as const) } : inHand && !isWeaponByKind(line) ? { look: 'item' as const } : {}),
      left: said && (
        <>
          {chargeMarks && <Embers left={chargeMarks.left} spent={chargeMarks.spent} kind="plain" />}
          {/* Past five the marks end in a figure ("×999"), which must not run into the words' own (PR 2201's review). */}
          {chargeMarks && embersAsCounts(chargeMarks.left + chargeMarks.spent) && <span aria-hidden="true">,</span>} {said}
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
      rule: lightRule,
    };
  };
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
          acStyle={acStyle}
          packShortName={packShortName}
          sourceTitles={sourceTitles}
          problem={problem}
          blockedEquip={blockedEquip}
          patchLines={patchLines}
          weapon={weapon}
          weaponRows={weaponRows}
          weaponRolls={weaponRolls}
          page={pagePart()}
          place={placeRow}
        />
  );
  // The burning light's line on the Player tab's left: its pop-up alone (it portals out), the light's tile standing for the row.
  if (sheetOnly && (sheetAlone || !action)) return <>{itemSheet}</>;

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
  const faces = inHand ? [] : weaponRolls.map(rollFace);
  const words = [verb || (charged && stackable(line)) ? `${line.qty} left` : '', chargeText, ...changed].filter(Boolean);
  return (
    <li className={withRevealGlow('player-left__item', told)}>
      {inHand ? (
        <WeaponTile name={face} icon={isWeaponByKind(line) ? 'broadsword' : kindIcon} rolls={weaponRolls} line={[problem ? 'Not allowed' : '', ...words].filter(Boolean).join(', ')} onOpen={onToggle} />
      ) : (
        <HandRow icon={itemKindIcon(line, { rules, typeHidden: typeHidden(line, gmHere) })} name={face} warning={problem ? 'Not allowed' : null} line={faces.length > 0 || words.length > 0 ? <QuietLine faces={faces} words={words} /> : wornText(line)} act={own} onOpen={onToggle} />
      )}
      {blocked.sheet}
      {hands.question}
      {itemSheet}
    </li>
  );
}
