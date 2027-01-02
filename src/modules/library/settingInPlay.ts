// The setting in play (arch2-10; docs/specs/setting-in-play.md): the one module that answers "what rules apply to this
// campaign". Built once from the attached packs, their entries (the calendars already added) and the campaign's
// settings, all held in memory: it reads no database, no device store and no clock. Its answer is the setting the
// screens read (`CampaignSetting`), and with it the settled choices (cross-pack keys included), the attached packs
// (lookup by any of a pack's ids, each pack's gate with its required packs' groups; ap4-3) and the rule sources,
// complete (supplement and joined picks included).
//   Loading, the device's copy and the cache stay in the app (src/app/campaignSetting.ts; ap4-4), which hands the rows
// it loaded to `settingInPlay`.
//   Every entry passes the shared option reader once here (optionGate.ts, of-3, of-9, of-10): its fields as the
// campaign's options make them, and a mark (`optionOff`) on those an option switches off, which every list leaves out.
import { ruleGroupPicksOf } from '../../core/campaignSettings.ts';
import { readChargeRules, type ChargeRules } from '../inventory/charges.ts';
import { combineEncumbrance, suitsOf, type EncumbranceRules } from '../inventory/encumbrance.ts';
import { nameLevels } from '../inventory/burdenWords.ts';
import { attachedPacksOf, ruleSourcesOf, type AttachedPacks } from './attachedPacks.ts';
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { isAllowedKey, partKey, pickKey } from './campaignAllowed.ts';
import { fieldsFor, fieldsOff, optionGate, withAbilitiesInPlay, type FieldFor } from './optionGate.ts';
import { rulesInPlay } from './rulesSetRead.ts';
import { applyPatches, patchesInPlay, readPatches, type Patch } from './patches.ts';
import { ruleGroupsOf, type RuleGroup, type RuleSource } from './ruleGroups.ts';
import { withClassReach } from './raceReach.ts';
import { raceByOption, withOptionalAbilities, withRaceOptions } from './raceOptions.ts';
import { choicesWithPackKeys, choiceWords } from './settingChoices.ts';
import { entryKey, resolveStack, stackOrder, type ResolvedEntry } from './stack.ts';
import { partOff } from './supplementParts.ts';
import { pickOff } from './supplementGroups.ts';
import { withFacesMarked } from './itemFace.ts';
import { titledData } from './sourceTitles.ts';

// The module's whole interface in one place: the readers it settles the choices with, and the attached packs' value.
export { attachedPacksOf, ruleSourcesOf, type AttachedPacks, type RuleSourcePack } from './attachedPacks.ts';
export { choiceInPlay, choicesIfStored, choicesInPlay, choicesWithPackKeys, choiceWords, groupChoice, packChoiceOf, ruleChoiceKeys, settledChoices, withPackChoices } from './settingChoices.ts';

