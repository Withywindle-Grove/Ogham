// The stand-in's copy of a spell copied from a scroll or a book (MGT2, #2140; one file per module, arch3-1's split of
// fakeDb.ts): what the campaign says of a copy, and the command's checks and writes. Where the app has a reader of the
// same rule (patches, the table's rows, the cap and the chance), that reader is used here, so the shared scenarios
// (src/testing/scenarios/copySpell.scenario.ts) hold the database's own reading against the app's. The copies, checked by
// the function-lineage check (#1546):
// mirrors: private.entry_now from 20270102002350_fix_2877_patch_by_old_id.sql
// mirrors: private.choice_key_on from 20261230000140_mgt_copy_with_supplement.sql
// mirrors: private.spell_level_of from 20261228000030_mgt2_2140_copy_spell.sql
// mirrors: private.copy_rules from 20261230000140_mgt_copy_with_supplement.sql
// mirrors: private.is_spell_book from 20261228000030_mgt2_2140_copy_spell.sql
// mirrors: public.copy_spell from 20261228000030_mgt2_2140_copy_spell.sql
import { bookCapAt, copyChanceOf, spellBookKindOf, spellBookRuleOf, SPELL_BOOKS_RULE_KEY, type SpellBookRule } from '../../modules/characters/spellBookRule.ts';
import { characterListId } from '../../modules/characters/spellListPick.ts';
import { heldSpellsOf, scrollCopyOf } from '../../modules/library/magicTabFields.ts';
import { mergeOver, specParts } from '../../modules/library/optionGate.ts';
import type { Choices } from '../../modules/library/options.ts';
import { patchHeads } from '../../modules/library/packFile.ts';
import { applyPatches, patchMatches, readPatches } from '../../modules/library/patches.ts';
import { extendsOption, madeChoice } from '../../modules/library/renamedChoices.ts';
import type { RuleGroup } from '../../modules/library/ruleGroups.ts';
import { isRumoursTable } from '../../modules/library/rumours.ts';
import { ofKindByRef } from '../../modules/library/stack.ts';
import { entryByOldId, settledKeyOn } from './entriesInPlay.ts';
import { optionOn } from './inventory.ts';
import { oldIdsIn, playerFacingIn } from './library.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
type Answer = { data: unknown; error: { message: string; code?: string } | null };

