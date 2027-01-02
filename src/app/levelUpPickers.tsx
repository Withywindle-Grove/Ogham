// The level-up preview's input and choices (LU11, #833; page 75, 75-E2): the reader's input and the pickers' data for
// one level of a character, from the campaign's setting, the figures worked out as the sheet works them
// (`characterFigures`) at each level (`levelUpFor`); what the sheet keeps of the picks; and each choice's picker (LU8's
// bodies: trait list, spells, cantrips, expertise) in a pop-up of its own with Done. The sheet is LevelUpPreview.tsx.
import { useState, type ReactNode } from 'react';
import { readExpertise, type Expertise } from '../modules/characters/expertise.ts';
import { eachLevelWords, emptyLevel, firstSpellsPlan, forClass, knownOnTable, NO_PICKS, spellIdNow, type FirstSpellsPicks, type FirstSpellsPlan, type LearnedGroup, type SpellChoice } from '../modules/characters/firstSpells.ts';
import { choiceFrom, learnChoice, levelUpPreviewOf, type LevelUpPreview, type PreviewChoice } from '../modules/characters/levelUpPreview.ts';
import type { EntryContext } from '../modules/characters/listEntries.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { growthSteps, levelRolled, type LevelRollPlan, type LevelRollStep } from '../modules/characters/levelRoll.ts';
import { levelNameOf } from '../modules/characters/levelNames.ts';
import type { WornGear } from '../modules/characters/play.ts';
import { powerWordOf } from '../modules/characters/powerWords.ts';
import { spellBookRuleOf, withFirstSpells } from '../modules/characters/spellBookRule.ts';
import { layoutHints, leftToTake, traitListsOf, traitSteps, type TraitList, type TraitPick } from '../modules/characters/traitLists.ts';
import { fillName } from '../modules/library/fills.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { expertiseSetup, useExpertisePicker, type ExpertiseSetup } from './ExpertiseStep.tsx';
import { characterFigures, scoresOf } from './fromSetting.ts';
import { useFirstSpellsPicker } from './firstSpellsPicker.tsx';
import { classListOf, patronInSetting } from './patronGarb.ts';
import { heldTraits, type LevelUpPicks, type OfferedSpells } from './levelUpConfirm.ts';
import { classRoll, growthRoll, type GrowthRoll } from './levelRolls.ts';
import { levelLanguages } from './moreLanguages.ts';
import { useLevelRollPicker } from './LevelRollPicker.tsx';
import { spellListOwed, type SpellListOwed } from './spellListOwed.ts';
import { useTraitListPicker } from './traitListPicker.tsx';
import { campaignChoices } from './weaponSetup.ts';

export type { LevelUpPicks } from './levelUpConfirm.ts';

/** The data creation's pickers read for this level's choices (LU8). */
export interface LevelUpPickers {
  traitList: (listId: string) => TraitList | undefined;
  /** The picks the sheet holds from earlier levels, so a second choice is not taken again (#2107); left out, none. */
  traitHeld?: (listId: string) => readonly TraitPick[];
  /** The spell picker's plan with only this level's Learned group; null without one. */
  spellPlan: FirstSpellsPlan | null;
  /** The spell picker's plan with only the new cantrips; null without. */
  cantripPlan: FirstSpellsPlan | null;
  /** The class's expertise, and the points already spent; null without. */
  expertise: { setup: ExpertiseSetup; saved: Expertise } | null;
  itemName: (itemId: string) => string | undefined;
  /** The class's roll at each level (#2569); null without, or when this device can't read its table. */
  roll?: LevelRollPlan | null;
  /** The kindred's growth (#2569); null without, its `plan` null when this device can't read its table. */
  growth?: GrowthRoll | null;
  /** The languages the class may pick one of (#2569), as a list to pick from; null without. */
  languages?: TraitList | null;
  /** The class's lists while the character has none of them (#2575), with the choices that wait for one; left out, none does. */
  listFirst?: { owed: SpellListOwed; choices: readonly PreviewChoice[] } | null;
}

