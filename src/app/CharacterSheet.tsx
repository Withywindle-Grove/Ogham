import { classAsCast } from "../modules/characters/spellListPick.ts";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTabState } from "../ui/tabShown.ts";
import {
  loadCharacterSheet,
  type SheetCharacter,
} from "../core/characterSheet.ts";
import { isGm, runCommand, type CurrentUser } from "../core/commands.ts";
import { loadCompanies, type Company } from "../core/companies.ts";
import type { Db } from "../core/supabase.ts";
import { gmRuling } from "../modules/characters/commands.ts";
import {
  cardLine,
  loadFieldDefinitions,
  sheetSections,
  shortLabel,
  type FieldDefinition,
} from "../modules/characters/fields.ts";
import { ExpertisePopUp, FinishCreation, finishSteps, WeaponSkillsLine } from "./FinishCreation.tsx";
import { baseAndBest, expertiseSetup, pointWords } from "./ExpertiseStep.tsx";
import { readExpertise } from "../modules/characters/expertise.ts";
import { HpInPlace } from "./HpInPlace.tsx";
import { BonusHpTake, takeableAt, withBonusTake } from "./BonusHpTake.tsx";
import { PortraitTap } from "./PortraitSheet.tsx";
import { SheetEdit } from "./SheetEdit.tsx";
import type { SheetEditing } from "./playerPage/EditBook.tsx";
import {
  DetailsLedger,
  LanguageBoxes,
  PatronLadderView,
  SheetChangeLines,
  SheetNotes,
  whenWords,
} from "./SheetParts.tsx";
import {
  NOT_ATTACHED,
  patronEntry,
  patronKept,
  patronLadder,
  patronNameOf,
  topSpellLevel,
} from "../modules/characters/patrons.ts";
import { classListOf, patronInSetting, patronWordsIn } from "./patronGarb.ts";
import { usePlayerOnly } from "./playerOnly.tsx";
import { usePlayerView } from "./playerView.ts";
import {
  changeWords,
  loadSheetChanges,
  takeBackSheetChange,
  type SheetChange,
} from "../modules/characters/sheetChanges.ts";
import { downAtOf } from "../modules/characters/hp.ts";
import { LoadSummary } from "./LoadSummary.tsx";
import { hasLoadSheet, LoadSheet } from "./packPage/LoadSheet.tsx";
import { BURDEN_HEADING } from "../modules/inventory/burdenWords.ts";
import { PrimeXpTable, type EntrySection } from "../ui/creation.tsx";
import { Embers } from "../ui/Embers.tsx";
import { primeXpBands } from "../modules/characters/creationSteps.ts";
import { Portrait } from "./Portrait.tsx";
import { registry } from "./services.ts";
import { TopRow } from "./TopRow.tsx";
import "./CharacterSheet.css";
import { useLogVersion } from "./campaignLog.tsx";
import type { CharacterPlay, LimitedAbility } from "../modules/characters/playState.ts";
import type { InventoryLine } from "../modules/inventory/inventory.ts";
import type { TreasureSwitch } from "../modules/inventory/treasureSwitch.ts";
import type { Coins } from "../modules/inventory/purse.ts";
import { loadCampaignSetting } from "./campaignSetting.ts";
import type { CampaignSetting } from "../modules/library/settingInPlay.ts";
import {
  fieldsListLeavesOut,
  layoutHints,
  pickedTraitAbilities,
  traitListsOf,
  traitLookup,
  traitSteps,
} from "../modules/characters/traitLists.ts";
import {
  characterFigures,
  scoresOf,
  unclaimed,
  withNote,
} from "./fromSetting.ts";
import {
  abilityBlurb,
  abilityKeys,
  holdsAbility,
  raceAsPlayed,
} from "../modules/characters/creation.ts";
import {
  explainAttack,
  explainLevel,
  skillRollOf,
} from "../modules/characters/explain.ts";
import { columnKinds } from "../modules/characters/modifierColumns.ts";
import {
  classEntry,
  countsContext,
  fieldEntries,
  languageEntries,
  raceEntry,
  traitEntry,
  traitPage,
  type EntryContext,
  type ListedEntry,
  type ValueEntry,
} from "../modules/characters/listEntries.ts";
import { traitsOf } from "../modules/characters/bonuses.ts";
import {
  chipLabel,
  traitGroups,
  usesWords,
} from "../modules/characters/traitChips.ts";
import { itemPowerEntry, usesLabel } from "../modules/characters/itemPowers.ts";
import { tablesOf } from "../modules/expedition/placeRules.ts";
import {
  ADVANCEMENT_FILLS,
  advancementOf,
} from "../modules/characters/advancement.ts";
import { campaignChoices, weaponSetup } from "./weaponSetup.ts";
import { ownedByWeaponSkills } from "../modules/characters/weaponSkills.ts";
import { languageList } from "../modules/characters/creationGuide.ts";
import { detailPages, wholeEntry, type DetailPages, type WholeEntry } from "../modules/characters/detailPages.ts";
import { moreLanguages } from "./moreLanguages.ts";
import { useOnline } from "../ui/creation.tsx";
import { EntryPage, FigurePage, SkillPage, type BookPage } from "./BookPages.tsx";
import { LinkedEntry } from "./LinkedEntry.tsx";
import { SpreadEntry } from "./SpreadEntry.tsx";
import {
  acLines,
  acShown,
  classSkillsNote,
  combatFieldKeys,
  combatFields,
  saveGeneralRule,
  savesOf,
  skillsOf,
  type Skill,
  type WornGear,
} from "../modules/characters/play.ts";
import {
  acTileCaption,
  attackFigures,
  levelExperience,
} from "../modules/characters/sheetCombat.ts";
import {
  columnWords,
  modifierEffects,
} from "../modules/characters/creationSteps.ts";
import { movementOf } from "../modules/characters/movement.ts";
import {
  loadSpeed,
  speedOf,
  unladenSpeed,
  type CarriedLoad,
  type EncumbranceRules,
} from "../modules/inventory/encumbrance.ts";
import { SheetScope } from "../ui/Dialog.tsx";
import {
  ListRow,
  NameFrom,
  PinnedMark,
  RowList,
  ScoreRow,
  StatRow,
  StatTile,
  TapValue,
  TraitChips,
  WarningLine,
} from "../ui/parts.tsx";
import { namesakeSource } from "../modules/library/namesakes.ts";
import { BreakdownSheet } from "../ui/BreakdownSheet.tsx";
import { DieGlyph, isDieSize } from "../ui/dice.tsx";
import {
  modifierCells,
  signedNumber,
} from "../modules/characters/modifierColumns.ts";
import { ALIGNMENT_KEY } from "../core/alignments.ts";
import {
  classAtLevel,
  typedRows,
  SaveTiles,
  saveSheetInput,
  SavesRuleSheet,
  SkillSheet,
  savesGeneralRule,
} from "./FigureSheets.tsx";
import { tierWords } from "./packHelpers.ts";
import { savesLine, savesShortLine, scoresLine, scoresShortLine, skillsLine, type RollLine } from "../modules/library/rolls.ts";
import { saidWithRoll, targetFigure } from "../modules/characters/skillOdds.ts";
import type { AbilityRoll } from "../modules/library/abilityRoll.ts";
import { ABILITY_ROLL_LINE, AbilityRollWords, rollRowValue } from "../ui/AbilityRoll.tsx";
import { usePhone } from "./useWide.ts";
import type { LoadThings } from "../modules/inventory/loadThings.ts";
import { useCarriedLoad } from "./useCarriedLoad.ts";
import { SheetSection } from "./SheetSection.tsx";
import { magicSummary, summaryLine } from "../modules/characters/sheetSummaries.ts";
import { acStyleOf, attackStyleOption, titleOf } from "./fromSetting.ts";
import { isTypedOverFill, withTyped } from "../modules/characters/typedFigures.ts";
import { tappedButton, useRefusal } from "../ui/refusal.tsx";
import {
  limitedAbilities,
  loadCharacterPlay,
  setAc,
  slotsOf,
  type PreparedSpell,
} from "../modules/characters/playState.ts";
import {
  besidePlayColumn,
  magicOf,
  type MagicRow,
} from "../modules/characters/magic.ts";
import { spellHeadings } from "../modules/characters/firstSpells.ts";
import { spellsKnown } from "../modules/characters/spellBook.ts";
import { MagicBlock } from "../ui/MagicBlock.tsx";
import { kindredOfCharacter } from "./KindredTables.tsx";
import { detailLines, detailsOf } from "../modules/characters/kindredTables.ts";
import { stepTitle } from "../modules/characters/creationGuide.ts";
import { STEP_TITLES } from "../modules/characters/creationSteps.ts";
import { useWornGear } from "./EquipWarning.tsx";
import { FormSwitch } from "./FormSwitch.tsx";
import {
  entriesInPlay,
  fieldsInPlay,
  fieldsOffFor,
} from "../modules/library/optionGate.ts";
import { entryByRef, resolveReplaced, idsOfRef } from "../modules/library/stack.ts";

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The level as the Player screen's level block reads it (dec-13 C3, ps-8). */
/** One box of the speed card (lsc-5): its words, its figure, and the unit under it ("" for none). */
export type SpeedBox = { label: string; figure: string; unit: string };

/**
 * The speed card's boxes (lsc-5; frames 91-P, 91-S2s): "In a fight" (the fight's figure) then "Out of a fight" (the
 * speed), each shown only when it has a figure. A figure's own unit wins ("35 ft" typed by hand), else the pack's
 * `unit`; a number is grouped ("9,999"); words ("Can't move") stand alone with no unit.
 */
export function speedBoxes(speeds: readonly { key: string; value: string }[], unit: string): SpeedBox[] {
  const box = (label: string, value: string): SpeedBox => {
    const number = /^(\d[\d,]*)(?:\s+(.+))?$/.exec(value.trim());
    return number
      ? { label, figure: Number(number[1]!.replace(/,/g, '')).toLocaleString('en'), unit: number[2] ?? unit }
      : { label, figure: value, unit: '' };
  };
  const shown = speeds.filter((r) => r.value !== '—');
  const fight = shown.find((r) => r.key === 'movement.combat');
  const speed = shown[0] && shown[0] !== fight ? shown[0] : null;
  return [...(fight ? [box('In a fight', fight.value)] : []), ...(speed ? [box('Out of a fight', speed.value)] : [])];
}

/** The one Movement sheet of the new Player tab (#1834): the speed now, and every other one. */
const MOVEMENT_NOW = "movement:movement.now";

/** A figure of five characters or more ("9,999"): the card's figures may shrink to stay whole in a narrow box. */
export const LONG_SPEED_FIGURE = 5;

/** The speed card's boxes, side by side in the scores' white-box look (lsc-5); spans, as they sit in the card's button.
 * With a long figure the card takes `sheet__speeds--long`, so a box too narrow for it shrinks both figures alike
 * rather than break the number (review of PR 1349, finding 4). */
export function SpeedBoxes({ boxes }: { boxes: readonly SpeedBox[] }) {
  const long = boxes.some((b) => /\d/.test(b.figure) && b.figure.length >= LONG_SPEED_FIGURE);
  return (
    <span className={long ? "sheet__speeds sheet__speeds--long" : "sheet__speeds"}>
      {boxes.map((b) => (
        <span key={b.label} className="sheet__speed">
          <span className="sheet__speed-label">{b.label}</span>
          <b className="sheet__speed-figure">{b.figure}</b>
          {b.unit && <span className="sheet__speed-unit">{b.unit}</span>}
        </span>
      ))}
    </span>
  );
}

export type LevelFigures = {
  /** The class's name as the sheet shows it; '' for none. */
  className: string;
  level: number;
  /** "2,400 of 4,000 experience", or '' when none is recorded. */
  experience: string;
  /** How far to the next level, 0 to 1; null for no bar (no experience, no next level). */
  fraction: number | null;
  /** The character's company; null or '' for none. */
  company: string | null;
  /** Opens how the level is worked out (the sheet's own explain sheet). */
  onOpen: () => void;
  /** The class form switch (eq-8), or null. */
  formSwitch: ReactNode;
};

/**
 * What the new Player tab's tiles say (#1834; page 99, 99-P1), from the readers the sheet's own blocks use: the score and
 * save tiles with no heading, each line of a heading in short, the general rule for saves, Movement and the load.
 */
export type PageFigures = {
  /** `across`: the most tiles in a row. Null: the character has none. */
  scores: ((across: number) => ReactNode) | null;
  scoresLine: string;
  saves: ((across: number) => ReactNode) | null;
  savesLine: string;
  /** The rules set's own words on saves (`saveRule`), and where they stand; null for none. */
  saveRule: { line: RollLine | null; words: string; source: string | null } | null;
  setting: CampaignSetting | null;
  /** The speed that counts now, what slows it ("Laden: down from 120"; '' for nothing), and the tap that says how. */
  movement: (SpeedBox & { heading: string; slowed: string; onOpen: () => void }) | null;
  load: { load: Exclude<CarriedLoad, { mode: "none" }>; rules: EncumbranceRules } | null;
};

/**
 * The sheet's parts, handed by name to the Player screen, which places them in its own two columns (dec-13 C1, ps-2,
 * ps-2a: hosted, never rebuilt). Each is the block the full sheet shows, or nothing when the character has none.
 */
export type SheetParts = {
  /**
   * The level's figures, handed over as data (dec-13 C3; the cloud review of #909): the Player screen draws them as its
   * level block (player/PlayerLevel.tsx), so the shared sheet imports nothing from the Player screen.
   */
  level: LevelFigures;
  saves: ReactNode;
  scores: ReactNode;
  /** Movement and the load with its bar. */
  movement: ReactNode;
  /** The same figures as data and bare tiles, for the new Player tab's own tiles (#1834). */
  figures: PageFigures;
  languages: ReactNode;
  skills: ReactNode;
  /**
   * Details and backstory, as data (dec-13 C4): the Player screen draws them as the book's labelled lines that open in
   * place. The full sheet's own "Details and backstory" block is unchanged.
   */
  details: SheetDetails;
  /** The rest of the full sheet, in its order: Abilities, Traits, Patron, Magic, Notes. */
  rest: ReactNode[];
  /**
   * Every row of the foot's Abilities and Traits (row P3 of plans/test-feedback-2026-11-19; euf-2): what can be pinned
   * to the Player tab's list, each with the tap that opens its own pop-up (its entry, or how it's worked out).
   */
  pinnable: PinnableRow[];
  /** What the new Player tab's pinned tiles need (#1837): the skills as listed. */
  pinned: { skills: readonly Skill[] };
  /** The new Player tab's Details (#1839), worked out when asked for: today's tab has its own lines (`details`). */
  detailPages: () => DetailPages<ReactNode>;
  /** The new Player tab's Skills and Abilities (#1838): each name with its page. */
  books: { skills: readonly BookPage[]; abilities: readonly BookPage[] };
  /** A class's or a race's whole entry, for Reference (#1840). */
  wholeEntry: (kind: 'class' | 'race', entry: ListedEntry) => WholeEntry;
};

/**
 * A pack-list value's words on both sheets' Details (pib-3; sitting C, F4): one pick, the entry's own name ("Eel
 * catcher" for the saved "eel-catcher"); several (a list rolled more than once), the words as the sheet writes them.
 */
const pickedName = (entries: readonly ValueEntry[], value: string): string =>
  entries.length === 1 && entries[0] ? entries[0].name : value;

/**
 * An ability or a trait on the foot's rows (euf-2): its row's key, its name (its pin key) and what opens it; its roll
 * once gained (plf-8), for the Pinned row's figure.
 */
export type PinnableRow = { key: string; name: string; onOpen?: () => void; roll?: AbilityRoll };

/** A row of the foot's Abilities and Traits: the place's words (`figure`), or a gained ability's roll in their stead. */
type FootRow = {
  key: string;
  name: string;
  figure: string;
  said: string;
  onOpen?: (() => void) | undefined;
  roll?: AbilityRoll;
  /** Its uses, as plain embers after the name (lsc-6 round 3; 91-F1, 91-F2): left an ember each, spent a ring each. */
  uses?: { left: number; spent: number };
  /** Its page in the new Player tab's Abilities (#1838), and the level it comes at when not gained yet. */
  book?: { entry: ValueEntry; later: number | null };
};

