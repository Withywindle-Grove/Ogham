// The days of the lake town for the layout checks (#2246, #2271, #2275; layoutTownPage.ts, its settings beside that file's own):
//   &sky=due          the setting has weather and the day has none;
//   &sky=in|long      today's weather is in: a short one, or one with a long name;
//   &sky=waiting      the season is not known yet;
//   &sky=unset        the setting has weather, and no table for it;
//   &idle=1           no session runs;
//   &wait=night|day|left|all   what waits at the inn, as innWaitScenes.tsx has it, with its `&many`;
//   &living=on|off|long   the setting has ways of living; players pay by them, or not.
// Invented names only (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';
import { answerInnWaits } from './innWaitScenes.tsx';
import { addWaysOfLiving } from './lifestyleScenes.tsx';

const PACK = 'pack-lake';
const LONG = 'A grey, drowning rain that comes sideways off the lantern coast';

export function addTownDays(world: FakeWorld, { campaign, sam, wren }: Record<'campaign' | 'sam' | 'wren', string>, query: URLSearchParams): void {
  const [sky, living] = [query.get('sky'), query.get('living')];
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  if (sky) {
    entry('table', { id: 'lake-sky', name: 'Lake sky', die: 'd6', rows: [{ min: 1, max: 2, result: 'Mist on the water', tags: ['damp'] }, { min: 3, max: 4, result: 'Clear' }, { min: 5, max: 6, result: LONG, tags: ['damp'] }] });
    const tables = sky === 'waiting' ? { spring: 'lake-sky', autumn: 'lake-sky' } : sky === 'unset' ? {} : { any: 'lake-sky' };
    entry('rulesSet', { id: 'lake-sky-rules', name: 'Lake sky rules', weather: { rollEvery: { value: 1, unit: 'day' }, tables, tags: { damp: { name: 'Damp', note: 'Lamps burn low, and a torch takes two tries.' } } } });
  }
  if (sky === 'in' || sky === 'long') {
    const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
    world.tables.weather_rolls.push({ id: 'weather-lake', campaign_id: campaign, expedition_id: null, period: 0, starts_at: now, table_id: 'lake-sky', roll: sky === 'in' ? '1' : '6', result: sky === 'in' ? 'Mist on the water' : LONG, tags: ['damp'], entered_by: sam, entered_at: '2026-12-30T09:00:00Z', corrected_by: null, undone: false, version: 1 });
  }
  if (living) addWaysOfLiving(world, living);
  if (query.has('wait')) answerInnWaits(world, wren, query);
  if (query.get('idle') === '1') for (const session of world.tables.sessions.filter((s) => s.campaign_id === campaign && !s.ended_at)) session.ended_at = '2026-12-30T10:00:00Z';
}
