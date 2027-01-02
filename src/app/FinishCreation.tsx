// The To finish card on the full sheet (05 Character sheet, 06; M5b step 0): the creation steps left with Decide
// later, one line each; a line opens that step in a pop-up, and finishing it takes the line off. The card goes when
// the last is done. The owner finishes them, approved or not; the GM can too (both may edit the sheet).
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { editCharacter, type CharacterRef } from '../modules/characters/commands.ts';
import { APP_WHY, languageList, languageText, packWhy, settingLanguages, stepGuide, stepTitle, toFinishName, toFinishOf } from '../modules/characters/creationGuide.ts';
import type { FieldDefinition, FieldValues } from '../modules/characters/fields.ts';
import { languageApprovals, languagesLine, languagesPlan, picksFromSaved, type LanguagePicks } from '../modules/characters/languagesStep.ts';
import { APP_HELP, withStepApprovals } from '../modules/characters/creationSteps.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { FinishSpells, type SavedSpells } from './FinishSpells.tsx';
import { cantripsOwedPlan, firstSpellsOwedPlan, kindredOwed, spellsLeftName, spellsLeftPlan } from './spellsLeft.ts';
import { spellListOwed } from './spellListOwed.ts';
import { useSpellListPick } from './SpellListPick.tsx';
import { classLanguagesOwed, levelLanguages } from './moreLanguages.ts';
import { TraitPicker } from './levelUpPickers.tsx';
import type { EarlierRow } from './playerPage/EarlierRolls.tsx';
import { picksAsPlayer } from '../modules/characters/pickOwed.ts';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { startCapital } from '../modules/characters/levelNames.ts';
import { LanguagesStep } from './LanguagesStep.tsx';
import { WeaponSkillsStep, weaponSkillsWhy } from './WeaponSkillsStep.tsx';
import { ExpertiseStep, doneWords, expertiseSetup, sameExpertise, type ExpertiseSetup } from './ExpertiseStep.tsx';
import { pointsUnspent, readExpertise, type Expertise } from '../modules/characters/expertise.ts';
import { campaignChoices, setupApprovals, weaponSetup } from './weaponSetup.ts';
import { TraitListStep } from './TraitListStep.tsx';
import { laterKeepsPicks, layoutHints, listsWithoutField, nothingLeftToPick, offPickProblem, traitPicksDue, traitListsOf, pickedGearEntry, traitPicksOf, traitHelp, traitSteps, traitValues, traitLines, type TraitList, type TraitPick } from '../modules/characters/traitLists.ts';
import { abilityNames, classRace } from '../modules/characters/creation.ts';
import { grantedWords, grantTraitGear, traitGearStands, traitUnchanged, undoTraitGear } from './traitGear.ts';
import { entryRollPlan, powerSpell, rolledSpellOf, type RolledSpell } from '../modules/characters/traitSpellRoll.ts';
import { penaltyWords, picksUsed, weaponSkillsOf, type WeaponSkill } from '../modules/characters/weaponSkills.ts';
import { exceptionsOf } from './creationReview.ts';
import { InfoButton } from '../ui/parts.tsx';
import { pointsToast } from './pointsToast.ts';
import { registry } from './services.ts';
import { saveToFinish } from './toFinish.ts';
import { BookPopUpScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { BookType } from '../ui/creation.tsx';
import { ToFinishCard } from '../ui/organisms.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { fieldsOffFor } from '../modules/library/optionGate.ts';
import { entryByRef, resolveReplaced, idsOfRef } from '../modules/library/stack.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The steps this app can open from the card; one it can't (from a newer version) still shows, and says so. */
const OPENS = new Set(['languages', 'weaponSkills']);

/** The line for level-0 spells owed (`cantripsOwedPlan`); no trait list's id, which shares the card's ids. */
const CANTRIPS = 'spells:known';

/** The lines for what a class or a kindred gives since the character was made (2027-01-01); no trait list's ids either. */
const FIRST_SPELLS = 'spells:first';
const KINDRED_POWER = 'spells:kindred';
const SPELL_LIST = 'spells:list';
const CLASS_LANGUAGES = 'languages:class';
const earlierId = (row: EarlierRow) => `earlier:${row.kind}`;

/**
 * The steps the To finish card lists, one line each, in its order (pure: the card and the Player tab's notices box
 * read the same list, row C1). Empty when nothing is left: then there is no card, and no notice.
 */
export function finishSteps({
  creation,
  classRef,
  raceRef,
  fieldDefs,
  setting,
  level,
  weaponSkills,
  expertise,
  fields,
  campaignFields,
  spellBook,
  approved = false,
  earlier = [],
}: {
  creation: unknown;
  classRef: string | null;
  raceRef: string | null;
  fieldDefs: FieldDefinition[];
  setting: CampaignSetting | null;
  level: number;
  weaponSkills: unknown;
  /** The expertise points as saved (actors.expertise, G-208). */
  expertise?: unknown;
  /** The sheet's field values: which picks a list already holds. */
  fields?: unknown;
  /** All the campaign's fields, hidden ones too: a due pick with no field to keep it gets a line. Left out, or empty (a failed read), none does. */
  campaignFields?: readonly FieldDefinition[];
  /** The spell book as saved; left out, no spell or power reads as owed. */
  spellBook?: unknown;
  /** Approved: creation no longer asks for the spell list, so its line stands here. */
  approved?: boolean;
  /** The rolls still to make for levels already passed (`useEarlierRolls`). */
  earlier?: readonly EarlierRow[];
}): { id: string; name: string }[] {
  // Weapon skills come back to To finish whenever picks are unspent, after a level-up too (the ruling, 2026-11-01).
  const weapons = weaponSetup(setting, classRef, raceRef, level);
  const unspent = weapons ? weapons.allowed - picksUsed(weaponSkillsOf(weaponSkills), weapons.proficiency) : 0;
  // A trait list put off lands on the card under the list's id (M5b step 0b); its line shows the list's name. The
  // list a per-race field points at follows the race (m5b-0c slice 6, cr-17).
  const klass = entryByRef(setting?.all, 'class', classRef) ?? null;
  const raceId = raceRef ?? (klass && setting ? (classRace(klass.data, setting.all.filter((e) => e.kind === 'race'))?.packEntryId ?? null) : null);
  const lists = traitListsOf(setting?.all ?? []);
  const traits = traitSteps(fieldDefs, lists, setting ? { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', raceId), choices: campaignChoices(setting), ...(classRef ? { taker: { classIds: idsOfRef(setting.all, 'class', classRef), level } } : {}) } : {});
  // Expertise (G-208, ex-5, ex-8): back on the card whenever points are unspent, after a level too, and for a
  // character the option reached after it was made (every point its level gives).
  const points = expertiseSetup(klass?.data, setting?.rulesSets ?? []);
  const toSpend = points ? pointsUnspent(points.rule, level, readExpertise(expertise), points.skills.map((s) => s.code)) : 0;
  // A patron is never finished here: one put off can't be sent or approved until it is picked on the Patron step (pt-10; the
  // lead's ruling, 2026-11-11), so the card never lists it.
  const listed = toFinishOf(creation).filter((s) => s !== 'weaponSkills' && s !== 'patron' && s !== 'expertise');
  // Nor a list with set levels (07 `atLevels`) with no pick left to make (#2102).
  const picked = (id: string) => nothingLeftToPick(id, lists, traits, isRecord(fields) ? fields : {});
  const nameOf = (id: string) => (id === 'spells' && setting ? spellsLeftName(setting, { classRef, raceRef, level, creation, fields }) : (traits.find((t) => t.id === id)?.list.name ?? toFinishName(id)));
  // A list with set levels comes back whenever a pick is owed, as weapon skills do: the character was made at a level
  // where creation did not ask, its level was changed by hand, or the campaign had no field for the list then.
  const due = classRef ? traitPicksDue(traits, isRecord(fields) ? fields : {}).filter((t) => !listed.includes(t.id)) : [];
  const homeless =
    classRef && setting && campaignFields && campaignFields.length > 0
      ? listsWithoutField(campaignFields, lists, { layout: layoutHints(setting.all), off: fieldsOffFor(setting, { classRef, raceRef }), raceId: idsOfRef(setting.all, 'race', raceId), choices: campaignChoices(setting), taker: { classIds: idsOfRef(setting.all, 'class', classRef), level } })
      : [];
  // First spells put off asks for them itself.
  const left = setting && spellBook !== undefined && !listed.includes('spells') ? { classRef, raceRef, level, creation, fields, spellBook } : null;
  // What a class or a kindred gives since the character was made (Francis, 2027-01-01). A freeform character has its
  // figures by hand: it is not asked for what creation would have asked.
  const made = left && setting && !madeFreeform(creation) ? setting : null;
  const first = made && left && firstSpellsOwedPlan(made, left);
  // First spells holds the kindred's part too.
  const power = made && left && !first ? kindredOwed(made, left) : null;
  const list = made && approved ? spellListOwed(made, { classRef, creation }) : null;
  const cantrips = setting && left && !first ? cantripsOwedPlan(setting, left) : null;
  const tongues = setting && !listed.includes('languages') ? classLanguagesOwed(setting, { raceRef, classRef, level, creation }, fieldDefs, isRecord(fields) ? fields : {}) : 0;
  return [
    ...listed.filter((id) => !picked(id)).map((id) => ({ id, name: nameOf(id) })),
    ...due.map(({ id, name, count }) => ({ id, name: count > 0 ? `${name}: ${count} to pick` : name })),
    ...(cantrips ? [{ id: CANTRIPS, name: `${cantrips.knownTitle}: ${cantrips.cantrips.count} to pick` }] : []),
    ...(list ? [{ id: SPELL_LIST, name: 'Spell list: 1 to pick' }] : []),
    ...(first && setting && left ? [{ id: FIRST_SPELLS, name: spellsLeftName(setting, left) }] : []),
    ...(power ? [{ id: KINDRED_POWER, name: `${startCapital(power.one)}: 1 to pick` }] : []),
    ...(tongues > 0 ? [{ id: CLASS_LANGUAGES, name: `Languages: ${tongues} to pick` }] : []),
    ...earlier.map((row) => ({ id: earlierId(row), name: `${row.name}: ${row.levels.length} to roll` })),
    ...homeless.map(({ id, name }) => ({ id, name: `${name}: no field on the sheet` })),
    ...(unspent > 0 ? [{ id: 'weaponSkills', name: `Weapon skills: ${unspent} to pick` }] : []),
    // "Expertise, 1 to spend" (X5), in the pack's word for its points.
    ...(points && toSpend > 0 ? [{ id: 'expertise', name: `${points.rule.name}, ${toSpend} to spend` }] : []),
  ];
}

export function FinishCreation({
  db,
  user,
  character,
  fields,
  creation,
  classRef,
  raceRef,
  fieldDefs,
  setting,
  level,
  approved,
  gm,
  weaponSkills,
  expertise,
  campaignFields,
  spellBook,
  earlier,
  onSaved,
  notice = false,
}: {
  db: Db;
  user: CurrentUser;
  character: CharacterRef & { name?: string };
  fields: unknown;
  creation: unknown;
  classRef: string | null;
  raceRef: string | null;
  fieldDefs: FieldDefinition[];
  setting: CampaignSetting | null;
  level: number;
  approved: boolean;
  gm: boolean;
  /** The picks as saved (actors.weapon_skills). */
  weaponSkills: unknown;
  /** The expertise points as saved (actors.expertise, G-208). */
  expertise?: unknown;
  /** All the campaign's fields, hidden ones too (`finishSteps`). */
  campaignFields?: readonly FieldDefinition[];
  /** The spell book as saved. */
  spellBook?: unknown;
  /** The rolls still to make for levels already passed, and what a tap on one opens (`useEarlierRolls`). */
  earlier?: { rows: readonly EarlierRow[]; open: (row: EarlierRow) => void; popUps: ReactNode };
  /** With what was saved, for first spells: the sheet shows it at once; with nothing, it reads again. */
  onSaved: (saved?: SavedSpells) => void;
  /** In the Player tab's notices sheet (row C1; frame M1e): the card's notice variant, plain rows with chevrons. */
  notice?: boolean;
}) {
  const toast = useToast();
  // A refusal, and an error back while the step's Next is still on screen, from the tapped button (92-8); an error once
  // the step has closed is the error toast (92-10).
  const { tip, refuse, failed } = useRefusal();
  const [open, setOpen] = useState<string | null>(null);
  const weapons = weaponSetup(setting, classRef, raceRef, level);
  const picks = weaponSkillsOf(weaponSkills);
  const klass = entryByRef(setting?.all, 'class', classRef) ?? null;
  const raceId = raceRef ?? (klass && setting ? (classRace(klass.data, setting.all.filter((e) => e.kind === 'race'))?.packEntryId ?? null) : null);
  const traits = traitSteps(fieldDefs, traitListsOf(setting?.all ?? []), setting ? { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', raceId), choices: campaignChoices(setting), ...(classRef ? { taker: { classIds: idsOfRef(setting.all, 'class', classRef), level } } : {}) } : {});
  const traitOf = (id: string) => traits.find((t) => t.id === id) ?? null;
  // Expertise (G-208, ex-5, ex-8): the component needs the setup to open the step; the card's list is `finishSteps`.
  const points = expertiseSetup(klass?.data, setting?.rulesSets ?? []);
  const savedPoints = readExpertise(expertise);
  const steps = finishSteps({ creation, classRef, raceRef, fieldDefs, setting, level, weaponSkills, expertise, fields, spellBook, approved, earlier: earlier?.rows ?? [], ...(campaignFields ? { campaignFields } : {}) });
  const lists = setting && steps.some((s) => s.id === SPELL_LIST) ? spellListOwed(setting, { classRef, creation }) : null;
  const listPick = useSpellListPick({ db, user, character: { ...character, creation, name: character.name ?? 'This character' }, onSet: () => onSaved() }, lists, (_title, why) => refuse(why));
  if (steps.length === 0) return null;
  const values = isRecord(fields) ? fields : {};
  const languagesField = fieldDefs.find((def) => def.key.toLowerCase() === 'languages' && !def.hidden) ?? null;
  const entries = setting?.all.filter((e) => e.kind === 'race' || e.kind === 'class') ?? [];

  async function saveLanguages(list: string[], picks: LanguagePicks): Promise<boolean> {
    if (!languagesField) return false;
    const at = tappedButton();
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { fields: { ...values, [languagesField.key]: languageText(list) } as FieldValues } });
    if (!saved.ok) {
      failed(saved.message, at);
      return false;
    }
    // A language learnt with the GM's leave (cs-6) is flagged for the GM, beside the race's and class's.
    const done = await saveToFinish(db, user, character, 'languages', false, (record) => withStepApprovals(record, 'languages', plan ? languageApprovals(plan, picks) : []));
    // The step closes next: a late error (92-10).
    if (!done.ok) toast({ text: done.message, error: true });
    setOpen(null);
    onSaved();
    return done.ok;
  }

  async function saveWeapons(next: WeaponSkill[]): Promise<boolean> {
    const at = tappedButton();
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { weaponSkills: next } });
    if (!saved.ok) {
      failed(saved.message, at);
      return false;
    }
    // A weapon the class or the race forbids (R3-5, #2666) is flagged for the GM before approval, as a closed class is.
    const flags = weapons ? setupApprovals(weapons, next) : [];
    if (toFinishOf(creation).includes('weaponSkills') || flags.length > 0 || exceptionsOf(creation).some((e) => e.step === 'weaponSkills')) {
      const done = await saveToFinish(db, user, character, 'weaponSkills', false, (record) => withStepApprovals(record, 'weaponSkills', flags));
      if (!done.ok) toast({ text: done.message, error: true });
    }
    setOpen(null);
    onSaved();
    return true;
  }

  /** Adds the languages that the class teaches at its levels to those the sheet holds. */
  async function saveClassLanguages(list: TraitList, picks: readonly TraitPick[]) {
    setOpen(null);
    const names = picks.flatMap((p) => ('entryId' in p ? (list.entries.find((e) => e.id === p.entryId)?.name ?? []) : p.other));
    if (!languagesField || names.length === 0) return;
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { field: { key: languagesField.key, value: languageText([...languageList(values[languagesField.key]), ...names]) } } });
    // The pop-up is closed: a late error (92-10).
    if (!saved.ok) toast({ text: saved.message, error: true });
    onSaved();
  }

  /** Saves the picks; `finished` false (Decide later with some picked, pf-16) keeps the step on To finish. */
  async function saveTrait(step: NonNullable<ReturnType<typeof traitOf>>, picks: TraitPick[], rolled: RolledSpell | null, finished = true): Promise<boolean> {
    const at = tappedButton();
    // This one field: sent with the sheet's others, a value in a field off for the character would be dropped.
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { field: { key: step.field.key, value: traitValues(step, picks) } } });
    if (!saved.ok) {
      failed(saved.message, at);
      return false;
    }
    // An entry that grants gear fills the pack (cr-17), with Undo.
    if (setting && !traitGearStands(step, traitPicksOf(step, values[step.field.key]), picks, creation, rolled)) {
      const gear = await grantTraitGear(db, user, setting, character, step.id, pickedGearEntry(step.list, picks), rolled);
      // The gear goes into the pack, out of sight: its toast with Undo stays (92-9); its failure is a late error (92-10).
      if (!gear.ok) toast({ text: gear.message, error: true });
      else if (grantedWords(gear)) toast({ text: grantedWords(gear), ...(gear.added.length > 0 ? { onUndo: () => void undoTraitGear(db, user, character, step.id).then(() => onSaved()) } : {}) });
    }
    if (!finished) {
      setOpen(null);
      onSaved();
      return true;
    }
    const done = await saveToFinish(db, user, character, step.id, false);
    if (!done.ok) toast({ text: done.message, error: true });
    setOpen(null);
    onSaved();
    return done.ok;
  }

  const spellsLeft = { classRef, raceRef, level, creation, fields, spellBook };
  const spells = setting && steps.some((s) => s.id === 'spells') ? spellsLeftPlan(setting, spellsLeft) : null;
  const cantrips = setting && steps.some((s) => s.id === CANTRIPS) ? cantripsOwedPlan(setting, spellsLeft) : null;
  const first = setting && steps.some((s) => s.id === FIRST_SPELLS) ? firstSpellsOwedPlan(setting, spellsLeft) : null;
  const power = setting && steps.some((s) => s.id === KINDRED_POWER) ? kindredOwed(setting, spellsLeft) : null;
  const tongues = setting && steps.some((s) => s.id === CLASS_LANGUAGES) ? classLanguagesOwed(setting, { raceRef, classRef, level, creation }, fieldDefs, values) : 0;
  const tongueList = setting && tongues > 0 ? { ...levelLanguages(setting, { raceRef, fields }, klass?.data ?? null), rolls: tongues } : null;
  // The spells pop-ups by line: First spells put off, and what is owed without a step of its own.
  const spellPops = [
    { id: 'spells', plan: spells, name: setting ? spellsLeftName(setting, spellsLeft) : '' },
    { id: FIRST_SPELLS, plan: first, name: setting ? spellsLeftName(setting, spellsLeft) : '' },
    { id: CANTRIPS, plan: cantrips, name: cantrips?.knownTitle ?? '' },
    { id: KINDRED_POWER, plan: power?.plan ?? null, name: startCapital(power?.one ?? '') },
  ];
  // Once in play, its player picks what is owed (`pickOwed`, #2803).
  const mayWrite = gm || !approved || toFinishOf(creation).includes('spells') || picksAsPlayer(user, character);
  const whose = { [CANTRIPS]: cantrips && (cantrips.knownByList ? cantrips.knownTitle : (cantrips.knownName?.many ?? 'level 0 spells')), [FIRST_SPELLS]: first && 'first spells', [KINDRED_POWER]: power && power.one } as Record<string, string | null>;
  const guide = setting ? stepGuide(setting.rulesSets, 'languages') : null;
  // The same Languages step as at creation (cr-15): the scores are the sheet's ability fields.
  const scores = Object.fromEntries(Object.entries(values).flatMap(([k, v]) => (typeof v === 'number' ? [[k, v]] : [])));
  const raceEntry = entryByRef(setting?.all, 'race', raceRef) ?? null;
  const plan =
    setting && klass && languagesField
      ? languagesPlan({
          rulesSets: setting.rulesSets,
          race: raceEntry,
          klass,
          scores,
          alignment: typeof values.alignment === 'string' ? values.alignment : null,
          fields: fieldDefs,
          legacy: settingLanguages(entries, fieldDefs.map((f) => f.label)),
          creatureType: typeof raceEntry?.data.creatureType === 'string' ? raceEntry.data.creatureType : '',
        })
      : null;
  const openTrait = open ? traitOf(open) : null;
  const openPick = openTrait ? traitPicksOf(openTrait, values[openTrait.field.key]) : [];
  return (
    <>
      <ToFinishCard
        steps={steps}
        notice={notice}
        onOpen={(id) => {
          if (id === 'weaponSkills' && weapons) return setOpen(id);
          if (id === 'expertise' && points) return setOpen(id);
          if (traitOf(id)) return setOpen(id);
          if (id === 'spells' && spells) return setOpen(id);
          if (whose[id]) return mayWrite ? setOpen(id) : refuse(`Only your GM can pick the ${whose[id]}.`);
          if (id === SPELL_LIST && lists) return listPick.tap();
          if (id === CLASS_LANGUAGES && tongueList) return setOpen(id);
          const roll = earlier?.rows.find((row) => earlierId(row) === id);
          if (roll) return earlier?.open(roll);
          const list = traitListsOf(setting?.all ?? []).find((l) => l.id === id);
          if (list?.levels) return refuse(`The character sheet has no field for ${list.name}. ${gm ? 'In Setting rules, Sheet layout brings back a deleted one.' : 'Ask your GM.'}`);
          if (!OPENS.has(id) || id === 'weaponSkills' || (id === 'languages' && (!languagesField || !guide || !plan))) return refuse(`${steps.find((s) => s.id === id)?.name ?? toFinishName(id)} can't be finished on this screen yet. Ask your GM.`);
          setOpen(id);
        }}
      />
      {/* The steps opened from To finish are creation's steps: the book's type and its fold mark (dec-10 A, cs-9). Not
          the Player tab's book pop-ups (tfb-1; the review of #1079): they keep the Sheet's own heading there too. */}
      <BookPopUpScope.Provider value={false}>
      <BookType>
      {openTrait && setting && (
        <Dialog label={openTrait.list.name} onClose={() => setOpen(null)}>
          <TraitListStep
            list={openTrait.list}
            tables={setting.all}
            chosen={openPick}
            keeps={!!approved}
            {...traitLines(openTrait.list)}
            help={traitHelp(openTrait.list)}
            itemName={(itemId) => resolveReplaced(setting.items, 'item', itemId)?.name}
            rollPlan={(entry) => entryRollPlan(entry.spellRoll, setting.all)}
            powerSpell={(spellId) => powerSpell(spellId, setting.all)}
            rolled={rolledSpellOf(creation, openTrait.id, openPick.flatMap((p) => ('entryId' in p ? [p.entryId] : [])).find((id) => openTrait.list.entries.find((e) => e.id === id)?.spellRoll) ?? null)}
            onSave={(picks, rolled) => saveTrait(openTrait, picks, rolled)}
            // Decide later again (pf-16): the picks made so far are kept, with the spell rolled under one; the step
            // stays on To finish. Nothing changed: nothing is saved (no gear given again, no toast, no log lines).
            onLater={(picks, rolled) =>
              (laterKeepsPicks(openTrait.list, picks) || (!approved && offPickProblem(openTrait.list, openPick))) && !traitUnchanged(openTrait, openPick, picks, creation, rolled)
                ? void saveTrait(openTrait, picks, rolled, false)
                : setOpen(null)
            }
            onBack={() => setOpen(null)}
          />
        </Dialog>
      )}
      {open === 'languages' && guide && plan && setting && (
        <Dialog label="Languages" onClose={() => setOpen(null)}>
          <LanguagesStep
            plan={plan}
            initial={picksFromSaved(plan, languagesField ? values[languagesField.key] : '')}
            title={stepTitle(setting.rulesSets, 'languages', 'Languages')}
            why={guide.why === APP_WHY.languages ? languagesLine(guide.why, plan, abilityNames(setting.rulesSets, fieldDefs)(plan.ability).long) : guide.why}
            help={guide.help ?? APP_HELP.languages ?? null}
            onSave={saveLanguages}
            onLater={() => setOpen(null)}
            onBack={() => setOpen(null)}
          />
        </Dialog>
      )}
      {spellPops.map(
        ({ id, plan: part, name }) =>
          open === id &&
          part &&
          setting && (
            // Its own form, though the card stands in the notices sheet.
            <SheetScope.Provider key={id} value={false}>
              <FinishSpells db={db} user={user} character={{ ...character, toFinish: toFinishOf(creation) }} name={name} plan={part} left={spellsLeft} tables={setting.all} onClose={() => setOpen(null)} onSaved={onSaved} />
            </SheetScope.Provider>
          ),
      )}
      {open === CLASS_LANGUAGES && tongueList && (
        <SheetScope.Provider value={false}>
          <TraitPicker title="Languages" list={tongueList} chosen={[]} itemName={() => undefined} onDone={(picks) => void saveClassLanguages(tongueList, picks)} onClose={() => setOpen(null)} />
        </SheetScope.Provider>
      )}
      <SheetScope.Provider value={false}>{listPick.popUp}</SheetScope.Provider>
      {open === 'weaponSkills' && weapons && setting && (
        <Dialog label="Weapon skills" onClose={() => setOpen(null)}>
          <WeaponSkillsStep
            groups={weapons.groups}
            restricted={weapons.restricted}
            raceRefused={weapons.raceRefused}
            exceptions={weapons.exceptions}
            proficiency={weapons.proficiency}
            allowed={weapons.allowed}
            damageRule={weapons.damage}
            rulesSets={setting.rulesSets}
            chosen={picks}
            carried={[]}
            title={stepTitle(setting.rulesSets, 'weaponSkills', 'Weapon skills')}
            why={weaponSkillsWhy(packWhy(setting.rulesSets, 'weaponSkills'), weapons.proficiency)}
            help={stepGuide(setting.rulesSets, 'weaponSkills').help ?? APP_HELP.weaponSkills ?? null}
            // After approval the owner only adds: the picks already made stay (the GM changes them).
            locked={approved && !gm ? picks.map((p) => p.itemId) : []}
            onSave={saveWeapons}
            onLater={() => setOpen(null)}
            onBack={() => setOpen(null)}
          />
        </Dialog>
      )}
      {open === 'expertise' && points && setting && (
        <ExpertisePopUp
          db={db}
          user={user}
          character={character}
          setting={setting}
          setup={points}
          level={level}
          expertise={savedPoints}
          creation={creation}
          who={{ gm, approved }}
          onClose={() => setOpen(null)}
          onSaved={onSaved}
        />
      )}
      </BookType>
      </BookPopUpScope.Provider>
      {earlier?.popUps}
      {tip}
    </>
  );
}