export interface CampaignSetting {
  packs: CampaignPack[];
  /**
   * Every entry after stacking (one per kind and id: the winner): classes, races and options for creation. Each with
   * its fields as the campaign's options make them; one an option switches off is marked `optionOff` (kept, so what a
   * character already has still reads; every list keeps only `entriesInPlay`).
   */
  all: ResolvedEntry[];
  /**
   * The trait lists as in `all`, but with every entry's abilities, those whose option isn't in force kept: what a
   * homebrew copy of a list is built from, since the copy wins in the stack and a power left out of it would be lost
   * for good (hard rule 4). Absent in fixtures built by hand: read as `all`.
   */
  traitListsInFull?: ResolvedEntry[];
  /**
   * Every attached pack's own copy of every entry, before stacking, in each pack's order (#560): what a pack's own
   * lists are built from (its pick lists, parts and chapters; `ownEntriesOf`), so a copy that loses the stack to another
   * pack's copy of the same id stays in its own pack's list. The stack's winner as in `all`; a losing copy as the
   * campaign plays it (its byOption, the patches, its gate's mark, a race's optional abilities, no ability whose option is
   * off, titled). Absent in fixtures built by hand: read as `all`.
   */
  ownEntries?: ResolvedEntry[];
  /**
   * Every attached pack's copy of every XP table, not stacked, each with its pack (cs-13, dec-10 X1), as the campaign
   * plays it (its byOption, the patches, `optionOff`, as in `all`): a class reads its own pack's table, else the
   * nearest pack's below it, never the stack's winner (startingXp.ts classXpTable). Absent in fixtures built by
   * hand: read as none.
   */
  xpTables?: ResolvedEntry[];
  /**
   * The kindreds after stacking (one per id: the copy the stack keeps) with their fields as the pack wrote them, before
   * any option is read (kindred abilities line, ka-2): the rule row's line compares them under each choice
   * (kindredLines.ts `kindredsOf`). Absent in fixtures built by hand: read as none, and no row has a line.
   */
  racesAsWritten?: ResolvedEntry[];
  /** The rules sets in play with their optional rules applied, lowest in the stack first; one an option switches off is left out (#936). */
  rulesSets: Record<string, unknown>[];
  /**
   * The same rules sets, in the same order, each with its pack; here one an option switches off stays, marked
   * `optionOff`, so a reader leaves it out itself (encounterRulesOf.ts, usePartyXp.ts `xpPackName`). Absent in
   * fixtures built by hand: read as none.
   */
  rulesSetsByPack?: { packId: string; optionOff?: string; rules: Record<string, unknown> }[];
  /** The campaign's items after stacking (one per id: the winner), marked as in `all`. */
  items: ResolvedEntry[];
  encumbrance: EncumbranceRules;
  /** The names of the setting rules that give encumbrance data, top first ("From your setting: …"). */
  encumbranceFrom: string[];
  /** magicItems.charges: whether charges are hidden, the dice per kind, the rechargeable default. */
  charges: ChargeRules;
  /** Item categories' friendly names and order (rulesSets[].itemCategories), by id; higher packs win. */
  itemCategories: Map<string, { name: string; order: number }>;
  /** The item categories the rules sets mark `unencumbering: true` (07): tiny things (sr-9). Absent: none. */
  tinyCategories?: ReadonlySet<string>;
  /** The calendar (07 `calendars`) of the highest pack that has one; null without one. */
  calendar: Record<string, unknown> | null;
  /**
   * The `ruleKey` groups (07: one choice per group, built 2026-11-02), top of the stack first in each: which pack's
   * rule counts for each topic, the GM's pick or the pack on top.
   */
  ruleGroups: RuleGroup[];
  /** The sheet fields (by key) whose option is off (of-9): hidden on every screen, their values kept. */
  fieldsOff?: ReadonlySet<string>;
  /** The sheet fields only some classes or kindreds are asked (cs-3, `forClasses` / `forRaces`), by key; optionGate.ts fieldsOffFor. */
  fieldsFor?: ReadonlyMap<string, FieldFor>;
  /**
   * The attached packs' patches whose choices are in play (of-13, bq3-17): applied to every entry in `all` and
   * `items` already; the Pack applies them again to a carried line's own copy of its item (`lineInPlay`).
   */
  patches: Patch[];
  /** Set when the device's stored copy served offline: when it was saved (see PacksAndEntries.asOf). */
  asOf?: string;
  /**
   * The settled choices (spec setting-in-play): every option's choice in play by its id, and each attached pack's own
   * option also under its pack's keys (`packChoiceKey`, cl-1), as every entry of `all` was read. Always present: a
   * fixture goes through `settingInPlay` too (#969).
   */
  choices: Readonly<Record<string, string>>;
  /** The attached packs as one value (ap4-3): lookup by any of a pack's ids, each pack's gate. */
  attached: AttachedPacks;
  /**
   * The rule sources, complete (one builder, `ruleSourcesOf`): each attached pack's optional rules, its stored choices
   * and presets, and for a pack with parts its supplement with the joined picks (cl-2), top of the stack first; an
   * option extending another pack's joins its base's (of-1). `ruleGroups` is read from them.
   */
  ruleSources: RuleSource[];
}

/** The setting as the module builds it: every answer present. */
export type SettingInPlay = CampaignSetting & Required<Pick<CampaignSetting, 'ownEntries'>>;

