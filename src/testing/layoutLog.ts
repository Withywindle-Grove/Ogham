// The log's states for the layout checks (#2506), invented: `&log=blank`, no line at all; `one`, one line; `unread`, the
// log cannot be read; `many`, 70 lines with messy names, a pack update with its list on top, and older ones to show.
import type { FakeWorld } from './fakeDb.ts';

export function addLog(world: FakeWorld, flag: string, { campaign, gm, wren }: { campaign: string; gm: string; wren: string }) {
  if (flag === 'unread') return world.failTable('events', 'Failed to fetch');
  const here = (e: { campaign_id?: unknown }) => e.campaign_id === campaign;
  if (flag === 'blank' || flag === 'one') {
    const keep = flag === 'one' ? world.tables.events.filter(here)[0] : undefined;
    const lines = world.tables.events.filter((e) => !here(e) || e === keep);
    world.tables.events.splice(0, world.tables.events.length, ...lines);
    if (!keep) return;
    // One plain line, with no note under it.
    const notes = world.tables.notes.filter((n) => !here(n));
    world.tables.notes.splice(0, world.tables.notes.length, ...notes);
    return;
  }
  if (flag !== 'many') return;
  const long = 'Wilhelmina Thistledown-Ashgrove of the Lantern Wardens beyond the Drowned Causeway';
  const first = Math.max(...world.tables.events.map((e) => Number(e.seq)));
  const line = (n: number, type: string, table: string, id: string, before: unknown, after: unknown) =>
    world.tables.events.push({
      id: `event-log-${n}`, seq: first + n, campaign_id: campaign, type, level: 'simple', actor_user_id: gm, target_table: table, target_id: id, before, after,
      fiat: false, reason: null, reverts_event_id: null, audience: 'all', owner_user_id: null, reveal_at: 'now', request_id: `request-log-${n}`,
      created_at: new Date(Date.now() - (80 - n) * 60_000).toISOString(),
    });
  for (let n = 1; n < 70; n++) line(n, 'character.edit', 'actors', wren, { notes: '' }, { notes: `Page ${n}` });
  const text = `${long} owes the ferryman 999 herons. `.repeat(6).trim();
  const at = new Date(Date.now() - 12 * 60_000).toISOString();
  world.tables.notes.push({ id: 'note-log-long', campaign_id: campaign, created_by: gm, text, about_actor_id: wren, annotates_event_id: null, audience: 'all', owner_user_id: null, created_at: at, updated_at: at });
  line(70, 'note.add', 'notes', 'note-log-long', null, { text, about_actor_id: wren });
  line(71, 'library.update', 'packs', 'pack-river', null, {
    pack_id: 'pack-river', name: 'River Rules', from_version: '0.2', to_version: '0.3',
    added: ['Reed lamp', 'Ward of the fen', long], changed: ['Bog lurker', 'Rope, 50 ft'], removed: ['Old lantern'],
  });
}