/** The spells, known powers and languages the pickers offer. */
export const offeredSpells = (pickers: LevelUpPickers): OfferedSpells => ({
  spells: pickers.spellPlan?.learned.flatMap((g) => g.options.map((o) => o.id)) ?? [],
  ...(pickers.spellPlan?.learned.some((g) => g.at) ? { eachLevel: pickers.spellPlan.learned.map((g) => ({ ids: g.options.map((o) => o.id), count: g.count })) } : {}),
  cantrips: pickers.cantripPlan?.cantrips?.options.map((o) => o.id) ?? [],
  languages: pickers.languages ?? null,
  traitList: pickers.traitList,
  ...(pickers.traitHeld ? { traitHeld: pickers.traitHeld } : {}),
});

/** A choice's picker (LU8's bodies), in a pop-up of its own with Done. `rules`: the open book beside the ✕ of a roll or a language (#2569). */
export function ChoicePicker({ choice, level, picks, pickers, rules, onPicks, onClose }: { choice: PreviewChoice; level: number; picks: LevelUpPicks; pickers: LevelUpPickers; rules?: ReactNode; onPicks: (picks: LevelUpPicks) => void; onClose: () => void }) {
  const title = `${choice.name} at level ${level}`;
  if (choice.kind === 'roll') {
    if (!pickers.roll) return <Missing name={choice.name} onClose={onClose} />;
    return <RollPicker title={title} plan={pickers.roll} start={picks.roll ?? []} level={level} rules={rules} onDone={(roll) => onPicks({ ...picks, roll })} onClose={onClose} />;
  }
  if (choice.kind === 'growth') {
    const plan = pickers.growth?.plan;
    if (!plan) return <Missing name={choice.name} onClose={onClose} />;
    return <RollPicker title={title} plan={plan} start={growthSteps(plan, picks.growth)} level={level} rules={rules} onDone={(steps) => onPicks({ ...picks, growth: levelRolled(plan, steps).words })} onClose={onClose} />;
  }
  if (choice.kind === 'language') {
    if (!pickers.languages) return <Missing name={choice.name} onClose={onClose} />;
    return <TraitPicker title={title} rules={rules} list={pickers.languages} chosen={picks.language ?? []} itemName={pickers.itemName} onDone={(language) => onPicks({ ...picks, language })} onClose={onClose} />;
  }
  if (choice.kind === 'trait') {
    const list = pickers.traitList(choice.listId);
    if (!list) return <Missing name={choice.name} onClose={onClose} />;
    return <TraitPicker list={list} chosen={picks.traits[choice.listId] ?? []} held={pickers.traitHeld?.(choice.listId)} itemName={pickers.itemName} onDone={(chosen) => onPicks({ ...picks, traits: { ...picks.traits, [choice.listId]: chosen } })} onClose={onClose} />;
  }
  if (choice.kind === 'spell' || choice.kind === 'known') {
    const plan = choice.kind === 'spell' ? pickers.spellPlan : pickers.cantripPlan;
    if (!plan) return <Missing name={choice.name} onClose={onClose} />;
    const chosen = choice.kind === 'spell' ? picks.spells : picks.cantrips;
    const start: FirstSpellsPicks = choice.kind === 'spell' ? { ...NO_PICKS, learned: Object.fromEntries(plan.learned.map((g) => [g.level, chosen.filter((id) => g.options.some((o) => o.id === id))])) } : { ...NO_PICKS, cantrips: chosen };
    // Rolled on the class's table (106-7): the title holds the list's name and the level, and no heading stands over it.
    const title = plan.rollAgain ? `${choice.name}: ${choice.count} more at level ${level}` : choice.name;
    return <SpellPicker title={title} plan={plan} start={start} level={level} onDone={(book) => onPicks(choice.kind === 'spell' ? { ...picks, spells: book } : { ...picks, cantrips: book })} onClose={onClose} />;
  }
  if (!pickers.expertise) return <Missing name={choice.name} onClose={onClose} />;
  return <ExpertisePicker title={choice.name} level={level} setup={pickers.expertise.setup} saved={pickers.expertise.saved} chosen={picks.expertise ?? pickers.expertise.saved} onDone={(points) => onPicks({ ...picks, expertise: points })} onClose={onClose} />;
}

