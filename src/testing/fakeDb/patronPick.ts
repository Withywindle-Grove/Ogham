// The stand-in's patron picked by a character in play, and that pick taken back (#2681; one file per module). Where the
// app has a reader of the same rule (the patron's classes and garb), that reader is used here.
// mirrors: public.pick_patron from 20270102002120_patron_2681_pick_in_play.sql
// mirrors: public.undo_pick_patron from 20270102002120_patron_2681_pick_in_play.sql
import { garbItemIds, readPatron } from '../../modules/characters/patrons.ts';
import { entryByOldId, entryInPlay } from './entriesInPlay.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
type Answer = { data: unknown; error: { message: string; code?: string } | null };

/** What the pick needs of the stand-in around it. */
export interface PatronPickHost {
  tables: Record<string, Row[]>;
  me: () => unknown;
  isGm: (campaign: unknown) => boolean;
  isMember: (campaign: unknown) => boolean;
  repeated: (tag: Tag, id: unknown) => boolean;
  log: (table: 'actors' | 'inventory_lines', before: Row | null, after: Row | null, tag: Tag, reverting?: Row) => void;
  /** A free line of one of this library entry on the character, as a level's garb comes. */
  garbLine: (entry: Row, campaign: unknown, actor: unknown) => Row;
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const raised = (message: string): Answer => ({ data: null, error: { message, code: 'P0001' } });
const refused: Answer = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
const done: Answer = { data: null, error: null };
/** The function names its own lines, whatever name the device sent (grimoire.event_type). */
const ownName = (tag: Tag, type: string): Tag => ({ type, level: 'simple', requestId: tag?.requestId ?? crypto.randomUUID() });

/** The highest spell level the class casts at this level (private.top_spell_level); null without a progression. */
function topSpell(klass: Row | undefined, level: number): number | null {
  const rows = listOf(klass?.progression).filter(isObject);
  if (rows.length === 0) return null;
  const at = rows.filter((r) => typeof r.level === 'number' && r.level <= level).sort((a, b) => Number(b.level) - Number(a.level))[0];
  return listOf(at?.spellSlots).reduce<number>((top, n, i) => (typeof n === 'number' && n > 0 ? i + 1 : top), 0);
}

export function patronPickIn(host: PatronPickHost) {
  // Read at each call: the stand-in replaces a table's list when a row goes.
  const { tables } = host;
  const mayFor = (campaign: unknown, hero: Row | undefined) => host.isGm(campaign) || (host.isMember(campaign) && hero?.owner_type === 'user' && hero.owner_user_id === host.me());
  const inPlay = (hero: Row | undefined): hero is Row => !!hero && hero.approval === 'approved' && (hero.status ?? 'active') === 'active' && (hero.kind ?? 'pc') === 'pc';
  const attached = (campaign: unknown, kind: string) =>
    (tables.library_entries ?? []).filter((e) => e.kind === kind && (tables.campaign_packs ?? []).some((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id));
  const named = (campaign: unknown, kind: string, id: string) => {
    const now = attached(campaign, kind);
    const own = now.filter((e) => e.pack_entry_id === id);
    if (own.length > 0) return own;
    const later = entryByOldId(tables, campaign, kind, id);
    return later ? now.filter((e) => e.pack_entry_id === later) : [];
  };
  const undoneAlready = (event: Row) => tables.events!.some((r) => r.reverts_event_id === event.id);

  return {
    pick_patron: ({ campaign, actor, patron, garb }: Row, tag: Tag): Answer => {
      const hero = tables.actors!.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!mayFor(campaign, hero)) return refused;
      if (host.repeated(tag, actor)) return done;
      if (!inPlay(hero)) return raised("That character isn't in play in this campaign.");
      const record = isObject(hero.creation) ? hero.creation : {};
      if (isObject(record.patron) && words(record.patron.id)) return raised('That was picked already.');
      const picked = named(campaign, 'patron', words(patron)).find((e) => entryInPlay(tables, campaign, e));
      if (!picked) return raised("That isn't in this campaign's setting rules now.");
      const read = readPatron({ packEntryId: String(picked.pack_entry_id), name: String(picked.name), data: (picked.data ?? {}) as Row });
      const classRef = words((listOf(hero.classes)[0] as Row | undefined)?.classRef);
      const classes = named(campaign, 'class', classRef);
      if (!read.classes.some((id) => id === classRef || classes.some((c) => c.pack_entry_id === id))) return raised("That isn't open to this character's class.");
      const top = topSpell(classes[0]?.data as Row | undefined, Number(hero.level ?? 1));
      const due = garbItemIds(read, top ?? Infinity).flatMap((id) => named(campaign, 'item', id).map((e) => e.id));
      const ids = listOf(garb);
      if (ids.length > 20 || new Set(ids).size < ids.length || !ids.every((id) => due.includes(id))) return raised("That garb isn't given with it.");
      const lines = ids.map((id) => host.garbLine(tables.library_entries!.find((e) => e.id === id)!, campaign, actor));
      const own = ownName(tag, 'character.pickPatron');
      const before = structuredClone(hero);
      hero.creation = {
        ...record,
        patron: { id: read.id, name: read.name },
        patronGarb: { patron: read.id, items: lines.map((l) => l.source_entry_id), lines: lines.map((l) => ({ id: l.id, qty: 1 })) },
      };
      host.log('actors', before, structuredClone(hero), own);
      for (const line of lines) {
        tables.inventory_lines!.push(line);
        host.log('inventory_lines', null, structuredClone(line), own);
      }
      return done;
    },
    undo_pick_patron: ({ campaign, actor }: Row, tag: Tag): Answer => {
      const hero = tables.actors!.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!mayFor(campaign, hero)) return refused;
      if (host.repeated(tag, actor)) return done;
      if (!inPlay(hero)) return raised("That character isn't in play in this campaign.");
      const events = [...tables.events!].sort((a, b) => Number(a.seq) - Number(b.seq));
      // A pick in play: no patron on the record before the line, one after it, and no approval since.
      const creationIn = (side: unknown): Row => (isObject(side) && isObject(side.creation) ? side.creation : {});
      const putOn = (e: Row) =>
        isObject(e.before) && 'creation' in e.before && !creationIn(e.before).patron && !!creationIn(e.after).patron &&
        !events.some((later) => later.target_table === 'actors' && later.target_id === actor && Number(later.seq) > Number(e.seq) && isObject(later.after) && later.after.approval === 'approved');
      const pick = events.filter((e) => e.target_table === 'actors' && e.target_id === actor && e.type === 'character.pickPatron' && !e.reverts_event_id && putOn(e)).at(-1);
      const after = ((pick?.after as Row | undefined)?.creation ?? {}) as Row;
      const record = (isObject(hero.creation) ? hero.creation : {}) as Row;
      if (!pick || undoneAlready(pick) || JSON.stringify(record.patron) !== JSON.stringify(after.patron)) return raised('That was already undone.');
      if (!host.isGm(campaign) && pick.actor_user_id !== host.me()) return refused;
      if ((tables.level_ups ?? []).some((l) => l.actor_id === actor && !l.undone && events.some((e) => e.target_table === 'level_ups' && e.target_id === l.id && Number(e.seq) > Number(pick.seq)))) return raised('A level was taken since. Undo the level first.');
      const garb = listOf((after.patronGarb as Row | undefined)?.lines).map((l) => (l as Row).id);
      const made = garb.map((id) => events.find((e) => e.target_table === 'inventory_lines' && e.target_id === id && e.before === null));
      const touched = (event: Row | undefined) => {
        const line = tables.inventory_lines!.find((l) => l.id === event?.target_id);
        return (
          !event ||
          !line ||
          Number(line.version ?? 1) !== 1 ||
          tables.inventory_lines!.some((l) => l.container_line_id === line.id) ||
          (tables.character_lights ?? []).some((c) => c.line_id === line.id) ||
          events.some(
            (e) =>
              Number(e.seq) > Number(event.seq) &&
              e.request_id !== event.request_id &&
              ((['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === line.id) ||
                (e.target_table === 'character_lights' && [e.before, e.after].some((side) => isObject(side) && side.line_id === line.id))),
          )
        );
      };
      if (made.some(touched)) return raised("The garb has been used since, so this can't be undone.");
      const own = ownName(tag, 'character.undoPickPatron');
      for (const event of made as Row[]) {
        const gone = structuredClone(tables.inventory_lines!.find((l) => l.id === event.target_id)!);
        tables.inventory_lines = tables.inventory_lines!.filter((l) => l.id !== event.target_id);
        host.log('inventory_lines', gone, null, own, event);
      }
      const before = structuredClone(hero);
      hero.creation = Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'patron' && key !== 'patronGarb'));
      host.log('actors', before, structuredClone(hero), own, pick);
      return done;
    },
  };
}
