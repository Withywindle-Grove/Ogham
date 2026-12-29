// The stand-in's copy of a shared room at an inn (#2270; …_town_2270_share_room.sql): who shares, the two commands, what
// ends a share unasked, and what an Undo does to one. The room itself is townInn.ts's. Held to the database by
// townShare.scenario.ts and townShareHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.room_sharers from 20270102000550_town_2270_share_room.sql
// mirrors: private.room_has_bed from 20270102000550_town_2270_share_room.sql
// mirrors: private.end_share_of from 20270102000550_town_2270_share_room.sql
// mirrors: private.end_undone_reopens from 20270102000550_town_2270_share_room.sql
// mirrors: private.town_room_share_rules from 20270102000550_town_2270_share_room.sql
// mirrors: private.log_audience_town_room_shares from 20270102000550_town_2270_share_room.sql
// mirrors: public.share_town_room from 20270102000550_town_2270_share_room.sql
// mirrors: public.leave_town_room from 20270102000550_town_2270_share_room.sql
import { settlementReadable } from './townWhere.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const isOpen = (row: Row) => (row.ended_by ?? null) === null && row.undone !== true;
const roomOf = (tables: Tables, share: Row): Row | undefined => tables.town_rooms!.find((r) => r.id === share.room_id);

/** The access rule: the GM, the player of the one who shares, and the player of the one who pays. */
export function shareReadable(tables: Tables, row: Row, me: string | null, isGm: boolean, isMember: boolean): boolean {
  const room = roomOf(tables, row);
  return settlementReadable(tables.actors!, row, me, isGm, isMember) || (!!room && settlementReadable(tables.actors!, room, me, isGm, isMember));
}

/** Who reads a line of a share, the GM apart: the one who pays too, for a line of the set; of one who left, that one alone. */
export function shareLineReaders(tables: Tables, row: Row, type: unknown, reverting: Row | null | undefined): { audience: string; owner: unknown; readers: string[] | null } {
  const ownerOf = (actor: unknown) => {
    const found = tables.actors!.find((a) => a.id === actor);
    return found && (found.owner_type ?? 'user') === 'user' && found.owner_user_id ? String(found.owner_user_id) : null;
  };
  const own = ownerOf(row.actor_id);
  if (reverting ? reverting.audience === 'group' : type === 'lodging.shareRoom') {
    const readers = [...new Set([own, ownerOf(roomOf(tables, row)?.actor_id)])].filter((r) => r !== null);
    return readers.length > 0 ? { audience: 'group', owner: null, readers } : { audience: 'gm', owner: null, readers: null };
  }
  return { audience: own ? 'owner' : 'gm', owner: own, readers: null };
}

export interface ShareParts<Tag> {
  newId(): string;
  me(): string | null;
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  /** private.room_beds. */
  bedsOf(room: Row): number | null;
  madeBefore(table: 'town_room_shares', tag: Tag): unknown;
  untagged(tag: Tag, command: string): Result | null;
  clock(campaign: unknown): number;
  /** A line of the log: `type` names it, `request` is the id it is filed under when that is not the request's own. */
  log(before: Row | null, after: Row, tag: Tag, as: { type?: string; request?: string; reason?: string; reverting?: Row }): void;
}