/**
 * A pack's own entries, before stacking (#560): what its pick lists, parts and chapters are built from, so a member
 * another pack's copy of the same id beats in the stack stays in its own list (`CampaignSetting.ownEntries`).
 */
export const ownEntriesOf = (setting: Pick<CampaignSetting, 'all' | 'ownEntries'> | null | undefined, packId: string): ResolvedEntry[] =>
  (setting?.ownEntries ?? setting?.all ?? []).filter((e) => e.packId === packId);

// The lookup by kind and id (arch2-7, SP5 #843): the id itself, then the entry whose `replaces` names it, so a renamed
// entry is found by its old id on every screen. `ofKindByRef` for a list of one kind whose entries carry no kind;
// `idsOfEntry` and `idsOfRef` for matching a pack's list of ids, never for finding an entry.
export { entryByRef, idsOfEntry, idsOfRef, ofKindByRef } from './stack.ts';


/** One pack's own copy of an entry: its pack, kind and id (another pack's copy of the same id is another). */
const ownKey = (e: { packId: string; kind: string; packEntryId: string }) => `${e.packId}|${entryKey(e)}`;

/**
 * The book view (ap4-1, X3): the campaign's entries that exist in play, each with its fields as the pack wrote them, for
 * the screens that show the book (the GM reference, the rules browser in a campaign). Every attached pack's copy is
 * kept, so a screen can show each pack's own; which entries exist comes from the setting in play itself: the same part
 * and pick-many gate, the same settled choices (cross-pack keys included) and the same patches as every other screen.
 * An entry kept, marked removed (#316), is no longer the pack's: listed nowhere.
 */
export function bookView<T extends CampaignEntry>(packs: CampaignPack[], entries: readonly T[]): T[] {
  const current = entries.filter((e) => !e.removed);
  // Each pack's own copy as the campaign plays it (#560): off when its gate, an option or a patch keeps it out.
  const off = new Set(settingInPlay(packs, current, null).ownEntries.filter((e) => e.optionOff).map(ownKey));
  return current.filter((e) => !off.has(ownKey(e)));
}

/** The kinds that say whether a rules set counts: itself, the optional rules, and the patches that may take it away. */
const SAYS_IF_IN_FORCE: ReadonlySet<string> = new Set(['rulesSet', 'option', 'patch']);

/**
 * A campaign's entries as read, less the rules sets that give it nothing (one an option switches off, a part not allowed,
 * one a pack no longer has; #2048): for a screen that reads the raw entries for something else and a rules set beside
 * them (a coin's word, a category's), and has no setting in play. The setting in play's own answer (`bookView`), asked of
 * the few kinds that decide it: of a rules set two packs hold, every copy in force stays, as in `bookView`.
 */
export function withRulesSetsInForce<T extends CampaignEntry>(packs: CampaignPack[], entries: readonly T[]): T[] {
  const inForce = new Set(bookView(packs, entries.filter((e) => SAYS_IF_IN_FORCE.has(e.kind))));
  return entries.filter((e) => e.kind !== 'rulesSet' || inForce.has(e));
}

/**
 * Every pack's own rules sets, reference panels and tables as the campaign plays them, one an option switches off marked
 * and kept: what a link to a rule is looked up and drawn from (#2373). Asked, as above, of the few kinds that decide it.
 */
export const rulePanelsInPlay = (packs: CampaignPack[], entries: readonly CampaignEntry[]): ResolvedEntry[] =>
  settingInPlay(packs, entries.filter((e) => !e.removed && (e.kind === 'gmReferencePanel' || e.kind === 'table' || SAYS_IF_IN_FORCE.has(e.kind))), null).ownEntries;

/**
 * The setting in play: a campaign's setting rules from its packs and entries (the calendars already added) and its
 * settings, all held in memory (the app's loadCampaignSetting hands them in), so every screen, test and the options
 * audit against the real packs read a stack the same way. With the setting, the settled choices, the attached packs
 * and the rule sources (spec setting-in-play).
 */