/** What a copy needs of the stand-in around it. */
export interface CopyHost {
  tables: Record<'actors' | 'spell_books' | 'spell_failures' | 'inventory_lines' | 'campaigns' | 'campaign_packs' | 'packs' | 'library_entries' | 'library_entry_secrets', Row[]>;
  log: (table: 'spell_books' | 'spell_failures' | 'inventory_lines', before: Row | null, after: Row | null, tag: Tag) => void;
  newId: (kind: string) => string;
  mayPlay: (campaign: unknown, actor: unknown) => boolean;
  /** The rows of a table that this person's same request changed already. */
  requestTargets: (table: string, tag: Tag) => unknown[];
  entryInPlay: (campaign: unknown, kind: string, ref: unknown) => Row | null;
  /** The old list written with this book in hand (fakeDb/spellBooks.ts). */
  listWithBookInHand: (hero: Row, list: string[], book: Row, tag: Tag) => void;
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const raised = (message: string): Answer => ({ data: null, error: { message, code: 'P0001' } });

export const isSpellBookThing = (category: string, name: string): boolean => {
  if (/scroll/i.test(category)) return false;
  if (/book/i.test(category)) return true;
  return !/scroll/i.test(name) && /\b(spell-?)?books?\b|\b(grimoire|tome)s?\b/i.test(name);
};

export function copySpellIn(host: CopyHost) {
  const { tables } = host;
  /** The campaign's packs, the top of the stack first. */
  const stack = (campaign: unknown) => {
    const homebrew = (cp: Row) => (tables.packs.find((p) => p.id === cp.pack_id)?.kind === 'homebrew' ? 1 : 0);
    return tables.campaign_packs
      .filter((cp) => cp.campaign_id === campaign)
      .sort((a, b) => homebrew(b) - homebrew(a) || Number(b.priority ?? 0) - Number(a.priority ?? 0) || (String(a.pack_id) < String(b.pack_id) ? -1 : 1));
  };
  const entriesOf = (campaign: unknown, kind: string) =>
    stack(campaign).flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === kind).map((e) => ({ kind, packId: String(e.pack_id), packEntryId: String(e.pack_entry_id), data: (e.data ?? {}) as Row })));

  const keyOn = (campaign: unknown, spec: unknown): boolean | null => {
    const parts = specParts(spec);
    return parts.length === 0 || parts.some((p) => !p.choice) ? false : (optionOn(tables, campaign, String(spec)) ?? settledKeyOn(tables, campaign, String(spec)));
  };

  const entryNow = (campaign: unknown, kind: string, ref: unknown, fields: string[], base?: Row): { data: Row | null; sure: boolean } => {
    const own = host.entryInPlay(campaign, kind, ref);
    let data = base ?? own;
    if (!data) return { data: null, sure: false };
    let sure = true;
    for (const [key, over] of Object.entries(isObject(data.byOption) ? data.byOption : {})) {
      const asked = Object.entries(isObject(over) ? over : {}).filter(([k]) => fields.includes(k));
      const on = asked.length > 0 && keyOn(campaign, key);
      if (on) data = mergeOver(data, Object.fromEntries(asked)) as Row;
      else if (on === null) sure = false;
    }
    const packs = stack(campaign).map((cp) => ({ packId: String(cp.pack_id), name: '' }));
    const entry = { kind, packEntryId: String(ref), data };
    const patches = readPatches(entriesOf(campaign, 'patch').filter((p) => patchHeads(p.data.change).some((h) => fields.includes(h)) && playerFacingIn(tables, { kind: 'patch', pack_id: p.packId, data: p.data }, (c) => c === campaign)), packs).filter((p) => p.match.kind === kind);
    // An old id that is this entry's now names it, as the entry's own id does.
    const oldIds = oldIdsIn(own);
    const idNow = (id: string) => (oldIds.includes(id) && entryByOldId(tables, campaign, kind, id) === ref ? String(ref) : id);
    // Only the changes to the fields asked for: another one neither shows nor makes them less sure.
    const read = patches.map((p) => ({ patch: { ...p, match: { ...p.match, ids: p.match.ids?.map(idNow) ?? null }, changes: p.changes.filter((c) => patchHeads({ [c.path]: null }).some((h) => fields.includes(h))) }, on: keyOn(campaign, p.byOption) }));
    if (read.some(({ patch, on }) => on !== false && (on === null || patch.changes.some((c) => c.change.kind !== 'set')) && patchMatches(patch, entry))) sure = false;
    const made = read.filter(({ on }) => on === true).map(({ patch }) => ({ ...patch, changes: patch.changes.filter((c) => c.change.kind === 'set') }));
    return { data: applyPatches(entry, made).data, sure };
  };

  const levelOf = (campaign: unknown, levels: unknown, keys: string[], spell: string): number | null => {
    const listed = listOf(levels).filter(isObject).find((l) => typeof l.level === 'number' && listOf(l.spells).includes(spell))?.level;
    const own = host.entryInPlay(campaign, 'spell', spell);
    const lists = own && isObject(own.lists) ? own.lists : {};
    const said = listed ?? keys.map((k) => lists[k]).find((n) => typeof n === 'number') ?? own?.level;
    return typeof said === 'number' && Number.isInteger(said) && said >= 0 ? said : null;
  };

  /** The rule for spell books in play; null when the database can't be sure of it. */
  const bookRule = (campaign: unknown): SpellBookRule | null => {
    const picks = (tables.campaigns.find((c) => c.id === campaign)?.settings as Row | undefined)?.ruleGroups;
    const offers = entriesOf(campaign, 'option').filter((o) => words(o.data.ruleKey) === SPELL_BOOKS_RULE_KEY && !words(o.data.extends));
    const option = offers.find((o) => isObject(picks) && picks[SPELL_BOOKS_RULE_KEY] === o.packId) ?? offers[0];
    // The tables that players are sent, no other (the read rule of library_entries).
    const open = entriesOf(campaign, 'table').filter((t) => t.data.gmOnly === false && !isRumoursTable(t.data));
    const all = [...entriesOf(campaign, 'option'), ...open];
    if (!option) return spellBookRuleOf({ ruleGroups: [], all });
    if ('requires' in option.data || 'part' in option.data) return null;
    // Read through a rename, as private.campaign_choices and private.replaces_of do.
    const base = { id: option.packEntryId, replaces: listOf(option.data.replaces).map(words) };
    const stored = madeChoice((tables.campaign_packs.find((cp) => cp.campaign_id === campaign && cp.pack_id === option.packId)?.option_choices ?? {}) as Choices, base);
    const extending = all.filter((o) => o.kind === 'option' && extendsOption(o.data.extends, base));
    const known = [option, ...extending].flatMap((o) => listOf(o.data.choices)).filter(isObject).map((c) => c.id);
    const choiceId = String((known.includes(stored) ? stored : (option.data.default ?? known[0])) ?? '');
    // A choice that an add-on gives keeps its table in the add-on: the database reads no roll and no cap of it.
    // So it does of a table that is closed, missing or changed by an option: one answer for the three.
    const choice = listOf(option.data.choices).filter(isObject).find((c) => c.id === choiceId);
    if (spellBookKindOf(choiceId, option.data.choices) === 'advanced') {
      const table = choice && ofKindByRef(open.filter((t) => t.packId === option.packId), 'table', choice.tableId)?.data;
      const moves = Object.values(isObject(table?.byOption) ? table.byOption : {}).some((over) => isObject(over) && ('rows' in over || 'columns' in over));
      if (!table || moves) return null;
    }
    const winner = { source: { packId: option.packId }, rule: { id: option.packEntryId }, choiceId } as RuleGroup['winner'];
    return spellBookRuleOf({ ruleGroups: [{ ruleKey: SPELL_BOOKS_RULE_KEY, topic: '', offers: [winner], winner, picked: false }], all });
  };

  const rulesFor = (hero: Row) => {
    const campaign = hero.campaign_id;
    const classes = listOf(hero.classes).filter(isObject);
    const casters = classes
      .map((held) => ({ held, ...entryNow(campaign, 'class', held.classRef, ['spellcasting', 'progression']) }))
      .filter((c): c is typeof c & { data: Row } => isObject(c.data?.spellcasting));
    const caster = casters.find((c) => (c.data.spellcasting as Row).type === 'book') ?? casters[0];
    const casting = (caster?.data.spellcasting ?? {}) as Row;
    const level = classes.length === 1 ? Number(hero.level) : Number(caster?.held.level ?? hero.level);
    const listId = characterListId(caster?.data, hero.creation);
    const levels = listId ? entryNow(campaign, 'spellList', listId, ['levels']).data?.levels : null;
    const formula = entriesOf(campaign, 'hook').some(({ data }) => data.from !== 'classProgression' && [data.target].flat().includes('spellSlots'));
    const row = listOf(caster?.data.progression).filter(isObject).filter((r) => typeof r.level === 'number' && r.level <= level).sort((a, b) => Number(b.level) - Number(a.level))[0];
    const rule = bookRule(campaign);
    const fields = isObject(hero.fields) ? hero.fields : {};
    const made = isObject(hero.creation) && isObject(hero.creation.scores) ? hero.creation.scores : {};
    const score = rule?.ability ? [fields[rule.ability], fields[rule.ability.toLowerCase()], made[rule.ability]].find((n) => typeof n === 'number') : undefined;
    const scores = rule?.ability && typeof score === 'number' ? { [rule.ability]: score } : {};
    // Asked of `progression` alone: a change of the class's `spellcasting` that is not read here moves no spells a day.
    const slots = caster && entryNow(campaign, 'class', caster.held.classRef, ['progression']).sure && !formula ? (listOf(row?.spellSlots).map((n) => (typeof n === 'number' ? n : 0)) as number[]) : null;
    return {
      ...scrollCopyOf(casting),
      usesUp: !isObject(casting.scrollCopy) || casting.scrollCopy.consumesScroll !== false,
      rolls: rule === null ? null : copyChanceOf(rule, scores) !== null,
      levelOf: (spell: string) => levelOf(campaign, levels, [listId, String(caster?.held.classRef ?? '')].filter(Boolean), spell),
      roomAt: (at: number | null) => (at === null || rule === null || (rule.kind === 'standard' && slots === null) ? null : bookCapAt(rule, at, { slots: slots ?? [], scores })),
    };
  };

  const copy_spell = (args: Row, tag: Tag): Answer => {
    const hero = tables.actors.find((a) => a.id === args.actor);
    if (!hero || hero.status === 'archived' || !host.mayPlay(hero.campaign_id, hero.id)) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    const lines = host.requestTargets('inventory_lines', tag).length;
    if (lines + host.requestTargets('actors', tag).length + host.requestTargets('spell_books', tag).length + host.requestTargets('spell_failures', tag).length > 0) return { data: lines > 0, error: null };
    if (typeof args.copied !== 'boolean') return raised('Copied or Failed?');
    const spell = words(args.spell);
    const thing = tables.inventory_lines.find((l) => l.id === args.line && l.actor_id === hero.id && (l.approval ?? 'approved') === 'approved' && (l.identified ?? true) === true);
    const copy = (thing?.item_data ?? {}) as Row;
    const holds = thing && spell.length > 0 && spell.length <= 80 && Array.isArray(copy.spells) && heldSpellsOf(entryNow(hero.campaign_id, 'item', thing.source_entry_id, ['spells'], copy).data ?? {}).includes(spell);
    if (!thing || !holds) return raised('This character carries nothing that holds that spell.');

    const books = tables.spell_books.filter((b) => b.actor_id === hero.id && !b.undone);
    const book = books.find((b) => b.id === args.book);
    if (!book) return raised("That spell book isn't there any more.");
    if (book.state !== null) return raised('That spell book is lost or destroyed.');
    if (books.some((b) => b.state === null && listOf(b.spells).includes(spell))) return raised('That spell is in a spell book already.');
    const failure = tables.spell_failures.find((f) => f.actor_id === hero.id && f.spell === spell && !f.undone);
    if (failure && failure.again_at_level === null) return raised("That spell failed before, and can't be learned.");
    if (failure && Number(failure.again_at_level) > Number(hero.level)) return raised(`That spell failed before. Try again at level ${String(failure.again_at_level)}.`);

    const rules = rulesFor(hero);
    if (rules.when === 'downtime') return raised('Copying a spell takes downtime in this campaign.');
    if (!args.copied && rules.rolls === false) return raised("A copy has no roll in this campaign, so it can't fail.");
    const at = rules.levelOf(spell);
    const room = rules.roomAt(at);
    if (room !== null && listOf(book.spells).filter((s) => rules.levelOf(String(s)) === at).length >= room) return raised("That spell book is full at this spell's level.");

    const change = (table: 'spell_books' | 'spell_failures' | 'inventory_lines', row: Row, patch: Row) => {
      const was = structuredClone(row);
      Object.assign(row, patch);
      host.log(table, was, structuredClone(row), tag);
    };
    const known = listOf(hero.spell_book) as string[];
    if (args.copied) {
      if (known.includes(spell)) change('spell_books', book, { spells: [...listOf(book.spells), spell] });
      else if (known.length >= 200) return raised("A character's spell books hold at most 200 different spells.");
      else host.listWithBookInHand(hero, [...known, spell], book, tag);
    } else if (rules.onFailure !== 'again') {
      const again = rules.onFailure === 'nextLevel' ? Math.min(Number(hero.level) + 1, 100) : null;
      if (failure) change('spell_failures', failure, { again_at_level: again });
      else {
        const made: Row = { id: host.newId('spell-failure'), campaign_id: hero.campaign_id, actor_id: hero.id, spell, again_at_level: again, undone: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        tables.spell_failures.push(made);
        host.log('spell_failures', null, structuredClone(made), tag);
      }
    }
    if (!rules.usesUp || isSpellBookThing(String(thing.category ?? ''), String(thing.name ?? ''))) return { data: false, error: null };
    if (Number(thing.qty) > 1) change('inventory_lines', thing, { qty: Number(thing.qty) - 1, version: Number(thing.version ?? 1) + 1 });
    else {
      tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== thing.id);
      host.log('inventory_lines', structuredClone(thing), null, tag);
    }
    return { data: true, error: null };
  };

  return { copy_spell, entryNow };
}