export function townShare<Tag>(tables: Tables, parts: ShareParts<Tag>) {
  const shares = () => tables.town_room_shares!;
  const openIn = (room: unknown) => shares().filter((s) => s.room_id === room && isOpen(s));
  const sharersOf = (room: Row): unknown[] => (isOpen(room) ? openIn(room.id).map((s) => s.actor_id) : []);
  /** What a line says of itself alone: one who was taken out does not read who joined. */
  const words = (room: Row | undefined, who: unknown) => JSON.stringify({ shared: { payer: room?.actor_id ?? null, who } });

  const change = (row: Row, patch: Row, tag: Tag, as: Parameters<ShareParts<Tag>['log']>[3]) => {
    const was = structuredClone(row);
    Object.assign(row, patch, { updated_at: new Date().toISOString() });
    parts.log(was, structuredClone(row), tag, as);
  };

  /** `but`: rows that leave their bed in the same step. */
  const hasBed = (room: Row | undefined, but: readonly unknown[]): boolean => {
    const beds = room ? parts.bedsOf(room) : null;
    return beds !== null && beds >= 2 + openIn(room!.id).filter((s) => !but.includes(s.id)).length;
  };

  const endShareOf = (actor: unknown, link: unknown, tag: Tag) => {
    const open = shares().find((s) => s.actor_id === actor && isOpen(s));
    if (open) change(open, { ended_by: 'left', ended_seconds: parts.clock(open.campaign_id) }, tag, { type: 'lodging.leaveRoom', request: String(link), reason: words(roomOf(tables, open), actor) });
  };

  /** An Undo took the share or the room `link` back: what it had ended is open again, while there is a bed. */
  const reopen = (link: unknown, tag: Tag) => {
    const was = tables.events!.filter((e) => e.request_id === link && e.target_table === 'town_room_shares' && !e.reverts_event_id && !tables.events!.some((r) => r.reverts_event_id === e.id)).at(-1);
    const share = was && shares().find((s) => s.id === was.target_id && s.undone !== true && (s.ended_by ?? null) !== null);
    if (!share || !hasBed(roomOf(tables, share), [share.id]) || shares().some((s) => s.actor_id === share.actor_id && isOpen(s))) return;
    change(share, { ended_by: null, ended_seconds: null }, tag, { request: crypto.randomUUID(), reverting: was });
  };

  /** Why an Undo of these lines is refused: a bed that is gone. `made`: the rows that it takes back. */
  const undoRefusal = (changes: readonly Row[], made: readonly Row[]): string | null => {
    const freed = made.map((e) => e.target_id);
    const back = changes.filter((e) => e.target_table === 'town_room_shares' && !made.includes(e) && e.before && (e.after as Row | null));
    const opening = shares().filter((s) => !isOpen(s) && back.some((e) => e.target_id === s.id));
    return opening.some((s) => !hasBed(roomOf(tables, s), [...freed, s.id])) ? 'There is no free bed in that room now.' : null;
  };
  /** Before an Undo puts `row` back open: the other share that this character has since ends. */
  const beforeBack = (row: Row, tag: Tag) => {
    if (!isOpen(row)) endShareOf(row.actor_id, row.id, tag);
  };

  const share = ({ campaign, room: id, sharers }: Row, tag: Tag): Result => {
    const room = tables.town_rooms!.find((r) => r.id === id && r.campaign_id === campaign);
    if (!room || !parts.guestOf(campaign, room.actor_id)) return no("You don't have permission to do that.", '42501');
    const before = parts.madeBefore('town_room_shares', tag);
    if (before) return { data: before, error: null };
    const untagged = parts.untagged(tag, 'lodging.shareRoom');
    if (untagged) return untagged;
    if (!isOpen(room)) return no("That room isn't taken now. Nothing changed.");
    const wanted = [...new Set((Array.isArray(sharers) ? sharers : []).filter(Boolean).map(String))];
    const had = sharersOf(room);
    const joining = wanted.filter((w) => !had.includes(w)).sort();
    const mayJoin = (who: string) =>
      who !== room.actor_id &&
      tables.actors!.some((a) => a.id === who && a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active') &&
      parts.whereOf(campaign, who)?.town.id === room.town_id;
    if (!joining.every(mayJoin)) return no('You can only share with a character who is in this town now.');
    if (joining.length > 0) {
      const beds = parts.bedsOf(room);
      if (beds === null) return no("Nobody can share this room: it doesn't say how many beds it has.");
      if (1 + wanted.length > beds) return no(`There aren't enough beds in that room: it has ${beds}.`);
    }
    const as = (who: unknown) => ({ type: 'lodging.shareRoom', reason: words(room, who) });
    const wrote: string[] = [];
    for (const gone of openIn(room.id).filter((s) => !wanted.includes(String(s.actor_id)))) {
      change(gone, { ended_by: 'out', ended_seconds: parts.clock(campaign) }, tag, as(gone.actor_id));
      wrote.push(String(gone.id));
    }
    for (const actor of joining) {
      const made = parts.newId();
      endShareOf(actor, made, tag);
      const now = new Date().toISOString();
      const row: Row = {
        id: made, campaign_id: campaign, room_id: room.id, actor_id: actor, began_seconds: parts.clock(campaign), ended_seconds: null, ended_by: null, undone: false,
        created_by: parts.me(), created_at: now, updated_at: now,
      };
      shares().push(row);
      parts.log(null, structuredClone(row), tag, as(actor));
      wrote.push(made);
    }
    return { data: wrote.sort()[0] ?? null, error: null };
  };

  const leave = ({ campaign, actor, room: id }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return no("You don't have permission to do that.", '42501');
    const before = parts.madeBefore('town_room_shares', tag);
    if (before) return { data: before, error: null };
    const untagged = parts.untagged(tag, 'lodging.leaveRoom');
    if (untagged) return untagged;
    const room = tables.town_rooms!.find((r) => r.id === id && r.campaign_id === campaign && isOpen(r));
    const mine = room && openIn(room.id).find((s) => s.actor_id === actor);
    if (!mine) return no(`${String(guest.name)} doesn't share that room now.`);
    change(mine, { ended_by: 'left', ended_seconds: parts.clock(campaign) }, tag, { type: 'lodging.leaveRoom', reason: words(room, actor) });
    return { data: mine.id, error: null };
  };

  /** The live room that this character shares, for its read. */
  const roomSharedBy = (actor: unknown): Row | undefined => {
    const mine = shares().find((s) => s.actor_id === actor && isOpen(s));
    const room = mine && roomOf(tables, mine);
    return room && isOpen(room) ? room : undefined;
  };

  return { sharersOf, roomSharedBy, endShareOf, reopen, undoRefusal, beforeBack, rpcs: { share_town_room: share, leave_town_room: leave } };
}