/**
 * The Expertise step in a pop-up (G-208): from To finish after a level (ex-5, X5: the new points named, after approval
 * the owner only adds) and the GM's Move points on a skill's sheet (ex-6, X6: − and + free). **Done** saves the visit
 * as one logged change, with Undo (the change's own log line, undone as the log's Undo does; the database lets the
 * owner's Undo of points just added through, guard_expertise), and takes the step off To finish if it was put there.
 */
export function ExpertisePopUp({
  db,
  user,
  character,
  setting,
  setup,
  level,
  expertise,
  creation,
  who,
  onClose,
  onSaved,
}: {
  db: Db;
  user: CurrentUser;
  character: CharacterRef;
  setting: CampaignSetting;
  setup: ExpertiseSetup;
  level: number;
  /** The points as saved (actors.expertise). */
  expertise: Expertise;
  creation: unknown;
  who: { gm: boolean; approved: boolean };
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const { tip, failed } = useRefusal();
  async function save(next: Expertise): Promise<boolean> {
    if (sameExpertise(next, expertise)) {
      onClose();
      return true;
    }
    const at = tappedButton();
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { expertise: next } });
    if (!saved.ok) {
      failed(saved.message, at);
      return false;
    }
    if (toFinishOf(creation).includes('expertise')) {
      const done = await saveToFinish(db, user, character, 'expertise', false);
      if (!done.ok) toast({ text: done.message, error: true });
    }
    // The pop-up closes, so the points leave the view: the toast with Undo stays (92-9).
    onClose();
    onSaved();
    pointsToast(toast, { db, user, campaignId: character.campaignId, command: 'character.edit', target: saved.target, text: doneWords(setup, expertise, next), onUndone: onSaved });
    return true;
  }
  const afterApproval = who.approved && !who.gm;
  // Its own form wherever it opens (a pop-up opened from a sheet keeps its own: the GM's Move points).
  return (
    <SheetScope.Provider value={false}>
    <BookPopUpScope.Provider value={false}>
      <BookType>
        <Dialog label={setup.rule.name} onClose={onClose}>
          <ExpertiseStep
            setup={setup}
            level={level}
            saved={expertise}
            chosen={expertise}
            who={who}
            title={stepTitle(setting.rulesSets, 'expertise', setup.rule.name)}
            why={stepGuide(setting.rulesSets, 'expertise').why}
            // After approval the step is the line and the list (X5): no Help me choose.
            help={afterApproval ? null : stepGuide(setting.rulesSets, 'expertise').help}
            nextLabel="Done"
            onSave={save}
            onBack={onClose}
            // Back beside Done (X5; G-208 flag 2, Francis 2026-11-20): closes without saving, as the bar's ‹ does.
            backInFoot
          />
        </Dialog>
        {tip}
      </BookType>
    </BookPopUpScope.Provider>
    </SheetScope.Provider>
  );
}

