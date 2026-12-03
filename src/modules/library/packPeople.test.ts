// A pack's people (`npcs`; dec-3, town row W8): the importer keeps each as a GM-only library entry of kind `npc`,
// the person as the pack wrote it. Data only: no screen shows them yet. Invented people only.
import { describe, expect, it } from 'vitest';
import { packFile } from './exportPack.ts';
import { PACK_PARTS, PLAYER_FACING, playerFacingEntry, readPackJson } from './packFile.ts';
import { canJoinOf, JOIN_AS } from './packPeople.ts';

const WARDEN = {
  id: 'bh-npc-lantern-warden',
  name: 'Hobb the Lantern Warden',
  role: 'keeper of the quay lamps',
  locationId: 'bh-quay',
  playerView: { description: 'A thin man with a pole and a smoking lamp.' },
  gm: {
    leads: [
      { lead: 'Demeanour', text: 'Polite, tired, counts everything twice.' },
      { lead: 'Speech', text: 'Whispers, as if the lamps could hear.' },
      { lead: 'Desires', text: 'A night without the Bog lurker.' },
      { lead: 'In a fight', text: 'Swings the pole, then runs for the bell.' },
    ],
    lines: ['"Mind the third step; it bites."'],
  },
  statBlockId: 'bh-npc-lantern-warden-stats',
  source: 'p. 7',
};
const pack = (npcs: unknown[]) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'Brackwater people', version: '0.1', kind: 'adventure' },
  locations: [{ id: 'bh-quay', name: 'The quay', type: 'location' }],
  npcs,
});

