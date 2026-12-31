// The GM's Reference's and Setting rules' states that no drawing shows (#2516), invented: `&reference=one`, one pack in
// the campaign, so no row of packs; `five`, five packs, two with long names, and River Rules with a long list of items, a
// long item name, entries in two groups, a table and the book's own GM pages; `levels`, Fen Rules' class with a progression.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Lantern pole of the Wardens beyond the Drowned Causeway, with its seventeen hooks';

export function addReferenceBooks(world: FakeWorld, flag: string, { campaign, gm }: { campaign: string; gm: string }) {
  if (flag === 'one') {
    const links = world.tables.campaign_packs.filter((link) => link.id !== 'campaign-pack-fen');
    world.tables.campaign_packs.splice(0, world.tables.campaign_packs.length, ...links);
    return;
  }
  if (flag === 'levels') {
    // A class with a progression: "Progression" and each "Level n" stand over nested lines (review of PR 2534).
    const data = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as Record<string, unknown>;
    data.progression = [1, 3].map((level) => ({ level, hitDice: `${level}d8`, attack: 20 - level }));
    return;
  }
  if (flag !== 'five') return;
  const entry = (pack: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-reference-${id}`, pack_id: pack, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const more = ['The Abbey of the Seventeen Lanterns and its Drowned Undercroft', 'Herons', 'Letters to the ferrymen of the upper river, gathered'];
  more.forEach((name, n) => {
    const id = `pack-reference-${n}`;
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind: 'homebrew', format_version: 4, source: 'Invented', notes: '', updated_at: '2026-10-17T12:00:00Z' });
    world.tables.campaign_packs.push({ id: `campaign-${id}`, campaign_id: campaign, pack_id: id, option_choices: {}, overrides: {}, priority: 10 + n });
    entry(id, 'item', `reference-heron-${n}`, `Heron whistle ${n + 1}`, { category: 'gear', description: 'Two notes, and a heron looks up.' });
  });
  for (let n = 1; n <= 40; n++) entry('pack-river', 'item', `reference-hook-${n}`, `Boat hook ${n}`, { category: n % 2 ? 'gear' : 'tools', description: 'Ash wood, iron tip.', weight: n === 40 ? 999 : n });
  entry('pack-river', 'item', 'reference-long', LONG, { category: 'gear', description: `${LONG}. `.repeat(4).trim(), weight: 0 });
  entry('pack-river', 'table', 'reference-finds', 'What the river gives back', { die: 'd4', rows: [{ min: 1, max: 3, result: 'A coil of rope' }, { min: 4, max: 4, result: 'Nothing but mud' }] });
  entry('pack-river', 'rulesSet', 'reference-pages', 'River pages', {
    gmReference: [
      { id: 'wading', title: 'Wading and swimming in the flooded lanes after the thaw', entries: [{ heading: 'Wading', text: 'Slow going through reeds.', tableId: 'reference-finds' }, { heading: 'Swimming', text: 'Drop the pack first.' }] },
    ],
  });
}
