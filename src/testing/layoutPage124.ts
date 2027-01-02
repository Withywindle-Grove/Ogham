// The layout page's states of page 124 (#2635, #2636; approved 2027-01-01), only with &page124=<states, by commas>:
//   kindred  the characters named are Bog folk Lantern Wardens at level 8, the highest for them (124-2a, 2c);
//   last     the same at level 12, the class's last level (124-2b);
//   twice    the Bog folk roll each hit die twice, and the better roll counts (124-3a, 3b, 3S).
// For Wren's level 4 (beside &p1=1&levelUp=preview):
//   levels   a book that counts the new spells of each spell level (124-1a, 1b); few: the first has one left (124-1S);
//   yours    the same, every spell of the first in the book already; power: a picked power that grows (clw-7);
//   more     armour class, a day's spells under the list's own word, a use that begins, new words of a trait (124-4a);
//   powers   a class of powers with the pack's word for them (124-7);
//   prays    the first prayers (124-4a); challenge: the words of a challenge (124-4b).
// In the creation world (&creation=full): levels, the Reed Witch's spells by spell level (124-1c); kin, the stone kin are
// a class of their own (124-6, 124-7); ascending, a higher armour class is better (124-7).
// On the approval card (&gmWaiting=1): spells, Tam's are given, picked and rolled (124-5a); owed, they wait (124-5S).
//   sentback, Jo's Tam comes back from the GM: a Reed Witch with spells given and picked (5a's words for the player).
// With &givexp=1: given, Odo has a level that is not taken (124-7). For Wren (&p1=1): growths, two of them (124-7).
// For the full sheet (&full=1) and the Player tab (&p1=1): rollhigh, the option to roll high for a score (124-7).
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

type Data = Record<string, unknown>;
const change = (row: Data, by: Data) => {
  row.data = { ...(row.data as Data), ...by };
};
const adder = (world: FakeWorld, pack: string) => (kind: string, data: { id: string; name: string } & Data) =>
  world.tables.library_entries.push({ id: `entry-124-${kind}-${data.id}`, pack_id: pack, kind, pack_entry_id: data.id, name: data.name, data });

const FIRST = [['still-water', 'Still water', 'Calm a pool or a reach of river.'], ['mend-the-net', 'Mend the net', 'Knots and tears close up as you watch.'], ['warm-stone', 'Warm the stone', 'A stone stays warm until dawn.'], ['fog-hand', 'Fog hand', 'A hand of fog carries one small thing.']] as const;
const SECOND = [['drowned-stair', 'Drowned stair', 'Steps rise out of deep water.'], ['heron-still', 'Heron still', 'Unseen while you do not move.'], ['bell-under-water', 'Bell under water', 'A bell only you can hear.']] as const;