/**
 * The pins the Player tab hands its hosted sheet (row P3; page 28, approved 2026-11-20): the names pinned, which leave
 * the foot's rows' lines (pg28-3), and the Move up and Move down rows for a pinned one's own pop-up (pg28-7), given the
 * names of every ability and trait the sheet has.
 */
export type SheetPins = {
  names: readonly string[];
  moves: (name: string, all: readonly string[]) => ReactNode;
  /** The Pin star for an ability's or a trait's entry, beside its ✕ (row P4; euf-2, page 26's fix 1). */
  star: (name: string) => ReactNode;
};

/** Draws an ability's uses on its page in the Abilities book, its marks to tap (99-P36, 99-Q22; #2210). */
export type UsesOnPage = (of: { name: string; left: number; spent: number }) => ReactNode;

/** A Details line's entry (frame P3, pib-3): its name, the tap's words; the entry's own short line; what opens it. */
export type DetailEntry = {
  name: string;
  line: string;
  /** A background's rolled spell, said after its name (bq3-18). */
  rolled?: string;
  open: () => void;
};

/** One Details line: its label, its value, and its entry when the value is from a pack list that has one. */
export type DetailRow = {
  key: string;
  label: string;
  value: ReactNode;
  /** The value's words, where `value` draws them as a tap (a pinned detail's tile, #1837). */
  words?: string;
  entry?: DetailEntry;
};

/**
 * Details' lines, in the sheet's order (the kindred's tables, then the layout's fields), and the backstory; then the
 * GM's hidden fields as their own group, drawn under their "Hidden fields" heading (empty for anyone but the GM: the
 * sheet reads them only with showHidden; the review of #910).
 */
export type SheetDetails = {
  /** The layout's own fields, in the sheet's order; a value from a pack list carries its entry (pib-3). */
  rows: DetailRow[];
  /** Who they are (frame P3, pib-3): the kindred, the class and the alignment, each with its entry where the pack has one. */
  who?: DetailRow[];
  /** The results of the kindred's Details tables (cs-1): Looks, Manner, Trinket. */
  tables?: DetailRow[];
  story: string;
  hidden?: {
    label: string;
    rows: { key: string; label: string; value: ReactNode }[];
  } | null;
};

/**
 * One notice the hosted sheet hands the Player tab's notices box (row C1): its bold line, the words under it, and its
 * own button or rows (Take back, OK, the steps of "To finish"). The box's own type has the same shape.
 */
export type SheetNotice = {
  key: string;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
};

/**
 * What the Player screen gets from a hosted sheet: the parts (null while the sheet opens or fails) and the section with
 * the rest of the sheet's rows (or the loading line). The section has no "Full character sheet" heading and no Edit:
 * Edit is on each card of Your characters (tfr-4); the rows stay, on a phone too (tfr-5).
 */
export type SheetHost = (view: {
  parts: SheetParts | null;
  fullSheet: ReactNode;
  /**
   * What the sheet has for the Player tab's notices box (row C1, tfn-2; page M1): each change waiting for the GM and
   * each refusal not yet put away, oldest first, then the "To finish" card while it has a step. Empty while it opens.
   */
  notices: SheetNotice[];
  /** While the sheet opens or after it failed: "Opening…", or the error with Try again (also inside the section). */
  status: ReactNode;
  /** Where the read stands, for a host that waits for it (the Player screen's one loading state, dec-13 C11). */
  phase: "opening" | "error" | "ready";
  /** What the new Player tab's Edit works on (#1844); null while the sheet opens or fails. */
  editing: SheetEditing | null;
}) => ReactNode;

/**
 * The fields the sheet leaves out for this character (sr-6): their option is off (of-9), they're not for the class or
 * kindred (cs-3), or a trait list owns them that the character never takes (ct3-4b). Their values stay saved.
 */
function sheetFieldsOff(
  setting: CampaignSetting | null,
  fields: readonly FieldDefinition[],
  character: SheetCharacter | null,
): ReadonlySet<string> | undefined {
  const off = fieldsOffFor(setting, character);
  if (!setting || !character) return off;
  const values = isPlainRecord(character.fields) ? character.fields : {};
  const listed = fieldsListLeavesOut(
    fields,
    traitListsOf(setting.all),
    layoutHints(setting.all),
    { raceRef: idsOfRef(setting.all, "race", character.raceRef), values },
    campaignChoices(setting),
  );
  return listed.size === 0 ? off : new Set([...(off ?? []), ...listed]);
}

/** A line's parts joined by commas, never a middle dot (plan m5b-players-screens-standard A2): "1d8, CON +0". */
const commas = (text: string) => text.replace(/ · /g, ", ");

// A score's pop-up says each thing once (fix-score-popup-repeats): a line equal to an earlier one, or only the start of
// a longer one ending at a word's end ("Hit points" before "Hit points: …", not "Haul" before "Hauling"), goes; the
// fullest line stays where it was. Used by the score pop-up only.
function withoutRepeats(lines: readonly string[]): string[] {
  const key = lines.map((line) => line.trim());
  return lines.filter((line, i) => {
    const mine = line.trim();
    return !key.some((other, j) => {
      if (j === i) return false;
      if (other === mine) return j < i;
      return (
        other.length > mine.length &&
        other.startsWith(mine) &&
        !/[\p{L}\p{N}]/u.test(other.charAt(mine.length))
      );
    });
  });
}

/** Where this device keeps the refusals its player put away (OK on the refused line). */
const DISMISSED_KEY = "grimoire.sheetChanges.dismissed";

