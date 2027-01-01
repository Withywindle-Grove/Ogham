// The stand-in's copy of the log lines on an item that a hide, or the Undo of a tell, keeps for the GM. Part of
// ./eventsRead.ts until it grew too long. The same rule for the lines of a town's trades: ./townNamesFollow.ts.
// The copies, checked by the function-lineage check:
// mirrors: private.is_join_event from 20270102001770_town_2259_buy.sql
// mirrors: private.undone_at from 20270102001474_fix_1992_merged_line_log.sql
// mirrors: private.lines_absorbing from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql behind: #1542
// mirrors: private.gm_only_event from 20270102000020_speed_2311_log_access_check.sql behind: #2617
type Row = Record<string, unknown>;

/** The inventory lines' log types whose lines hold or take back what the GM told of a line (k22_tell, MG-1). */
const TELL_TYPES = ['inventory.tell', 'inventory.reveal'];
const TOLD_TYPES = [...TELL_TYPES, 'inventory.editLook', 'inventory.untell'];
/** The columns of a line that hold what may be told: its name, its copy, its told charges. */
const TOLD_COLUMNS = ['name', 'item_data', 'charges_left'];

/**
 * Like private.undone_at (#1992): the place in the log of the last Undo in a change's chain (its Undo, the Undo of that,
 * and so on), when the change is undone now; null when it stands.
 */
export function undoneAt(events: Row[], id: unknown): number | null {
  let undone = false;
  let last: Row | undefined;
  for (let next = events.find((e) => e.reverts_event_id === id); next; next = events.find((e) => e.reverts_event_id === last!.id)) {
    undone = !undone;
    last = next;
  }
  return undone ? Number(last!.seq) : null;
}

/** Like private.is_join_event: an add or a move that raised a line's count. Left out: `shop.buy`, which removes no line, so no stack is found by it. */
const isJoinEvent = (e: Row) =>
  ['inventory.add', 'inventory.move'].includes(String(e.type)) &&
  e.target_table === 'inventory_lines' &&
  e.before !== null && typeof e.before === 'object' && 'qty' in e.before &&
  e.after !== null && typeof e.after === 'object' && 'qty' in e.after &&
  Number((e.after as Row).qty) > Number((e.before as Row).qty);

/** The stack's own line of a condition's end that put the part back into it. */
const endedInto = (e: Row) => e.type === 'inventory.endCondition' && isJoinEvent({ ...e, type: 'inventory.move' });

/**
 * Like private.lines_absorbing: the line, then each stack it was merged into. A whole line moved onto a same-name stack
 * is removed in the same request that raises the stack's count, and the stack may itself be merged on; a part whose
 * condition ended goes back into its stack the same way (#1992). Not yet copied here: a part put back by the Undo of its
 * split (…_pack10b_fix4_1034_undone_split_and_partial_undo.sql; #1542).
 */
export function linesAbsorbing(events: Row[], line: unknown): Set<unknown> {
  const found = new Set<unknown>([line]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const d of events) {
      if (!found.has(d.target_id) || d.target_table !== 'inventory_lines' || d.after !== null || d.request_id == null) continue;
      for (const j of events) {
        if (j.request_id !== d.request_id || j.campaign_id !== d.campaign_id || j.target_id === d.target_id || j.actor_user_id !== d.actor_user_id || !(isJoinEvent(j) || endedInto(j))) continue;
        if (!found.has(j.target_id)) {
          found.add(j.target_id);
          grew = true;
        }
      }
    }
  }
  return found;
}

/**
 * Like private.gm_only_event, last in supabase/migrations/20270102001474_fix_1992_merged_line_log.sql
 * (#1034 finding 2; C1 of …_pack10b_1034_1033_category_and_sent_back_word.sql), for a reader who is not the GM: a look's
 * edit and a hide; a tell or reveal undone, or hidden again later; an Undo of any of those; and a line on an inventory
 * line that holds its name, its copy or its told charges while, on that line or a stack it was merged into, a hide
 * stands after it, or a tell or reveal made before it is undone after it; on such a stack, also one made before the merge
 * and undone after it (#1992). Caught by
 * src/testing/scenarios/hiddenLines.scenario.ts.
 */
export function gmOnlyEvent(events: Row[], event: Row): boolean {
  const type = String(event.type);
  if (type === 'inventory.editLook' || type === 'inventory.untell') return true;
  if (TELL_TYPES.includes(type)) {
    if (undoneAt(events, event.id) !== null) return true;
    const hiddenSince = events.some(
      (u) =>
        u.target_id === event.target_id && u.campaign_id === event.campaign_id && u.target_table === 'inventory_lines' &&
        u.type === 'inventory.untell' && Number(u.seq) > Number(event.seq) && undoneAt(events, u.id) === null,
    );
    if (hiddenSince) return true;
  }
  for (let root = event.reverts_event_id; root != null; ) {
    const above = events.find((e) => e.id === root);
    if (above && TOLD_TYPES.includes(String(above.type))) return true;
    root = above?.reverts_event_id;
  }
  if (event.target_table !== 'inventory_lines') return false;
  const holds = (snap: unknown) => snap !== null && typeof snap === 'object' && TOLD_COLUMNS.some((key) => key in (snap as Row));
  if (!holds(event.before) && !holds(event.after)) return false;
  const seq = Number(event.seq);
  // The hides and tells of the campaign that could keep the line (most campaigns have none: no walk of the stacks then).
  const keeping = events.filter(
    (u) =>
      u.campaign_id === event.campaign_id && u.target_table === 'inventory_lines' &&
      ((u.type === 'inventory.untell' && Number(u.seq) > seq && undoneAt(events, u.id) === null) ||
        (TELL_TYPES.includes(String(u.type)) && Number(undoneAt(events, u.id) ?? 0) > seq)),
  );
  if (keeping.length === 0) return false;
  const lines = linesAbsorbing(events, event.target_id);
  const mergedBetween = (u: Row) =>
    events.some(
      (d) =>
        d.target_id !== u.target_id && lines.has(d.target_id) && d.target_table === 'inventory_lines' && d.after === null &&
        Number(d.seq) > Number(u.seq) && Number(d.seq) < Number(undoneAt(events, u.id)),
    );
  return keeping.some(
    (u) => lines.has(u.target_id) && (u.type === 'inventory.untell' || Number(u.seq) < seq || (u.target_id !== event.target_id && mergedBetween(u))),
  );
}