/** Wren's level 4, its class changed (the states for a level). */
export function levelStates(world: FakeWorld): void {
  const spells = asked('levels') || asked('few') || asked('yours');
  const power = asked('power');
  const more = asked('more');
  const prays = asked('prays');
  const powers = asked('powers');
  if (!spells && !more && !prays && !powers && !power && !asked('challenge')) return;
  const add = adder(world, 'pack-p1-fen');
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
  const data = warden.data as Data & { progression: Data[]; abilities: Data[] };
  const rows = (now: Data, then: Data) => data.progression.map((r) => ({ ...r, ...(Number(r.level) >= 4 ? then : now) }));
  const fill = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-fill-level')!;
  change(fill, { target: ((fill.data as Data).target as string[]).flatMap((t) => (t === 'attack' ? [t, 'spellSlots'] : [t])) });
  if (spells) {
    const first = asked('few') ? FIRST.slice(0, 1) : FIRST;
    for (const [id, name, notes] of [...first, ...SECOND]) add('spell', { id, name, notes });
    add('spellList', { id: 'marsh-rites', name: 'Marsh rites', levels: [{ level: 1, spells: first.map((s) => s[0]) }, { level: 2, spells: SECOND.map((s) => s[0]) }] });
    change(warden, { progression: rows({ spellSlots: [2] }, { spellSlots: [4, 1] }), spellcasting: { listId: 'marsh-rites', type: 'book', firstSpells: { choose: 1 }, learnByLevel: [{ level: 4, count: 3 }] } });
  }
  if (more) {
    // The class's own armour class counts with no armour worn.
    world.tables.inventory_lines.find((l) => l.id === 'line-p1-coat')!.equipped = false;
    add('spellList', { id: 'ring-rites', name: 'Ring rites', levels: [], levelNames: { 2: { one: 'ring 2', many: 'ring 2' } } });
    change(warden, {
      progression: rows({ armourClass: 12, spellSlots: [1] }, { armourClass: 13, spellSlots: [1, 1] }),
      spellcasting: { listId: 'ring-rites', type: 'book', castingType: 'arcane', fromLevel: 1 },
      abilities: [
        { name: 'Call the heron', note: 'A grey heron carries you over one stretch of water.', uses: { per: 'day', byLevel: [{ level: 4, count: 1 }] } },
        { name: 'Reed hands', note: 'Your reeds hold a cup.', byLevel: [{ level: 4, note: 'Your reeds now hold a rope, a rail or a branch.' }] },
      ],
    });
  }
  if (prays) {
    add('spellList', { id: 'lantern-prayers', name: 'Lantern prayers', levels: [{ level: 1, spells: [] }] });
    change(warden, { progression: rows({}, { spellSlots: [1] }), spellcasting: { listId: 'lantern-prayers', type: 'divine', castingType: 'divine', fromLevel: 4 } });
  }
  const book = (ids: string[]) => {
    for (const a of world.tables.actors.filter((x) => String(x.name).startsWith('Brannoch'))) a.spell_book = ids;
  };
  if (asked('yours')) book(FIRST.map((s) => s[0]));
  if (power) {
    add('spell', { id: 'deep-hum', name: 'The deep hum', blurb: 'A hum that stills the water.', usage: { per: 'day', byLevel: [{ level: 1, times: 1 }, { level: 4, times: 2 }] }, byLevel: [{ level: 4, note: 'The hum now stills a whole pool.' }] });
    add('spellList', { id: 'quiet-mind', name: 'The quiet mind', levels: [{ level: 1, spells: ['deep-hum'] }] });
    change(warden, { spellcasting: { listId: 'quiet-mind' } });
    book(['deep-hum']);
  }
  if (powers) {
    for (const [id, name, notes] of FIRST) add('spell', { id, name, notes });
    add('spellList', { id: 'quiet-mind', name: 'The quiet mind', levels: [{ level: 1, spells: FIRST.map((s) => s[0]) }], levelNames: { 1: { one: 'mental power', many: 'mental powers' } } });
    change(warden, { progression: rows({ spellSlots: [1] }, { spellSlots: [1] }), spellcasting: { listId: 'quiet-mind', firstSpells: { choose: 1 }, learnByLevel: [{ level: 4, count: 2 }] } });
  }
  if (asked('challenge')) {
    const words = 'Only four wardens hold a great lantern at one time. To reach this level, you must find one of them and win a challenge. If you lose, you stay at your level until you try again.';
    change(warden, { progression: rows({}, { challenge: words }) });
  }
}

/** The creation world's states. */
export function creationStates(world: FakeWorld): void {
  const of = (kind: string, id: string) => world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-full' && e.kind === kind && e.pack_entry_id === id)!;
  const add = adder(world, 'pack-fen-full');
  if (asked('levels')) {
    const witch = of('class', 'reed-witch');
    const data = witch.data as Data & { progression: Data[]; spellcasting: Data };
    change(witch, {
      progression: [{ ...data.progression[0], spellSlots: [2] }, { ...data.progression[0], level: 2, spellSlots: [3] }, { ...data.progression[1], spellSlots: [3, 1] }],
      spellcasting: { ...data.spellcasting, learnByLevel: [{ level: 2, count: 1 }, { level: 3, count: 1 }] },
    });
    add('spell', { id: 'fog-hand', name: 'Fog hand', notes: 'A hand of fog carries one small thing.' });
    for (const [id, name, notes] of SECOND) add('spell', { id, name, notes });
    const list = of('spellList', 'witch-list');
    const levels = (list.data as { levels: { level: number; spells: string[] }[] }).levels.map((l) => (l.level === 1 ? { ...l, spells: [...l.spells, 'fog-hand'] } : l));
    change(list, { levels: [...levels, { level: 2, spells: SECOND.map((s) => s[0]) }] });
  }
  if (asked('kin')) {
    const warden = of('class', 'lantern-warden').data as Data;
    add('class', { ...warden, id: 'stone-kin-calling', name: 'Stone kin (kindred-class)', race: 'stone-kin', requirements: {}, maxLevel: 8 });
  }
  if (asked('ascending')) {
    for (const rules of world.tables.library_entries.filter((e) => e.pack_id === 'pack-fen-full' && e.kind === 'rulesSet')) change(rules, { attack: { ...((rules.data as Data).attack as Data), style: 'ascending' } });
    for (const klass of world.tables.library_entries.filter((e) => e.pack_id === 'pack-fen-full' && e.kind === 'class')) change(klass, { progression: ((klass.data as Data).progression as Data[]).map((r) => ({ ...r, attackBonus: 1 })) });
    for (const field of world.tables.field_definitions.filter((f) => f.fill === 'attack')) field.label = 'THAC0';
  }
}

