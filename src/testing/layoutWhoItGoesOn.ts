// Who a spell's effect goes on, for the layout checks (specs/magic-tab.md, MGT7, #1005; page 104, frames 104-H1 to H3,
// Q22 and Q23), with &who=… beside &magic=1&embers=arcane|divine&magicTab=1&magicPage=…: `frame`, the six people of
// 104-H1, Fen warded with 2 turns left and the caster's name short; `all`, 104-H3's hireling and animals too; `messy`, long names, a word that cannot
// break, a status with a long name and 999 turns left; `alone`, nobody else. The caster is the page's
// own Wren. Two spells are added and pinned: Ward of the fen, and one whose name is long. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

type Kind = 'pc' | 'hireling' | 'animal';
type Person = [name: string, kind: Kind, turnsLeft?: number];

const SIX: Person[] = [['Ash', 'pc'], ['Corwin', 'pc'], ['Dell', 'pc'], ['Fen', 'pc', 2], ['Tam', 'pc']];
const PEOPLE: Record<string, Person[]> = {
  frame: SIX,
  all: [...SIX, ['Old Hob', 'hireling'], ['Bess', 'animal'], ['Mutt', 'animal']],
  messy: [
    ['Bartholomew Underbough-Fenwick, Keeper of the Seventh Sluice-Gate of Saltwick Stair', 'pc', 999],
    ['Reedreedreedreedreedreedreedreedreedreedreed', 'pc', 1],
    ['Al', 'pc'],
    ['The lantern-bearer who will not say where the drowned road ends', 'hireling', 7],
    ['Bramblewhisker the Third', 'animal'],
  ],
  alone: [],
};

const TURN = 600;
const LONG_SPELL = 'The long lantern that shows the drowned road to whoever carries it after dark';
const LONG_CONDITION = 'Warded by the light of the drowned abbey until its last bell';

export function addWhoItGoesOn(world: FakeWorld, search: URLSearchParams, wren: Record<string, unknown>, owner: string) {
  const who = search.get('who') ?? 'frame';
  const campaign = String(wren.campaign_id);
  const messy = who === 'messy';
  const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('condition', 'fen-warded', messy ? LONG_CONDITION : 'Warded', {});
  const friends = { conditionId: 'fen-warded', targets: { text: 'friends within 10 paces', mayIncludeCaster: who !== 'alone' }, range: 'touch', notes: 'The reeds bend away.' };
  entry('spell', 'fen-ward', 'Ward of the fen', { ...friends, duration: { value: messy ? 999 : 6, unit: 'turn' } });
  entry('spell', 'long-ward', LONG_SPELL, { ...friends, duration: { value: 1, unit: 'turn' } });
  const row = world.tables.character_play.find((r) => r.actor_id === wren.id)!;
  row.prepared = [...(row.prepared as object[]), ...['fen-ward', 'long-ward'].flatMap((spell) => [{ spell, level: 1 }, { spell, level: 1 }])];
  row.pins = ['fen-ward', 'long-ward'].map((key) => ({ kind: 'spell', key }));
  if (who === 'frame') wren.name = 'Wren';
  // The people here are the picture's alone.
  for (const other of world.tables.actors) if (other.campaign_id === campaign && other.id !== wren.id) other.status = 'archived';
  for (const [name, kind, turnsLeft] of PEOPLE[who] ?? SIX) {
    const id = world.addCharacter(campaign, name, { ownerId: owner, approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { kind, level: 1, hp_current: 5, hp_max: 5 });
    if (turnsLeft === undefined) continue;
    const seconds = Math.max(6, turnsLeft) * TURN;
    world.tables.character_statuses.push({
      id: `status-${id}`, campaign_id: campaign, actor_id: id, name: messy ? LONG_CONDITION : 'Warded', condition_id: 'fen-warded', icon: null, source: 'condition', stacks: 1, stacking: false, levels: null, level: null, note: null,
      started_at: now + turnsLeft * TURN - seconds, ends_at: now + turnsLeft * TURN, total_seconds: seconds, unit: 'turn', secret: false, until_rest: false, ended_at: null, end_reason: null, caster_id: null,
      length_figures: null, ended_for: null, concentration_id: null, undone: false, version: 1, created_at: '2026-12-02T10:00:00Z',
    });
  }
}