/**
 * The full sheet's weapon skills row (the ruling, 2026-11-01): "Weapon skills · Reed spear, Eel knife · specialised",
 * with ⓘ for the pack's rule and the penalty. Only while the setting's weapon proficiency is on and something is picked.
 */
export function WeaponSkillsLine({ setting, classRef, raceRef, level, weaponSkills }: { setting: CampaignSetting | null; classRef: string | null; raceRef: string | null; level: number; weaponSkills: unknown }) {
  const [about, setAbout] = useState(false);
  const weapons = weaponSetup(setting, classRef, raceRef, level);
  const picks = weaponSkillsOf(weaponSkills);
  if (!weapons || !setting || picks.length === 0) return null;
  const name = (itemId: string) => entryByRef(setting.items, 'item', itemId)?.name ?? itemId;
  const p = weapons.proficiency;
  const penalty = p.penalty !== 0 ? `A weapon you haven't picked: ${p.penalty > 0 ? '+' : ''}${p.penalty} to hit.` : '';
  // A pick outside the class (a GM-approved exception, R3-5) says its cost in place (as-8): "Bog sling (not your class’s
  // weapon, usable at −2 to hit)".
  // One that only the race refuses says that (#2638), with its cost while the option for restricted weapons opens it (#2666).
  const outside = (itemId: string) => {
    if (penaltyWords(p) && entryByRef(weapons.restricted, 'item', itemId)) return ` (not your class’s weapon, ${penaltyWords(p)})`;
    const { raceRefused } = weapons;
    if (!raceRefused || !entryByRef(raceRefused.weapons, 'item', itemId)) return '';
    if (!entryByRef(weapons.exceptions, 'item', itemId)) return ` (${raceRefused.name} can’t use it)`;
    return penaltyWords(p) ? ` (not a weapon for ${raceRefused.name}, ${penaltyWords(p)})` : '';
  };
  const rule = about && (
    <Dialog label="Weapon skills" onClose={() => setAbout(false)}>
      {p.note && <p>{p.note}</p>}
      {penalty && <p>{penalty}</p>}
      {p.specialisation?.note && <p>{p.specialisation.note}</p>}
      {!p.note && !penalty && <p>Your setting says nothing more about weapon skills.</p>}
    </Dialog>
  );
  return (
    <section className="sheet__section sheet__block weapon-skills-line" aria-label="Weapon skills">
      <p className="weapon-skills-line__text">
        <span className="label">Weapon skills</span>: {picks.map((pick) => `${name(pick.itemId)}${pick.specialised ? ', specialised' : ''}${outside(pick.itemId)}`).join(', ')}
        <InfoButton label="weapon skills" onOpen={() => setAbout(true)} />
      </p>
      {rule}
    </section>
  );
}