export function settingInPlay(packs: CampaignPack[], sent: CampaignEntry[], settings: Record<string, unknown> | null): SettingInPlay {
  // An item sent as its face is marked first, before anything below is laid over its data (hard rule 5).
  const entries = withFacesMarked(sent);
  // The campaign's allowed parts and pick-many members (campaignAllowed.ts; sp-8, sp-11, sp-3): one gate per pack, since
  // part and member ids are each pack's own. An entry its gate keeps out is marked off below, with the reserved key that
  // keeps it out ("$part:<id>", "$pick:<id>"), and kept, so a character who has it still reads it (sp-5). A copy kept
  // out never wins the stack over another pack's copy in play: an entry not allowed doesn't exist in the campaign (sp-8).
  // A pack's gate reads its own groups, then those of the packs it requires (cl-2).
  const attached = attachedPacksOf(packs);
  const keptOut = (entry: CampaignEntry): string => {
    const gate = attached.gate(entry.packId);
    const part = partOff(entry.data, gate);
    if (part) return partKey(part);
    return pickOff(entry, gate) ? pickKey(entry.packEntryId) : '';
  };
  const allowedKeys = new Set(entries.filter((e) => !keptOut(e)).map(entryKey));
  const stackable = entries.filter((e) => e.kind === 'option' || e.kind === 'patch' || !keptOut(e) || !allowedKeys.has(entryKey(e)));
  const stacked = resolveStack(stackable, packs.map((p) => ({ id: p.id, packId: p.packId, name: p.name, priority: p.priority, kind: p.kind, overrides: p.overrides })));
  // Each pack's own option also under its pack's key, for a cross-pack key (cl-1).
  const choices = choicesWithPackKeys({ all: stacked, packs });
  // The race as it is in play: its `byOption` for the campaign's choices (cs-5, bq2-1), then the patches (below), then
  // its optional abilities when their option is on (07 Races). Then every class's raceMaxLevels merged into the races'
  // classMaxLevels (pg-2), so a choice that lifts a race's limits stays lifted: the one place race limits are read from
  // (classLimits.ts).
  // Every other entry: the shared option reader (of-3): its fields now, and a mark when an option switches it off.
  // Then the attached packs' patches in play (of-13, bq3-17): after the entry's own byOption, on every pack's
  // entries (the winning copy included), each figure changed named for the breakdown; a patch that removes the
  // entry marks it off like an option does, with the choice's words ("Off · Bronze").
  const order = stackOrder(packs);
  // A patch in a part the campaign doesn't allow applies nowhere (sp-8), whatever its choice.
  const patches = patchesInPlay(readPatches(stacked.filter((e) => e.kind !== 'patch' || !keptOut(e)), order), choices);
  const label = (spec: string) => choiceWords(stacked, spec);
  const inPlayOf = <T extends ResolvedEntry>(entry: T): T => {
    const { inPlay, offBy, data: gatedData } = optionGate(entry, choices);
    // A race's own byOption has its own reader (raceOptions.ts): read here, before the patches, as every entry's is.
    const data = entry.kind === 'race' ? raceByOption(gatedData, choices) : gatedData;
    // Kept out by its part or its pick-many group: marked off, with no "Off: …" words (a carried line reads them; the
    // screens that say "Not in this campaign" are spec C's C05 and C07).
    const notAllowed = keptOut(entry);
    const patched = entry.kind === 'option' || entry.kind === 'patch' ? null : applyPatches({ kind: entry.kind, packEntryId: entry.packEntryId, data }, patches, label);
    const off = notAllowed ? '' : inPlay ? (patched?.removedBy ?? '') : offBy;
    if (!off && !notAllowed && data === entry.data && (!patched || patched.lines.length === 0)) return entry;
    return {
      ...entry,
      data: patched?.data ?? data,
      ...(notAllowed ? { optionOff: notAllowed } : off ? { optionOff: off, offLabel: `Off: ${label(off)}` } : {}),
      ...(patched && patched.lines.length > 0 ? { patched: patched.lines } : {}),
    };
  };
  const gated = stacked.map(inPlayOf);
  // Every source names its book, never a code (07 meta.sourceTitles, G-212; retest 4 T6): titled once here, so every
  // screen that prints an entry's source prints the title.
  const titlesOf = new Map(packs.map((p) => [p.packId, p.sourceTitles ?? {}]));
  // Then each class's, kindred's and trait-list entry's abilities whose option isn't in force are left out (plf-11): the
  // one rule every list of abilities reads, after a race's optional abilities have joined it.
  const titled = <T extends ResolvedEntry>(entry: T): T => {
    const data = titledData(entry.data, titlesOf.get(entry.packId) ?? {});
    return data === entry.data ? entry : { ...entry, data };
  };
  const inFull = withClassReach(withRaceOptions(gated, choices, withOptionalAbilities));
  const resolved = withAbilitiesInPlay(inFull, choices).map(titled);
  // Each pack's own copy (#560): the stack's winner where it is this pack's, else this pack's copy read on its own, by the
  // same rules: a player reads a whole race or class from it (the reference book), so its abilities are those in force.
  const won = new Map(resolved.map((e) => [ownKey(e), e]));
  const ownEntries = entries.map((e) => won.get(ownKey(e)) ?? titled(withAbilitiesInPlay(withRaceOptions([inPlayOf<ResolvedEntry>({ ...e, alsoIn: [], preferred: false })], choices, withOptionalAbilities), choices)[0]!));
  // The rule sources from the one builder: each pack's optional rules as written (its own copies, a losing one
  // included), its supplement's lists from its own entries as the campaign plays them (#560).
  const rawOf = (packId: string) => entries.filter((e) => e.packId === packId);
  const ownOf = (packId: string) => ownEntries.filter((e) => e.packId === packId);
  const sources = ruleSourcesOf(packs, rawOf, ownOf);
  // One choice per ruleKey group (07): the GM's pick, else the pack on top; each pack then reads its choices in play.
  // An option extending another pack's (of-1) joins its base's choices first, so the group reads every choice.
  const ruleGroups = ruleGroupsOf(sources, ruleGroupPicksOf(settings ?? {}));
  // Lowest first, so each pack higher in the stack fills in only what it says. Each rules set's `byOption` reads its
  // own pack's choices, whatever the ruleKey groups decide (ruled 2026-11-02), and the default of any option that has
  // no stored choice (one a pack update added: the options audit's X5).
  // A pack's own stored choices for options another pack's entry won in the stack; its options in play are read
  // (checked against their choices, of-1) in `choices` already.
  const ownChoices = (pack: CampaignPack) =>
    Object.fromEntries(Object.entries(pack.optionChoices).filter(([id]) => !isAllowedKey(id) && !stacked.some((e) => e.kind === 'option' && e.packEntryId === id && e.packId === pack.packId)));
  const bottomUp = [...stackOrder(packs)].reverse();
  // Each rules set from the copy its pack wrote: its own byOption first, then the patches (07; #1972).
  const rulesBySet = new Map(
    bottomUp.flatMap((pack) => {
      const own = { ...choices, ...ownChoices(pack) };
      return entries
        .filter((e) => e.kind === 'rulesSet' && e.packId === pack.packId)
        .map((e) => [ownKey(e), titledData(rulesInPlay(e, patches, own), titlesOf.get(pack.packId) ?? {})] as const);
    }),
  );
  const rulesOf = (e: CampaignEntry) => rulesBySet.get(ownKey(e)) ?? {};
  // One an option switches off doesn't hide another pack's rules set of the same id: the highest of those in force counts
  // in its place, as if the one switched off were not there (#1971).
  const winners = resolved.filter((e) => e.kind === 'rulesSet' && !keptOut(e));
  const inPlaceOf = (off: ResolvedEntry): ResolvedEntry[] =>
    order
      .flatMap((pack) => entries.filter((e) => e.packId === pack.packId && e.packId !== off.packId && entryKey(e) === entryKey(off) && !e.removed))
      .map((e) => inPlayOf<ResolvedEntry>({ ...e, alsoIn: [], preferred: false }))
      .filter((e) => !e.optionOff)
      .slice(0, 1);
  const read = [...winners, ...winners.filter((e) => e.optionOff).flatMap(inPlaceOf)];
  const sets = bottomUp.flatMap((pack) => read.filter((e) => e.packId === pack.packId).map((e) => ({ pack, optionOff: e.optionOff, rules: rulesOf(e) })));
  // One an option switches off says nothing: no rule below reads it (#936, #1971).
  const inForce = sets.filter((s) => !s.optionOff).map((s) => s.rules);
  // The burden reads every pack's rules set, a copy another pack's rules set of the same id hides in the stack too
  // (FX2-5, #746, item 5): each through its own pack's choices and the patches in play, lowest first, so a higher
  // pack's section fills in only what it says, as the load method offered it (loadMethod.ts). Without it a higher
  // rules set of the same id giving only an armour key hid the lower pack's coin levels, and the tile read no load.
  const burdenSets = bottomUp.flatMap((pack) =>
    entries
      .filter((e) => e.kind === 'rulesSet' && e.packId === pack.packId && !e.removed && !inPlayOf<ResolvedEntry>({ ...e, alsoIn: [], preferred: false }).optionOff)
      .map((e) => ({ pack, rules: rulesOf(e) })),
  );
  const sections = burdenSets.map(({ pack, rules }) => ({ pack, section: rules.encumbrance }));
  const giving = sections.filter((s) => s.section && typeof s.section === 'object');
  const calendarPack = stackOrder(packs).find((pack) => resolved.some((e) => e.kind === 'calendar' && e.packId === pack.packId));
  const calendar = calendarPack ? (resolved.find((e) => e.kind === 'calendar' && e.packId === calendarPack.packId)?.data ?? null) : null;
  return {
    packs,
    calendar: calendar && typeof calendar === 'object' && !Array.isArray(calendar) ? (calendar as Record<string, unknown>) : null,
    all: resolved,
    traitListsInFull: inFull.filter((e) => e.kind === 'traitList').map(titled),
    ownEntries,
    racesAsWritten: stacked.filter((e) => e.kind === 'race'),
    // Every pack's copy, as the campaign plays it: its own byOption and the attached packs' patches, as for `all`.
    xpTables: entries.filter((e) => e.kind === 'xpTable').map((e) => inPlayOf({ ...e, alsoIn: [], preferred: false })),
    ruleGroups,
    rulesSets: inForce,
    rulesSetsByPack: sets.map((s) => ({ packId: s.pack.packId, ...(s.optionOff ? { optionOff: s.optionOff } : {}), rules: s.rules })),
    items: resolved.filter((e) => e.kind === 'item').sort((a, b) => a.name.localeCompare(b.name)),
    // The heading and each level's word from the stack (fx2-15, fx2-17): burdenWords.ts.
    encumbrance: {
      ...nameLevels(
        combineEncumbrance(giving.map((s) => s.section)),
        giving.map((s) => ({ pack: s.pack.name, section: s.section })),
      ),
      ...suitsOf(resolved.filter((e) => e.kind === 'item')),
    },
    encumbranceFrom: [...new Set(giving.map((s) => s.pack.name))].reverse(),
    charges: readChargeRules(inForce),
    itemCategories: new Map(
      inForce.flatMap((rules) =>
        Array.isArray(rules.itemCategories)
          ? rules.itemCategories.flatMap((c: unknown) => {
              const cat = c && typeof c === 'object' ? (c as { id?: unknown; name?: unknown; order?: unknown }) : {};
              return typeof cat.id === 'string' && typeof cat.name === 'string'
                ? [[cat.id, { name: cat.name, order: typeof cat.order === 'number' ? cat.order : 999 }] as const]
                : [];
            })
          : [],
      ),
    ),
    // Higher packs win here too: a category a higher pack lists again without the mark isn't tiny.
    tinyCategories: new Set(
      [
        ...new Map(
          inForce.flatMap((rules) =>
            Array.isArray(rules.itemCategories)
              ? rules.itemCategories.flatMap((c: unknown) => {
                  const cat = c && typeof c === 'object' ? (c as { id?: unknown; unencumbering?: unknown }) : {};
                  return typeof cat.id === 'string' ? [[cat.id, cat.unencumbering === true] as const] : [];
                })
              : [],
          ),
        ),
      ].flatMap(([id, tiny]) => (tiny ? [id] : [])),
    ),
    fieldsOff: fieldsOff(resolved, choices),
    fieldsFor: fieldsFor(resolved),
    patches,
    choices,
    attached,
    ruleSources: sources,
  };
}