/** Jo's Tam, sent back by the GM, in the creation world. */
export function sentBackState(world: FakeWorld, campaign: string, jo: string): void {
  if (!asked('sentback')) return;
  const tam = world.addCharacter(campaign, 'Tam', { ownerId: jo, approval: 'rejected' });
  const scores = Object.fromEntries(['MUS', 'NIM', 'GRT', 'WIT', 'LORE', 'CHARM'].map((key) => [key, 10]));
  Object.assign(world.tables.actors.find((a) => a.id === tam)!, {
    level: 1, classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }], race_ref: 'bog-folk', hp_max: 3, fields: { ...scores, alignment: 'Reed' },
    creation: { method: null, rolled: scores, scores, startingMoney: 110, spentBase: 0, gearDone: true, patron: { id: 'the-drowned-lamp', name: 'The Drowned Lamp' } }, spell_book: ['glimmer', 'reed-whisper'],
    review_note: 'Please say where Tam learned the ferry songs.', review_sections: ['story'],
  });
  // The GM's line in the log: the note's author and day (#672).
  const gm = world.tables.members.find((m) => m.campaign_id === campaign && m.base_role === 'gm')!.user_id;
  world.tables.events.push({
    id: 'event-tam-sent-back', seq: 12401, campaign_id: campaign, type: 'character.review', level: 'simple', actor_user_id: gm, target_table: 'actors', target_id: tam, before: { approval: 'pending' }, after: { approval: 'rejected' },
    fiat: false, reason: null, reverts_event_id: null, audience: 'all', owner_user_id: null, reveal_at: 'now', request_id: null, created_at: new Date().toISOString(),
  });
}

/** Odo's next level, given and not taken. */
export function givenState(world: FakeWorld, campaign: string, odo: string): void {
  if (!asked('given')) return;
  const level = (world.tables.actors.find((a) => a.id === odo)!.classes as { level: number }[])[0]!.level + 1;
  world.tables.given_levels.push({ id: 'given-124', campaign_id: campaign, actor_id: odo, class_index: 0, level, reason: 'A milestone', undone: false, version: 1, created_at: '2027-01-01T12:00:00Z' });
}

/** Two growths of a character. */
export function growthState(world: FakeWorld, id: string): void {
  if (!asked('growths')) return;
  const actor = world.tables.actors.find((a) => a.id === id)!;
  const fields = (actor.fields ?? {}) as Data;
  actor.fields = { ...fields, _details: { ...(fields._details as Data), growth: ['Moss on the brow.', 'Reeds in the hair, above the ears.'] } };
  const race = world.tables.library_entries.find((e) => e.kind === 'race' && e.pack_entry_id === actor.race_ref)!;
  change(race, { tables: { ...((race.data as Data).tables as Data), growth: 'growth-124' } });
  adder(world, String(race.pack_id))('table', { id: 'growth-124', name: 'Growth', die: 'd2', gmOnly: false, rows: [{ min: 1, max: 1, result: 'Moss on the brow.' }, { min: 2, max: 2, result: 'Reeds in the hair, above the ears.' }] });
}

/** Tam on the approval card: a stone kin Reed Witch. */
export function waitingStates(world: FakeWorld, pack: Record<string, Data[]>): void {
  if (!asked('spells') && !asked('owed')) return;
  const add = adder(world, 'pack-fen-reckoning');
  for (const [list, kind] of [['spells', 'spell'], ['spellLists', 'spellList'], ['tables', 'table']] as const) for (const data of pack[list] ?? []) add(kind, { ...data, id: String(data.id), name: String(data.name ?? data.id) });
  const songs = [['causeway-hum', 'Hum of the causeway'], ['deep-note', 'The deep note']] as const;
  for (const [id, name] of songs) add('spell', { id, name });
  add('spellList', { id: 'stone-songs', name: 'Stone songs', levels: [{ level: 1, spells: songs.map((s) => s[0]) }] });
  add('table', { id: 'first-song', name: 'First song', die: 'd2', gmOnly: false, rows: songs.map(([id, result], i) => ({ min: i + 1, max: i + 1, result, spells: [id] })) });
  const of = (kind: string, id: string) => world.tables.library_entries.find((e) => e.pack_id === 'pack-fen-reckoning' && e.kind === kind && e.pack_entry_id === id)!;
  change(of('race', 'stone-kin'), { firstSpells: { rollTable: 'first-song' } });
  const witch = of('class', 'reed-witch');
  change(witch, { spellcasting: { ...((witch.data as Data).spellcasting as Data), known: undefined } });
  const tam = world.tables.actors.find((a) => a.name === 'Tam' && a.approval === 'pending')!;
  Object.assign(tam, {
    classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }],
    race_ref: 'stone-kin',
    hp_max: 3,
    spell_book: asked('spells') ? ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick', 'causeway-hum'] : ['glimmer'],
    creation: { ...(tam.creation as Data), ...(asked('owed') ? { toFinish: ['spells'] } : {}) },
  });
}

/** The option to roll high, as it stands once its patch is on the rules (the full sheet's scores). */
export function rollHigh(world: FakeWorld): void {
  if (!asked('rollhigh')) return;
  for (const rules of world.tables.library_entries.filter((e) => e.kind === 'rulesSet')) change(rules, { rolls: { ...((rules.data as Data).rolls as Data), abilityCheck: { die: 'd20', pass: 'addModifier' } } });
}
