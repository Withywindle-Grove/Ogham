// The item sheet (docs/06 "Item sheet"; plan m5b-players-screens-standard C; page 85, 85-B1 and 85-B2, LR-7): an item's
// details in the book format and what can be done with it, a Sheet opened from its row in the Pack or At hand. The
// name with the pin star and ✕, the facts and words, then Move to as radio rows of this character's places, each with
// what it holds (ff-7; the one it is in first, chosen; one tap moves, with Undo), then Give to, Use a charge and Drop in the leaving fill, and the
// source line last. A container's sheet adds what it holds and weighs empty, its fill bar, its things, and Empty. Give
// to opens the one Give sheet (GiveSheet.tsx, #1672), and Drop on a stack the MoveSheet (ItemMoves.tsx) for how many. After an action the item closes and the
// screen goes back to the top of the Pack (ruled 2026-10-24).
import { useContext, useId, useState, type ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { capitalised, chargeUnitOf, countOf, gmChargeUnitOf, spendOneWords, type ChargeUnit } from '../core/chargeUnit.ts';
import { isGm, runCommand, type ChangeTarget, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { diceRange, recordRoll } from '../core/rolls.ts';
import { chargesOf, chargesWithheld, recharge, rechargeWithheld, setCharges, type ChargeRules, type HiddenCharges } from '../modules/inventory/charges.ts';
import { useSpendCharge } from './spendCharge.ts';
import type { EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import {
  emptyContainer,
  equipAnyway,
  equipItem,
  noteRuleSkipped,
  approveItem,
  declineItem,
  moveItem,
  giveAway,
  hideFromAtHand,
  pinItem,
  removeItem,
  setItemQty,
  type InventoryLine,
  type NamedCarrier,
} from '../modules/inventory/inventory.ts';
import { endCondition, markCondition, type ConditionToMark } from '../modules/inventory/markCondition.ts';
import type { ThingMark } from '../modules/inventory/thingConditions.ts';
import { leadWords } from '../modules/expedition/magicItemRows.ts';
import { amountText, isContainer, isWornSlot, heldIn, rowWeight, showsAtHandByItself, stackable, withThe } from '../modules/inventory/packView.ts';
import { moveToPlaces, placeHolds, popUpPlaces, type MovePlace } from '../modules/inventory/moveToPlaces.ts';
import { toLoadLine } from '../modules/inventory/encumbrance.ts';
import { withTheStart } from '../core/nameWords.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { RadioRow, RadioRows } from '../ui/RadioRows.tsx';
import { describeEntry, sourceLine } from '../modules/library/describe.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { categoryName, categoryWord } from '../modules/library/categoryWord.ts';
import { modeState, weaponModesOf } from '../modules/inventory/weaponModes.ts';
import { ItemFieldLines } from './ItemFields.tsx';
import { saveHomebrewEntry } from '../modules/library/homebrew.ts';
import type { SourceTitles } from '../modules/library/sourceTitles.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { checkEquip, EquipWarningCard, type EquipCheck } from './EquipWarning.tsx';
import { countWords, shownName, sparkShown, typeHidden } from '../modules/inventory/packView.ts';
import { cameBackText, undoLatest, type CameBack } from '../core/undo.ts';
import { answeredRow, keepingRow, undoAnswered, undoRunResult } from './undoWords.ts';
import { GiveSheet, OverLimitScope } from './GiveSheet.tsx';
import { ItemDraw, useItemDraw } from './ItemDraw.tsx';
import { ItemPopUp, type ItemPopUpPart, type PackPart } from './ItemPopUp.tsx';
import type { PlaceRow } from './ItemRow.tsx';
import { AlterCondition, ThingConditions } from './AlterCondition.tsx';
import { bagIcon } from './itemKindIcon.ts';
import { MoveSheet, type Placement } from './ItemMoves.tsx';
import { keptKind } from './lastPlace.ts';
import { equipPlan } from '../modules/inventory/wieldHands.ts';
import { useHandsFull } from './useHandsFull.tsx';
import { PackDressScope } from './PackParts.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Breakdown, FillBar, ListRow, PinStar, RowList, Spark, Stepper, WarningSign } from '../ui/parts.tsx';
import { RollPrompt } from '../ui/RollPrompt.tsx';
import { RollCard } from '../ui/dice.tsx';
import { Icon } from '../ui/icons.tsx';
import type { AttackRoll } from '../modules/characters/play.ts';
import { Lines } from './RulesBrowser.tsx';
import { MagicRows, useMagicEyes } from './magicEyes.tsx';
import { registry } from './services.ts';
import { AtOnce, inRefusalWords, useTapToast } from './tapShown.tsx';
import { chargeFact, chargeShown, homebrewItem, madeHomebrewItem, runAtOnce, type ChargeShown, type Run } from './packHelpers.ts';
import { Embers } from '../ui/Embers.tsx';
import './PackScreen.css';
import './ItemSheet.css';
import './RulesBrowser.css';
import { useToast } from '../ui/ToastHost.tsx';
import { GmLine } from '../ui/GmLine.tsx';
import type { Line } from '../modules/library/describe.ts';
import { usePlayerView } from './playerView.ts';
import { RevealEyeRows } from './RevealEyeRows.tsx';
import { factsOf, whoseAndWhere } from './RevealPopup.tsx';
import { APPROVE_OFFLINE_WHY, MADE_OFFLINE_TITLE, MadeThingDoor, SEND_BACK_OFFLINE_WHY } from './MadeThingSheet.tsx';
import { WhatPlayersSee } from './WhatPlayersSee.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';

/** An item's own recharge dice as typed text (`recharge: { amount }`); "" without any. */
function rechargeAmount(data: Record<string, unknown> | undefined): string {
  const amount = data?.recharge && typeof data.recharge === 'object' ? (data.recharge as { amount?: unknown }).amount : undefined;
  return typeof amount === 'string' || typeof amount === 'number' ? String(amount) : '';
}

/**
 * The sheet's own state (which pop-up is open, what's typed). It lives with the item's row, not the sheet, so it
 * stays as it was when the item is closed and opened again.
 */
export function useItemSheetState(line: InventoryLine) {
  const [recharging, setRecharging] = useState(false);
  const [alsoHomebrew, setAlsoHomebrew] = useState(false);
  // Give, Put it and Drop each open one sheet with how many and where (B19, B24, ruled 2026-10-25).
  const [moving, setMoving] = useState<'give' | 'put' | 'drop' | null>(null);
  // The weapon figure's breakdown (sq-4), opened from its row on the sheet.
  const [figure, setFigure] = useState(false);
  // Putting something on checks the class's rules (blocked) and the setting's equip warnings first (ruled 2026-10-21, 2026-10-25).
  const [warned, setWarned] = useState<EquipCheck | null>(null);
  // The item's own recharge dice, if it has them (recharge {amount, every}); the GM can type others.
  const [rechargeBy, setRechargeBy] = useState(rechargeAmount(line.details));
  return { figure, setFigure, recharging, setRecharging, alsoHomebrew, setAlsoHomebrew, moving, setMoving, warned, setWarned, rechargeBy, setRechargeBy };
}

export type ItemSheetState = ReturnType<typeof useItemSheetState>;

/**
 * The GM's line in the view (pg32-4), in the form M3g and M3g2 draw less their lead-in (fxl-2, ⚑ 7 B; SB-7): "The true
 * figure is d20 −1, cursed."; "Ring of the Drowned Bell, +1 to saves, cursed.", or null when nothing is hidden: the
 * weapon's true figure and hidden notes first, then each hidden field not yet revealed by its value (a yes-or-no field
 * by its name, "cursed"; a "no" left out), then the hidden charge count ("3 charges left"), joined by commas, with a
 * capital first letter and a closing full stop.
 */
export function gmLineWords(hidden: readonly Line[], charges: { total: number | null; spent: boolean; used: number } | null, figures: readonly string[], unit: ChargeUnit = chargeUnitOf({})): string | null {
  const leaves = (all: readonly Line[]): string[] =>
    all.flatMap((l) => (l.lines ? leaves(l.lines) : l.value === 'No' ? [] : l.value === 'Yes' ? [l.label.toLowerCase()] : [l.value ?? l.label]));
  const left = charges && charges.total !== null ? Math.max(0, charges.total - charges.used) : null;
  const count = !charges ? [] : [left === null ? `${unit.many} not set` : charges.spent || left === 0 ? 'spent' : `${countOf(left, unit)} left`];
  const facts = [...new Set([...figures, ...leaves(hidden), ...count].map((f) => f.trim().replace(/\.$/, '')).filter((f) => f !== ''))];
  const words = facts.join(', ');
  return facts.length === 0 ? null : `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
}

/**
 * The hidden facts as the GM's line words them (K22e; K22a, K22g): the true name, the bonus, each power, "cursed", each
 * hidden field; "That it's magic" left out, and the charges said by their count.
 */
function factLines(facts: ReturnType<typeof factsOf>): Line[] {
  return facts.flatMap((f) => (f.id === 'magic' || f.id === 'charges' ? [] : f.id === 'cursed' ? [{ label: 'Cursed', value: 'Yes' }] : [{ label: f.label, value: f.detail || undefined }]));
}

/**
 * What the facts already told read as, one plain line under the name (pick 11): "Magic.", "Magic, cursed.", "Cursed.".
 * `magic`: known to be magic, told or not (a thing never hidden, or one with a row shown).
 */
export function toldTraits(line: Pick<InventoryLine, 'revealedFields' | 'details'>, magic = false): string | null {
  const told = line.revealedFields ?? [];
  const traits = [magic || told.includes('magic') ? 'magic' : '', told.includes('cursed') && line.details.cursed === true ? 'cursed' : ''].filter(Boolean).join(', ');
  return traits ? `${traits.charAt(0).toUpperCase()}${traits.slice(1)}.` : null;
}

/** A bonus that is a bare signed number ("+1", "−2"): the one the Attack line holds (F-038). */
const BARE_BONUS = /^[+−-]\d+$/;
/** The gmOnly keys a fact speaks for (K22b's list): the GM's line says them as facts, not again as hidden fields. */
const FACT_KEYS = new Set(['name', 'bonus', 'cursed', 'properties', 'abilities', 'fields', 'weapon', 'armour']);

interface ItemSheetProps {
  /** The item's category's singular name (k22-3, ⚑ 4): what an emptied "Appears as" reads as. */
  categorySingular?: string;
  /** The setting's rules sets, lowest first: the item's fields read its qualities' words from them (FX2-8). */
  rulesSets?: readonly Record<string, unknown>[];
  /**
   * The GM's view as the player (pg32-4): the weapon's figures hidden from its player, in the GM's words, for the GM's
   * line ("Old bronze sword, magic −1"). From `CarrierItems`; empty outside the view.
   */
  gmFacts?: readonly string[];
  /**
   * The **At hand pop-up** variant (tfh-1 to tfh-5, 2026-11-19; page M2, frames M2l to M2n): what a thing At hand opens
   * on the Player tab. `top` (a weapon's Attack view, or a thing's facts) stands where the details were; no slot, hands,
   * value or weight, no Attack row, no charges block; `describe` adds the thing's own description and its source under
   * it (a wand, a lantern; not a weapon). Then Give to, Put in, Hide from At hand (not when pinned) and Drop, as rows
   * with their icons (frame PK8). The Pin star shows on everything At hand (tfh-4). `first`: rows before Give to (the
   * burning light's Refill and Use a charge; lsc-3, 91-R5).
   */
  atHand?: { top: ReactNode; describe: boolean; first?: ReactNode } | null;
  /** The new Player tab's pop-up (#1836): with `atHand`, the one pop-up of a thing in place of the At hand pop-up. */
  page?: ItemPopUpPart | null;
  /** The new Pack tab's pop-up (#1875): with `page`, what the page knows of the thing in its place. */
  place?: PlaceRow | null;
  /** The gallery's picture: the sheet drawn in the page, not over it. */
  preview?: boolean;
  /**
   * A container's things drawn as the Pack tab's rows (LR-7b, #1263; 85-B2): the pin star, the weight and the ›, a tap
   * opening the thing's own sheet. Left out (the gallery, the stash), they stay plain rows with their weight.
   */
  insideRows?: (inside: InventoryLine[]) => ReactNode;
  /** ✕, Escape or a tap outside closes the sheet. */
  onClose: () => void;
  /** At hand (M5 gate C3): the weapon's figure, and its parts for the breakdown its row on the sheet opens (sq-4). */
  weapon?: string | null;
  weaponRows?: { label: string; value: string }[];
  /** The same figure as the Attack sheet's rolls (as-1): the breakdown shows them, so the two never disagree. */
  weaponRolls?: readonly AttackRoll[];
  /** Why the item can't be used while a choice removes it (bq3-17 (6)), for Use a charge. */
  offReason?: string | null;
  /** A quiet line at the top of the Pack ("Nothing happens…"). */
  onNote: (text: string) => void;
  /** Each figure an attached pack's patch changed ("AC −1 · Bronze, Mire zine"; of-13, bq3-17 (7)). */
  patchLines?: string[];
  /** From useItemSheetState, called by the row. */
  state: ItemSheetState;
  /** Why the class can't wear or hold it (A10), for Wear or Hold. */
  blockedEquip: string | null;
  /** Worn or held against the rules (ruled 2026-10-25): the reason. */
  problem: string | null;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  line: InventoryLine;
  rechargeDefault: boolean;
  /** The setting rules' entry the line came from, if it's still there. */
  entry: ResolvedEntry | null;
  chargeRules: ChargeRules;
  /**
   * The GM's hidden charge total for this line, if any; and the value an unidentified line whose entry is gone keeps
   * for the GM alone (pp-21).
   */
  secret: HiddenCharges | null;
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
  busy: boolean;
  run: Run;
}

export function ItemSheet(props: ItemSheetProps) {
  const {
    onClose,
    state,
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
    busy,
    run,
    entry,
    chargeRules,
    rechargeDefault,
    secret,
    packShortName,
    sourceTitles = {},
    problem,
    blockedEquip,
    patchLines = [],
    weapon = null,
    weaponRows = [],
    weaponRolls = [],
    offReason = null,
    onNote,
    preview = false,
    atHand = null,
    page = null,
    place = null,
    gmFacts = [],
    categorySingular = '',
    rulesSets = [],
    insideRows,
  } = props;
  const id = useId();
  const inBook = useContext(BookTypeScope);
  const dressed = useContext(PackDressScope);
  const blocked = useBlockedSheet();
  const hands = useHandsFull();
  const online = useOnline();
  const onPack = place !== null;
  const { figure, setFigure, recharging, setRecharging, alsoHomebrew, setAlsoHomebrew, moving, setMoving, warned, setWarned, rechargeBy, setRechargeBy } = state;
  // The GM's view as the player (pg32-3, pg32-4; M3g, M3g2): the sheet is the player's, with no GM tool and no hidden
  // figure, plus the GM's line. The eye rows tell or hide each fact (MG-5, 85-F2; once "Reveal"'s pop-up, k22-8), in the view
  // and out of it; "Edit what players see" its form, on an unidentified item (K22c).
  const view = usePlayerView();
  const gmTruth = isGm(user, campaign.id);
  const gmHere = gmTruth && view === null;
  const [editingLook, setEditingLook] = useState(false);
  // In the Party Stash (#1881): how many of a stack Take takes; all of it until − or + is tapped.
  const [taking, setTaking] = useState<number | null>(null);
  const unidentified = line.identified === false;
  // The GM's own sheet outside the view reads the true name, "Players see: …" under it (K22g, 4; ⚑ 10, the driver's call).
  const title = shownName(gmHere && unidentified && entry ? entry.name : line.name);
  // The spark before the name (MG-4, pt-25; 85-F1, 85-F1b, 85-F2): by the row's rule; the GM's own view on a magic
  // category or a thing told magic (Francis, 20 Dec).
  const spark = sparkShown(line, gmHere) ? <Spark /> : undefined;
  // #1995: an unidentified line withholds its charges, so the GM's own sheet reads them from the GM's copy of the entry,
  // else from what the line keeps for the GM once its entry is gone.
  const withheld = chargesWithheld(line);
  // The GM's copy: its entry's charges, or the line's own kept for the GM where the entry is gone or has none any more.
  const charged = chargesOf(line, chargeRules, rechargeDefault, gmHere ? (entry?.data.charges ? entry.data : { charges: secret?.charges }) : null);
  // The count's unit (G-233): the line's copy's on the holder's sheet and in the GM's view as the player; the GM's copy's,
  // else the line's, on the GM's own sheet and the GM's line (piece C: the GM always sees the unit).
  const unit = gmHere ? gmChargeUnitOf(entry?.data, line.details) : chargeUnitOf(line.details);
  const gmUnit = gmTruth ? gmChargeUnitOf(entry?.data, line.details) : unit;
  const dice = charged?.dice ?? null;
  const chargeCount = !charged ? null : chargeFact(line, gmHere ? secret : null, unit);
  // Its count as plain embers beside the label (lsc-6 round 3; 91-F4, 91-FP3), or words where there are none to draw.
  const chargeMarks = !charged ? null : chargeShown(line, gmHere ? secret : null);
  const waiting = line.approval === 'pending';
  // Give to: the people, and the Party stash unless the thing is in it.
  const people = others.filter((o) => o.actorId !== null);
  const stash = others.find((o) => o.locationId !== null) ?? null;
  const overLimit = useContext(OverLimitScope);
  // Wear (armour) or Hold (a shield or something for the hand); Move to… only where there's somewhere to move it.
  const slot = typeof line.details.slot === 'string' ? line.details.slot : '';
  const movable = line.equipped || line.containerLineId !== null || lines.some((l) => isContainer(l) && l.id !== line.id && l.id !== line.containerLineId);
  // A container's sheet (85-B2): what's directly inside, its room, and what it weighs empty.
  const inside = isContainer(line) ? lines.filter((l) => l.containerLineId === line.id && !l.equipped) : [];
  const room = isContainer(line) ? heldIn(line, lines, mode) : null;
  const weighsEmpty = isContainer(line) ? (toLoadLine(line).container?.weightEmpty ?? (mode === 'slot' ? line.slots : line.weightCoin)) : null;
  const toast = useToast();
  // The player's own Pack on the campaign store: Give to shows at once (perf P7b).
  const atOnce = useContext(AtOnce);
  const tapToast = useTapToast();
  // On the store a count, or At hand's hide, is sent while another tap waits (review S3): `held` only off the store.
  const held = busy && !atOnce;
  const tapRun: Run = (write, close) => runAtOnce(atOnce !== null, run, write, close);
  const hasCount = line.chargesLeft !== null || secret?.total != null;
  const amount = amountText(line, mode, rules, lines);
  // The version this copy shows: a change made from it is refused if someone changed the item since.
  const ref = { id: line.id, carrier, version: line.version };
  // What the line says about its item, in the same plain words as the setting rules browser. A face's look (`looks`, ⚑ 5)
  // is its own line, and a told curse reads in the traits line (pick 11), so neither is a detail row too.
  const traits = toldTraits(line);
  const looks = typeof line.details.looks === 'string' && line.details.looks.trim() ? line.details.looks.trim() : null;
  const curseTold = (line.revealedFields ?? []).includes('cursed');
  // What it does in a line (`blurb`) is off the copy while something of the item is hidden (#2047): the GM's own sheet, which
  // reads its true name, reads it from the entry, or from what an item whose entry is gone keeps for the GM.
  // A part the pack itself keeps the GM's is not one of these: no line ever held it.
  const packKeeps = Array.isArray(entry?.data.gmOnly) ? entry.data.gmOnly : [];
  const gmsCopy: Record<string, unknown> | undefined = entry ? Object.fromEntries(Object.entries(entry.data).filter(([key]) => !packKeeps.includes(key))) : secret?.kept;
  const gmBlurb = gmHere && !('blurb' in line.details) && typeof gmsCopy?.blurb === 'string' ? { blurb: gmsCopy.blurb } : {};
  const detailData: Record<string, unknown> = { ...gmBlurb, ...Object.fromEntries(Object.entries(line.details).filter(([key]) => key !== 'looks' && !(key === 'cursed' && curseTold))) };
  // "Category" reads the setting's word for the line's category (fxl-5): `categorySingular`, the shared rule's word
  // (`categoryWord`), given by the Pack; without it, the stored word tidied.
  const categoryOf = (category: string) => (category === line.category && categorySingular ? categorySingular : undefined);
  // The weapon's drawn stack and its count, the ammunition's line (FX2-8; frame 72-B4): the mode in use's, as At hand reads it.
  const modes = weaponModesOf({ ...(entry?.data ?? {}), ...line.details });
  const drawn = modes ? modeState(modes, line.modeId ?? null, lines, carrier.actorId) : null;
  const ammunition = drawn?.mode?.draws && drawn.stack ? countWords(drawn.stack, drawn.left) : null;
  // The item's fields as words, from the one reader Add item, the stock table and the weapon skills step read too (FX2-8,
  // fx2-6, fx2-7): the line's copy alone, so an unidentified one tells its face and no more. Its weight in the campaign's
  // mode ("30 coins for 3"); a weightless one none.
  const weight = amount === '' ? undefined : amount === '—' ? '' : `${amount}${stackable(line) && mode !== 'armour' ? ` for ${line.qty}` : ''}`;
  const fields = itemFields(
    { name: shownName(line.name), data: detailData },
    { rulesSets, category: line.category, categoryWord: categoryOf(line.category), ammunition, told: line.revealedFields ?? [], unidentified, ...(weight !== undefined ? { weight } : {}) },
  );
  // On the Pack tab a thing's sheet opens with one line of labelled facts, "Weight 25 coins, Cost 1 gold, Type
  // Adventuring gear", before its words (85-B1); a container's Holds line stands for them (85-B2). The facts then leave
  // the field lines below, and the Gear or Treasure line, which says the type again, goes too.
  const factsFirst = dressed && !room;
  const kindWord = categoryOf(line.category) ?? (line.category ? categoryWord(line.category, rulesSets) : '');
  // An untold magic thing's type is not said to its player (review of PR 1060, finding 1; pt-25): no Type, and no field
  // line that carries the category's word.
  const noType = typeHidden(line, gmHere);
  // Type says the pack's name for the category ("Adventuring gear"; ruling 8 of sitting C), else the kind word.
  const typeWord = noType ? '' : ((line.category ? categoryName(line.category, rulesSets) : undefined) ?? kindWord);
  const factLine = factsFirst
    ? [
        ...fields.figures.filter((f) => f.label === 'Weight'),
        ...fields.figures.filter((f) => f.label !== 'Weight'),
        // A weapon's or armour's own line already says its type ("Weapon Reed sling"), so Type is not said twice.
        ...(typeWord && !fields.lines.some((l) => l.label === kindWord) ? [{ label: 'Type', value: typeWord }] : []),
      ]
    : [];
  // A container's "weighs 20 empty" says its weight, so its sheet leaves the Weight line out (85-B2).
  // A weapon's Bonus rows go where its Attack row shows (F-038, ruled 17 Dec, "Fold into the Attack line"): the Attack
  // line already holds both numbers. Only a bare number goes ("+1"); a bonus in words ("+1 to saves") is not the Attack
  // line's and stays (review of PR 1381, nit 4).
  const attackShown = !!weapon && (weaponRolls.length > 0 || weaponRows.length > 0);
  const typed = noType ? { ...fields, lines: fields.lines.filter((l) => !kindWord || l.value !== kindWord) } : fields;
  const shownFields = attackShown ? { ...typed, lines: typed.lines.filter((l) => !(l.label === 'Bonus' && BARE_BONUS.test(l.value ?? ''))) } : typed;
  const fieldLines = factsFirst
    ? { ...shownFields, figures: [], lines: shownFields.lines.filter((l) => l.label !== 'Gear' && l.label !== 'Treasure') }
    : dressed && room && weighsEmpty != null
      ? { ...shownFields, figures: shownFields.figures.filter((f) => f.label !== 'Weight') }
      : shownFields;
  // The item's own words for the At hand pop-up, as built (its description and notes).
  const ownNotes = ['description', 'notes'].map((key) => detailData[key]).filter((v): v is string => typeof v === 'string' && v.trim() !== '');
  // Once everything is told the item's own description stands where its look stood (pick 11, his fix).
  const lookLines = looks && typeof line.details.description !== 'string' ? [looks] : [];
  const lineNotes = line.notes && !fields.paragraphs.includes(line.notes) && !ownNotes.includes(line.notes) ? [line.notes] : [];
  // The first paragraph is the item's description (else its blurb), set in italic (frames 72-B4, B5).
  const described = [detailData.description, detailData.blurb].some((d) => typeof d === 'string' && d.trim() !== '');
  // pp-10: the notes' link marks as the Link in text, each found in the link's pack, else the item's own.
  const links = useLinkDetails(db, campaign.id);
  const linksHome = entry?.packId ?? line.sourcePackId;
  // Draw (#1886): in the one pop-up of a thing only.
  const draw = useItemDraw({ db, line, entry, on: !!page && line.approval !== 'pending', gmHere });
  // "What you notice" (k22-7): on the player's sheet until the true name is told; an empty one shows no line (k22-3).
  const notice = unidentified && !gmHere && line.noticed?.trim() ? line.noticed.trim() : null;
  // For the GM: the entry's hidden fields this line doesn't show yet (outside the view, the "Hidden from players" group's
  // lines, pick 13), and the facts still hidden (K22b's list) for the GM's line and the eye rows.
  const gm = gmHere;
  const unrevealed = gmTruth && entry && Array.isArray(entry.data.gmOnly) ? entry.data.gmOnly.map(String).filter((key) => Object.hasOwn(entry.data, key) && !Object.hasOwn(line.details, key)) : [];
  const hiddenOf = (keys: string[]) => (entry && keys.length > 0 ? describeEntry({ ...entry, data: Object.fromEntries(keys.map((key) => [key, entry.data[key]])) }, () => undefined, { gm: true, categoryWord: categoryOf }).lines : []);
  // pp-29: an unidentified line's copy carries no value (pp-3), so the GM's lines show the entry's ("Value: 40 herons"),
  // as a hidden field not yet told; with the entry gone, the value the line keeps for the GM alone (pp-21).
  const valueKept = gmTruth && unidentified && !('value' in line.details) && !unrevealed.includes('value') ? (entry ? entry.data.value : secret?.value) : undefined;
  const valueLines = valueKept != null ? describeEntry({ kind: 'item', packEntryId: line.sourceEntryId ?? line.id, name: line.name, data: { value: valueKept } }, () => undefined, { gm: true }).lines : [];
  const hiddenLines = gm ? [...hiddenOf(unrevealed), ...valueLines] : [];
  const facts = gmTruth ? factsOf(line, entry, secret) : [];
  // The GM's line shrinks to what is still hidden (K22g 1 to 3): the facts, then any other hidden field (his notes).
  const gmLine = view && gmTruth ? gmLineWords([...factLines(facts), ...hiddenOf(unrevealed.filter((key) => !FACT_KEYS.has(key))), ...valueLines], line.chargesHidden && secret ? { ...secret, used: line.chargesUsed } : null, gmFacts, gmUnit) : null;
  // "Reveal" above the player's own rows (M3g), on every item with a fact still hidden (k22-8; pg32-4: none, no row);
  // "Edit what players see" under it while the item is unidentified (pick 1). Both the GM's alone.
  // MG-5 (85-F2): the eye rows stand where "Reveal" stood, one a fact still hidden or told (the Reveal pop-up's place).
  const toldAny = (line.revealedFields ?? []).length > 0;
  const revealRow = gmTruth && (facts.length > 0 || toldAny || unidentified) && (
    <>
      {(facts.length > 0 || toldAny) && <RevealEyeRows line={line} entry={entry} secret={secret} carrier={carrier} db={db} user={user} run={run} busy={busy} />}
      {unidentified && <ListRow icon={<Icon name="quill-ink" size={24} />} title="Edit what players see" onOpen={() => (busy ? undefined : setEditingLook(true))} />}
    </>
  );
  // A magic item shown row by row (#1674; scene-build SB4): what its reader was shown, each property as a line of its own;
  // and for the GM the eyes, wherever the item is carried. Not on an item shown whole, whose words are its description.
  const magicEyes = useMagicEyes({ db, user, campaignId: campaign.id, at: gmTruth && !preview ? { lineId: line.id } : null, explain: blocked.explain }).eyes;
  // What players see is the name this line is stored under; an item shown whole reads by its real name already.
  const plain = typeof line.details.truthPiece === 'string' ? null : (line.plainName ?? line.name);
  const magicRow = magicEyes && <MagicRows face={plain ?? magicEyes.face} rows={magicEyes.rows} eyes={magicEyes} />;
  const shownRows = (line.magicShown ?? []).map((row, n) => (
    <p key={n}>
      {row.lead && <span className="pack__notice">{leadWords(row.lead)}</span>} {row.text}
    </p>
  ));
  const oneOff = line.libraryEntryId === null && line.sourcePackId === null;
  /**
   * Runs a change that makes something leave your view, then the toast (B23; words batch 1): Undo is the log's
   * Undo of that change. Giving part of a stack inside the party splits it; Undo merges the part back (ruled
   * 2026-10-26). If the receiver used some, what's left comes back and a toast says how much was used (5b).
   */
  async function leaving(type: string, write: () => Promise<CommandResult<unknown>>, text: string, warning: string | null = null) {
    const left = keepingRow(write);
    const done = await run(left.write, true);
    if (!done) return;
    toast({ text, ...(warning ? { warning } : {}), onUndo: undoLeaving(type, left.row()) });
  }
  /** A change of the thing's conditions (#1877): the pop-up stays open, on the line it answered; its toast has Undo. */
  async function altering(type: string, write: () => Promise<CommandResult<string>>, text: string): Promise<string | null> {
    const kept = keepingRow(write);
    if (!(await run(kept.write))) return null;
    toast({ text, onUndo: undoLeaving(type, kept.row()) });
    const at = kept.row()?.id ?? line.id;
    if (at !== line.id) place?.follow(at);
    return at;
  }
  /**
   * A leaving toast's Undo: the log's Undo of the newest change of that kind on that line (#711: this thing, not another
   * row's), and what came back if some was used. `on` is the row the command answered (FX3-15): emptying changes the
   * things inside, not the container, and answers one of them.
   */
  const undoLeaving = (type: string, on: ChangeTarget | null) => () =>
    void (async () => {
      let back = null as CameBack | null;
      const undone = await run(async () => {
        const result = undoRunResult(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, type, row), on));
        if (result.ok) back = result.value;
        return result;
      });
      const said = undone ? cameBackText(back) : null;
      if (said) toast({ text: said });
    })();
  /**
   * Give to on the player's own Pack on the campaign store, shown at once (perf P7b; frame 71-B1): the sheet shuts, the
   * thing leaves the pack and the stash's count moves, with the toast and Undo; refused or unanswered, it comes back and
   * the toast turns into the error toast (pst-1). Saved, the pack is read as after any change.
   */
  function giveAtOnce(input: Parameters<typeof moveItem.run>[2], text: string, warning: string | null) {
    const tap = runCommand(registry, db, user, moveItem, input);
    onClose();
    // The toast shows before the answer: its Undo waits for it, then takes back the row the move answered (FX3-15).
    void tapToast(tap, { text, ...(warning ? { warning } : {}), onUndo: () => void tap.then((done) => undoLeaving(moveItem.name, answeredRow(done))()) }, { db, campaignId: campaign.id, keys: moveItem.change?.(input)?.values ?? [] }).then((done) => {
      if (done.ok) void run(async () => done);
    });
  }
  const many = stackable(line) && line.qty > 1;
  /** What of this stack leaves, in a toast's words: "all 3 torches", "2 torches", or the thing's name. */
  const wordsOf = (qty: number) => (many ? `${qty === line.qty ? 'all ' : ''}${countWords(line, qty)}` : line.name);
  /** Alter condition (#1877): the list or the custom form, in the pop-up's place while it is open. */
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const markIt = (qty: number, condition: ConditionToMark, name: string) =>
    altering(markCondition.name, () => runCommand(registry, db, user, markCondition, { line: ref, qty, condition }), `Marked ${many ? wordsOf(qty) : withThe(title)}: ${name}`);
  const endIt = (mark: ThingMark) => altering(endCondition.name, () => runCommand(registry, db, user, endCondition, { line: ref, conditionId: mark.id }), `Took ${mark.name} off ${withThe(title)}`);
  /** Empty (pt-19): what is directly inside goes to Carried loose, with Undo. */
  function emptyIt() {
    const things = inside.length === 1 ? '1 thing' : `${inside.length} things`;
    void leaving(emptyContainer.name, () => runCommand(registry, db, user, emptyContainer, { line: ref, to: 'carried' }), `Emptied ${withThe(shownName(line.name))}: ${things} to Carried loose`);
  }
  /** Give to a person or the Party stash; past the receiver's limit it still goes, and the toast says so. */
  function giveTo(qty: number, to: NamedCarrier) {
    setMoving(null);
    const given = { line: ref, to, qty, of: line.qty };
    const text = `Gave ${wordsOf(qty)} to ${to.name}`;
    const warning = overLimit?.(to, line, qty) ?? null;
    if (atOnce) return giveAtOnce(given, text, warning);
    return void leaving('inventory.move', () => runCommand(registry, db, user, moveItem, given), text, warning);
  }
  function giveOutside(qty: number, to: string) {
    setMoving(null);
    return void leaving('inventory.giveAway', () => runCommand(registry, db, user, giveAway, { line: ref, qty, of: line.qty, to }), `Gave ${wordsOf(qty)} away to ${to}`);
  }
  function onMove(qty: number, place: Placement | null, action = moving) {
    const words = wordsOf(qty);
    setMoving(null);
    if (action === 'drop') return void leaving('inventory.remove', () => runCommand(registry, db, user, removeItem, { line: ref, qty, of: line.qty }), `Dropped ${words}`);
    if (!place) return;
    if (place.kind === 'equip') return void putOnOrOff(tappedButton());
    // Ruling 1's sentences on a refusal, once the answer is in (P7b ⚑ 4); each move with Undo in its toast (LR-7).
    if (place.kind === 'carried') return void leaving(moveItem.name, () => runCommand(registry, db, user, moveItem, { line: ref, to: carrier, qty, of: line.qty }).then(inRefusalWords), `Moved ${words} to Carried loose`);
    return void leaving(
      moveItem.name,
      () => runCommand(registry, db, user, moveItem, { line: ref, to: carrier, containerLineId: place.containerId, qty, of: line.qty }).then(inRefusalWords),
      `Moved ${words} to ${withThe(place.name)}`,
    );
  }
  /**
   * Puts it on with At hand's Wield's hands rule (sc-3, fx3-11): the command works out from the lines what it puts away,
   * in the same request (LR-12, `equipPlan`). With something put away, the toast names it (sc-4) and its Undo is the
   * log's Undo of the put-on, which brings it back; with nothing, as before (the stops-casting toast only). `first`: what
   * the warning's offer takes off first. With both hands full it asks from `button` which one goes (#1876), and nothing
   * changes until `replace` says so.
   */
  async function putOn(anyway: boolean, check: EquipCheck, button: Element | null, first: readonly InventoryLine[] = [], replace: string | null = null): Promise<void> {
    const beside = { lines, first: first.map((f) => f.id), replace };
    const plan = equipPlan(line, lines, beside.first, replace);
    if (plan.ask.length > 0) return hands.ask(plan.ask, button, (id) => void putOn(anyway, check, button, first, id));
    const on = keepingRow(() =>
      anyway ? runCommand(registry, db, user, equipAnyway, { line: ref, ...beside }) : runCommand(registry, db, user, equipItem, { line: ref, equipped: true, ...beside }),
    );
    const done = await run(async () => {
      for (const other of first) {
        const off = await runCommand(registry, db, user, equipItem, { line: { id: other.id, carrier }, equipped: false });
        if (!off.ok) return off;
      }
      return on.write();
    }, true);
    setWarned(null);
    if (!done) return;
    // A toast with Undo only when the put-on changes something out of sight (page 92 part 2, 92-9): what it put away
    // (sc-4), and whether it stops casting (B25, the warning); its Undo is the log's Undo of the put-on, which brings
    // back what was put away. Worn or in hand alone is a result the row shows: no toast, the log keeps its Undo (92-7).
    // On the Pack tab a tap on a place always has its Undo (#1875): the thing leaves the place it was in.
    if (plan.putAway.length === 0 && !check.stopsCasting && !onPack) return;
    const said = plan.putAway.length > 0 ? plan.words : `${shownName(line.name)} ${isWornSlot(slot) ? 'worn' : 'in hand'}`;
    toast({ text: [said, check.stopsCasting?.short].filter(Boolean).join('. '), onUndo: undoLeaving(anyway ? equipAnyway.name : equipItem.name, on.row()) });
  }
  async function putOnOrOff(button: Element | null) {
    if (line.equipped || !carrier.actorId) return run(() => runCommand(registry, db, user, equipItem, { line: ref, equipped: !line.equipped }), true);
    const check = await checkEquip(db, user.id, campaign.id, carrier.actorId, line, lines);
    for (const hookId of check.skipped) void runCommand(registry, db, user, noteRuleSkipped, { campaignId: campaign.id, hookId });
    if (check.blocked.length === 0 && check.warnings.length === 0) return putOn(false, check, button);
    setWarned(check);
  }
  /**
   * Pin or unpin (plan C): the star beside ✕; the sheet closes. An on/off control, so no toast (page 92 part 2, 92-6):
   * the row's star shows it, and the log keeps its Undo.
   */
  function togglePin() {
    if (busy) return;
    void run(() => runCommand(registry, db, user, pinItem, { line: ref, pinned: !line.pinned }), true);
  }
  /** Use a charge (today's action, reached from the sheet on the Pack; At hand's row carries it too): a toast with Undo. */
  const spendCharge = useSpendCharge({ db, user, campaign, line, carrier, busy, run, offReason, onNote, gmHere });
  // The star in the head (plan C): where today's sheet offered Pin or Unpin. An item that shows At hand by itself keeps
  // Hide from At hand / Show in At hand as a row instead. In the At hand pop-up the star shows on everything, a weapon
  // in hand too (tfh-4; page M2's pick, "the star on everything At hand"): pinned, it stays At hand when put away.
  const pinnable = !!carrier.actorId && may && !waiting && (atHand !== null || line.pinned || !showsAtHandByItself(line, chargeRules));
  // The At hand pop-up's Hide from At hand: only for a thing that shows there by itself and is not pinned (a pinned one
  // leaves by its star; page M2, frame M2m).
  const hideable = !!carrier.actorId && !line.pinned && !line.atHandHidden && showsAtHandByItself(line, chargeRules);
  const star = pinnable ? <PinStar pinned={line.pinned} onToggle={togglePin} /> : undefined;
  const source = packShortName ? sourceLine(line.details.source, packShortName, () => undefined, undefined, sourceTitles) : null;
  const counted = charged && may && (line.chargesHidden || line.chargesLeft !== null);
  // Move to (pt-8, finding 4; 85-B1, 85-B2): this character's places, the one it is in first; no Party Stash (F-070):
  // Give to lists it first.
  const places = may && !waiting ? moveToPlaces(line, lines, mode, { carrier, rules }) : [];
  /**
   * A tap on a Move to place (pt-8): the place it is in does nothing; one that cannot take it says why in the pop-up from
   * the tapped row (hard rule 10; page 92 part 2, 92-8); any other moves all of it there at once, with Undo in the toast (the built commands: put-on, move, give).
   */
  function moveTo(place: MovePlace, row: Element) {
    if (busy || place.current) return;
    if (place.kind === 'equip') return blockedEquip ? blocked.explain(blockedEquip, '', row) : void putOnOrOff(row);
    if (place.kind === 'loose') return onMove(line.qty, { kind: 'carried' }, 'put');
    const there = withTheStart(place.line.name);
    if (place.why === 'full' && onPack) return blocked.explain(`${there} is full.`, 'Make room in it first.', row);
    if (place.why === 'full') return blocked.explain(`${there} is full`, 'Make room in it, or choose another place.', row);
    if (place.why === 'kind') return blocked.explain(`${there} can’t take ${shownName(line.name)}`, 'It holds only its own kind of thing.', row);
    return onMove(line.qty, { kind: 'container', containerId: place.line.id, name: place.line.name }, 'put');
  }
  const closeMove = () => {
    setMoving(null);
    if (place) onClose();
  };
  const moveSheet = moving === 'give' ? (
    <GiveSheet
      db={db}
      campaignId={campaign.id}
      titleOf={(qty) => (many ? `Give ${countWords(line, qty)}` : `Give ${withThe(title)}`)}
      of={many ? line.qty : 1}
      remember={keptKind(line)}
      people={people}
      busy={busy}
      onGive={giveTo}
      onStash={stash && ((qty) => giveTo(qty, stash))}
      onSomeoneElse={giveOutside}
      onClose={closeMove}
    />
  ) : moving && <MoveSheet action={moving} line={line} lines={lines} mode={mode} busy={busy} onClose={closeMove} onConfirm={onMove} />;

  // The GM's view of a player's pack (#1456): a made thing opens the made-thing sheet, as from Notices (85-D2), so the GM
  // meets one way to judge it. Offline, Approve and Send back say why they wait (review of PR 1060, finding 7).
  if (gm && waiting) {
    const offline = (why: string) => blocked.explain(MADE_OFFLINE_TITLE, why, tappedButton());
    return (
      <>
        {blocked.sheet}
        <MadeThingDoor
          db={db}
          userId={user.id}
          campaignId={campaign.id}
          line={line}
          carrier={carrier}
          busy={busy}
          problem={problem}
          also={alsoHomebrew}
          onAlso={setAlsoHomebrew}
          onProblem={(words) => blocked.explain(words, '', tappedButton())}
          // Approve and Send back as from Notices (85-D2, "Undo on each"; delta review of PR 1060, finding 3): the
          // same words, and the toast's Undo is the log's (`leaving`).
          onSendBack={() => (online ? void leaving(declineItem.name, () => runCommand(registry, db, user, declineItem, { line: ref }), `Sent back ${line.name}`) : offline(SEND_BACK_OFFLINE_WHY))}
          onApprove={(edits) =>
            online
              ? void leaving(
                  approveItem.name,
                  async () => {
                    if (alsoHomebrew) {
                      const saved = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId: campaign.id, campaignName: campaign.name, kind: 'item', data: madeHomebrewItem(line, edits) });
                      if (!saved.ok) return saved;
                    }
                    return runCommand(registry, db, user, approveItem, { line: ref, edits });
                  },
                  `Approved ${edits ? edits.name.trim() : line.name}`,
                )
              : offline(APPROVE_OFFLINE_WHY)
          }
          onClose={onClose}
        />
      </>
    );
  }
  const warnedCard = warned && (
    <EquipWarningCard
      itemName={line.name}
      check={warned}
      busy={busy}
      onKeep={() => setWarned(null)}
      onAnyway={() => void putOn(true, warned, tappedButton())}
      onOffer={(first) => void putOn(false, warned, tappedButton(), first)}
    />
  );
  /** Put away: with no pin it leaves the page, so a toast has the Undo; pinned, its row shows it (page 92 part 2). */
  const putAway = () => {
    if (line.pinned) return void run(() => runCommand(registry, db, user, equipItem, { line: ref, equipped: false }), true);
    return void leaving(equipItem.name, () => runCommand(registry, db, user, equipItem, { line: ref, equipped: false }), `Put away ${withThe(shownName(line.name))}`);
  };
  // What a charged thing and the GM do on both pop-ups, today's sheet and the Pack tab's (#1875).
  // Starting charges, from the roll: the holder for visible ones, the GM for hidden ones.
  const startingRoll = charged && dice !== null &&
    ((!line.chargesHidden && line.chargesLeft === null && may && !((chargeRules.hidden || withheld) && !gmHere)) ||
      (gmHere && (line.chargesHidden || chargeRules.hidden) && (secret?.total ?? null) === null && line.chargesLeft === null)) && (
    <RollPrompt
      label={capitalised(unit.many)}
      expression={dice}
      busy={busy}
      onRolled={(value) => {
        const hiddenOnes = line.chargesHidden || chargeRules.hidden || withheld;
        void run(async () => {
          const rolled = await runCommand(registry, db, user, recordRoll, { campaignId: campaign.id, expression: dice, result: value, purpose: 'charges', gmOnly: hiddenOnes });
          if (!rolled.ok) return rolled;
          return runCommand(registry, db, user, setCharges, { line: ref, value, hidden: hiddenOnes, roll: `${dice} → ${value}` });
        });
      }}
    />
  );
  const rechargeButton = charged && gmHere && hasCount && (
    // Recharge is a button that opens a prompt (ruled 2026-10-24); where the item can't be recharged,
    // the GM still can, by fiat, from a quiet "Recharge (fiat)".
    <div className="pack__actions">
      {/* The count is told from its eye row, "Its charges" (MG-5; once Reveal's pop-up, k22-8). */}
      <button
        type="button"
        className={charged.rechargeable ? 'button-secondary' : 'button-secondary button-secondary--small'}
        aria-busy={busy}
        onClick={() => {
          // An unidentified line holds no dice of its own (#2047): the GM's come from the setting's entry.
          if (rechargeBy === '') setRechargeBy(rechargeAmount(line.details) || (unidentified ? rechargeAmount(gmsCopy) : ''));
          setRecharging(true);
        }}
      >
        {charged.rechargeable ? 'Recharge' : 'Recharge (fiat)'}
      </button>
    </div>
  );
  const rechargeDialog = charged && recharging && (
    <Dialog label={`Recharge ${line.name}`} onClose={() => setRecharging(false)}>
      <div className="field">
        <label className="label" htmlFor={`${id}-recharge`}>
          Dice or a number
        </label>
        <input
          id={`${id}-recharge`}
          className="field__input field__input--short"
          autoComplete="off"
          value={rechargeBy}
          onChange={(event) => setRechargeBy(event.target.value)}
        />
      </div>
      {diceRange(rechargeBy) && (
        <RollPrompt
          label="Recharge"
          expression={rechargeBy.trim()}
          busy={busy}
          onCancel={() => setRecharging(false)}
          onRolled={(value) => {
            const hiddenOnes = line.chargesHidden;
            // The dice stay the GM's also where the holder sees the count (left from before #1995); `recharge` then
            // gives the line the count without its words.
            const rollHidden = hiddenOnes || rechargeWithheld(line);
            const roll = `${rechargeBy.trim()} → ${value}`;
            void run(async () => {
              const rolled = await runCommand(registry, db, user, recordRoll, { campaignId: campaign.id, expression: rechargeBy.trim(), result: value, purpose: 'charges', gmOnly: rollHidden });
              if (!rolled.ok) return rolled;
              return runCommand(registry, db, user, recharge, { line: ref, amount: value, hidden: hiddenOnes, roll });
            }, true).then((done) => {
              if (done) {
                setRechargeBy('');
                setRecharging(false);
              }
            });
          }}
        />
      )}
      {!diceRange(rechargeBy) && (
        <button type="button" className="button-secondary button-secondary--small" onClick={() => setRecharging(false)}>
          Cancel
        </button>
      )}
    </Dialog>
  );
  const hiddenGroup = hiddenLines.length > 0 && (
    // Outside the view the group keeps its lines; its buttons are the eye rows now (MG-5; pick 13, k22-8).
    <div className="pack__hidden" role="group" aria-label="Hidden from players">
      <span className="label">Hidden from players</span>
      <Lines lines={hiddenLines} kv />
    </div>
  );
  const lookForm = editingLook && (
    <WhatPlayersSee line={line} carrier={carrier} singular={categorySingular} db={db} user={user} campaign={campaign} run={run} busy={busy} onClose={() => setEditingLook(false)} />
  );
  const homebrewRow = oneOff && gm && (
    <ListRow
      title="Add to campaign homebrew"
      onOpen={() =>
        busy
          ? undefined
          : void run(
              () =>
                runCommand(registry, db, user, saveHomebrewEntry, {
                  campaignId: campaign.id,
                  campaignName: campaign.name,
                  kind: 'item',
                  data: homebrewItem(line),
                }),
              true,
            )
      }
      chevron={false}
    />
  );
  /** The Pack tab's parts of the one pop-up (#1875; 100-P5 to P8, P27). */
  const packPart = (at: PlaceRow): PackPart => {
    const part = ownPackPart(at);
    return at.stash ? { ...part, ...stashPart(at, at.stash.onTake) } : part;
  };
  /** In the Party Stash (#1881; 100-P18): the − and + say how many to take and change nothing by themselves; nothing is emptied or moved there. */
  const stashPart = (at: PlaceRow, onTake: ((qty: number) => void) | null): Partial<PackPart> => {
    const stack = stackable(line) && line.qty > 1;
    const qty = Math.min(taking ?? line.qty, line.qty);
    const said = (n: number) => n.toLocaleString('en');
    const limit = (side: 'min' | 'max') => blocked.explain(side === 'min' ? 'One is the fewest.' : `The stash has ${said(line.qty)}.`, '', tappedButton());
    const each = at.total / line.qty;
    const weight = stack && Number.isInteger(each) ? `${said(each)} each, ${said(at.total)} in all` : isContainer(line) && weighsEmpty ? `${said(at.total)}, ${said(weighsEmpty)} empty` : said(at.total);
    return {
      count: stack && onTake && <Stepper label={title} value={qty} min={1} max={line.qty} onChange={setTaking} onLimit={limit} />,
      ...(isContainer(line) ? {} : { counted: stack && (onTake ? `of ${said(line.qty)}` : `${said(line.qty)} in the stash`) }),
      ownWeight: at.total > 0 ? { label: capitalised(at.weightWord), value: weight } : null,
      onEmpty: null,
      places: [],
      onTake: onTake && (() => onTake(qty)),
    };
  };
  const ownPackPart = (at: PlaceRow): PackPart => {
    const each = at.total / line.qty;
    const weighs = at.total === 0 ? '' : `, ${at.weightWord} ${Number.isInteger(each) ? `${each.toLocaleString('en')} each` : `${at.total.toLocaleString('en')} in all`}`;
    const oneFewer = () => blocked.explain('One is the fewest.', 'To be rid of it, Drop it.', tappedButton());
    const setCount = (qty: number) => (held ? undefined : void tapRun(() => runCommand(registry, db, user, setItemQty, { line: ref, qty })));
    const counts = may && stackable(line);
    const fill = at.holds;
    const addRow = may && homebrewRow;
    return {
      count: counts && <Stepper label={title} value={line.qty} min={1} max={Number.MAX_SAFE_INTEGER} onChange={setCount} onLimit={oneFewer} />,
      counted: isContainer(line) ? (
        <span className={fill && fill.held > fill.of ? 'item-popup__holds item-popup__holds--over' : 'item-popup__holds'}>
          <span>
            holds <b>{(fill ? fill.held : inside.length).toLocaleString('en')}</b> {fill ? `of ${fill.of.toLocaleString('en')}` : inside.length === 1 ? 'thing' : 'things'}
          </span>
          {fill && (
            <span className="item-popup__bar">
              <FillBar value={fill.held} of={fill.of} />
            </span>
          )}
        </span>
      ) : (
        counts && `left${weighs}`
      ),
      ownWeight: isContainer(line) && (mode === 'coin' || mode === 'slot') && weighsEmpty ? { label: capitalised(at.weightWord), value: `${weighsEmpty.toLocaleString('en')}, empty` } : null,
      // Cost, or Value for treasure and a made thing, as the old sheet said it. An unknown thing's copy holds none (pp-3).
      price: shownFields.figures.find((f) => f.label !== 'Weight') ?? null,
      onEmpty: isContainer(line) && may ? (button) => (busy ? undefined : inside.length === 0 ? blocked.explain('Nothing is in it.', '', button) : emptyIt()) : null,
      rows: (
        <>
          {gmHere && unidentified && entry && <p className="auth__meta">Players see: {shownName(line.name)}</p>}
          {gmLine && <GmLine>{gmLine}</GmLine>}
          {startingRoll}
          {rechargeButton}
          {hiddenGroup}
          {magicRow}
          {(revealRow || addRow) && (
            <RowList label="Item actions">
              {revealRow}
              {addRow}
            </RowList>
          )}
        </>
      ),
      conditions: (line.conditions ?? []).length > 0 && (
        <ThingConditions marks={line.conditions ?? []} rules={at.thingRules} setting={at.setting} links={links} busy={busy} onEnd={may && !at.stash ? (mark) => void endIt(mark) : null} />
      ),
      places: (may ? popUpPlaces(line, lines, mode, { carrier, rules }) : []).map((place) => ({
        key: place.kind === 'container' ? place.line.id : place.kind,
        icon: place.kind === 'container' ? bagIcon(place.line) : place.kind === 'loose' ? 'journey' : place.words === 'Worn' ? 'robe' : 'fist',
        name: place.kind === 'loose' ? 'Loose' : placeWords(place),
        current: place.current,
        full: place.kind === 'container' && place.why === 'full',
        onPick: (tile) => moveTo(place, tile),
      })),
    };
  };
  if (page && !waiting) {
    // "Magic" stands beside the spark (MG-4 ⚑ 2), by the player's rule: the GM's spark on an untold thing says no word.
    const magicSaid = toldTraits(line, sparkShown(line, false));
    // The one pop-up of a thing (#1836; 99-P18, P21, 100-P26). Give and Drop's how many rise from a phone's foot, as
    // everywhere; the warning keeps its card.
    const { weapon } = page;
    if (draw?.step) {
      const sourceOf = (from: unknown) => (packShortName ? sourceLine(from, packShortName, () => undefined, undefined, sourceTitles) : null);
      return <ItemDraw db={db} lineId={line.id} name={title} draw={draw} sourceOf={sourceOf} onClose={onClose} />;
    }
    // On the Pack tab Give and Drop's how many take the pop-up's place, and their ✕ goes back to the page (PKT5).
    if (place && moving) return moveSheet;
    if (place && conditionsOpen) {
      return <AlterCondition line={line} rules={place.thingRules} setting={place.setting} links={links} busy={busy} onMark={markIt} onEnd={endIt} onClose={() => setConditionsOpen(false)} />;
    }
    return (
      <>
        <ItemPopUp
          part={page}
          draw={draw?.button(title) ?? null}
          pack={place && packPart(place)}
          name={title}
          spark={spark}
          star={star}
          problem={problem}
          words={
            <>
              {magicSaid && <p className="pack__traits item-popup__line">{magicSaid}</p>}
              {[...lookLines, ...fields.paragraphs, ...lineNotes].map((note) => (
                <p key={note} className="item-popup__line">
                  <LinkedNote text={note} home={linksHome} links={links} />
                </p>
              ))}
              {!(place && magicRow) && shownRows}
              {notice && (
                <p className="item-popup__line">
                  <span className="pack__notice">What you notice.</span> {notice}
                </p>
              )}
            </>
          }
          fields={{
            // The kind's own lines go: a weapon's name and die are in its rolls, a thing's type in its icon.
            lines: shownFields.lines.filter((l) => !(weapon ? ['Weapon', 'Damage'] : ['Gear', 'Treasure']).includes(l.label)),
            qualities: shownFields.qualities,
          }}
          changed={patchLines}
          source={source}
          onPutAway={may && page.inHand ? () => (busy ? undefined : putAway()) : null}
          onAlter={may && place && !place.stash ? () => (busy ? undefined : setConditionsOpen(true)) : null}
          onGive={may ? () => (busy ? undefined : setMoving('give')) : null}
          onDrop={may && !place?.stash ? () => (busy ? undefined : stackable(line) && line.qty > 1 ? setMoving('drop') : onMove(line.qty, null, 'drop')) : null}
          onClose={onClose}
        />
        {moveSheet}
        {blocked.sheet}
        {hands.question}
        <SheetScope.Provider value={false}>
          {warnedCard}
          {place && rechargeDialog}
          {place && lookForm}
        </SheetScope.Provider>
      </>
    );
  }
  if (atHand && !waiting) {
    // The At hand pop-up (tfh-1, tfh-3): the top, the thing's own words where it has them, then its four quick rows,
    // each with its icon (frame PK8); Drop with the others, as PK8 draws it. A thing waiting for the GM keeps the full
    // sheet, where its Cancel and the GM's Approve are.
    return (
      <Dialog label={shownName(line.name)} onClose={onClose} headAction={star} preview={preview} titleIcon={spark}>
        <div id={id} className="at-hand-popup" role="region" aria-label={shownName(line.name)}>
          {problem && (
            <p className="pack__problem" role="note">
              <WarningSign /> {problem}
            </p>
          )}
          {atHand.top}
          {atHand.describe && (
            <>
              {[...ownNotes, ...lineNotes].map((note) => (
                <p key={note}>
                  <LinkedNote text={note} home={linksHome} links={links} />
                </p>
              ))}
              {shownRows}
              {patchLines.length > 0 && <p className="auth__meta">Changed by your rules: {patchLines.join('; ')}.</p>}
              {source && <p className="auth__meta">{source}</p>}
            </>
          )}
          {may && (
            <RowList label="Item actions">
              {atHand.first}
              <ListRow icon={<Icon name="open-palm" size={24} />} title="Give to" onOpen={() => (busy ? undefined : setMoving('give'))} />
              {carrier.actorId && movable && <ListRow icon={<Icon name="swap-bag" size={24} />} title="Put in" onOpen={() => (busy ? undefined : setMoving('put'))} />}
              {hideable && (
                <ListRow
                  icon={<Icon name="cancel" size={24} />}
                  title="Hide from At hand"
                  chevron={false}
                  onOpen={() => (held ? undefined : void tapRun(() => runCommand(registry, db, user, hideFromAtHand, { line: ref, hidden: true }), true))}
                />
              )}
              <ListRow
                icon={<Icon name="drop-weapon" size={24} />}
                title="Drop"
                onOpen={() => (busy ? undefined : stackable(line) && line.qty > 1 ? setMoving('drop') : onMove(line.qty, null, 'drop'))}
              />
            </RowList>
          )}
          {moveSheet}
        </div>
      </Dialog>
    );
  }

  // A container's Holds line and fill bar: first on the Pack tab's sheet, where it stands for the facts line (85-B2), else
  // after the field lines.
  const holdsBlock = room && (
    // A container's sheet (pt-49; 85-B2): what it holds of its most and what it weighs empty, then the fill bar.
    <div className="pack__holds">
      <p className="book-line">
        <span className="book-label">Holds</span> {room.held.toLocaleString('en')} of {room.of.toLocaleString('en')} {mode === 'slot' ? 'slots' : 'coins’ weight'}
        {weighsEmpty !== null && weighsEmpty !== undefined && (
          <>
            , <span className="book-label">weighs</span> {weighsEmpty} empty
          </>
        )}
      </p>
      <FillBar value={room.held} of={room.of} />
    </div>
  );
  return (
    // In the book's type (the Pack tab, K29; the Player tab) a thing's sheet takes its name as the entry's heading (PK8,
    // psw-4). Only in the Pack's dress does it lose its panel and take 16 px rows (PK8; the Player tab keeps pq-1's).
    // A container's sheet on the Pack tab shows its bag before its name (85-B2; ruling 14 of sitting C), the icon its
    // Move to buttons give a container.
    <Dialog label={title} onClose={onClose} headAction={star} preview={preview} bookHeading={inBook} titleIcon={dressed && room ? <Icon name="swap-bag" size={24} /> : spark}>
      <div id={id} className={`pack__sheet${dressed ? ' pack__sheet--thing' : ''}`} role="region" aria-label={title}>
        {problem && (
          <p className="pack__problem" role="note">
            <WarningSign /> {problem}
          </p>
        )}
        {gmHere && unidentified && entry && <p className="auth__meta">Players see: {shownName(line.name)}</p>}
        {/* Whose it is and where, under the name, over the eye rows (85-F2: "Wenna Rook, worn."; review of PR 1060, 6). */}
        {gmTruth && (facts.length > 0 || toldAny) && <p className="auth__meta">{whoseAndWhere(carrier, line, line.equipped ? null : (lines.find((l) => l.id === line.containerLineId)?.name ?? null))}</p>}
        {dressed && holdsBlock}
        {factLine.length > 0 && (
          // The facts stand apart by a space, not the frame’s middle dot (words rule 11; ruling 7 of sitting C: no dot).
          <p className="book-line pack__facts">
            {factLine.map((fact) => (
              <span key={fact.label} className="pack__fact">
                <span className="book-label">{fact.label}</span> {fact.value}
              </span>
            ))}
          </p>
        )}
        {traits && <p className="pack__traits">{traits}</p>}
        {lookLines.map((note) => (
          <p key={note}>
            <LinkedNote text={note} home={linksHome} links={links} />
          </p>
        ))}
        {[...fields.paragraphs, ...lineNotes].map((note, n) => (
          <p key={note} className={n === 0 && described ? 'item-fields__desc' : undefined}>
            <LinkedNote text={note} home={linksHome} links={links} />
          </p>
        ))}
        {/* The GM's rows with their eyes, below, already say them. */}
        {!magicRow && shownRows}
        {notice && (
          <p>
            <span className="pack__notice">What you notice.</span> {notice}
          </p>
        )}
        <ItemFieldLines fields={fieldLines} />
        {!dressed && holdsBlock}
        {inside.length > 0 && (
          // Its things as rows (85-B2), each with its weight; on the Pack tab, the tab's own rows (LR-7b).
          <div className="pack__inside">
            <span className="label">{`In it, ${inside.length === 1 ? '1 thing' : `${inside.length} things`}`}</span>
            {insideRows ? (
              <div role="group" aria-label={`In it, ${inside.length === 1 ? '1 thing' : `${inside.length} things`}`}>
                {/* In the tab's list's faces and rules (85-B2, as 85-A1): `pack-tab-list` adds no box. */}
                <div className="pack-tab-list">{insideRows(inside)}</div>
              </div>
            ) : (
              <RowList label={`In it, ${inside.length === 1 ? '1 thing' : `${inside.length} things`}`}>
                {inside.map((thing) => (
                  <ListRow
                    key={thing.id}
                    title={`${shownName(thing.name)}${stackable(thing) && thing.qty > 1 ? ` ×${thing.qty}` : ''}`}
                    value={rowWeight(thing, mode, rules, lines).weight}
                  />
                ))}
              </RowList>
            )}
          </div>
        )}
        {/* The GM's line under the item's figures, after its details (M3g2; audit fix 7, 2026-11-24). */}
        {gmLine && <GmLine>{gmLine}</GmLine>}
        {patchLines.length > 0 && <p className="auth__meta">Changed by your rules: {patchLines.join('; ')}.</p>}
        {attackShown && (
          // The weapon's figure (C3) opens where it comes from (sq-4), as every figure does.
          <RowList>
            <ListRow title="Attack" sub={weapon} onOpen={() => setFigure(true)} />
          </RowList>
        )}
        {figure && (
          <Dialog label={`Attack with ${line.name}`} onClose={() => setFigure(false)}>
            {weaponRolls.length > 0 ? (
              <div className="at-hand-sheet">
                {weaponRolls.map((r) => (
                  <RollCard key={r.line} dice={r.dice} line={r.line} lineNote={r.lineNote} notes={r.notes} parts={r.parts} />
                ))}
                {patchLines.map((l, i) => (
                  <p key={`${i}:${l}`} className="reading">
                    {l}
                  </p>
                ))}
              </div>
            ) : (
              <Breakdown rows={weaponRows} lines={patchLines} />
            )}
          </Dialog>
        )}
        {charged && (
          <div className="pack__charges" role="group" aria-label={chargeCount?.label}>
            <p>
              <strong>{chargeCount?.label}:</strong>{' '}
              {chargeCount && <ChargeCount shown={chargeMarks} said={chargeCount.value} />}
              {charged.rechargeable ? ', rechargeable' : ''}
            </p>
            {startingRoll}
            {rechargeButton}
            {rechargeDialog}
          </div>
        )}
        {hiddenGroup}
        {magicRow}
        {revealRow && (!may || waiting) && <RowList label="Item actions">{revealRow}</RowList>}
        {lookForm}
        {waiting && (
          // A player's one-off waits for the GM (ruled 2026-10-23): it counts for nothing until approved. The GM's own
          // sheet of it is the made-thing sheet (#1456), above.
          <div className="pack__actions" role="group" aria-label="Waiting for the GM">
            <p className="auth__meta">Sent to the GM for approval. It counts for nothing until then.</p>
            {may && (
              <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={() => void run(() => runCommand(registry, db, user, removeItem, { line: ref, qty: line.qty, of: line.qty }), true)}>
                Cancel it
              </button>
            )}
          </div>
        )}
        {may && !waiting && (
          <>
            {/* The rows that stay (plan C): the eye rows, the count, Hide from At hand, homebrew. Moving and what takes it out
                of the pack are the groups under them (85-B1). */}
            <RowList label="Item actions">
              {revealRow}
              {stackable(line) && (
                // How many (today's − and +, moved from the row to the sheet): one fewer stops at one, never greyed.
                <div className="pack__count-row" role="group" aria-label="How many">
                  <span>How many: {line.qty}</span>
                  <span className="pack__stepper">
                    <button
                      type="button"
                      className="button-quiet"
                      aria-label={`One fewer ${line.name}`}
                      onClick={(event) => (held ? undefined : line.qty <= 1 ? blocked.explain('One is the fewest.', 'To be rid of it, Drop it.', event.currentTarget) : void tapRun(() => runCommand(registry, db, user, setItemQty, { line: ref, qty: line.qty - 1 })))}
                    >
                      −
                    </button>
                    <button type="button" className="button-quiet" aria-label={`One more ${line.name}`} onClick={() => (held ? undefined : void tapRun(() => runCommand(registry, db, user, setItemQty, { line: ref, qty: line.qty + 1 })))}>
                      +
                    </button>
                  </span>
                </div>
              )}
              {/* Hide from At hand left the item sheet (F-071): At hand's own pop-up hides a thing. What is hidden keeps
                  Show in At hand here, its one way back (ruled 2026-10-23); a pin is the star above. */}
              {carrier.actorId && !pinnable && line.atHandHidden && (
                <ListRow
                  title="Show in At hand"
                  onOpen={() => (held ? undefined : void tapRun(() => runCommand(registry, db, user, hideFromAtHand, { line: ref, hidden: false }), true))}
                  chevron={false}
                />
              )}
              {homebrewRow}
            </RowList>
            {places.length > 0 && (
              // Move to (pt-8; 85-B1, 85-B2; ff-7, 94-7C, 94-P3): radio rows, the place it is in first and chosen, what
              // each place holds at the right; one tap moves all of it.
              <div className="pack__move-to">
                <span className="label" id={`${id}-move`}>
                  {isContainer(line) ? `Move ${withThe(shownName(line.name))} and all in it to` : 'Move to'}
                </span>
                <RadioRows labelledBy={`${id}-move`}>
                  {places.map((place) => (
                    <RadioRow
                      key={place.kind === 'container' ? place.line.id : place.kind}
                      name={placeWords(place)}
                      aside={holdsWords(placeHolds(place, lines))}
                      checked={place.current}
                      busy={busy}
                      onPick={(row) => moveTo(place, row)}
                    />
                  ))}
                </RadioRows>
              </div>
            )}
            {/* Empty (pt-19), then what takes it out of the pack in the leaving fill (K1 Rose, pt-17, pt-39; no words
                explain it): Give to, Use a charge, Drop. A stack's Give and Drop ask how many first (GiveSheet, MoveSheet). */}
            <div className="pack__leaving" role="group" aria-label="Out of the pack">
              <ButtonGroup rowsOfThree>
                {inside.length > 0 && (
                  <button
                    type="button"
                    className="button-secondary button-secondary--small"
                    aria-busy={busy}
                    onClick={() => (busy ? undefined : emptyIt())}
                  >
                    <Icon name="jug" size={24} />
                    Empty
                  </button>
                )}
                <button type="button" className={LEAVING} aria-busy={busy} onClick={() => (busy ? undefined : setMoving('give'))}>
                  <Icon name="open-palm" size={24} />
                  Give to
                </button>
                {counted && (
                  <button type="button" className={LEAVING} aria-busy={busy} onClick={() => spendCharge()}>
                    <Icon name="round-bottom-flask" size={24} />
                    {spendOneWords(unit)}
                  </button>
                )}
                <button
                  type="button"
                  className={LEAVING}
                  aria-busy={busy}
                  onClick={() => (busy ? undefined : stackable(line) && line.qty > 1 ? setMoving('drop') : onMove(line.qty, null, 'drop'))}
                >
                  <Icon name="drop-weapon" size={24} />
                  Drop
                </button>
              </ButtonGroup>
            </div>
            {moveSheet}
            {blocked.sheet}
            {hands.question}
            {warnedCard}
          </>
        )}
        {source && <p className="auth__meta">{source}</p>}
      </div>
    </Dialog>
  );
}

const LEAVING = 'button-secondary button-secondary--small button-secondary--leaving';

/** What a place holds, at its row's right (ff-7, 94-7C): "empty", "1 thing", "4 things". */
function holdsWords(things: number): string {
  return things === 0 ? 'empty' : things === 1 ? '1 thing' : `${things.toLocaleString('en')} things`;
}

/** A place's words on its row: the container's name, "Worn" or "In hand", "Carried loose". */
function placeWords(place: MovePlace): string {
  if (place.kind === 'container') return shownName(place.line.name);
  if (place.kind === 'equip') return place.words;
  return 'Carried loose';
}

/**
 * An item's count as it shows (lsc-6 round 3; page 91, frames 91-F3 to 91-F5 and 91-FP, approved 2026-12-17): plain
 * green embers (every item is plain, lsc-6 ⚑3), then "(hidden)" for the GM's view of a hidden count; "Spent" where
 * none are left and the pack gives no full count; else the place's own words, `said`. `said`: the count in words, heard
 * in the embers' stead (they are hidden from a screen reader); "(hidden)" stays on screen, so it is not heard twice.
 * `after`: the count follows other words on the line, 8 px after them.
 */
export function ChargeCount({ shown, said, after = false }: { shown: ChargeShown; said: string; after?: boolean }) {
  if (shown === null) return <>{said}</>;
  if ('words' in shown) return <>{shown.words}</>;
  const heard = shown.hidden ? said.replace(/ \(hidden\)$/, '') : said;
  return (
    <span className={after ? 'charge-count charge-count--after' : 'charge-count'}>
      <Embers left={shown.left} spent={shown.spent} kind="plain" said={heard} />
      {shown.hidden && ' (hidden)'}
    </span>
  );
}
