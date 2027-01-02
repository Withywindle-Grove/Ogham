// The stand-in's pick that a player makes of what is owed to a character in play (#2803; one file per module). The app's
// own readers say what is owed (spellsLeft.ts, spellListOwed.ts), so the shared scenarios
// (src/testing/scenarios/newPicks.scenario.ts) hold the database's own reading against the app's.
// mirrors: public.pick_owed from 20270102002200_new_picks_2803_by_the_player.sql
// mirrors: private.owed_pick_problem from 20270102002200_new_picks_2803_by_the_player.sql
import { patronInSetting } from '../../app/patronGarb.ts';
import { cantripsOwedPlan, firstSpellsOwedPlan, kindredOwed, type SpellsLeft } from '../../app/spellsLeft.ts';
import { spellListOwed } from '../../app/spellListOwed.ts';
import { bookOf, picksFromBook, spellIdNow, type FirstSpellsPlan } from '../../modules/characters/firstSpells.ts';
import { madeFreeform } from '../../modules/characters/freeform.ts';
import { spellBookRuleOf } from '../../modules/characters/spellBookRule.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { settingOfCampaign } from './entriesInPlay.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
type Answer = { data: unknown; error: { message: string; code?: string } | null };

/** What the pick needs of the stand-in around it. */
export interface PickOwedHost {
  tables: Record<string, Row[]>;
  me: () => unknown;
  isMember: (campaign: unknown) => boolean;
  repeated: (tag: Tag, id: unknown) => boolean;
  log: (table: 'actors', before: Row | null, after: Row | null, tag: Tag) => void;
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const raised = (message: string): Answer => ({ data: null, error: { message, code: 'P0001' } });
const NOT_OWED = "That pick isn't owed to this character now.";
const ASK_GM = 'Only your GM can pick this one.';
const classRefOf = (hero: Row) => words((Array.isArray(hero.classes) ? (hero.classes[0] as Row | undefined) : undefined)?.classRef) || null;

/** Whether the class gives first spells, or spells by level, by a field that the database does not read. */
function unknownWay({ firstSpells, learnByLevel, knownByLevel }: Row): boolean {
  const other = (row: unknown, known: readonly string[]) => isObject(row) && Object.keys(row).some((key) => !known.includes(key));
  const byLevel = [learnByLevel, knownByLevel].find(Array.isArray) as unknown[] | undefined;
  return other(firstSpells, ['choose', 'given', 'rollTable', 'note']) || !!byLevel?.some((row) => other(row, ['level', 'count', 'note']));
}

export function pickOwedIn({ tables, me, isMember, repeated, log }: PickOwedHost) {
  /** Why the spells are not owed; null when each is. */
  function problem(hero: Row, spells: string[]): string | null {
    const setting = settingOfCampaign(tables, hero.campaign_id);
    const entries = setting.all.filter((e) => e.kind === 'spell');
    const ids = spells.map((id) => spellIdNow(entries, id));
    const classRef = classRefOf(hero);
    const left: SpellsLeft = { classRef, raceRef: words(hero.race_ref) || null, level: Number(hero.level ?? 1), creation: hero.creation, fields: hero.fields, spellBook: hero.spell_book };
    const held = (Array.isArray(hero.spell_book) ? hero.spell_book.map(String) : []).map((id) => spellIdNow(entries, id));
    if (new Set(ids).size < ids.length || ids.some((id) => held.includes(id) || !entryByRef(entries.filter((e) => !e.optionOff), 'spell', id))) return NOT_OWED;
    const byHand = madeFreeform(hero.creation);
    const taken = (plan: FirstSpellsPlan) => bookOf(plan, picksFromBook(plan, ids));
    const casting = entryByRef(setting.all, 'class', classRef)?.data.spellcasting;
    // A way to give first spells that the database does not know: all but the kindred's part goes to the GM.
    const kin = byHand ? null : (kindredOwed(setting, left)?.plan ?? null);
    const rest = kin ? ids.filter((id) => !taken(kin).includes(id)) : ids;
    if (rest.length > 0 && isObject(casting) && unknownWay(casting)) return ASK_GM;
    // A patron moves spells on and off the class's list: one that it moves is not judged.
    if (isObject(casting) && patronInSetting(setting, hero.creation)?.swaps.some((s) => rest.includes(s.with) || (!!s.replaces && rest.includes(s.replaces)))) return ASK_GM;
    const first = byHand ? null : firstSpellsOwedPlan(setting, left);
    const plans = [first, first ? null : kin, first ? null : cantripsOwedPlan(setting, left)].filter((p): p is NonNullable<typeof p> => p !== null);
    if (!ids.every((id) => plans.some((plan) => taken(plan).includes(id)))) return NOT_OWED;
    // What the database does not read, it leaves to the GM.
    const fromList = first ? picksFromBook(first, ids) : null;
    if (fromList && fromList.chosen.length + Object.values(fromList.learned ?? {}).flat().length > 0 && isObject(casting) && casting.type === 'book' && spellBookRuleOf(setting).kind === 'advanced') return ASK_GM;
    return null;
  }

  return {
    pick_owed: ({ campaign, actor, spells, list }: Row, tag: Tag): Answer => {
      const hero = tables.actors!.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!isMember(campaign) || hero?.owner_type !== 'user' || hero.owner_user_id !== me()) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      if (repeated(tag, actor)) return { data: null, error: null };
      if ((hero.kind ?? 'pc') !== 'pc' || hero.approval !== 'approved' || (hero.status ?? 'active') !== 'active') return raised("That character isn't in play in this campaign.");
      const wanted = words(list);
      const asked = Array.isArray(spells) ? spells.map((id) => String(id).trim()) : [];
      if (!!wanted === asked.length > 0) return raised(NOT_OWED);
      const record = isObject(hero.creation) ? hero.creation : {};
      if (wanted) {
        const setting = settingOfCampaign(tables, campaign);
        const offers = (entryByRef(setting.all, 'class', classRefOf(hero))?.data.spellcasting as Row | undefined)?.listId;
        if (Array.isArray(offers) && offers.includes(words(record.spellList))) return raised('This character has a spell list already.');
        const owed = madeFreeform(record) ? null : spellListOwed(setting, { classRef: classRefOf(hero), creation: record });
        if (!owed?.lists.some((l) => l.id === wanted)) return raised(NOT_OWED);
      } else {
        const why = problem(hero, asked);
        if (why) return raised(why);
      }
      const before = structuredClone(hero);
      if (wanted) hero.creation = { ...record, spellList: wanted };
      else hero.spell_book = [...(Array.isArray(hero.spell_book) ? hero.spell_book : []), ...asked];
      // The function names its own line, whatever name the device sent (grimoire.event_type).
      log('actors', before, structuredClone(hero), { type: 'character.pickOwed', level: 'simple', requestId: tag?.requestId ?? crypto.randomUUID() });
      return { data: null, error: null };
    },
  };
}
