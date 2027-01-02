// The powers a kindred gives, for the layout checks (07 `races[].firstSpells`), with &kindred=… beside
// &magic=1&embers=none&magicTab=1: `held`, a fighter with no magic of its own whose kindred gave it one power; `owed`, the
// same fighter with none picked yet, approved, so that only the GM may pick; `pick`, the same with First spells left for
// later, so that its player may; `caster`, the same for a class that casts from a book: one spell given, two of
// fourteen to pick; `messy`, two held, one with a long name and a long limit, one with a word that cannot
// break; `glimmers`, no power of the kindred, but a caster from a book whose level-0 spells came by a rule switched on
// after it was made, approved; `glimmers-pick`, the same before approval, so that its player may pick. With &powers=… too, the class's own powers stand first. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

type Drawn = { name: string; icon?: string; notes: string; text?: string };

const KNACKS: Drawn[] = [
  { name: 'Friend of frogs', icon: 'herbs-bundle', notes: 'Level 1: frogs and toads tell you what passed them since dusk. Level 3: once a day, a pond of them sings at your word.' },
  { name: 'Warm stones', notes: 'Level 1: a stone you have held stays warm until dawn. Level 3: it dries what lies on it.' },
];
const MESSY: Drawn[] = [
  { name: 'The slow patience of moss on the drowned abbey’s last standing gate', icon: 'sprout', text: 'Once a day for each person; one who has slept on moss before may have it again after a night beside running water', notes: 'The moss waits.' },
  { name: 'Mossmossmossmossmossmossmossmossmossmossmoss', notes: 'The moss waits.' },
];

const idOf = (name: string) => `kp-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;

export function addKindredPowers(world: FakeWorld, flag: string, wren: Record<string, unknown>) {
  const drawn = flag === 'messy' ? MESSY : KNACKS;
  const push = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  for (const { name, icon, notes, text } of drawn) push('spell', idOf(name), name, { notes, icon, ...(text ? { usage: { text } } : {}) });
  push('spellList', 'bog-knacks', 'Bog knacks', { levels: [{ level: 1, spells: drawn.map((d) => idOf(d.name)) }], levelNames: { '1': { one: 'bog knack', many: 'bog knacks' } } });
  push('table', 'bog-knack-roll', 'Random bog knack', { gmOnly: false, die: 'd2', columns: ['d2', 'Bog knack'], rows: drawn.map((d, i) => ({ min: i + 1, max: i + 1, result: d.name, spells: [idOf(d.name)] })) });
  push('race', 'bog-knack-folk', 'Bog folk', { firstSpells: { rollTable: 'bog-knack-roll' } });
  const glimmers = flag.startsWith('glimmers');
  if (!glimmers) wren.race_ref = 'bog-knack-folk';
  const held = glimmers || flag === 'owed' || flag === 'pick' || flag === 'caster' ? [] : flag === 'messy' ? drawn : drawn.slice(0, 1);
  const own = new URLSearchParams(window.location.search).get('powers') ? (wren.spell_book as string[]) : [];
  if (own.length === 0) {
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting?: unknown; progression: Record<string, unknown>[] };
    // &needs=1: the class still casts and says what casting needs, which a power of the kindred doesn't show (#2814).
    if (new URLSearchParams(window.location.search).get('needs')) (warden.spellcasting as Record<string, unknown>).castingNeeds = 'Speak the words aloud and move both hands freely.';
    else delete warden.spellcasting;
    warden.progression = warden.progression.map((row) => ({ ...row, spellSlots: [] }));
    Object.assign(world.tables.character_play.find((r) => r.actor_id === wren.id)!, { prepared: [], chosen: null, spells_cast: {}, pins: held.slice(0, 1).map((d) => ({ kind: 'spell', key: idOf(d.name) })) });
  }
  if (flag === 'pick' || flag === 'caster') wren.creation = { ...(wren.creation as Record<string, unknown> | null), toFinish: ['spells'] };
  if (flag === 'caster') {
    const names = ['Ash whisper', 'Bell in the fog', 'Cold lantern', 'Drowsy reeds', 'Ember in the palm', 'Fen light', 'Grey veil', 'Heron’s patience', 'Ink that hides', 'Lantern for the drowned and the long forgotten', 'Mire step', 'Quiet water', 'Rust the lock', 'Salt circle'];
    for (const name of names) push('spell', idOf(name), name, { notes: 'The lamp answers, once.' });
    push('spellList', 'kp-lamp-lore', 'Lamp lore', { levels: [{ level: 1, spells: names.map(idOf) }] });
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as Record<string, unknown>;
    warden.spellcasting = { listId: 'kp-lamp-lore', type: 'book', castingType: 'arcane', firstSpells: { given: [idOf('Fen light')], choose: 2 } };
  }
  if (glimmers) {
    const names = ['Spark of the fen', 'Reed whistle', 'Dew drop', 'The smallest lamp of the drowned abbey’s last keeper', 'Owl ear'];
    for (const name of names) push('spell', idOf(name), name, { notes: 'The fen answers, a little.', lists: { 'kp-warden-lore': 0 } });
    push('spell', idOf('Mire lamp'), 'Mire lamp', { notes: 'The lamp answers, once.' });
    push('spellList', 'kp-warden-lore', 'Warden lore', { levels: [{ level: 1, spells: [idOf('Mire lamp')] }], levelNames: { '0': { one: 'glimmer', many: 'glimmers' } } });
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as Record<string, unknown>;
    warden.spellcasting = { listId: 'kp-warden-lore', type: 'book', castingType: 'arcane', firstSpells: { choose: 1 }, known: { listLevel: 0, memorise: 2, byLevel: [{ level: 1, count: 2 }] } };
    warden.progression = (warden.progression as Record<string, unknown>[]).map((row) => ({ ...row, spellSlots: [1] }));
    if (flag === 'glimmers-pick') wren.approval = 'draft';
    wren.spell_book = [idOf('Mire lamp')];
    return;
  }
  wren.spell_book = [...own, ...held.map((d) => idOf(d.name))];
}