/** The picker's pop-up: the body, the hint (null: none, and Done fills the foot; empty keeps its place, so Done does not change its width as words come and go), and Done (its own accent). */
function PickerPopUp({ title, body, hint, rules, onDone, onClose }: { title: string; body: ReactNode; hint: ReactNode; rules?: ReactNode; onDone: () => void; onClose: () => void }) {
  return (
    <Dialog label={title} headAction={rules} onClose={onClose}>
      {body}
      <div className="dialog__actions">
        {hint != null && <span className="level-up__foot-say">{hint}</span>}
        <button type="button" className="button-primary" onClick={onDone}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

/** The pop-up of a roll (the class's, or a growth), for the level taken now or, from Experience, for one before it (#2569). */
export function RollPicker({ title, plan, start, level, rules, onDone, onClose }: { title: string; plan: LevelRollPlan; start: readonly LevelRollStep[]; level: number; rules?: ReactNode; onDone: (steps: LevelRollStep[]) => void; onClose: () => void }) {
  const picker = useLevelRollPicker({ plan, start, level, onDone });
  return <PickerPopUp title={title} body={picker.body} hint={null} rules={rules} onDone={picker.done} onClose={onClose} />;
}

export function TraitPicker({ title, rules, list, chosen, held, itemName, onDone, onClose }: { title?: string; rules?: ReactNode; list: TraitList; chosen: TraitPick[]; held?: readonly TraitPick[]; itemName: (id: string) => string | undefined; onDone: (picks: TraitPick[]) => void; onClose: () => void }) {
  const picker = useTraitListPicker({
    list,
    chosen,
    held,
    itemName,
    inPopUp: true,
    onDone: async (picks) => {
      onDone(picks);
      return true;
    },
  });
  return <PickerPopUp title={title ?? list.name} body={picker.body} hint={picker.hint} rules={rules} onDone={picker.done} onClose={onClose} />;
}

/** The First spells picker in a pop-up: a level's new spells, the powers a kindred still owes (the Magic tab), and
 * creation's step put off (`FinishSpells`, with `tiles`). */
export function SpellPicker({ title, plan, start, level, tables, tiles, onDone, onClose }: { title: string; plan: FirstSpellsPlan; start: FirstSpellsPicks; level: number; tables?: Parameters<typeof useFirstSpellsPicker>[0]['tables']; tiles?: boolean; onDone: (book: string[]) => void; onClose: () => void }) {
  const [picks, setPicks] = useState<FirstSpellsPicks>(start);
  const picker = useFirstSpellsPicker({
    plan,
    picks,
    onPicks: setPicks,
    title,
    level,
    tables,
    tiles,
    onDone: async (book) => {
      onDone(book);
      return true;
    },
  });
  // Rolled on the class's table: the marked row says it all, so Done stands alone (Francis, 2026-12-29); a tap on it too
  // early says to roll. With creation's tiles too: each group's heading counts its picks, and a tap on Done says what's left.
  return <PickerPopUp title={title} body={picker.body} hint={plan.rollAgain || tiles ? null : picker.hint} onDone={picker.done} onClose={onClose} />;
}

function ExpertisePicker({ title, level, setup, saved, chosen, onDone, onClose }: { title: string; level: number; setup: ExpertiseSetup; saved: Expertise; chosen: Expertise; onDone: (points: Expertise) => void; onClose: () => void }) {
  const picker = useExpertisePicker({
    setup,
    level,
    saved,
    chosen,
    who: { gm: false, approved: true },
    title,
    onDone: async (points) => {
      onDone(points);
      return true;
    },
  });
  return (
    <PickerPopUp
      title={title}
      body={
        <>
          {picker.body}
          {picker.aside}
        </>
      }
      hint={picker.hint}
      onDone={picker.done}
      onClose={onClose}
    />
  );
}

export function Missing({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <Dialog label={name} onClose={onClose}>
      <p className="reading">{`The choices for ${name} aren't in the setting rules this device can read. Ask your GM.`}</p>
    </Dialog>
  );
}

/** The character as the preview reads it. */
export interface LevelUpCharacter {
  name: string;
  level: number;
  hpMax: number | null;
  fields: unknown;
  creation: unknown;
  classRef: string | null;
  raceRef: string | null;
  expertise?: unknown;
  spellBook: unknown;
}

/** What the class's and the kindred's entries read (the open books), for a character at a level. */
export function entryContextOf(setting: CampaignSetting, character: LevelUpCharacter, level: number): EntryContext {
  const now = characterFigures(setting, { ...character, level }, []);
  return {
    all: setting.all,
    rulesSets: setting.rulesSets,
    packName: (id) => {
      const pack = setting.packs.find((p) => p.packId === id);
      return pack?.shortName ?? pack?.name ?? '';
    },
    packTitles: (id) => setting.packs.find((p) => p.packId === id)?.sourceTitles ?? {},
    scores: scoresOf(setting, character.fields, character.creation),
    label: (key) => now.abilityName(key).short,
    raceRef: character.raceRef,
    classRef: character.classRef,
    level,
  };
}

/**
 * The powers a character holds (the spells of its book) that grow with its level (#2641), in an ability's shape: their
 * uses a day (`usage.byLevel`) and the new words of a level (`byLevel`).
 */
function growingPowers(setting: CampaignSetting, book: ReadonlySet<string>, keys: readonly string[]): Record<string, unknown>[] {
  return setting.all
    .filter((e) => e.kind === 'spell' && book.has(e.packEntryId))
    .flatMap((e) => {
      const usage = forClass(e.data.usage, keys) as { per?: unknown; byLevel?: unknown } | null | undefined;
      const rows = Array.isArray(usage?.byLevel) ? usage.byLevel.map((r: { level?: unknown; times?: unknown }) => ({ level: r?.level, count: r?.times })) : null;
      if (!rows && !Array.isArray(e.data.byLevel)) return [];
      return [{ name: e.name, note: e.data.blurb, ...(rows ? { uses: { per: usage?.per, byLevel: rows } } : {}), byLevel: e.data.byLevel }];
    });
}

/** The preview's reader and the pickers' data, for one level of a character in the campaign's setting. `worn`: for the armour class; null until it is known. */
export function levelUpFor(setting: CampaignSetting, character: LevelUpCharacter, to: number, fieldDefs: readonly FieldDefinition[] = [], worn: readonly WornGear[] | null = []): { preview: LevelUpPreview; pickers: LevelUpPickers; entryCtx: EntryContext } {
  const from = to - 1;
  // The fields that keep a trait list's picks alone (#2662): a picked trait's chance counts at both levels, as on the sheet.
  const picks = fieldDefs.filter((f) => f.from !== null);
  const at = (level: number) => characterFigures(setting, { ...character, level }, picks);
  const was = at(from);
  const now = at(to);
  const choices = campaignChoices(setting);
  // The book rule's own count of first spells, for a class that begins to cast at this level (#2632).
  const klass = now.klass && withFirstSpells(spellBookRuleOf(setting), now.klass, scoresOf(setting, character.fields, character.creation));
  const items = setting.items ?? [];
  const itemName = (id: string) => entryByRef(items, 'item', id)?.name;
  const lists = setting.all.filter((e) => e.kind === 'traitList');
  const patron = patronInSetting(setting, character.creation);
  // The spells the character has, each by the id it has now: one renamed since it was learned is the same spell (#365).
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const book = new Set(Array.isArray(character.spellBook) ? character.spellBook.map((id) => spellIdNow(spells, String(id))) : []);
  const classIds = idsOfRef(setting.all, 'class', character.classRef);
  const listId = classListOf(setting, character)(character.classRef ?? '') ?? (now.klass?.spellcasting as { listId?: unknown } | undefined)?.listId;
  const classList = typeof listId === 'string' ? entryByRef(setting.all, 'spellList', listId) : null;
  const read = levelUpPreviewOf({
    from,
    to,
    klass,
    classIds,
    race: now.race,
    hpMax: character.hpMax,
    filled: { from: was.filled, to: now.filled },
    armourClass: { from: was.ac(worn).value, to: now.ac(worn).value },
    spellList: classList ? { name: classList.name, levelName: (level) => levelNameOf(classList, level) } : null,
    powers: growingPowers(setting, book, [...classIds, ...setting.all.flatMap((e) => (e.kind === 'spellList' ? [e.packEntryId] : []))]),
    nameOf: (key) => fillName(key, setting.rulesSets, now.klass),
    abilityName: (key) => now.abilityName(key).long,
    traitLists: lists,
    choices,
    patron,
    itemName,
  });
  const traitLists = traitListsOf(setting.all);
  const classEntryFound = entryByRef(setting.all, 'class', character.classRef);
  const heldOf = heldTraits(traitSteps(fieldDefs, traitLists, { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices }), character.fields);
  const full =
    read.choices.some((c) => c.kind === 'spell' || c.kind === 'known') && classEntryFound
      ? firstSpellsPlan(
          { packEntryId: classEntryFound.packEntryId, name: classEntryFound.name, data: klass ?? classEntryFound.data },
          to,
          { spells, lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'), tables: entriesInPlay(setting.all).filter((e) => e.kind === 'table'), choices },
          null,
          patron,
          classListOf(setting, character),
        )
      : null;
  const bare = (plan: FirstSpellsPlan): FirstSpellsPlan => ({ ...plan, given: [], kindredGiven: [], choose: null, rolls: [], cantrips: null, learned: [], lists: [], listPicked: null });
  // What is left to pick: the class's spells less those the character has. Null when creation's reader gives no group for
  // the choice (new spells by level on a class with no first spells and no known powers, or below its `fromLevel`):
  // then the choice stays as the class has it.
  const unheld = (options: readonly SpellChoice[] | undefined) => options?.filter((o) => !book.has(o.id)) ?? null;
  const group = full?.learned.find((g) => g.level === to);
  // A class whose book counts the spells of each spell level (#2631; clw-1, clw-2): a level with too few left gives fewer,
  // and no pick moves to another level.
  const eachLevel = full?.learnedNow?.map((g): LearnedGroup => {
    const options = unheld(g.options)!;
    const gets = g.wanted ?? g.count;
    const count = Math.min(gets, options.length);
    return { level: g.level, at: g.at, options, count, ...(count < gets ? { wanted: gets } : {}), ...(options.length === 0 && !emptyLevel(g) ? { held: true as const } : {}) };
  });
  const toLearn = eachLevel?.length ? null : unheld(group?.options);
  const learnable = eachLevel?.length ? eachLevel.reduce((n, g) => n + g.count, 0) : (toLearn?.length ?? null);
  // The pack's own word for what a class of powers learns (#2657).
  const word = powerWordOf(klass?.spellcasting, setting.all.filter((e) => e.kind === 'spellList'));
  const toKnow = unheld(full?.cantrips?.options);
  // A class that rolls its powers rolls each later one on the same table (#2404; crs-15), the ones it has on it too. With
  // fewer left than the level gives, no roll could end it: the rows, as for a class that chooses.
  const wantedKnown = read.choices.find((c) => c.kind === 'known')?.count ?? 0;
  const table = full && toKnow && wantedKnown > 0 && toKnow.length >= wantedKnown ? knownOnTable(full) : null;
  // The class's roll at each level (#2569): the class's list names it, and its word for one says what the roll is for.
  const roll = read.choices.some((c) => c.kind === 'roll') ? classRoll(setting, now.klass, to, [...book]) : null;
  const growth = growthRoll(setting, now.race, character);
  const named = (c: PreviewChoice): PreviewChoice => {
    if (c.kind === 'known' && full) return { ...c, name: full.knownTitle, ...(table ? { rolled: true as const, sub: `Roll ${c.count} more` } : {}) };
    if (c.kind === 'spell') {
      const learn = learnChoice(c.count, word);
      const each = eachLevel?.length ? eachLevelWords(eachLevel) : '';
      return each ? { ...learn, sub: `${each}${word ? '' : ', for your book'}` } : learn;
    }
    if (c.kind === 'roll' && roll) return { ...c, name: roll.name, ...(roll.one ? { sub: `A roll for a new ${roll.one}` } : {}) };
    if (c.kind === 'growth' && growth) return { ...c, name: growth.name };
    return c;
  };
  // A class with a choice of lists and none picked (#2575): what is learned from it can't be offered, so the choice stays, and
  // says so, until the GM picks the list. A known block with a list of its own (`known.listId`) needs none.
  const owed = spellListOwed(setting, character);
  const casting = now.klass?.spellcasting as { known?: { listId?: unknown } } | undefined;
  const needsList = (c: PreviewChoice) => !!owed && (c.kind === 'spell' || (c.kind === 'known' && !casting?.known?.listId));
  // No choice asks for more than is left (#2607), and with none left it goes. New level-0 spells take the pack's own
  // word for that level (lv-1: "Glimmers"), else the reader's "Level 0".
  const preview: LevelUpPreview = {
    ...read,
    choices: read.choices.flatMap((c) => {
      if (c.kind === 'growth' && !growth) return [];
      if (needsList(c)) return [{ ...named(c), sub: '' }];
      // Every talent still on is the character's already: the level asks for none (#2817; sot-8).
      const talents = c.kind === 'trait' ? traitLists.find((l) => l.id === c.listId) : undefined;
      if (talents && c.kind === 'trait' && leftToTake(talents, heldOf(c.listId)) === 0) return [];
      const left = c.kind === 'spell' ? learnable : c.kind === 'known' ? (toKnow?.length ?? null) : null;
      const asked = left === null ? c : choiceFrom(c, left);
      return asked ? [named(asked)] : [];
    }),
  };
  const learn = preview.choices.find((c) => c.kind === 'spell');
  const known = preview.choices.find((c) => c.kind === 'known');
  // The class's own count is said ("Only 1 spell at this level in your packs…") only when the packs are short, not the
  // spells left.
  const short = group?.wanted !== undefined && group.options.length === toLearn?.length ? { wanted: group.wanted } : {};
  const waiting = preview.choices.filter(needsList);
  const spellPlan = full && learn && !needsList(learn) ? { ...bare(full), learned: eachLevel?.length ? eachLevel : toLearn ? [{ level: to, count: learn.count, options: toLearn, ...short }] : [] } : null;
  const cantripPlan: FirstSpellsPlan | null =
    full?.cantrips && known && toKnow && !needsList(known)
      ? { ...bare(full), cantrips: { count: known.count, options: table ? full.cantrips.options : toKnow }, ...(table ? { rollAgain: { table, held: [...book] } } : {}) }
      : null;
  const setup = expertiseSetup(now.klass, setting.rulesSets);
  const pickers: LevelUpPickers = {
    traitList: (id) => traitLists.find((l) => l.id === id),
    spellPlan,
    cantripPlan,
    expertise: setup ? { setup, saved: readExpertise(character.expertise) } : null,
    itemName,
    roll,
    growth,
    languages: read.choices.some((c) => c.kind === 'language') ? levelLanguages(setting, character, now.klass) : null,
    listFirst: owed && waiting.length > 0 ? { owed, choices: waiting } : null,
  };
  return { preview, pickers, entryCtx: entryContextOf(setting, character, to) };
}