/** The refusals put away on this device. */
function dismissedRefusals(): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(
      globalThis.localStorage?.getItem(DISMISSED_KEY) ?? "[]",
    );
    return new Set(
      Array.isArray(saved)
        ? saved.filter((id): id is string => typeof id === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

/** Puts a refusal away on this device, and gives back all of them (the newest 200). */
function dismissRefusal(id: string): ReadonlySet<string> {
  const all = [...dismissedRefusals(), id].slice(-200);
  try {
    globalThis.localStorage?.setItem(DISMISSED_KEY, JSON.stringify(all));
  } catch {
    // A private window without storage: put away until the sheet is opened again.
  }
  return new Set(all);
}

/**
 * What the sheet hosted on a player's own Player tab reads from the campaign store (perf P4, #728): its own parts
 * (public.player_tab_for_players) and the Scene's (the play row and the lines, public.scene_for_players). The setting
 * rules and the campaign's settings stay outside (pa-9) and are read here as before.
 */
export interface StoredSheet {
  /** The character's sheet; null when the read has none for it (it can't be seen). */
  sheet: SheetCharacter | null;
  fields: FieldDefinition[];
  companies: Company[];
  /** The character's sheet changes, newest first. */
  changes: SheetChange[];
  play: CharacterPlay;
  /** The campaign's lines. */
  lines: readonly InventoryLine[];
  treasureSwitch: TreasureSwitch;
  /** The character's coin as the Pack tab's slice holds it (FB-11): weighed in the load, with no read of its own. */
  purse?: Coins | null;
  /** Reads the store again (after a change made here). */
  retry: () => void;
}

// The full character sheet, for its owner (from the Player screen, or beside it on a landscape tablet) or the GM
// (View sheet). Both can edit it;
// once a character is approved only the GM changes its level. Sections from packs (abilities, saves, languages…)
// come later; until then the GM's fields stand in.
export function CharacterSheet({
  db,
  user,
  characterId,
  backLabel,
  onBack,
  refreshKey = 0,
  onSaved,
  host,
  onEdited,
  pins,
  usesOnPage,
  itemPowers,
  flag,
  stored,
}: {
  /**
   * From the campaign store (perf P4): on a player's own Player tab, null until its reads are in; left out everywhere
   * else, where the sheet reads its own.
   */
  stored?: StoredSheet | null;
  /** Only the GM's View sheet passes it (#450; frame 60-8): the switched-off pieces' Warning lines, over the sheet. */
  flag?: ReactNode;
  /** On the Player tab (hosted): the pins, for the foot's rows and a pinned one's pop-up (row P3). */
  pins?: SheetPins;
  /** On the new Player tab (hosted): an ability's uses on its page in the Abilities book, to tap (99-P36). */
  usesOnPage?: UsesOnPage;
  /** On the new Player tab (hosted): the carried items' powers with uses, for the Abilities book (#2220). */
  itemPowers?: readonly LimitedAbility[];
  db: Db;
  user: CurrentUser;
  characterId: string;
  /** Where the top row's "‹" goes. Left out beside the Player screen, which then shows the name instead. */
  backLabel?: string;
  onBack?: () => void;
  /** Changes when something outside the sheet (the HP buttons) saved new values. */
  refreshKey?: number;
  onSaved?: () => void;
  /** Hosted by the Player screen (dec-13 C1): beside it, its parts placed by the screen. */
  host?: SheetHost;
  /**
   * Opened from Edit on a card of Your characters (tfr-4): the sheet opens on its form, and Save or Cancel hands back
   * the line to show ("Saved.", "Sent to your GM.", or null), instead of showing the sheet.
   */
  onEdited?: (message: string | null) => void;
}) {
  const beside = !onBack;
  const [character, setCharacter] = useState<SheetCharacter | null | "error">(
    null,
  );
  const [campaignFields, setFieldDefs] = useState<FieldDefinition[]>([]);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  // A field whose option is off, or that isn't for this character's class or kindred (cs-3), is hidden everywhere on
  // the sheet; its value stays saved (of-9).
  // A field a trait list owns that the character never takes (sr-6, ct3-4b: the list leaves out their kindred) too.
  const fieldsOff = sheetFieldsOff(
    setting,
    campaignFields,
    character && character !== "error" ? character : null,
  );
  // The weapon proficiencies field is the Weapon skills line's while the weapon setup applies (after-test A13): the
  // sheet shows that line, not an empty tile beside it (the same check creation's Who they are makes).
  const sheetOf = character && character !== "error" ? character : null;
  // Expertise points in force for the class (G-208): the GM's Move points opens the step (ex-6).
  const [movingPoints, setMovingPoints] = useState(false);
  const expertiseHere = sheetOf
    ? expertiseSetup(
        entryByRef(setting?.all, "class", sheetOf.classRef)?.data,
        setting?.rulesSets ?? [],
      )
    : null;
  const weaponsApply =
    !!sheetOf && !!weaponSetup(setting, sheetOf.classRef, sheetOf.level);
  const fieldDefs = fieldsInPlay(campaignFields, fieldsOff).filter(
    (f) => !ownedByWeaponSkills(f.key, weaponsApply),
  );
  const [version, setVersion] = useState(0);
  // An undo from the log reloads this in place.
  const logVersion = useLogVersion();
  // The sheet's edit in place and its line: back to their start when the tab beside hides (useTabState; the review
  // of PR 906, finding 1).
  const [editing, setEditing] = useTabState(!!onEdited);
  const [notice, setNotice] = useTabState<string | null>(null);
  // The sheet changes waiting for the GM, and a refusal not yet put away (plan B6): the GM and the player read them.
  const [changes, setChanges] = useState<SheetChange[]>([]);
  const [changesVersion, setChangesVersion] = useState(0);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() =>
    dismissedRefusals(),
  );
  // The armour and shields worn: AC is worked out from them (ruled 2026-10-29, B9).
  const campaignId =
    character && character !== "error" ? character.campaignId : "";
  const onStore = stored !== undefined;
  // What holds their scores, for the score that moves the limit (#1872): one object until the character is read again.
  const fields = character && character !== "error" ? character.fields : null;
  const creation = character && character !== "error" ? character.creation : null;
  const storedScores = useMemo(() => ({ fields, creation }), [fields, creation]);
  // One object per answer of the store, so the load is worked out again only when it answers.
  const storedCarried = useMemo(
    () =>
      stored === undefined
        ? undefined
        : stored
          ? { lines: stored.lines, treasureSwitch: stored.treasureSwitch, purse: stored.purse ?? null, scores: storedScores }
          : null,
    [stored, storedScores],
  );
  const worn = useWornGear(
    db,
    campaignId,
    characterId,
    `${version}:${refreshKey}:${logVersion}`,
    setting,
    onStore ? (stored?.lines ?? null) : undefined,
  );
  // What they carry, for Movement: the same speed as travel (bq-5, sr-1).
  // The same read fills the Pack load section (sr-9).
  const carried = useCarriedLoad(
    db,
    campaignId,
    characterId,
    setting?.encumbrance ?? null,
    // On the store, its answers bring the read again (its settings, outside, with them), not the log as well.
    onStore ? `${version}:${refreshKey}` : `${version}:${refreshKey}:${logVersion}`,
    storedCarried,
  );
  const load = carried && carried !== "error" ? carried.load : null;
  // The AC set by hand (Set AC, ruled 2026-10-29), kept with the character's play state.
  const [acOverride, setAcOverride] = useState<number | null>(null);
  // The class form the character is in (eq-8), kept with the play state too; null reads as the first form.
  const [formId, setFormId] = useState<string | null>(null);
  const [acVersion, setAcVersion] = useState(0);
  // The uses spent (the Player screen's use dots), shown as rings on the trait chips (tc-2).
  const [usesSpent, setUsesSpent] = useState<Record<string, number>>({});
  // What's prepared (the Magic tab's Prepare), for the Magic section's Prepared tab (sr-4).
  const [prepared, setPrepared] = useState<PreparedSpell[]>([]);
  const { tip, failed } = useRefusal();
  // The GM's view as the player (page 32): the player's sheet exactly (pg32-3), and Take back a pop-up (pg32-6).
  const inView = usePlayerView() !== null;
  const playerOnly = usePlayerOnly();
  useEffect(() => {
    const took = (found: CharacterPlay | null) => {
      setAcOverride(found?.acOverride ?? null);
      setUsesSpent(found?.usesSpent ?? {});
      setPrepared(found?.prepared ?? []);
      setFormId(found?.formId ?? null);
    };
    // On the store: its play row, read again with each of its answers.
    if (stored !== undefined) {
      if (stored) took(stored.play);
      return;
    }
    let live = true;
    void loadCharacterPlay(db, characterId).then((found) => {
      if (live) took(found);
    });
    return () => {
      live = false;
    };
  }, [db, characterId, version, refreshKey, logVersion, acVersion, stored]);

  // On the store, a change made here reads it again at once (its tick would bring the same read a moment later). Not
  // `refreshKey`: a change made outside the sheet is read by whoever made it, so each slice is read once (#810).
  const changedHere = `${version}:${acVersion}:${changesVersion}`;
  const lastChange = useRef(changedHere);
  useEffect(() => {
    if (lastChange.current === changedHere) return;
    lastChange.current = changedHere;
    stored?.retry();
  }, [changedHere, stored]);

  useEffect(() => {
    // On the store: the sheet, its fields and companies from it; the setting rules on their own path (pa-9).
    if (stored !== undefined) {
      if (!stored) return;
      const found = stored.sheet;
      let current = true;
      // No sheet for it (it can't be seen, or the read was refused): the sheet's error, with Try again.
      Promise.resolve(found && loadCampaignSetting(db, user.id, found.campaignId)).then(
        (rules) => {
          if (!current) return;
          if (!found) return setCharacter("error");
          setFieldDefs(stored.fields);
          setSetting(rules);
          setCompanyName(stored.companies.find((c) => c.id === found.companyId)?.name ?? null);
          setCharacter(found);
        },
        () => current && setCharacter("error"),
      );
      return () => {
        current = false;
      };
    }
    let current = true;
    loadCharacterSheet(db, characterId).then(
      async (found) => {
        if (!current) return;
        if (!found) return setCharacter("error");
        // A read that throws counts as one that failed (dec-13 C11's review): the sheet says so, with Try again,
        // rather than opening for ever.
        let read;
        try {
          read = await Promise.all([
            loadFieldDefinitions(db, found.campaignId),
            loadCompanies(db, found.campaignId),
            loadCampaignSetting(db, user.id, found.campaignId),
          ]);
        } catch {
          if (current) setCharacter("error");
          return;
        }
        const [fields, companies, rules] = read;
        if (!current) return;
        setFieldDefs(fields ?? []);
        setSetting(rules);
        setCompanyName(
          companies?.find((c) => c.id === found.companyId)?.name ?? null,
        );
        setCharacter(found);
      },
      () => current && setCharacter("error"),
    );
    return () => {
      current = false;
    };
  }, [db, user.id, characterId, version, refreshKey, logVersion, stored]);

  // The character's sheet changes, read again with every log line (an answer from the GM arrives as one). An answer
  // shows on the sheet itself, the figure changed or the refusal's line until OK: no toast (table 92-T, a result the
  // screen shows; plan B6's "Approved or refused: a toast for the player" ends here).
  useEffect(() => {
    const took = (found: SheetChange[]) => setChanges(found);
    // On the store: its changes, with each of its answers.
    if (stored !== undefined) {
      if (stored) took(stored.changes);
      return;
    }
    if (!campaignId) return;
    let live = true;
    void loadSheetChanges(db, campaignId, { actorId: characterId }).then(
      (found) => {
        if (live && found) took(found);
      },
    );
    return () => {
      live = false;
    };
  }, [
    stored,
    db,
    campaignId,
    characterId,
    logVersion,
    refreshKey,
    changesVersion,
    version,
  ]);

  const gm =
    character !== null &&
    character !== "error" &&
    isGm(user, character.campaignId);
  // What only the GM sees (the hidden fields, the true AC, Move points): not in his view as the player (pg32-3).
  const seesAsGm = gm && !inView;
  const canEdit =
    character !== null &&
    character !== "error" &&
    !character.archived &&
    (gm || character.ownerUserId === user.id);

  // Clear in AC's pop-up (ruled 2026-10-29): the worked-out AC comes back, with Undo.
  // Table 92-T: AC shows the worked-out figure again, so no toast (a result the screen shows; Undo in the log,
  // character.setAc); a refusal is the pop-up from the tapped Clear while it is on screen, else an error toast.
  async function saveAc(next: number | null): Promise<boolean> {
    if (character === null || character === "error") return false;
    const button = tappedButton();
    const result = await runCommand(registry, db, user, setAc, {
      character,
      ac: next,
    });
    if (!result.ok) {
      failed(result.message, button);
      return false;
    }
    setAcVersion((v) => v + 1);
    return true;
  }
  async function clearAc() {
    if (acOverride === null) return;
    await saveAc(null);
  }

  // The class form switch (eq-8): shown only for a class with forms, in the Combat block; a switch reloads the play
  // state here and tells the parent (the Pack re-reads its equip check).
  const classData =
    character !== null && character !== "error"
      ? (entryByRef(setting?.all, "class", character.classRef)?.data ?? null)
      : null;
  const formSwitch =
    character !== null && character !== "error" && classData ? (
      <FormSwitch
        db={db}
        user={user}
        character={{
          id: character.id,
          campaignId: character.campaignId,
          ownerUserId: character.ownerUserId,
          name: character.name,
        }}
        klass={classData as Parameters<typeof FormSwitch>[0]["klass"]}
        formId={formId}
        canSwitch={canEdit}
        onSwitched={() => {
          setAcVersion((v) => v + 1);
          onSaved?.();
        }}
      />
    ) : null;

  const editButton = canEdit && !editing && (
    <button
      type="button"
      className="button-secondary"
      onClick={() => {
        setNotice(null);
        setEditing(true);
      }}
    >
      Edit
    </button>
  );
  const online = useOnline();
  const viewing = character !== null && character !== "error" && !editing;
  // The avatar is the tap for the portrait sheet (#566); the HP box is the Player screen's (hit points in place).
  const portrait = sheetOf ? (
    <PortraitTap
      db={db}
      user={user}
      character={sheetOf}
      onSaved={() => setVersion((v) => v + 1)}
    />
  ) : null;
  const hpBox = sheetOf ? (
    <HpInPlace
      key={`hp-${sheetOf.id}`}
      db={db}
      user={user}
      character={sheetOf}
      downAt={downAtOf(setting?.rulesSets ?? [])}
      onSaved={onSaved}
      onMaxSaved={() => setVersion((v) => v + 1)}
    />
  ) : null;
  const waiting = changes.filter((c) => c.status === "waiting");
  // A refusal shows until its player puts it away (OK), kept on this device; only the newest per figure.
  const refused = changes.filter(
    (c, n) =>
      c.status === "refused" &&
      !dismissed.has(c.id) &&
      changes.findIndex((o) => o.field === c.field) === n,
  );
  async function takeBack(change: SheetChange) {
    if (playerOnly.blocked("takeBackChange", { change: change.id })) return;
    const button = tappedButton();
    const result = await runCommand(registry, db, user, takeBackSheetChange, {
      change,
    });
    // The waiting line goes: no toast (table 92-T, a result the screen shows).
    if (!result.ok) return failed(result.message, button);
    setChangesVersion((v) => v + 1);
  }
  // The player's own, or the GM's view of it, which shows the player's notices and buttons (M3f).
  const mine = sheetOf?.ownerUserId === user.id || inView;
  const changeLines = (
    <SheetChangeLines
      changes={[...waiting, ...(mine ? refused : [])]}
      {...(mine
        ? {
            onTakeBack: (c: SheetChange) => void takeBack(c),
            onDismiss: (c: SheetChange) => setDismissed(dismissRefusal(c.id)),
          }
        : {})}
    />
  );
  // The same changes as the Player tab's notices (row C1, tfn-2; page M1, frame M1e): one each, oldest first, in today's
  // words; the buttons only for the character's own player, as on the sheet.
  const changeNotices: SheetNotice[] = [...waiting, ...(mine ? refused : [])]
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
    .map((c) =>
      c.status === "waiting"
        ? {
            key: `change-${c.id}`,
            title: `Waiting for your GM: ${changeWords(c)}`,
            body: `Sent ${whenWords(c.createdAt)}. The sheet shows the old figure until it is approved.`,
            ...(mine
              ? {
                  action: (
                    <button type="button" className="button-secondary" aria-label={`Take back ${changeWords(c)}`} onClick={() => void takeBack(c)}>
                      Take back
                    </button>
                  ),
                }
              : {}),
          }
        : {
            key: `change-${c.id}`,
            title: `Your GM refused ${changeWords(c)}`,
            ...(c.reason ? { body: `“${c.reason}”` } : {}),
            ...(mine
              ? {
                  action: (
                    <button type="button" className="button-secondary" aria-label={`Put away the refusal of ${changeWords(c)}`} onClick={() => setDismissed(dismissRefusal(c.id))}>
                      OK
                    </button>
                  ),
                }
              : {}),
          },
    );
  const notes = sheetOf ? (
    <SheetNotes
      key="notes"
      asRow={!!host}
      db={db}
      user={user}
      campaignId={sheetOf.campaignId}
      characterId={sheetOf.id}
      sheetNotes={sheetOf.notes}
    />
  ) : null;

  // The editor and the sheet itself (hosted or not), once each.
  const sheetEdit = sheetOf && (
    <SheetEdit
      db={db}
      user={user}
      character={sheetOf}
      fieldDefs={fieldDefs}
      fieldsOff={fieldsOff}
      setting={setting}
      canChangeLevel={gm || sheetOf.approval !== "approved"}
      ruling={gmRuling(user, sheetOf)}
      waiting={waiting}
      worn={worn}
      acOverride={acOverride}
      seesHidden={seesAsGm}
      speedLoad={load ? loadSpeed(load) : null}
      onDetailSaved={() => {
        setVersion((v) => v + 1);
        onSaved?.();
      }}
      onDone={(message) => {
        if (onEdited) {
          // From a card's Edit: back where it was opened, with the line (tfr-4).
          if (message) onSaved?.();
          return onEdited(message);
        }
        setEditing(false);
        if (message) {
          setNotice(message);
          setVersion((v) => v + 1);
          setChangesVersion((v) => v + 1);
          onSaved?.();
        }
      }}
    />
  );
  const sheetView = (hosted?: (parts: SheetParts) => ReactNode) =>
    sheetOf && (
      <SheetView
        character={sheetOf}
        linksFrom={{ db, campaignId: sheetOf.campaignId }}
        fieldDefs={fieldDefs}
        showHidden={seesAsGm}
        setting={setting}
        beside={beside}
        worn={worn}
        load={load}
        loadThings={carried && carried !== "error" ? carried.things : null}
        acOverride={acOverride}
        usesSpent={usesSpent}
        prepared={prepared}
        formSwitch={formSwitch}
        onClearAc={
          canEdit && acOverride !== null ? () => void clearAc() : undefined
        }
        portrait={portrait}
        hpBox={hpBox}
        companyName={companyName}
        changeLines={changeLines}
        notes={notes}
        {...(seesAsGm && expertiseHere ? { onMovePoints: () => setMovingPoints(true) } : {})}
        {...(hosted ? { hosted } : {})}
        {...(hosted && pins ? { pins } : {})}
        {...(hosted && usesOnPage ? { usesOnPage } : {})}
        {...(hosted && itemPowers ? { itemPowers } : {})}
        bonusTake={(entry, parts) =>
          // Only where it can be taken here: otherwise no button and no gap after the Counts line.
          entry.grantsTempHp &&
          takeableAt(entry.grantsTempHp.grant, sheetOf.level) && (
            <BonusHpTake
              db={db}
              user={user}
              character={sheetOf}
              grant={entry.grantsTempHp.grant}
              sourceId={entry.grantsTempHp.sourceId}
              sourceName={entry.name}
              rulesSets={setting?.rulesSets ?? []}
              {...parts}
              onTaken={() => {
                setVersion((v) => v + 1);
                onSaved?.();
              }}
            />
          )
        }
      />
    );

  // To finish (M5b step 0), for those who may change the sheet, while it isn't being edited.
  const finishCard = sheetOf && canEdit && !editing && (
    <FinishCreation
      db={db}
      user={user}
      character={sheetOf}
      fields={sheetOf.fields}
      creation={sheetOf.creation}
      classRef={sheetOf.classRef}
      raceRef={sheetOf.raceRef}
      fieldDefs={fieldDefs}
      setting={setting}
      level={sheetOf.level}
      approved={sheetOf.approval === "approved"}
      gm={gm}
      weaponSkills={sheetOf.weaponSkills}
      expertise={sheetOf.expertise}
      onSaved={() => setVersion((v) => v + 1)}
      notice={!!host}
    />
  );

  // "To finish" in the notices box while it has a step (row C1, tfn-2): the card itself, whose rows open the steps.
  const finishNotice: SheetNotice[] =
    finishCard && finishSteps({ creation: sheetOf.creation, classRef: sheetOf.classRef, raceRef: sheetOf.raceRef, fieldDefs, setting, level: sheetOf.level, weaponSkills: sheetOf.weaponSkills, expertise: sheetOf.expertise, fields: sheetOf.fields }).length > 0
      ? [{ key: "to-finish", title: "To finish", body: finishCard }]
      : [];

  // While the sheet opens, or when it couldn't be read: the line that says so, and Try again.
  const status =
    character === null ? (
      <p role="status">Opening…</p>
    ) : character === "error" ? (
      <>
        <p className="form-error" role="alert">
          Couldn't load this character. Check your connection and try again.
        </p>
        <button
          type="button"
          className="button-secondary"
          onClick={() => setVersion((v) => v + 1)}
        >
          Try again
        </button>
      </>
    ) : null;
  // The sheet's page (or, hosted, the section with the rest of its rows), around what it holds.
  const page = (content: ReactNode) => (
    <section
      className={beside ? "sheet sheet--beside" : "sheet"}
      aria-label={beside && !host ? "Full character sheet" : undefined}
    >
      {onBack ? (
        // Creation's standard bar (A1): ← (a sub-screen), "Full sheet" centred, ⋯ as a sheet. Edit is the foot's (D).
        <TopRow back={backLabel} onBack={onBack} title="Full sheet" standard />
      ) : host ? null : (
        // On the Player tab the rows stand without a heading and Edit is on Your characters' cards (tfr-4, tfr-5);
        // the sheet beside Magic keeps its heading and Edit.
        <div className="sheet__top">
          <h2 className="sheet__pane-title">Full character sheet</h2>
          {editButton}
        </div>
      )}
      {flag}

      {status}

      {character !== null && character !== "error" && (
        <>
          {/* While editing, the name heads the form; the sheet itself heads with its identity line (SheetView). */}
          {!beside && !viewing && (
            <div className="sheet__heading">
              <Portrait
                db={db}
                campaignId={character.campaignId}
                assetId={character.portraitAssetId}
                name={character.name}
              />
              <div className="sheet__heading-text">
                <h1 className="sheet__name">{character.name}</h1>
                {companyName && <p className="auth__meta">{companyName}</p>}
              </div>
            </div>
          )}
          {/* On the sub-screen the foot's status line says it (D); beside the Player screen, here. */}
          {notice && !onBack && (
            <p className="sheet__notice" role="status">
              {notice}
            </p>
          )}
          {/* To finish (M5b step 0): the creation steps left with Decide later; the card goes with the last. Hosted,
              it is a notice in the Player tab's notices box (row C1, tfn-2). */}
          {!host && finishCard}
          {/* The GM's Move points (G-208, ex-6): the Expertise step with − and + free, logged as the GM's. */}
          {movingPoints && gm && setting && expertiseHere && (
            <ExpertisePopUp
              db={db}
              user={user}
              character={character}
              setting={setting}
              setup={expertiseHere}
              level={character.level}
              expertise={readExpertise(character.expertise)}
              creation={character.creation}
              who={{ gm: true, approved: character.approval === "approved" }}
              onClose={() => setMovingPoints(false)}
              onSaved={() => setVersion((v) => v + 1)}
            />
          )}
          {!editing && (
            <WeaponSkillsLine
              asRow={!!host}
              setting={setting}
              classRef={character.classRef}
              level={character.level}
              weaponSkills={character.weaponSkills}
            />
          )}
          {content}
        </>
      )}
      {onBack && viewing && (
        // The foot (plan m5b-players-screens-standard D): the status line, then Back and Edit, both plain (no accent:
        // nothing is asked). Edit only for those who may change the sheet.
        <div className="sheet__foot">
          <p
            className="sheet__foot-status"
            role="status"
            aria-label="Sheet status"
          >
            {online ? (
              (notice ?? "Up to date")
            ) : (
              <WarningLine>Offline. Saved on this device</WarningLine>
            )}
          </p>
          <div className="sheet__foot-actions">
            <button type="button" className="button-secondary" onClick={onBack}>
              Back
            </button>
            {editButton}
          </div>
        </div>
      )}
    </section>
  );

  // Hosted by the Player screen (dec-13 C1): its parts by name, and this section with the rest.
  if (host) {
    const forEdit = sheetOf && {
      character: sheetOf,
      fieldDefs,
      setting,
      points: expertiseHere,
      waiting,
      worn,
      acOverride,
      seesHidden: seesAsGm,
      speedLoad: load ? loadSpeed(load) : null,
      onSaved: () => {
        setVersion((v) => v + 1);
        onSaved?.();
      },
    };
    return (
      <SheetScope.Provider value>
        {playerOnly.sheet}
        {tip}
        {viewing
          ? sheetView((parts) =>
              host({ parts, fullSheet: page(parts.rest), notices: [...changeNotices, ...finishNotice], status: null, phase: "ready", editing: forEdit }),
            )
          : host({
              parts: null,
              fullSheet: page(editing ? sheetEdit : null),
              notices: [],
              status,
              phase: character === null ? "opening" : character === "error" ? "error" : "ready",
              editing: null,
            })}
      </SheetScope.Provider>
    );
  }
  return (
    // Every pop-up on the sheet is a Sheet (plan m5b-players-screens-standard A4).
    <SheetScope.Provider value>
      {playerOnly.sheet}
      {tip}
      {page(editing ? sheetEdit : sheetView())}
    </SheetScope.Provider>
  );
}

/**
 * The full sheet (plan m5b-sheet-revised A, mockup players/05, approved 2026-11-08 after Francis's iPad test): on a
 * tablet two columns, on a phone one, the left above the right. The left column is who and how hurt: the avatar (the
 * tap for the portrait sheet), the name and "<Title>, <Class> <level>, <Kindred>", the HP box, AC and Attack, and
 * "Tap a figure for where it comes from"; nothing else. The right column, in order: Level with the experience bar,
 * Saves with the rule's one line, Scores with plain modifiers, Movement (the speeds, and the load tier with its bar),
 * Languages as boxes with one literacy line, Skills, Abilities (the experience bonus inside) and Traits as one column
 * of Sheet rows, Magic, Details and backstory (look A), then Notes. Beside the Player screen (a landscape tablet) the
 * play column is the left column, so the sheet is the right column only. Every figure opens its breakdown; every
 * value from a pack list opens its entry (ct3-9, ct3-11).
 */
function SheetView({
  character,
  fieldDefs,
  showHidden,
  setting,
  beside = false,
  worn = null,
  load = null,
  loadThings = null,
  acOverride = null,
  usesSpent = {},
  prepared = [],
  formSwitch = null,
  onClearAc,
  portrait = null,
  hpBox = null,
  companyName = null,
  changeLines = null,
  notes = null,
  hosted,
  pins,
  onMovePoints,
  usesOnPage,
  itemPowers = [],
  bonusTake,
  linksFrom,
}: {
  /** Where an entry's links read theirs from (a spread's, FX2-11a; an ability's, 72-B2): the database and the character's campaign. */
  linksFrom: { db: Db; campaignId: string };
  /**
   * An entry's "Take bonus hit points" after its Counts line (pp-33; page 66), for one that grants them; with `asking`,
   * its ask, drawn in the entry's place.
   */
  bonusTake?: (entry: ValueEntry, parts: { asking: boolean; onAsk: () => void; onBack: () => void; onClose: () => void }) => ReactNode;
  /** Hosted on the Player tab: the pins (row P3). */
  pins?: SheetPins;
  /** Hosted on the new Player tab: an ability's uses on its page, to tap; left out, its marks are to read only. */
  usesOnPage?: UsesOnPage;
  /** Hosted on the new Player tab: the carried items' powers with uses (`itemPowersOf`), a page each in the Abilities book. */
  itemPowers?: readonly LimitedAbility[];
  /** The GM's Move points on a class skill's sheet (G-208, ex-6). */
  onMovePoints?: () => void;
  /** Hosted by the Player screen (dec-13 C1): the parts go to it by name, and it places them; no columns here. */
  hosted?: (parts: SheetParts) => ReactNode;
  /** The avatar, the tap for the portrait sheet (#566), at the head of the left column. */
  portrait?: ReactNode;
  /** The HP box (hit points in place), under the name. */
  hpBox?: ReactNode;
  /** The character's company, under the identity line. */
  companyName?: string | null;
  /** What they carry, in the campaign's encumbrance mode (null until known): Movement's speed and its load card. */
  load?: CarriedLoad | null;
  /** What makes the load, for its pop-up (#1885). */
  loadThings?: LoadThings | null;
  /** The class form switch (eq-8), for a class with forms; under Level. */
  formSwitch?: ReactNode;
  character: SheetCharacter;
  fieldDefs: FieldDefinition[];
  showHidden: boolean;
  setting: CampaignSetting | null;
  /** Beside the Player screen's play column (landscape tablet; ruled 2026-10-26): the right column only. */
  beside?: boolean;
  /** The armour and shields worn (null until known): AC is worked out from them (ruled 2026-10-29, B9). */
  worn?: WornGear[] | null;
  /** The AC set by hand (Set AC, ruled 2026-10-29); null when the worked-out AC shows. */
  acOverride?: number | null;
  /** Clear the AC set by hand (only for those who may: the owner or the GM). */
  onClearAc?: () => void;
  /** The uses spent by ability name (the play state), in words on its row. */
  usesSpent?: Readonly<Record<string, number>>;
  /** The spells prepared (the play state), for the Magic section's Prepared tab (sr-4). */
  prepared?: readonly PreparedSpell[];
  /** The waiting lines, at the top of the sheet above both columns. */
  changeLines?: ReactNode;
  /** The Notes button and its line, last. */
  notes?: ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // A skill tapped: its breakdown sheet, the Player screen's (FigureSheets.tsx).
  const [openSkill, setOpenSkill] = useState<Skill | null>(null);
  // The Saves line's ⓘ opened: the general rule's pop-up (l5b-6).
  const [savesRuleOpen, setSavesRuleOpen] = useState(false);
  const phone = usePhone();
  const figures = characterFigures(setting, character, fieldDefs);
  const { raceName, className, values, explaining, abilityName, hideRace } =
    figures;
  // A class skill's Expertise line (G-208, ex-6; X6): its points, where every skill starts and its best.
  const expertise = expertiseSetup(figures.klass, setting?.rulesSets ?? []);
  const skillExpertise = (code: string) => {
    if (!expertise || !expertise.skills.some((s) => s.code === code)) return null;
    const on = readExpertise(character.expertise)[code] ?? 0;
    const { base, best } = baseAndBest(expertise);
    return { label: expertise.rule.name, words: `${on > 0 ? pointWords(on) : "No points"}. Every skill starts at ${base}; at best ${best}.` };
  };
  // A skill's own Expertise line, else that of a class skill folded into its row (pfb-4: the hidden row's line).
  const expertiseOf = (skill: Skill) =>
    skillExpertise(skill.code) ??
    (skill.hides ?? []).map((h) => skillExpertise(h.code)).find((line) => line !== null) ??
    null;
  const rulesSets = setting?.rulesSets ?? [];
  const scores = setting
    ? scoresOf(setting, character.fields, character.creation)
    : {};
  // Filled values no field shows (ruled 2026-10-25): their breakdowns stay one tap away from the figures that use them.
  const filledRows =
    setting && character.classRef
      ? unclaimed(
          setting,
          {
            level: character.level,
            scores,
            classRef: character.classRef,
            raceRef: character.raceRef,
          },
          fieldDefs,
        )
      : [];
  // A value from a pack list opens its entry (ct3-11): the kindred, the calling, the alignment, each language, a trait.
  const [entry, setEntry] = useState<ValueEntry | null>(null);
  // A trait's bonus hit points asked for (pp-33; page 66, 66-B1): the ask in its entry's place.
  const [askingBonus, setAskingBonus] = useState<{ entry: ValueEntry; inBook: boolean } | null>(null);
  const entryCtx: EntryContext | null = setting
    ? {
        all: setting.all,
        rulesSets,
        packName: (id) => {
          const pack = setting.packs.find((p) => p.packId === id);
          return pack?.shortName ?? pack?.name ?? "";
        },
        packTitles: (id) =>
          setting.packs.find((p) => p.packId === id)?.sourceTitles ?? {},
        scores,
        label: (k) => abilityName(k).short,
        raceRef: character.raceRef,
        classRef: character.classRef,
        creation: character.creation,
        // A picked trait's entry gains its Counts line (pp-14, #627), its bonus hit points for this level.
        level: character.level,
      }
    : null;
  const { explain } = figures;
  const abilities = setting ? abilityKeys(setting.rulesSets) : [];
  const abilityField = (key: string) =>
    fieldDefs.find((f) => !f.hidden && holdsAbility(f.key, key));
  const abilityFields = new Set(
    abilities.flatMap((k) => (abilityField(k) ? [abilityField(k)!.key] : [])),
  );
  // A score shows as its tile whether a campaign field holds it or only the creation record does (retest 4 T8: a
  // campaign on an overlay's sheet layout has no score fields, and the sheet fell back to bare rows).
  const shownAbilities = abilities.filter(
    (k) => abilityField(k) || scores[k] !== undefined,
  );
  const captionOf = (key: string) => {
    for (const rules of [...rulesSets].reverse()) {
      const affects = rules.abilityAffects;
      if (
        affects &&
        typeof affects === "object" &&
        typeof (affects as Record<string, unknown>)[key] === "string"
      )
        return String((affects as Record<string, unknown>)[key]);
    }
    return undefined;
  };
  const noteOf = (key: string) => {
    for (const rules of [...rulesSets].reverse()) {
      const notes = rules.abilityModifierNotes;
      if (
        notes &&
        typeof notes === "object" &&
        typeof (notes as Record<string, unknown>)[key] === "string"
      )
        return String((notes as Record<string, unknown>)[key]);
    }
    return "";
  };
  // Combat: the fields that read as AC and the attack figure (a sheet layout's AC, or one linked to the attack fill).
  const { ac: acField, attack: attackField } = combatFields(fieldDefs);
  const shown = (key: string | undefined) => {
    const v = key ? values[key] : undefined;
    return v === undefined || v === null || v === "" ? "—" : String(v);
  };
  // Movement and skills have their own sections (sr-1, sr-2): never raw rows in Details.
  const ownSection = (name: string) =>
    /^(movement|skills)(\.|$)/.test(name.trim());
  // The XP bonus and the title have their own places (the Abilities row, the identity line), wherever the layout put them.
  const inAdvancement = (fill: string) =>
    (ADVANCEMENT_FILLS as readonly string[]).includes(fill.trim());
  // Magic (sr-4): spells a day as pips, a tab per kind of magic; none for a character with no magic.
  const classEntryFound =
    entryByRef(setting?.all, "class", character.classRef) ?? null;
  const raceEntryFound =
    entryByRef(setting?.all, "race", character.raceRef) ?? null;
  const magicAll = setting
    ? magicOf({
        // The class as the character casts from it (cl-4): its picked spell list.
        klass: classAsCast(classEntryFound, character.creation),
        race: raceAsPlayed(raceEntryFound, classEntryFound),
        level: character.level,
        book: spellsKnown(character.spellBook),
        prepared,
        slots: slotsOf(figures.filled),
        spells: setting.all.filter((e) => e.kind === "spell"),
        lists: entriesInPlay(setting.all).filter((e) => e.kind === "spellList"),
      })
    : null;
  // Beside the play column (a landscape tablet) the Magic section has no Prepared tab: the Magic tab is one column away
  // (mp-21); with nothing else in it, no section at all.
  const magic = magicAll && beside ? besidePlayColumn(magicAll) : magicAll;
  const inMagic = (fill: string) =>
    magic !== null && fill.trim() === "spellSlots";
  // AC as players use it: set by hand, else worked out with the ability modifier, else "—" (ruled 2026-10-29, B9).
  // The GM sees the true AC, hidden magic bonuses included (ruled 2026-10-29).
  const acWorked = figures.ac(worn, showHidden);
  const acTyped =
    acField && shown(acField.key) !== "—" ? shown(acField.key) : null;
  const acValue = acShown(acTyped, acWorked, acOverride) ?? "—";
  const typedValues: Record<string, unknown> = isPlainRecord(character.fields)
    ? character.fields
    : {};
  const typedAttack = attackField ? typedValues[attackField.key] : undefined;
  const short = (k: string) => abilityName(k).short;
  const attack = attackFigures({
    filled: figures.filled,
    direction: figures.acDirectionStated,
    rulesSets,
    chosenStyle: setting ? acStyleOf(setting) : null,
    fieldLabel: attackField ? shortLabel(attackField.label) : null,
    typed:
      typeof typedAttack === "string" || typeof typedAttack === "number"
        ? String(typedAttack)
        : null,
    shortName: short,
    klassName: className,
    level: character.level,
    styleOption: setting ? attackStyleOption(setting) : null,
  });
  const attackLabel = attack.label;
  const attackValue = attack.value ?? "—";
  const explained: Record<string, { title: string; lines: string[] }> = {
    "explain:ac": {
      title: "Armour class",
      lines: acLines(acTyped, acWorked, acOverride),
    },
    "explain:attack": {
      title: attack.value ? `${attackLabel} ${attack.value}` : attackLabel,
      lines:
        attack.rows.length > 0 ? [] : explainAttack(explaining, attackLabel),
    },
    "explain:level": { title: "Level", lines: explainLevel(explaining) },
  };
  // One Movement section in the pack's words, from the same speed as travel (sr-1, bq-5).
  const movementFields = fieldDefs.filter(
    (f) => !f.hidden && /^movement(\.|$)/.test(f.fill?.trim() ?? ""),
  );
  const movement = movementOf({
    rulesSets,
    race: figures.race,
    raceName,
    filled: figures.filled,
    load: load ? loadSpeed(load) : null,
    fields: movementFields,
    typed: typedValues,
    edited: character.editedFields ?? [],
  });
  const speeds = movement.rows.filter((r) => r.value !== "—");
  for (const row of movement.rows)
    explained[`movement:${row.key}`] = {
      title: row.label,
      lines: [
        ...row.lines,
        // The card shows only the fight's figure and the speed (lsc-5), so the speed's sheet names the rest, on the
        // Player tab and the full sheet alike.
        ...(row === movement.rows[0]
          ? speeds
              .slice(1)
              .filter((r) => r.key !== "movement.combat")
              .map((r) => `${r.label}: ${r.value}.`)
          : []),
        ...(row === movement.rows[0]
          ? movement.more.flatMap((m) => [`${m.label}: ${m.value}`])
          : []),
      ],
    };
  // Skills in one place (sr-2): everyone's, then the class's own, each the pack's way; a kindred's change in words.
  const skills = skillsOf(
    figures.filled,
    figures.klass,
    figures.notes,
    rulesSets,
    { race: figures.race, raceRef: figures.chanceRaceRef, bests: figures.bests, typed: figures.typed },
  );
  const skillRoll = (code: string) => skillRollOf(code, { ...explaining, filled: withTyped(figures.filled, figures.typed) }, rulesSets);
  const classAt = classAtLevel(className, character.level);
  const raceWord = stepTitle(rulesSets, "race", STEP_TITLES.race).toLowerCase();
  // A figure field shows its breakdown (its `fill`); a number written on the sheet by hand says so first.
  for (const f of fieldDefs) {
    if (!f.fill?.trim()) continue;
    const own = typedValues[f.key];
    // A save, a skill or the title counts as typed only with its mark (#1846): with none, creation filled it.
    const handWritten = isTypedOverFill(f.fill) ? figures.typed[f.fill.trim()] !== undefined : own !== undefined && own !== null && own !== "";
    explained[`figure:${f.key}`] = {
      title: f.label,
      lines: [
        ...(handWritten ? [`${String(own)} is written on the sheet.`] : []),
        ...explain(f.fill.trim()),
      ],
    };
  }
  for (const r of filledRows)
    explained[`figure:${r.name}`] = { title: r.label, lines: explain(r.name) };
  // A detail's value: a figure opens its breakdown; a pack-list value its entry; else the words.
  const cellValue = (key: string, label: string, value: string): ReactNode => {
    if (value === "—") return value;
    if (explained[`figure:${key}`]) {
      return (
        <TapValue
          label={`${label} ${value}: how it's worked out`}
          onTap={() => setOpen(`figure:${key}`)}
        >
          {value}
        </TapValue>
      );
    }
    const field = fieldDefs.find((f) => f.key === key);
    if (!field || !entryCtx) return value;
    const entries = fieldEntries(entryCtx, field, values[field.key], fieldDefs);
    const found = entries[0];
    if (!found) return value;
    // The entry's name, as the Player tab writes it (sitting C, F4): a Background from the kindred's list is kept as
    // its id ("eel-catcher") and reads "Eel catcher"; several picks keep the words as the sheet writes them.
    const name = pickedName(entries, value);
    const tapValue = (
      <TapValue
        label={`${name}: open its entry`}
        onTap={() => setEntry(found)}
      >
        {name}
      </TapValue>
    );
    // A background's rolled spell shows beside it (bq3-18).
    return found.rolled ? (
      <span>
        {tapValue}, {found.rolled}
      </span>
    ) : (
      tapValue
    );
  };
  // Every kindred and class trait, each opening its entry (cs-7); one whose option is off is already gone (plf-11).
  const choices = setting ? campaignChoices(setting) : {};
  const packOf = (kind: string, ref: string | null) => {
    const found = entryByRef(setting?.all, kind, ref);
    return found && entryCtx ? entryCtx.packName(found.packId) : "";
  };
  const traits = traitsOf(figures.race, figures.klass);
  const traitEntryOf = (key: string, asPage = false) => {
    const t = traits.find((x) => x.key === key);
    if (!t) return null;
    const [kind, ref] =
      t.from === "class"
        ? ["class", character.classRef]
        : ["race", character.raceRef];
    // Its Counts line (pp-14, #627): a kindred's trait's bonus hit points for this level.
    const opened = (asPage ? traitPage : traitEntry)(
      t,
      packOf(kind, ref),
      countsContext(rulesSets, character.level),
    );
    const packId = entryByRef(setting?.all, kind, ref)?.packId;
    // What is left of its uses, a labelled line of embers after its words (72-B2); none for one not gained yet.
    const chip = traitChipGroups
      .flatMap((g) => g.chips)
      .find((c) => c.key === key);
    const uses =
      chip && chip.uses > 0
        ? {
            left: chip.uses - chip.spent,
            spent: chip.spent,
            label: usesLabel(chip.refill),
          }
        : undefined;
    return {
      ...opened,
      ...(uses ? { uses } : {}),
      ...(packId ? { packId } : {}),
    };
  };
  const traitChipGroups = traitGroups(traits, {
    level: character.level,
    race: figures.race,
    klass: figures.klass,
    raceTitle: stepTitle(rulesSets, "race", STEP_TITLES.race),
    classTitle: stepTitle(rulesSets, "class", STEP_TITLES.class),
    usesSpent,
  });
  // A trait row's figure: what's in the chip besides its name and its uses (a drawback, a later level), in words. Its
  // uses are embers after the name (lsc-6 round 3; 91-F1, 91-F2): "2 of 3 left" and "1 use a day" left the figure.
  const traitFigure = (
    chip: (typeof traitChipGroups)[number]["chips"][number],
  ) => {
    return [
      chip.drawback ? "drawback" : "",
      // tfw-5 (2026-11-19): the lists say "at level 3"; the chip's spoken name (`chipLabel`) is creation's, unchanged.
      chip.laterLevel !== null ? `at level ${chip.laterLevel}` : "",
    ]
      .filter(Boolean)
      .join(", ");
  };
  /** What a row's page in the Player tab's Abilities reads (#1838); none for a figure that is worked out. */
  const bookOf = (entry: ValueEntry | null | undefined, later: number | null = null) => (entry ? { book: { entry, later } } : {});
  // A gained ability with a roll (plf-8; frame 53-1) shows the skill row's figure in the place, alone (pfb-3): its uses
  // and "drawback" stay in its pop-up and in what is heard, the chance after the name. Not gained yet: "at level N".
  const traitRows = (ids: readonly string[]): FootRow[] =>
    traitChipGroups
      .filter((g) => ids.includes(g.id))
      .flatMap((g) => g.chips)
      .map((chip) => {
        const roll = chip.laterLevel === null ? chip.trait.roll : undefined;
        return {
          key: `trait:${chip.key}`,
          name: chip.name,
          figure: roll ? "" : traitFigure(chip),
          said: chipLabel(chip, roll),
          onOpen: () => setEntry(traitEntryOf(chip.key)),
          ...(roll ? { roll } : {}),
          // Gained only: one not reached yet keeps "at level 4" alone (91-F2, Beacon call).
          ...(chip.uses > 0 && chip.laterLevel === null
            ? { uses: { left: chip.uses - chip.spent, spent: chip.spent } }
            : {}),
          ...bookOf(traitEntryOf(chip.key, true), chip.laterLevel),
        };
      });
  // Advancement (sr-5): the experience bar under Level, the prime bonus as an Abilities row, the title by the name.
  const advancement = advancementOf({
    xp: character.xp ?? null,
    level: character.level,
    xpTable: explaining.xpTable,
    klass: figures.klass,
    rulesSets,
    scores,
    shortName: short,
    title: titleOf(figures),
    // The kindred's and picked traits' xpBonus (pp-23, ⚑ B-3 ruled A): added in, a row each.
    xpBonuses: figures.xpBonuses,
  });
  const titleField = fieldDefs.find(
    (f) => !f.hidden && f.fill?.trim() === "title",
  );
  const titleKey = titleField ? `figure:${titleField.key}` : "figure:title";
  // A title typed in Edit, with the setting's own under it (#1846); null for the setting's.
  const givenTitle = titleOf({ filled: figures.filled, typed: {} });
  const titleRows =
    figures.typed.title === undefined || advancement.title === givenTitle
      ? null
      : typedRows(advancement.title, givenTitle ? { from: classAt, value: givenTitle } : null);
  if (advancement.experience)
    explained["explain:xpBonus"] = {
      title: "Experience bonus",
      lines: [
        ...(advancement.bonus
          ? [
              `Your ${advancement.bonus.reason.replace(/^prime /, "prime requisite ")} gives ${advancement.bonus.value} to the experience you earn.`,
            ]
          : []),
        // A row each for the kindred's and picked traits' bonus, named by its source (pp-23): "Stone kin: +10%".
        ...advancement.experience.parts.map((p) => `${p.source}: ${p.value}`),
      ],
    };
  // A spell's entry (its rules), as creation's First spells opens it.
  const spellEntry = (row: MagicRow): ValueEntry => ({
    key: `spell:${row.choice.id}`,
    name: row.choice.name,
    meta: row.choice.line,
    lead: "",
    headings: spellHeadings(row.choice, row.keys, character.level),
  });
  const race = entryCtx ? raceEntry(entryCtx, character.raceRef) : null;
  const klass = entryCtx ? classEntry(entryCtx, character.classRef) : null;
  const tap = (key: string, name: string, value: string | number) => ({
    onTap: () => setOpen(key),
    tapLabel: `${name} ${value}: how it's worked out`,
  });
  // Every field the Armour class and Attack boxes show leaves Details, each attack field and not only the first.
  const combatKeys = combatFieldKeys(fieldDefs);
  const saves = savesOf(figures.filled, rulesSets, figures.notes, figures.typed);
  const inSaveTiles = (f: FieldDefinition) =>
    saves.length > 0 &&
    (/^saves(\.|$)/.test(f.fill ?? "") || /^saves$/i.test(f.group ?? ""));
  // Languages is its own section (boxes): the languages field leaves its group.
  const languagesField = fieldDefs.find(
    (f) =>
      !f.hidden &&
      f.key.toLowerCase() === "languages" &&
      !abilityFields.has(f.key),
  );
  // Literacy is one line under the languages, in the pack's words for the level the character has (plan A2); a pack
  // with no literacy rule draws no line, and the figure stays a detail.
  const literacyField = fieldDefs.find(
    (f) =>
      !f.hidden &&
      (/\.literacy$/.test(f.fill?.trim() ?? "") || /^literacy$/i.test(f.key)),
  );
  // dec-13 C4: with no such rule, the literacy the character has, in the pack's words ("Reads and writes.", "Cannot
  // read."), is that line, and Literacy leaves Details: only for a text field holding words (the review of #910). A
  // checkbox or a number, or a pack with a rule whose level isn't matched, draws no line and keeps the Details line.
  const literacy = literacyField
    ? hasLiteracyRule(rulesSets)
      ? literacyLine(rulesSets, shown(literacyField.key))
      : literacyField.type === "text"
        ? literacySentence(values[literacyField.key])
        : ""
    : "";
  // The secondary skill (where the pack has one) is an Abilities row; the alignment a Traits row.
  const secondaryField = fieldDefs.find(
    (f) =>
      !f.hidden &&
      /^secondary[ _-]?skill/i.test(f.key + " " + f.label) &&
      !abilityFields.has(f.key),
  );
  const alignmentField = fieldDefs.find(
    (f) => f.key === ALIGNMENT_KEY && !f.hidden,
  );
  const rowOwned = (f: FieldDefinition) =>
    f === languagesField ||
    f === secondaryField ||
    f === alignmentField ||
    // Its sentence is drawn only inside Languages: with no Languages field, Literacy stays a Details line.
    (f === literacyField && literacy !== "" && languagesField !== undefined);
  // The class is the race and names none: no Race row rather than a guess (ruled 2026-10-29, B10).
  const raceRowLeftOut = (f: FieldDefinition) =>
    hideRace &&
    /^race$/i.test(f.key) &&
    (values[f.key] === undefined ||
      values[f.key] === null ||
      values[f.key] === "");
  // A figure the race qualifies shows it beside the number: "12 (+3 to the roll vs poison)".
  const noted: Record<string, unknown> = { ...values };
  for (const [key, note] of Object.entries(figures.fieldNotes))
    if (shown(key) !== "—") noted[key] = withNote(shown(key), note);
  const allSections = sheetSections(
    fieldDefs.filter(
      (f) =>
        !abilityFields.has(f.key) &&
        !combatKeys.has(f.key) &&
        !ownSection(f.fill ?? "") &&
        !inAdvancement(f.fill ?? "") &&
        !inMagic(f.fill ?? "") &&
        !inSaveTiles(f) &&
        !rowOwned(f) &&
        !raceRowLeftOut(f),
    ),
    noted,
    {
      includeHidden: showHidden,
      lookup: traitLookup(traitListsOf(setting?.all ?? [])),
    },
  );
  // The details from the kindred's tables (cs-1) lead Details and backstory, then the layout's own fields.
  const played = kindredOfCharacter(
    setting,
    character.raceRef,
    character.classRef,
  );
  const detailRows = played
    ? detailLines(
        detailsOf(character.fields),
        played.tables,
        played.physical,
        played.kindred.name,
      ).map((l) => ({
        key: `detail:${l.key}`,
        label: l.label,
        value: l.value as ReactNode,
      }))
    : [];
  const isSaves = (s: { name: string }) => /^saves?$/i.test(s.name.trim());
  const isAbilities = (s: { name: string }) =>
    /^abilities$/i.test(s.name.trim());
  const savesSections = sections(allSections).filter(isSaves);
  const abilitySections = sections(allSections).filter(isAbilities);
  const hiddenSection = allSections.find((s) => s.name === "Hidden fields");
  const ledgerRows = (rows: { key: string; label: string; value: string }[]) =>
    rows.map((r) => ({
      key: r.key,
      label: r.label,
      value: cellValue(r.key, r.label, commas(r.value)),
    }));
  // A layout group named Abilities sits under the Score tiles; with no scores to sit under, it reads as details.
  const detailFieldRows = sections(allSections)
    .filter(
      (s) =>
        !isSaves(s) &&
        (!isAbilities(s) || shownAbilities.length === 0) &&
        s.name !== "Hidden fields",
    )
    .flatMap((s) => s.rows);
  // A score's modifier under its tile (D; Design's answer 5, 2026-11-07): the first modifier its row gives, and "+0"
  // where it is nothing (tfr-3, 19 Nov 2026, which reversed dec-13 C15's "none"): a row of plain figures and words
  // only, or no row for that score, reads "+0" too (Francis, 29 Nov 2026). A setting with no modifier table at all
  // shows none (row C11). The breakdown names each.
  const kinds = columnKinds(rulesSets);
  const hasModifierTable = rulesSets.some(
    (r) =>
      !!r.abilityModifiers &&
      typeof r.abilityModifiers === "object" &&
      Object.keys(r.abilityModifiers).length > 0,
  );
  const modifierOf = (key: string): { shown: string; said: string } => {
    if (!hasModifierTable) return { shown: "", said: "" };
    const filled = figures.filled[`abilityModifiers.${key}`];
    const row: Record<string, unknown> =
      filled && typeof filled === "object" && !Array.isArray(filled)
        ? (filled as Record<string, unknown>)
        : {};
    const first = modifierCells(row, kinds).find(
      (c) => c.kind === "modifier" && typeof c.value === "number",
    );
    // A score that changes nothing reads "+0", on the Player tab and the full sheet's page alike (tfr-3; page M1), and
    // is heard with its first modifier column's words, as the others are ("+0 save bonus").
    if (!first) {
      const zero = Object.keys(row).find(
        (column) =>
          column !== "range" &&
          typeof row[column] === "number" &&
          (kinds[column] ?? "modifier") === "modifier",
      );
      const shownZero = signedNumber(0);
      return {
        shown: shownZero,
        said: zero ? `${shownZero} ${columnWords(zero)}` : shownZero,
      };
    }
    const shownMod = signedNumber(first.value as number);
    return {
      shown: shownMod,
      said: `${shownMod} ${columnWords(first.column)}`,
    };
  };
  const scoreValue = (k: string) => {
    const field = abilityField(k);
    return field
      ? shown(field.key)
      : scores[k] !== undefined
        ? String(scores[k])
        : "—";
  };
  const classSource = packOf("class", character.classRef) || null;
  const raceShown = figures.shownRace ?? raceName;
  // The class's and kindred's pack after their names, only when another pack has one of the same name (sn-1, plan dec-1 1d).
  const fromOf = (kind: "class" | "race", ref: string | null) => {
    const found =
      setting && ref
        ? entryByRef(setting.all, kind, ref)
        : undefined;
    return found && setting && entryCtx
      ? namesakeSource(
          entriesInPlay(setting.all),
          entryCtx.packName,
          setting.packs,
        )(found)
      : null;
  };

  // Who they are (A1): "<Title>, <Class> <level>, <Kindred>", in the pack's words; the title opens its breakdown, the
  // class and the kindred their entries (ct3-11). Without a class, the card line the GM's fields make.
  const identity: ReactNode[] = [];
  if (advancement.title) {
    identity.push(
      explained[titleKey] ? (
        <TapValue
          key="title"
          label={`${titleField?.label ?? "Title"} ${advancement.title}: how it's worked out`}
          onTap={() => setOpen(titleKey)}
        >
          {advancement.title}
        </TapValue>
      ) : (
        <span key="title">{advancement.title}</span>
      ),
    );
  }
  if (className) {
    identity.push(
      <span key="class">
        {klass ? (
          <TapValue
            label={`${klass.name}: open its entry`}
            onTap={() => setEntry(klass)}
          >
            {klass.name}
          </TapValue>
        ) : (
          className
        )}{" "}
        {character.level}
        <NameFrom from={fromOf("class", character.classRef)} />
      </span>,
    );
    if (race) {
      identity.push(
        <Fragment key="race">
          <TapValue
            label={`${race.name}: open its entry`}
            onTap={() => setEntry(race)}
          >
            {race.name}
          </TapValue>
          <NameFrom from={fromOf("race", character.raceRef)} />
        </Fragment>,
      );
    } else if (raceShown) identity.push(raceShown);
  } else if (character.classRef && setting) {
    // A class the setting rules don't have (retest 4 T8): said, never the bare line of a character with no class.
    identity.push("Class not in this campaign’s setting rules");
  } else {
    identity.push(
      commas(
        cardLine(
          fieldDefs,
          character.fields,
          character.level,
          traitLookup(traitListsOf(setting?.all ?? [])),
        ),
      ),
    );
  }
  // The left column (A1): nothing else.
  const leftColumn = (
    <div key="left" className="sheet__vitals">
      <div className="sheet__heading">
        {portrait}
        <div className="sheet__heading-text">
          <h1 className="sheet__name">{character.name}</h1>
          <p className="sheet__identity">
            {identity.map((part, n) => (
              <Fragment key={n}>
                {n > 0 && ", "}
                {part}
              </Fragment>
            ))}
          </p>
          {companyName && <p className="auth__meta">{companyName}</p>}
        </div>
      </div>
      {hpBox}
      <StatRow>
        <StatTile
          label={acField ? shortLabel(acField.label) : "ac"}
          value={acValue}
          caption={
            commas(
              acTyped === null
                ? acTileCaption(
                    worn,
                    figures.filled,
                    short,
                    figures.acDirection,
                    acOverride !== null,
                  )
                : "",
            ) || undefined
          }
          {...tap("explain:ac", "Armour class", acValue)}
        />
        <StatTile
          label={attackLabel.toLowerCase()}
          value={attackValue}
          caption={commas(attack.caption) || undefined}
          {...tap("explain:attack", attackLabel, attackValue)}
        />
      </StatRow>
      <p className="auth__meta vitals__hint">
        Tap a figure for where it comes from
      </p>
    </div>
  );

  // The level's figures for the Player screen, which draws them as frame P1 does (dec-13 C3, ps-8): the class beside the
  // level, the experience and its bar, the company. The sheet's own page keeps its form below.
  const levelFigures: LevelFigures = {
    className: className ?? "",
    level: character.level,
    experience: levelExperience(
      character.xp ?? null,
      character.level,
      explaining.xpTable,
    ),
    fraction: advancement.fraction,
    company: companyName,
    onOpen: () => setOpen("explain:level"),
    formSwitch,
  };
  const levelBlock = (
    <section
      key="level"
      className="sheet__section sheet__block"
      aria-label="Level"
    >
      <RowList>
        <ListRow
          title={`Level ${character.level}`}
          sub={
            levelExperience(
              character.xp ?? null,
              character.level,
              explaining.xpTable,
            ) || undefined
          }
          openLabel={`Level ${character.level}: how it's worked out`}
          onOpen={() => setOpen("explain:level")}
        />
      </RowList>
      {advancement.fraction !== null && (
        <span className="advancement__bar" aria-hidden="true">
          <span
            className="advancement__fill"
            style={{ inlineSize: `${Math.round(advancement.fraction * 100)}%` }}
          />
        </span>
      )}
      {formSwitch}
    </section>
  );
  // The Saves line with its d20 in the heading's own row (sv-1, sv-3; plan dec-13 C5), built from the rules set's
  // `rolls.save`; it replaces the rule's first sentence that sat here (A2). The tiles don't draw it again. The line ends
  // with an ⓘ that says the general rule once, and then no save's sheet says it (l5b-6); with no line or no rule, no ⓘ
  // and each sheet keeps the rule as before. The Player tab, the full sheet's page and the GM's view alike.
  const savesGeneral = savesGeneralRule(rulesSets);
  // What a save's sheet reads (FigureSheets.tsx `saveSheetInput`), shared with the Magic tab's Spell save (84-R1).
  const saveSheet = setting ? saveSheetInput(setting, character, figures) : null;
  const saveTiles = (across?: number) => (
    <SaveTiles
      saves={saves}
      {...(saveSheet ?? { rules: [], rulesSets, source: classSource })}
      {...(across ? { across } : {})}
      lineInHeading
    />
  );
  const savesBlock =
    saves.length > 0 ? (
      <SheetSection
        key="saves"
        label="Saves"
        labelLine={savesLine(rulesSets)}
        labelLineInfo={
          savesGeneral
            ? { label: "saves", onOpen: () => setSavesRuleOpen(true) }
            : null
        }
      >
        {savesGeneral && savesRuleOpen && (
          <SavesRuleSheet
            general={savesGeneral}
            source={figureSourceOf(setting, "saveRule", character.classRef)}
            onClose={() => setSavesRuleOpen(false)}
          />
        )}
        {saveTiles()}
      </SheetSection>
    ) : (
      savesSections.map((s) => (
        <SheetSection key="saves" label={s.name}>
          <DetailsLedger rows={ledgerRows(s.rows)} story="" />
        </SheetSection>
      ))
    );
  const scoreTiles = (across?: number) => (
    <ScoreRow
      {...(across ? { across } : {})}
      scores={shownAbilities.map((k) => {
        const modifier =
          scoreValue(k) === "—" ? { shown: "", said: "" } : modifierOf(k);
        return {
          key: k,
          name: abilityName(k).long,
          value: scoreValue(k),
          modifier: modifier.shown,
          modifierSaid: modifier.said,
        };
      })}
      onOpen={(k) => setOpen(k)}
    />
  );
  const scoresRest = abilitySections.map((s) => (
    <DetailsLedger key={s.name} rows={ledgerRows(s.rows)} story="" />
  ));
  const scoresBlock = shownAbilities.length > 0 && (
    // Six tiles in two rows of three: the pack's short name, the score, the plain modifier under. A score with a change
    // waiting for the GM keeps its old figure and its modifier and says nothing of the change, which the waiting line at
    // the top says: on the Player tab (page M1, frame M1g: Francis's fix of 19 Nov 2026; ⚑ 6 (c)) and on the full
    // sheet's page alike (of-3, ruled 2026-11-20).
    // The scores' line in the heading's row (sv-3; plan dec-13 C5): "Roll d20: your score or lower succeeds." from the
    // rules set's `rolls.abilityCheck`; a setting with no such check shows the heading alone.
    <SheetSection key="scores" label="Scores" labelLine={scoresLine(rulesSets)}>
      {scoreTiles()}
      {!hosted && (
        <p className="auth__meta">Tap a score for everything it changes</p>
      )}
      {scoresRest}
    </SheetSection>
  );
  // Movement (A2): two cards side by side, the speeds (a tap for the rest) and the load tier with its bar.
  const showLoad = !!load && load.mode !== "none" && !!setting?.encumbrance;
  // With the load, each card has its own heading (fx2-15, B19; frame 72-A1): "Movement" over the speed, the burden's
  // heading (the pack's word, else "Encumbrance") over the load, on the Player tab and the full sheet alike.
  // A speed card that opens how it's worked out: two boxes, in a fight and out of one (lsc-5; frames 91-P, 91-S2).
  const speedCard = speeds.length > 0 && (
    <button
      type="button"
      className="sheet__card sheet__card--tap"
      aria-label={`${speeds.map((r) => `${r.label} ${r.value}`).join(", ")}: how it's worked out`}
      onClick={() => setOpen(`movement:${speeds[0]!.key}`)}
    >
      <SpeedBoxes boxes={speedBoxes(speeds, movement.unit)} />
    </button>
  );
  const loadCard = showLoad && (
    <div className="sheet__card">
      <LoadSummary
        load={load!}
        rules={setting!.encumbrance!}
        from={setting!.encumbranceFrom ?? []}
        // The Player screen says the speed once, on the speed card (dec-13 C10): the load's "speed said once".
        speedOnce={!!hosted && speeds.length > 0}
        // A tap on the burden opens Load to read (#1885), or its levels by armour and with two bands (tfb-4, frame M2h).
        levelsPopUp
        popUp={
          loadThings && hasLoadSheet(load!)
            ? (close) => <LoadSheet load={load} rules={setting!.encumbrance!} things={loadThings} setting={setting!} onClose={close} />
            : undefined
        }
      />
    </div>
  );
  // With the load, each card has its own heading over it (fx2-15, B19; frame 72-A1): "Movement" over the speed, the
  // burden's heading (the pack's word, else "Encumbrance") over the load, on the Player tab and the full sheet alike;
  // each heading and its card a column, so a narrow full sheet stacks them in pairs.
  const movementBlock = (speeds.length > 0 || showLoad) && (
    <SheetSection key="movement" label="Movement" headingsInside={showLoad}>
      {showLoad ? (
        <div className="sheet__pair">
          {speedCard && (
            <div className="sheet__pair-col">
              <h2 className="sheet__label">Movement</h2>
              {speedCard}
            </div>
          )}
          <div className="sheet__pair-col">
            <h2 className="sheet__label">{setting!.encumbrance!.heading ?? BURDEN_HEADING}</h2>
            {loadCard}
          </div>
        </div>
      ) : (
        <div className="sheet__pair">{speedCard}</div>
      )}
    </SheetSection>
  );
  // The new Player tab's figures (#1834): one speed, out of a fight (else the only one there is), how it's worked out with
  // the other a tap away; what slows it, when the load does.
  const speedNow = speeds.find((r) => r.key !== "movement.combat") ?? speeds[0];
  const unladen = load && showLoad ? unladenSpeed(load, setting!.encumbrance!) : null;
  const slowedBy = load && speedNow && unladen !== null && unladen > (speedOf(load) ?? unladen) && speedNow.value === String(speedOf(load)) ? tierWords(load) || "Your load" : null;
  if (speedNow)
    explained[MOVEMENT_NOW] = {
      title: "Movement",
      lines: [...speedNow.lines, ...speeds.filter((r) => r !== speedNow).map((r) => `${r.label}: ${r.value}.`)],
    };
  const generalSaveRule = saveGeneralRule(rulesSets);
  const pageFigures: PageFigures = {
    scores: shownAbilities.length > 0 ? (across) => <>{scoreTiles(across)}{scoresRest}</> : null,
    scoresLine: scoresShortLine(rulesSets),
    saves: saves.length > 0 ? saveTiles : savesSections.length > 0 ? () => savesSections.map((s) => <DetailsLedger key={s.name} rows={ledgerRows(s.rows)} story="" />) : null,
    savesLine: savesShortLine(rulesSets),
    saveRule: generalSaveRule ? { line: savesLine(rulesSets), words: generalSaveRule, source: figureSourceOf(setting, "saveRule", character.classRef) } : null,
    setting,
    movement: speedNow ? { ...speedBoxes([speedNow], movement.unit)[0]!, heading: "Movement", slowed: slowedBy ? `${slowedBy}: down from ${unladen!.toLocaleString("en")}` : "", onOpen: () => setOpen(MOVEMENT_NOW) } : null,
    load: load && load.mode !== "none" && setting?.encumbrance ? { load, rules: setting.encumbrance } : null,
  };
  const languageNames =
    languagesField && shown(languagesField.key) !== "—"
      ? languageList(values[languagesField.key])
      : [];
  const languagesRead = languageNames.map((n) => ({
    key: n,
    entry: languagesField && entryCtx ? languageEntries(entryCtx, languagesField.key, n)[0] : undefined,
  }));
  const languagesBlock = languagesField && (
    <SheetSection key="languages" label={languagesField.label}>
      {languageNames.length === 0 ? (
        <p className="auth__meta">None written yet.</p>
      ) : (
        <LanguageBoxes
          languages={languagesRead.map(({ key, entry: found }) => ({
            key,
            name: found?.name ?? key,
            ...(found ? { onOpen: () => setEntry(found) } : {}),
          }))}
        />
      )}
      {literacy && <p className="auth__meta">{literacy}</p>}
    </SheetSection>
  );
  // The class's note on its skills under the heading: the full sheet's own page only. The Player screen has none
  // (ps-7, plan dec-13 row C5; plan test-feedback-2026-11-19 row A8): the skill's own sheet says it.
  const skillsNote = hosted ? "" : classSkillsNote(figures.klass);
  // The Skills line with its die in the heading's own row (tfs-2; plan test-feedback-2026-11-19 row C13, page M1),
  // built from the rules set's `rolls.skill` as the Saves line is from `rolls.save`; a setting with no such roll shows
  // the heading alone.
  const skillsBlock = skills.length > 0 && (
    <SheetSection key="skills" label="Skills" labelLine={skillsLine(rulesSets)}>
      {skillsNote && <p className="reading auth__meta">{skillsNote}</p>}
      <RowList dotted>
        {skills.map((s) => {
          const tag = s.byRace ? raceWord : s.raceNote || undefined;
          // ch-1 (frame P1 of december/14): the chevron, as the row opens the skill's sheet, and the die's glyph
          // beside the odds when the odds say which die (2-in-6 on a d6; a percentage on d100). A skill rolled the
          // target or higher on one die reads "5+ on", the glyph, "d6", the glyph inside the figure (tfs-3; row C14).
          const sides = s.chance?.sides;
          const target = targetFigure(s.shown, sides);
          return (
            <ListRow
              key={s.code}
              figure
              title={s.name}
              sub={tag}
              {...(target
                ? {
                    valueLead: <DieGlyph die={target.sides} size={16} />,
                    valueMarkAt: target.markAt,
                  }
                : sides !== undefined && isDieSize(sides)
                  ? { valueLead: <DieGlyph die={sides} size={16} /> }
                  : {})}
              value={target ? target.words : s.shown}
              // Heard as an ability's roll is (sitting C, F2): "5 or more on d6", from the same words (targetFigure).
              openLabel={`${s.name}${tag ? `, ${tag}` : ""} ${target ? target.said : s.shown}: where it comes from`}
              onOpen={() => setOpenSkill(s)}
            />
          );
        })}
      </RowList>
    </SheetSection>
  );
  function secondaryOpen(field: FieldDefinition): (() => void) | undefined {
    const found = entryCtx
      ? fieldEntries(entryCtx, field, values[field.key], fieldDefs)[0]
      : undefined;
    if (found) return () => setEntry(found);
    return explained[`figure:${field.key}`]
      ? () => setOpen(`figure:${field.key}`)
      : undefined;
  }
  // A worked-out figure the pack defines that no section shows (Design on #567, ⚑ 2): an Abilities row, its breakdown on
  // tap. Not the hit dice or a derived save (the plan took those off), nor a save's modifier ("<score> vs magic": off
  // the sheet since 2026-11-08; plan test-feedback-2026-11-19 row A7), nor what another section or tile already shows.
  const VITALS = new Set(["attack", "ac", "hp", "level", "title"]);
  const figureRows = filledRows
    .filter(
      (r) =>
        !abilities.includes(r.label) &&
        !ownSection(r.name) &&
        !inAdvancement(r.name) &&
        !inMagic(r.name),
    )
    .filter(
      (r) =>
        r.name !== "hitDice" &&
        !/^(saves|saveModifiers|abilityModifiers)(\.|$)/.test(r.name) &&
        !VITALS.has(r.name.toLowerCase()) &&
        !VITALS.has(r.label.toLowerCase()),
    )
    .filter((r) => r.value.trim() !== "" && r.value !== "—")
    .map((r) => ({
      key: `figure:${r.name}`,
      name: r.label,
      figure: commas(r.value),
      said: `${r.label} ${commas(r.value)}: how it's worked out`,
      onOpen: () => setOpen(`figure:${r.name}`),
    }));
  // The powers of the trait-list entries picked or rolled (07 entries[].abilities, G-213; retest 4 T9): an Abilities
  // row each, its uses in words (the dots are the Player screen's); one with uses named like a class or race power
  // stays with the class or race. Its spell resolves in any attached pack.
  const pickSteps = setting
    ? traitSteps(fieldDefs, traitListsOf(setting.all), {
        layout: layoutHints(setting.all),
        raceId: idsOfRef(setting.all, "race", character.raceRef),
        choices,
      })
    : [];
  const traitPowers = setting
    ? pickedTraitAbilities(
        pickSteps,
        isPlainRecord(character.fields) ? character.fields : {},
        new Set(
          limitedAbilities(figures.klass, figures.race, character.level).map(
            (a) => a.name,
          ),
        ),
      )
    : [];
  const traitPowerRows = traitPowers.map((p) => {
    const key = `trait-power:${p.list.id}:${p.entry.id}:${p.name}`;
    const spent = p.uses ? Math.min(p.uses.count, usesSpent[p.name] ?? 0) : 0;
    // Its uses in words, heard; on screen they are embers after the name (lsc-6 round 3; 91-F2).
    const usesSaid = p.uses
      ? spent > 0
        ? `${p.uses.count - spent} of ${p.uses.count} left`
        : usesWords(p.uses.count, p.uses.per)
      : "";
    // A spell id another pack has since renamed finds the new spell (A-D12, #364).
    const spell =
      p.spellId && setting
        ? resolveReplaced(setting.all, "spell", p.spellId)
        : undefined;
    const opened: ValueEntry = {
      key,
      name: p.name,
      meta: `${p.entry.name}, ${p.list.name}`,
      lead: p.note,
      ...(p.roll ? { roll: p.roll } : {}),
      ...(p.uses
        ? {
            uses: {
              left: p.uses.count - spent,
              spent,
              label: usesLabel(p.uses.per),
            },
          }
        : {}),
      headings: [
        ...(p.spellId
          ? [
              {
                label: "Casts",
                text: spell?.name ?? "A spell not in these setting rules",
              },
            ]
          : []),
      ],
    };
    // A power with a roll shows it alone in the place, its uses heard (plf-8, pfb-3), as a kindred's or class's.
    return {
      key,
      name: p.name,
      figure: "",
      said: saidWithRoll(p.name, p.roll, [usesSaid]),
      onOpen: () => setEntry(opened),
      ...(p.roll ? { roll: p.roll } : {}),
      ...(p.uses ? { uses: { left: p.uses.count - spent, spent } } : {}),
      ...bookOf(opened),
    };
  });
  // Abilities (A2): the class's abilities (and those from options), the experience bonus, the secondary skill.
  const abilityRows: FootRow[] = [
    ...traitRows(["class", "options"]),
    ...traitPowerRows,
    ...figureRows,
    ...(advancement.experience
      ? [
          {
            key: "xp-bonus",
            name: "Experience bonus",
            // One way to write a percentage (C1, sitting C): "+10%", as the bonus already reads. The whole bonus: the
            // prime requisite's and the kindred's and picked traits' added in (pp-23).
            figure: advancement.experience.value,
            said: `Experience bonus ${advancement.experience.value}: how it's worked out`,
            onOpen: () => setOpen("explain:xpBonus"),
          },
        ]
      : []),
    ...(secondaryField && shown(secondaryField.key) !== "—"
      ? [
          {
            key: "secondary",
            name: secondaryField.label,
            figure: shown(secondaryField.key),
            said: `${secondaryField.label} ${shown(secondaryField.key)}`,
            onOpen: secondaryOpen(secondaryField),
            ...bookOf(entryCtx && fieldEntries(entryCtx, secondaryField, values[secondaryField.key], fieldDefs)[0]),
          },
        ]
      : []),
  ];
  const alignmentValue = alignmentField ? shown(alignmentField.key) : "—";
  const alignmentEntry =
    alignmentField && entryCtx && alignmentValue !== "—"
      ? fieldEntries(
          entryCtx,
          alignmentField,
          values[alignmentField.key],
          fieldDefs,
        )[0]
      : undefined;
  const traitsRows: FootRow[] = [
    ...traitRows(["kindred"]),
    ...(alignmentField && alignmentValue !== "—"
      ? [
          {
            key: "alignment",
            name: alignmentField.label,
            figure: alignmentValue,
            said: `${alignmentField.label} ${alignmentValue}`,
            onOpen: alignmentEntry ? () => setEntry(alignmentEntry) : undefined,
          },
        ]
      : []),
  ];
  // A Details value picked from a trait list (#691; frames 64-A1, A4, A5): in Traits, the quiet label "Picked: <list
  // name>" over a chip per picked entry, each opening its own entry with its Counts line; the chip adds no word.
  const pickedGroups = entryCtx
    ? pickSteps.flatMap((step) => {
        const entries = fieldEntries(entryCtx, step.field, values[step.field.key], fieldDefs);
        return entries.length > 0 ? [{ id: `picked:${step.field.key}`, title: `Picked: ${step.list.name}`, entries }] : [];
      })
    : [];
  const pickedChips =
    pickedGroups.length > 0 ? (
      <TraitChips
        groups={pickedGroups.map((g) => ({
          id: g.id,
          title: g.title,
          chips: g.entries.map((e) => ({ key: e.key, name: e.name, uses: 0, drawback: false, laterLevel: null, label: e.name })),
        }))}
        onOpen={(key) => setEntry(pickedGroups.flatMap((g) => g.entries).find((e) => e.key === key) ?? null)}
      />
    ) : null;
  // On the Player tab a pinned ability or trait is in the right column's list (row P3; pg28-3, ⚑ 26): it leaves its
  // foot row's line, so each thing shows once; the row still opens every one, a pinned one with the Pinned mark.
  const pinnedHere = new Set(hosted && pins ? pins.names : []);
  // Every ability and trait the foot's rows hold, and each trait picked from a list (its "Picked:" chip, its Details
  // line): an entry of one of them is pinnable (euf-2; fx2-1 item 8, the picked one lacked the star). The patron has
  // none (B1).
  const pickedRows: PinnableRow[] = pickedGroups.flatMap((g) =>
    g.entries.map((e) => ({ key: `picked:${e.key}`, name: e.name, onOpen: () => setEntry(e) })),
  );
  const pinnableRows: PinnableRow[] = [
    ...[...abilityRows, ...traitsRows].map((r) => ({
      key: r.key,
      name: r.name,
      ...(r.onOpen ? { onOpen: r.onOpen } : {}),
      ...(r.roll ? { roll: r.roll } : {}),
    })),
    ...pickedRows,
  ];
  const pinnableNames = new Set(pinnableRows.map((r) => r.name));
  const footLine = (rows: readonly { name: string }[]) => {
    const left = rows.filter((r) => !pinnedHere.has(r.name));
    return left.length > 0 ? summaryLine(left.map((r) => r.name)) : "All pinned: they are in the list above";
  };
  const rowsOf = (rows: typeof abilityRows) => (
    <RowList dotted>
      {rows.map((r) => (
        <ListRow
          key={r.key}
          figure
          {...(pinnedHere.has(r.name) ? { lead: <PinnedMark /> } : {})}
          title={
            r.uses ? (
              // Its uses as plain embers 8 px after the name (lsc-6 round 3; 91-F1, 91-F2), as on the Player tab (91-E1).
              <span className="sheet-uses-name">
                {r.name}
                <Embers left={r.uses.left} spent={r.uses.spent} kind="plain" />
              </span>
            ) : (
              r.name
            )
          }
          {...(r.roll ? rollRowValue(r.roll) : { value: r.figure || undefined })}
          openLabel={pinnedHere.has(r.name) ? `${r.said}, pinned` : r.said}
          {...(r.onOpen ? { onOpen: r.onOpen } : {})}
        />
      ))}
    </RowList>
  );
  // On the Player tab a row with uses is in both places: its own row above with Use (dec-13 C12, frame P1), and the
  // foot's row with its embers, as frames 91-F1 and 91-F2 draw it (Francis, 18 Dec 2026, review of PR 1349; it ends
  // fix 9 of 19 Nov 2026's "each thing shows once" for these rows).
  const abilityFoot = abilityRows;
  const traitsFoot = traitsRows;
  const abilitiesBlock = abilityFoot.length > 0 && (
    <SheetSection
      key="abilities"
      label="Abilities"
      {...(hosted
        ? { row: true, summary: footLine(abilityFoot) }
        : {})}
    >
      {rowsOf(abilityFoot)}
    </SheetSection>
  );
  const traitsBlock = (traitsFoot.length > 0 || pickedChips) && (
    <SheetSection
      key="traits"
      label="Traits"
      {...(hosted
        ? { row: true, summary: footLine([...traitsFoot, ...pickedGroups.flatMap((g) => g.entries)]) }
        : {})}
    >
      {traitsFoot.length > 0 && rowsOf(traitsFoot)}
      {pickedChips}
      {!hosted && <p className="auth__meta">Tap a row for the full rule</p>}
    </SheetSection>
  );
  // The patron (December 1a; pt-7, the lead's "done properly"): its name opens its entry (the whole ladder); under it,
  // what it gives this character now: the holy symbol, the garb of every tier reached, the prayer, the strictures, the
  // swapped spells and a line for each mark reached. Only for a character with a patron an attached pack still has.
  const patron = setting ? patronInSetting(setting, character.creation) : null;
  const patronWords = patronWordsIn(setting ?? null, character.creation);
  const patronNames = {
    words: patronWords,
    spell: (id: string) =>
      entryByRef(setting?.all, "spell", id)
        ?.name,
    klass: (id: string) =>
      entryByRef(setting?.all, "class", id)
        ?.name,
  };
  // A patron whose pack is no longer attached is still named, from the character's own record (the review of #636).
  // One whose option is off is hidden instead, kept on the record (pt-9, 2026-11-12): no section at all.
  const patronHidden =
    !!setting &&
    !!patronKept(
      character.creation,
      setting.all.filter((e) => e.kind === "patron"),
    );
  const patronGone =
    !patron && !patronHidden && patronNameOf(character.creation)
      ? `${patronNameOf(character.creation)} (${NOT_ATTACHED})`
      : "";
  // The patron's name beside the section's heading opens its entry; under it the book's whole ladder (Francis, 2026-11-12).
  const openPatron = () => {
    if (!patron) return;
    const opened = patronEntry(
      patron,
      patronNames,
      entryCtx ? entryCtx.packName(patron.packId) : "",
    );
    setEntry({
      key: `patron:${patron.id}`,
      name: opened.name,
      meta: opened.meta,
      lead: opened.lead,
      description: opened.description,
      headings: opened.headings,
    });
  };
  const patronLadderBlock = patron ? (
    <PatronLadderView
      ladder={patronLadder(
        patron,
        topSpellLevel(slotsOf(figures.filled)),
        character.classRef ?? "",
        patronNames,
        classListOf(setting ?? { all: [] }, character),
      )}
    />
  ) : null;
  const patronBlock = patron ? (
    hosted ? (
      // Beside the Player screen (dec-13 C12): a row, the patron's name in its line; it opens the ladder, with the
      // patron's own entry one row away (nothing the sheet showed is lost).
      <SheetSection key="patron" label={patronWords.tile} row summary={patron.name}>
        <RowList>
          <ListRow
            title={patron.name}
            openLabel={`${patronWords.tile} ${patron.name}: open its entry`}
            onOpen={openPatron}
          />
        </RowList>
        {patronLadderBlock}
      </SheetSection>
    ) : (
      <SheetSection
        key="patron"
        label={patronWords.tile}
        labelAction={{
          text: patron.name,
          label: `${patronWords.tile} ${patron.name}: open its entry`,
          onTap: openPatron,
        }}
      >
        {patronLadderBlock}
      </SheetSection>
    )
  ) : patronGone ? (
    <SheetSection
      key="patron"
      label={patronWords.tile}
      {...(hosted ? { row: true, summary: patronGone } : {})}
    >
      <DetailsLedger
        rows={[{ key: "patron", label: patronWords.tile, value: patronGone }]}
        story=""
      />
    </SheetSection>
  ) : null;
  const magicTabs = magic
    ? magic.tabs.map((t) => ({
        title: t.title,
        count: t.rows.reduce((sum, r) => sum + r.times, 0),
      }))
    : [];
  const magicBlock = magic && (
    <SheetSection
      key="magic"
      label="Magic"
      summary={magicSummary(magicTabs)}
      {...(hosted ? { row: true } : {})}
    >
      <MagicBlock magic={magic} onOpen={(row) => setEntry(spellEntry(row))} />
    </SheetSection>
  );
  const detailsBlock = (
    <SheetSection key="details" label="Details and backstory">
      <DetailsLedger
        rows={[...detailRows, ...ledgerRows(detailFieldRows)]}
        story={character.backstory}
      />
      {hiddenSection && hiddenSection.rows.length > 0 && (
        <>
          <h3 className="sheet__group-title">{hiddenSection.name}</h3>
          <DetailsLedger rows={ledgerRows(hiddenSection.rows)} story="" />
        </>
      )}
    </SheetSection>
  );
  const rightColumn = [
    levelBlock,
    savesBlock,
    scoresBlock,
    movementBlock,
    languagesBlock,
    skillsBlock,
    abilitiesBlock,
    traitsBlock,
    patronBlock,
    magicBlock,
    detailsBlock,
    notes,
  ];
  const columns: ReactNode[][] = beside
    ? [rightColumn]
    : phone
      ? [[leftColumn, ...rightColumn]]
      : [[leftColumn], rightColumn];

  // The figure tapped, as the breakdown sheet (D: every pop-up on the sheet is a Sheet): the figure's parts, the
  // setting's words; a score's blurb and everything it changes (ruled 2026-10-26, 2026-10-29), with the full name.
  // Every figure's sheet the character sheet opens ends with its source line (sv-2a; plan dec-player-figure-sheet piece 1; plan
  // test-feedback-2026-11-19 rows A7 and H2), by the one rule the Player tab's own sheets use (`figureSourceOf`).
  const figureSource = (key: string): string | null => {
    const kind = key.slice(0, Math.max(0, key.indexOf(":")));
    const rest = key.slice(key.indexOf(":") + 1);
    const fill =
      kind === "figure"
        ? (fieldDefs.find((f) => f.key === rest)?.fill?.trim() ?? rest)
        : rest;
    return figureSourceOf(setting, fill, character.classRef);
  };
  const breakdown = (key: string) => {
    if (key === "explain:attack" && attack.rows.length > 0) {
      // Attack's breakdown (sr-8): the class figure, melee and missile, the to-hit row under descending AC.
      return (
        <BreakdownSheet
          title={attackLabel}
          figure={attackValue}
          figureHead
          rows={attack.rows.map((r) => ({
            label: commas(r.label),
            value: r.value,
          }))}
          toHit={attack.toHit}
          {...(attack.ending ? { ending: commas(attack.ending) } : {})}
          source={figureSource(key)}
          onClose={() => setOpen(null)}
        />
      );
    }
    if (explained[key]) {
      // Armour class and attack are figure sheets: the number in the head (the Figure head), so the title is the name
      // alone. A figure that is not a roll (Level, the Experience bonus, a movement speed, a field's figure, the title)
      // is not repeated: its pop-up starts with its sentence, "Level 2 Warden." (tfb-3, 2026-11-19; plan
      // test-feedback-2026-11-19 row C4; mockup december/26 frame M2e).
      const figure =
        key === "explain:ac"
          ? acValue
          : key === "explain:attack"
            ? attackValue
            : undefined;
      const figureHead = key === "explain:ac" || key === "explain:attack";
      const title =
        key === "explain:attack" ? attackLabel : explained[key].title;
      return (
        <BreakdownSheet
          title={title}
          figure={figure}
          figureHead={figureHead}
          {...(key === titleKey && titleRows ? { rows: titleRows } : { lines: explained[key].lines.map(commas) })}
          source={figureSource(key)}
          onClose={() => setOpen(null)}
        >
          {key === "explain:xpBonus" && (
            <PrimeXpTable
              bands={
                classEntryFound
                  ? primeXpBands(rulesSets, classEntryFound, scores)
                  : null
              }
            />
          )}
          {key === "explain:ac" && onClearAc && (
            <RowList>
              <ListRow
                title="Clear the AC set by hand"
                sub="The worked-out AC comes back. Undo from the toast"
                chevron={false}
                onOpen={() => {
                  setOpen(null);
                  onClearAc();
                }}
              />
            </RowList>
          )}
        </BreakdownSheet>
      );
    }
    // A score (sv-2a; plan dec-player-figure-sheet piece 2, mockup 14 frame P7b): under "Modifiers", each thing its row
    // changes, once, with what it gives, one that gives nothing still listed ("Open doors: no change."); then, with no
    // heading, the setting's words on the ability (its blurb, its note). What it affects ("Melee, doors") would name
    // the effects twice, so it shows only where the setting has no modifier table for the score.
    const blurb = abilityBlurb(rulesSets, key);
    const row = figures.filled[`abilityModifiers.${key}`];
    const score = scores[key];
    const effects = modifierEffects(
      rulesSets,
      key,
      typeof score === "number" ? score : null,
      row,
    );
    const affects = effects.length === 0 ? captionOf(key) : undefined;
    const others =
      effects.length === 0 && row === undefined
        ? filledRows.filter((r) => r.label === key).map((r) => r.value)
        : [];
    const rule = withoutRepeats([
      ...(blurb ? [blurb] : []),
      ...(affects ? [affects] : []),
      ...(noteOf(key) ? [noteOf(key)] : []),
      ...others,
    ]);
    // The source line, as on a save's sheet (the lead's ruling, P7b): the pack whose rules set gives this score's table or words.
    const ruleEntry = setting?.all.find(
      (e) =>
        e.kind === "rulesSet" &&
        !e.optionOff &&
        isPlainRecord(e.data) &&
        [e.data.abilityModifiers, e.data.abilityModifierNotes].some(
          (m) => isPlainRecord(m) && m[key] !== undefined,
        ),
    );
    const scoreSource =
      ruleEntry && entryCtx
        ? entryCtx.packName(ruleEntry.packId) || null
        : null;
    return (
      <BreakdownSheet
        title={abilityName(key).long}
        figure={scoreValue(key)}
        figureHead
        modifiers={effects.map(commas)}
        rule={rule.map(commas)}
        source={scoreSource}
        onClose={() => setOpen(null)}
      />
    );
  };

  // The Player tab's Details (frame P3, pib-3): a value from a pack list carries its entry (its name as the tap, then
  // the entry's own short line); who they are (the kindred, the class, the alignment) are lines of their own. The full
  // sheet's Details is as it was (psb-8).
  const detailEntry = (found: ValueEntry, name = found.name): DetailEntry => ({
    name,
    line: typeof found.lead === "string" ? found.lead : "",
    ...(found.rolled ? { rolled: found.rolled } : {}),
    open: () => setEntry(found),
  });
  // The Player tab's Details has no hit dice line (fx2-4, item 1; B9): a field that shows the filled hit dice is left
  // out, found by its `fill` alone, so a GM's own hit dice field typed by hand keeps its line. The full sheet's
  // "Details and backstory" keeps it.
  const fillsHitDice = (key: string) => fieldDefs.find((f) => f.key === key)?.fill?.split(".")[0] === "hitDice";
  const playerDetailRows = detailFieldRows.filter((r) => !fillsHitDice(r.key)).map((r): DetailRow => {
    const value = commas(r.value);
    const field = fieldDefs.find((f) => f.key === r.key);
    const entries =
      value !== "—" && field && entryCtx && !explained[`figure:${r.key}`]
        ? fieldEntries(entryCtx, field, values[field.key], fieldDefs)
        : [];
    const found = entries[0];
    const name = pickedName(entries, value);
    return found
      ? { key: r.key, label: r.label, value: name, entry: detailEntry(found, name) }
      : { key: r.key, label: r.label, value: cellValue(r.key, r.label, value), words: value };
  });
  const whoLine = (
    key: string,
    label: string,
    name: string,
    found: ValueEntry | null | undefined,
  ): DetailRow[] =>
    !name || name === "—"
      ? []
      : [
          found
            ? { key, label, value: found.name, entry: detailEntry(found) }
            : { key, label, value: name },
        ];
  const whoRows: DetailRow[] = [
    ...whoLine(
      "who:kindred",
      stepTitle(rulesSets, "race", STEP_TITLES.race),
      race?.name ?? raceShown ?? "",
      race,
    ),
    ...whoLine(
      "who:class",
      stepTitle(rulesSets, "class", STEP_TITLES.class),
      klass?.name ?? className ?? "",
      klass,
    ),
    ...(alignmentField
      ? whoLine(
          "who:alignment",
          alignmentField.label,
          alignmentValue,
          alignmentEntry,
        )
      : []),
  ];

  const pageCtx: EntryContext = entryCtx ?? { all: [], rulesSets, packName: () => "", scores, label: (k) => k, raceRef: null, classRef: null };
  const pagesOfDetails = (): DetailPages<ReactNode> => {
    const row = ({ key, label, value }: { key: string; label: string; value: string }) => {
      const words = commas(value);
      return { key, label, words, own: cellValue(key, label, words), figure: !!explained[`figure:${key}`] };
    };
    const written = (key: string, label: string, words: string) => ({ key, label, words, own: words });
    return detailPages<ReactNode>({
      ctx: pageCtx,
      fieldDefs,
      values,
      race: { label: stepTitle(rulesSets, "race", STEP_TITLES.race), name: raceShown ?? "" },
      klass: { label: stepTitle(rulesSets, "class", STEP_TITLES.class), name: className ?? "" },
      alignment: alignmentField ? { field: alignmentField, name: alignmentValue } : null,
      patron: { label: patronWords.tile, names: patronNames, found: patron, gone: patronGone },
      languages: languagesField
        ? {
            label: languagesField.label,
            value: shown(languagesField.key) === "—" ? "" : values[languagesField.key],
            literacy,
            more: moreLanguages(setting, character, fieldDefs, values, scores),
          }
        : null,
      fields: [
        ...(secondaryField ? [row({ key: secondaryField.key, label: secondaryField.label, value: shown(secondaryField.key) })] : []),
        ...detailFieldRows.filter((r) => !fillsHitDice(r.key)).map(row),
      ],
      own: [
        written("who:name", "Name", character.name),
        ...detailRows.map((r) => written(r.key, r.label, String(r.value))),
        written("who:party", "Party", companyName ?? ""),
        written("backstory", "Backstory", character.backstory ?? ""),
      ],
      hidden: (hiddenSection?.rows ?? []).map(row),
    });
  };

  // An entry's labelled lines, in its pop-up and on its page: its roll (plf-9; frame 53-2; a page draws its own), what is
  // left of its uses (on its page the marks can be tapped, 99-P36), the pack's, and after a Counts line the bonus hit points to take (pp-33; page 66, 66-A1).
  const entryHeadings = (
    of: ValueEntry,
    onPage: boolean,
    take: { onAsk: () => void; onClose: () => void },
  ): EntrySection[] =>
    withBonusTake<EntrySection>(
      [
        ...(!onPage && of.roll
          ? [
              {
                label: "Roll",
                content: <AbilityRollWords roll={of.roll} />,
                lineClass: ABILITY_ROLL_LINE,
              },
            ]
          : []),
        ...(of.uses
          ? [
              {
                label: of.uses.label,
                beside: true,
                content: (onPage && usesOnPage?.({ name: of.name, left: of.uses.left, spent: of.uses.spent })) || (
                  <Embers
                    left={of.uses.left}
                    spent={of.uses.spent}
                    kind="plain"
                    said={`${of.uses.left} of ${of.uses.left + of.uses.spent} left`}
                  />
                ),
              },
            ]
          : []),
        ...of.headings,
      ],
      bonusTake?.(of, { asking: false, onBack: () => undefined, ...take }),
    );

  // The new Player tab's Skills and Abilities (#1838; 99-P8 to P11). Abilities: what is gained, the setting's own
  // figures, then what comes at a later level. The alignment is a detail (#1839).
  const skillPages = skills.map((skill): BookPage => ({
    id: skill.code,
    name: skill.name,
    kind: "skill",
    pinKeys: [skill.code, ...(skill.hides ?? []).map((h) => h.code)],
    later: false,
    page: () => (
      <SkillPage
        skill={skill}
        roll={skillRoll(skill.code)}
        classAt={classAt}
        raceWord={stepTitle(rulesSets, "race", STEP_TITLES.race)}
        expertise={expertiseOf(skill)}
        source={skill.group === "class" ? classSource : figureSourceOf(setting, "skills", character.classRef)}
      />
    ),
  }));
  const abilityRowsInBook = [
    ...abilityRows,
    ...traitsRows.filter((r) => r.key !== "alignment"),
    ...pickedGroups.flatMap((g) => g.entries.map((e): FootRow => ({ key: `picked:${e.key}`, name: e.name, figure: "", said: e.name, ...bookOf(e) }))),
    ...itemPowers.map((p): FootRow => ({ key: `item-power:${p.name}`, name: p.name, figure: "", said: p.name, ...bookOf(itemPowerEntry(p, usesSpent)) })),
  ];
  // 0 gained, 1 worked out, then the later ones by their level (always 2 or more).
  const placeInBook = (r: FootRow) => (!r.book ? 1 : (r.book.later ?? 0));
  const abilityPages = [...abilityRowsInBook]
    .sort((a, b) => placeInBook(a) - placeInBook(b))
    .map((r): BookPage => {
      const { book } = r;
      const key = r.key === "xp-bonus" ? "explain:xpBonus" : r.key === "secondary" && secondaryField ? `figure:${secondaryField.key}` : r.key;
      return {
        id: r.key,
        name: r.name,
        kind: "trait",
        pinKeys: [r.name],
        later: !!book && book.later !== null,
        page: () =>
          book ? (
            <EntryPage
              entry={book.entry}
              headings={entryHeadings(book.entry, true, { onAsk: () => setAskingBonus({ entry: book.entry, inBook: true }), onClose: () => undefined })}
              later={book.later}
              db={linksFrom.db}
              campaignId={linksFrom.campaignId}
              tableOf={setting ? tablesOf(setting.all, book.entry.packId ?? null) : undefined}
              onChip={(id) => entryCtx && setEntry(classEntry(entryCtx, id))}
            />
          ) : (
            <FigurePage figure={r.figure} lines={(explained[key]?.lines ?? []).map(commas)} source={explained[key] ? figureSource(key) : null}>
              {key === "explain:xpBonus" && <PrimeXpTable bands={classEntryFound ? primeXpBands(rulesSets, classEntryFound, scores) : null} />}
            </FigurePage>
          ),
      };
    });

  // Hosted (dec-13 C1): the same blocks, placed by the Player screen; the sheets they open stay here.
  const body = hosted ? (
    hosted({
      level: levelFigures,
      saves: savesBlock,
      scores: scoresBlock,
      movement: movementBlock,
      figures: pageFigures,
      languages: languagesBlock,
      skills: skillsBlock,
      details: {
        rows: playerDetailRows,
        who: whoRows,
        tables: detailRows,
        story: character.backstory ?? "",
        hidden:
          hiddenSection && hiddenSection.rows.length > 0
            ? {
                label: hiddenSection.name,
                rows: ledgerRows(hiddenSection.rows),
              }
            : null,
      },
      rest: [abilitiesBlock, traitsBlock, patronBlock, magicBlock, notes],
      pinnable: pinnableRows,
      pinned: {
        skills,
      },
      detailPages: pagesOfDetails,
      books: { skills: skillPages, abilities: abilityPages },
      wholeEntry: (kind, of) => wholeEntry(pageCtx, className ?? "", kind, of),
    })
  ) : (
    <>
      {changeLines}
      <div className="sheet__layout">
        <div
          className={
            columns.length > 1
              ? "sheet__columns sheet__columns--split"
              : "sheet__columns"
          }
        >
          {columns.map((column, n) => (
            <div key={n} className="sheet__column">
              {column}
            </div>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      {body}
      {entry?.spread ? (
        // A class's or kindred's spread, on one page (FX2-11a; 72-B6, B6b, P3; #2118): its own level's row bold.
        <SpreadEntry
          db={linksFrom.db}
          campaignId={linksFrom.campaignId}
          name={entry.name}
          spread={entry.spread}
          level={character.level}
          onClose={() => setEntry(null)}
        />
      ) : entry && (
        // The entry, to read (ct3-11): the creation step's entry, without its Pick; an open class's chip opens that class.
        <LinkedEntry
          db={linksFrom.db}
          campaignId={linksFrom.campaignId}
          home={entry.packId ?? null}
          tableOf={setting ? tablesOf(setting.all, entry.packId ?? null) : undefined}
          name={entry.name}
          meta={entry.meta}
          lead={entry.lead}
          description={entry.description}
          // An ability's roll (plf-9; frame 53-2): one labelled line, "Roll", between its words and "From".
          headings={entryHeadings(entry, false, {
            onAsk: () => {
              setAskingBonus({ entry, inBook: false });
              setEntry(null);
            },
            onClose: () => setEntry(null),
          })}
          onChip={(id) => entryCtx && setEntry(classEntry(entryCtx, id))}
          onClose={() => setEntry(null)}
          asSheet
          // On the Player tab an ability's or a trait's entry carries the Pin star beside ✕ (row P4; page 26's fix 1),
          // and a pinned one's ends with the moves, "Order in At hand" (pg28-7; fx2-1 item 4, frame 72-B1).
          {...(pins && pinnableNames.has(entry.name) ? { headAction: pins.star(entry.name) } : {})}
          {...(pins && pinnedHere.has(entry.name)
            ? { extra: pins.moves(entry.name, [...pinnableNames]) }
            : {})}
        />
      )}
      {askingBonus &&
        bonusTake?.(askingBonus.entry, {
          asking: true,
          onAsk: () => undefined,
          onBack: () => {
            // Asked from its page, the book is still open under this.
            if (!askingBonus.inBook) setEntry(askingBonus.entry);
            setAskingBonus(null);
          },
          onClose: () => setAskingBonus(null),
        })}
      {open && breakdown(open)}
      {openSkill && (
        <SkillSheet
          skill={openSkill}
          roll={skillRoll(openSkill.code)}
          classAt={classAt}
          source={classSource}
          expertise={expertiseOf(openSkill)}
          {...(onMovePoints && expertiseOf(openSkill)
            ? {
                onMovePoints: () => {
                  setOpenSkill(null);
                  onMovePoints();
                },
              }
            : {})}
          onClose={() => setOpenSkill(null)}
        />
      )}
    </>
  );
}

/**
 * The sections a layout's groups make. The Combat and Advancement groups have no block of their own any more: what
 * the sheet shows elsewhere (AC, the attack, movement, the title, the bonus) is already left out of them, so what's
 * left (a typed weapon proficiencies field) reads as a detail.
 */
function sections<T extends { name: string }>(all: readonly T[]): T[] {
  return [...all];
}

/** Figures worked from both the class and the rules set: the class's figure, read with the rules set's table or style. */
const FROM_CLASS_AND_RULES = new Set(["attack"]);

/**
 * The pack a figure's sheet names in its source line (sv-2a; plan test-feedback-2026-11-19 rows A7 and H2), on the
 * full sheet and the Player tab's own Armour class and Attack sheets alike. `fill` is the figure's fill ("attack",
 * "ac", "movement.walk", "saveModifiers.spell-ward"). A figure worked from both the class and the rules set (Attack)
 * names the class's pack (H2, Francis: "Class's pack", 2026-11-19); one the rules set alone gives (a save's modifier, a
 * movement mode) names the rules set's pack; anything else the class's pack. Null when no pack is known.
 */
export function figureSourceOf(
  setting: Pick<CampaignSetting, "all" | "packs"> | null,
  fill: string,
  classRef: string | null,
): string | null {
  if (!setting) return null;
  const packName = (id: string) => {
    const pack = setting.packs.find((p) => p.packId === id);
    return pack?.shortName ?? pack?.name ?? "";
  };
  const classEntry = classRef
    ? entryByRef(setting.all, "class", classRef)
    : undefined;
  const fromClass = classEntry ? packName(classEntry.packId) : "";
  const head = fill.split(".")[0] ?? "";
  const rulesEntry = head
    ? setting.all.find(
        (e) =>
          e.kind === "rulesSet" &&
          !e.optionOff &&
          isPlainRecord(e.data) &&
          e.data[head] !== undefined,
      )
    : undefined;
  const fromRules = rulesEntry ? packName(rulesEntry.packId) : "";
  if (FROM_CLASS_AND_RULES.has(head)) return fromClass || fromRules || null;
  return fromRules || fromClass || null;
}

/** The first sentence of a rule's text ("Roll d20, equal or over the number."). */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const end = trimmed.search(/[.!?](\s|$)/);
  return end < 0 ? `${trimmed}.` : trimmed.slice(0, end + 1);
}

/**
 * The literacy a character has, as the line under the languages when the pack gives no literacy rule (dec-13 C4): the
 * pack's own word for it as a sentence ("Reads and writes." from "Reads and writes"); '' when nothing is written.
 */
export function literacySentence(value: unknown): string {
  // Words only: a checkbox's true or a number is no sentence (the review of #910).
  if (typeof value !== "string") return "";
  const words = value.trim();
  if (!words || words === "—" || !/\p{L}/u.test(words)) return "";
  const capital = words.charAt(0).toUpperCase() + words.slice(1);
  return /[.!?]$/.test(capital) ? capital : `${capital}.`;
}

/** Whether the pack has a literacy rule (a rules set's `literacyNote`): then only its words make the line. */
export function hasLiteracyRule(
  rulesSets: readonly Record<string, unknown>[],
): boolean {
  return rulesSets.some((rules) => rules.literacyNote !== undefined);
}

/**
 * Literacy's one line under the languages (plan A2), in the pack's words: the rules set's `literacyNote` for the level
 * the character has ("Literacy: Literate, reads and writes the languages above."), or its one text; '' when the
 * character has no level written or the pack has no literacy rule (no app wording).
 */
export function literacyLine(
  rulesSets: readonly Record<string, unknown>[],
  value: string,
): string {
  if (!value || value === "—") return "";
  let note: unknown;
  for (const rules of [...rulesSets].reverse()) {
    if (rules.literacyNote !== undefined) {
      note = rules.literacyNote;
      break;
    }
  }
  let words = "";
  if (isPlainRecord(note)) {
    const found = Object.entries(note).find(
      ([k, v]) =>
        k.trim().toLowerCase() === value.trim().toLowerCase() &&
        typeof v === "string",
    );
    words = found ? String(found[1]).trim() : "";
  } else if (typeof note === "string") words = note.trim();
  if (!words) return "";
  const sentence = firstSentence(words);
  return `Literacy: ${value}, ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`;
}
