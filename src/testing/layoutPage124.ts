// The layout page's states of page 124 (#2635, #2636; approved 2027-01-01), only with &page124=<states, by commas>:
//   kindred  the characters named are Bog folk Lantern Wardens at level 8, the highest for them (124-2a, 2c);
//   last     the same at level 12, the class's last level (124-2b);
//   twice    the Bog folk roll each hit die twice, and the better roll counts (124-3a, 3b, 3S).
// They stand in a pack of their own, over the campaign's others. Invented names only (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const asked = (state: string): boolean => (new URLSearchParams(window.location.search).get('page124') ?? '').split(',').includes(state);

/** The trait that gives the two rolls. */
const TWICE = { name: 'Marsh-born', note: 'Roll each hit die twice. The better roll counts.', hitPointsTwice: true };

/** Gives a kindred already in a world the two rolls (the creation world). */
export function twiceOn(race: Record<string, unknown>): void {
  if (asked('twice')) race.data = { ...(race.data as object), abilities: [...((race.data as { abilities?: unknown[] }).abilities ?? []), TWICE] };
}

/** Makes these characters of a campaign Bog folk, at the level the state says; a character with no class gets one. */
export function addPage124(world: FakeWorld, campaign: string, ids: readonly string[]): void {
  const level = asked('kindred') ? 8 : asked('last') ? 12 : null;
  if (level === null && !asked('twice')) return;
  const pack = 'pack-page-124';
  world.tables.packs.push({ id: pack, owner_user_id: null, campaign_id: null, name: 'Bog folk', version: '1', kind: 'homebrew', format_version: 2, source: '', notes: '', updated_at: '2027-01-01T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: `link-${pack}`, campaign_id: campaign, pack_id: pack, pack_name: 'Bog folk', option_choices: {}, overrides: {}, priority: 99 });
  const entry = (kind: string, data: { id: string; name: string } & Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-124-${kind}`, pack_id: pack, kind, pack_entry_id: data.id, name: data.name, data });
  const actors = world.tables.actors.filter((a) => ids.includes(String(a.id)));
  const own = (a: Record<string, unknown>) => (a.classes as { classRef: string | null; level: number; xp: number }[])[0]!;
  const warden = actors.map((a) => own(a).classRef).find((ref) => ref) ?? 'warden-124';
  if (warden === 'warden-124') entry('class', { id: warden, name: 'Lantern Warden', hitDie: 'd8', maxLevel: 12 });
  entry('race', { id: 'bog-folk-124', name: 'Bog folk', ...(asked('last') ? {} : { classMaxLevels: { [warden]: 8 } }), abilities: asked('twice') ? [TWICE] : [] });
  // The full sheet's table ends at level 4: it goes on past the kindred's limit, so a next level could show there.
  const short = world.tables.library_entries.find((e) => e.id === 'entry-full-xpTable-warden-xp');
  if (short && level !== null) {
    const data = short.data as { levels: unknown[] };
    short.data = { ...data, levels: [...data.levels, { level: 8, xp: 120000 }, { level: 9, xp: 240000 }] };
  }
  for (const a of actors) {
    const klass = { ...own(a), classRef: warden, ...(level === null ? {} : { level, xp: 130000 }) };
    Object.assign(a, { race_ref: 'bog-folk-124', classes: [klass], level: klass.level });
  }
}