describe('importing a pack’s people', () => {
  // Purpose: the importer keeps each person as an entry of kind `npc`, named by their name, with every field the pack
  // wrote (their leads and lines included) kept as data, their place in the list beside it (`order`, TC4), and no
  // warning that `npcs` is unknown.
  it('keeps each person as an `npc` entry, with their leads and lines as written', () => {
    const read = readPackJson(JSON.stringify(pack([WARDEN])));
    if (!read.ok) throw new Error(read.message);
    const people = read.pack.entries.filter((e) => e.kind === 'npc');
    expect(people).toEqual([{ kind: 'npc', packEntryId: WARDEN.id, name: WARDEN.name, data: { ...WARDEN, order: 0 } }]);
    expect(read.pack.counts.npc).toBe(1);
    expect(read.pack.warnings.join(' ')).not.toContain(`"npcs" isn't a part`);
    expect(PACK_PARTS.npcs).toBe('npc');
  });

  // Purpose (dec5-gaps F, #192; dg-10): what a person carries, `holds`, is kept on her entry as written, every line
  // with its itemId or itemRef, qty and note, so the GM's device reads it from her GM-only entry.
  it('keeps a person’s holds as written', () => {
    const holds = [{ itemId: 'bh-wardens-lantern', note: 'A lantern on a pole' }, { itemRef: 'river-rules:oil-flask', qty: 999, note: 'In a crate' }];
    const read = readPackJson(JSON.stringify(pack([{ ...WARDEN, holds }])));
    if (!read.ok) throw new Error(read.message);
    expect((read.pack.entries.find((e) => e.kind === 'npc')?.data as { holds?: unknown }).holds).toEqual(holds);
    expect(read.pack.warnings.join(' ')).not.toContain('holds');
  });

  // Purpose: a person with no id is skipped and said, like any other entry; one with no name is named by their id.
  it('skips a person with no id and names a nameless one by their id', () => {
    const read = readPackJson(JSON.stringify(pack([{ name: 'Nobody' }, { id: 'bh-npc-mute' }])));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.problems).toEqual(['npcs: entry 1 has no id; skipped.']);
    expect(read.pack.entries.filter((e) => e.kind === 'npc').map((e) => e.name)).toEqual(['bh-npc-mute']);
  });

  // Purpose: hidden means hidden: a person is the GM's alone, never a player-facing kind, whatever the entry says.
  it('is never player-facing', () => {
    expect(PLAYER_FACING).not.toContain('npc');
    expect(playerFacingEntry('npc', { ...WARDEN, gmOnly: false })).toBe(false);
  });

  // Purpose: exporting the pack writes its people back under `npcs`, as they were read.
  it('exports people back as `npcs`', () => {
    const read = readPackJson(JSON.stringify(pack([WARDEN])));
    if (!read.ok) throw new Error(read.message);
    const { file } = packFile({ name: 'Brackwater people', version: '0.1', kind: 'adventure' }, read.pack.entries);
    expect(file.npcs).toEqual([WARDEN]);
  });

  // Purpose (seam 3, TC4; 07 §5): the importer keeps three people of one place in the pack's order, the keeper first
  // as the pack's writer put her, though their names sort the other way; a place's sheet lists them in that order.
  it('keeps three people of one place in the pack’s order', () => {
    const three = [
      { ...WARDEN, id: 'bh-npc-zella', name: 'Zella the keeper' },
      { ...WARDEN, id: 'bh-npc-mott', name: 'Mott' },
      { ...WARDEN, id: 'bh-npc-anse', name: 'Anse' },
    ];
    const read = readPackJson(JSON.stringify(pack(three)));
    if (!read.ok) throw new Error(read.message);
    const people = read.pack.entries.filter((e) => e.kind === 'npc');
    expect(people.map((e) => [e.packEntryId, e.data.order])).toEqual([
      ['bh-npc-zella', 0],
      ['bh-npc-mott', 1],
      ['bh-npc-anse', 2],
    ]);
  });

  // Purpose: the person's place in the list is the importer's, never written back: a pack read in any order (as the
  // database returns its entries) exports its people in the pack's order, as written.
  it('exports people in the pack’s order, without the importer’s order', () => {
    const three = [
      { ...WARDEN, id: 'bh-npc-zella', name: 'Zella the keeper' },
      { ...WARDEN, id: 'bh-npc-mott', name: 'Mott' },
      { ...WARDEN, id: 'bh-npc-anse', name: 'Anse' },
    ];
    const read = readPackJson(JSON.stringify(pack(three)));
    if (!read.ok) throw new Error(read.message);
    const { file } = packFile({ name: 'Brackwater people', version: '0.1', kind: 'adventure' }, [...read.pack.entries].reverse());
    expect(file.npcs).toEqual(three);
  });
});

describe('a person who can join the party (canJoin; spec adventure-format, B2, #373)', () => {
  // Purpose: the person reader reads `canJoin` as one of hireling, retainer or pet, and any other word, or none, as no
  // way to join.
  it('reads canJoin as one of three words', () => {
    for (const word of JOIN_AS) expect(canJoinOf({ ...WARDEN, canJoin: word })).toBe(word);
    for (const odd of ['squire', 'Pet', true, 3]) expect(canJoinOf({ ...WARDEN, canJoin: odd })).toBeNull();
    expect(canJoinOf(WARDEN)).toBeNull();
    expect(canJoinOf(null)).toBeNull();
  });

  // Purpose: the importer keeps `canJoin` on the person's GM-only entry, as written, and an export writes it back.
  it('is kept on the person’s entry, and written back on export', () => {
    const read = readPackJson(JSON.stringify(pack([{ ...WARDEN, canJoin: 'retainer' }])));
    if (!read.ok) throw new Error(read.message);
    const person = read.pack.entries.find((e) => e.kind === 'npc')!;
    expect(person.data).toMatchObject({ canJoin: 'retainer' });
    expect(PLAYER_FACING).not.toContain('npc');
    const { file } = packFile({ name: 'Brackwater people', version: '0.1', kind: 'adventure' }, read.pack.entries);
    expect((file.npcs as Record<string, unknown>[])[0]).toMatchObject({ canJoin: 'retainer' });
  });
});
