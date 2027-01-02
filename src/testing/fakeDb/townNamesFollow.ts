// The stand-in's copy of how a town's trades follow the name of an item that is told or hidden again
// (…_town_last_repairs.sql): the asks to sell it, and the log lines of a sale, an ask or an item left at a service. The
// database writes the lines down at the hide; here they are looked for as they are read. Held to the database by
// townSellHidden.scenario.ts and townLeftHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the
// function-lineage check:
// mirrors: private.town_names_follow from 20270102002110_town_last_repairs.sql
// mirrors: private.name_line_hidden from 20270102002110_town_last_repairs.sql
import { linesAbsorbing, undoneAt } from './hiddenLines.ts';
import { playerLinkText } from './playerLinks.ts';

type Row = Record<string, unknown>;

/** The name of an item's line changed: the asks to sell it, or a stack merged into it since, go by the one it shows now. */
export function asksFollow(tables: { events: Row[]; requests: Row[] }, line: Row, plain: (text: string) => string): void {
  for (const ask of tables.requests) {
    const prompt = ask.prompt as Row | undefined;
    if (ask.kind === 'shopSell' && ask.campaign_id === line.campaign_id && linesAbsorbing(tables.events, prompt?.line).has(line.id)) {
      const name = plain(String(line.name)).slice(0, 120);
      if (name === prompt?.name) continue;
      ask.prompt = { ...prompt, name };
      if (ask.version !== undefined) ask.version = Number(ask.version) + 1;
    }
  }
}

const TRADES = ['purses', 'requests', 'town_left_items', 'inventory_lines'];
const nameIn = (snap: unknown) => ((snap as Row | null)?.name as string | undefined) ?? null;
/** A name as a line of a trade holds it: plain, and cut at 120 letters. */
const saidOf = (name: string | null) => playerLinkText(name ?? '', []).slice(0, 120).trim();

/** Whether a line of a town's trade holds a name of its item that a hide, or the Undo of a tell, keeps from the players. */
export function tradeLineHidden(tables: { events: Row[]; requests: Row[] }, event: Row): boolean {
  const { events } = tables;
  if (!TRADES.includes(String(event.target_table)) || (event.target_table !== 'requests' && !String(event.reason ?? '').startsWith('{'))) return false;
  const text = [event.reason, ...[event.before, event.after].map((snap) => ((snap as Row | null)?.prompt as Row | undefined)?.name)].join('\n');
  const hidden = events.filter((u) => {
    if (u.campaign_id !== event.campaign_id || u.target_table !== 'inventory_lines' || Number(u.seq) < Number(event.seq) || undoneAt(events, u.id) !== null) return false;
    const told = u.reverts_event_id != null && events.find((o) => o.id === u.reverts_event_id && ['inventory.tell', 'inventory.reveal'].includes(String(o.type)));
    const name = nameIn(u.before);
    // With a line merged into the stack before the Undo, no older line is left out (#1992).
    const merged = () =>
      events.some((d) => d.target_table === 'inventory_lines' && d.campaign_id === u.campaign_id && d.after === null && d.target_id !== u.target_id && Number(d.seq) < Number(u.seq) && linesAbsorbing(events, d.target_id).has(u.target_id));
    return (u.type === 'inventory.untell' || (!!told && (Number(told.seq) < Number(event.seq) || merged()))) && !!name && name !== nameIn(u.after) && (text.includes(name) || (saidOf(name) !== saidOf(nameIn(u.after)) && text.includes(saidOf(name))));
  });
  if (hidden.length === 0) return false;
  const leftItem = (e: Row) => ((e.after as Row | null)?.left_item_id ?? (e.before as Row | null)?.left_item_id) as unknown;
  const isOf = (line: unknown) => hidden.some((u) => linesAbsorbing(events, line).has(u.target_id));
  return (
    events.some((e) => e.target_table === 'inventory_lines' && ((e.request_id != null && e.request_id === event.request_id) || (event.target_table === 'town_left_items' && leftItem(e) === event.target_id)) && isOf(e.target_id)) ||
    (event.target_table === 'requests' && tables.requests.some((r) => r.id === event.target_id && r.kind === 'shopSell' && isOf((r.prompt as Row).line)))
  );
}
