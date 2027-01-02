// The creation fixture (scripts/fixtures/m5b-creation.fixture.json) with a book's words on casting, for the First spells
// step (#2501): the marks `step: "spells"` on a class's ability, on one paragraph inside a longer one and on a kindred's
// trait, whole texts for the spells, and the other kinds of first spells. Used by the tests and by the layout page
// (?creation=full&spells=<states, by commas>). Every name and word is invented (hard rule 2).
type Row = Record<string, unknown>;
type Pack = Record<string, Row[]>;

/** The Reed Witch's long ability: its second paragraph alone is the step's, named by its lead. */
export const WITCH_CASTING = {
  name: 'Reed craft',
  blurb: 'What the reeds teach, and how a witch keeps it.',
  note: {
    blocks: [
      { lead: 'Reed sense.', text: 'A witch hears what the reeds heard.' },
      {
        lead: 'Keeping whispers.',
        text: 'A witch writes each whisper in a book of pressed reeds, and reads it by a small flame at dawn. A new witch knows [[mark:i|two]] whispers of their choice, one that they were born with, and one that came to them in a dream.',
        step: 'spells',
      },
      { lead: 'A tower of reeds.', text: 'At level 9 a witch may bind a tower.' },
    ],
  },
};

const LONG_NAME = 'The Whisper That Wakes the Lampkeepers of the Nine Drowned Bells';
const TWELVE = ['Ash veil', 'Bell under water', 'Cold lantern', 'Drowned stair', 'Eel friend', 'Fog door', 'Heron still', LONG_NAME];
const PRAYERS = ['Lantern blessing', 'Dry the road', 'Hush the bell', 'Mend a wick', 'Name the dead', 'Quiet water', 'See the shore', 'Warm the stone'];
const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');

/** The spells' whole texts, by id; any other spell has one line of its own. */
const TEXTS: Record<string, unknown> = {
  'reed-whisper': {
    blocks: [
      { p: 'The caster speaks into a reed, and one creature in range hears it, whatever stands between.' },
      { p: 'The message holds ten words. The answer, when there is one, comes back the same way before the turn is out.' },
    ],
  },
  // One spell of two ways: every word of both stands in its pop-up.
  glimmer: {
    blocks: [
      { p: 'A small light is lit. It has two ways:' },
      { lead: 'Lit.', text: 'The light follows the caster, and is as bright as one candle.' },
      { lead: 'Doused (the other way).', text: 'One light in range goes out, and stays out for a turn.' },
    ],
  },
};

const withAbility = (entry: Row, ability: Row): Row => ({ ...entry, abilities: [...((entry.abilities as Row[] | undefined) ?? []), ability] });

/**
 * The fixture with the marks and the texts. `states`:
 *   nomark: no mark at all; twelve: twelve spells to pick from, one with a long name; two: the Reed Witch has two marks;
 *   prays: the Marsh Chaplain prays at level 1 and is given eight prayers; kindred: the stone kin roll on First charms,
 *   with their own rule; powers: the Lantern Warden picks two of a list of their own.
 */
export function firstSpellsPack(pack: Pack, states: readonly string[] = []): Pack {
  const on = (state: string) => states.includes(state);
  const marked = !on('nomark');
  const spell = (name: string, list: string): Row => ({ id: slug(name), name, lists: { [list]: 1 }, range: '30 ft', duration: '1 turn', blurb: `A short line on ${name}.`, source: 'Fen rules p. 43' });
  const more = [...(on('twelve') ? TWELVE.map((n) => spell(n, 'witch-list')) : []), ...(on('prays') ? PRAYERS.slice(1).map((n) => spell(n, 'chaplain-list')) : [])];
  const classes = pack.classes!.map((c): Row => {
    if (c.id === 'reed-witch' && marked) {
      const witch = withAbility(c, WITCH_CASTING);
      return on('two') ? withAbility(witch, { name: 'Whispers and iron', step: 'spells', note: 'A witch in iron hears nothing, and casts nothing.' }) : witch;
    }
    if (c.id === 'fen-cantor' && marked) return withAbility(c, { name: 'Humming', step: 'spells', note: 'A cantor hums, and the fen hums back. What it hums first is not theirs to choose.' });
    if (c.id === 'marsh-chaplain' && on('prays')) {
      const prays = { ...c, spellcasting: { ...(c.spellcasting as Row), fromLevel: 1, firstSpells: { given: PRAYERS.map(slug), note: 'Every prayer of the first level.' } } };
      return marked ? withAbility(prays, { name: 'Prayer', step: 'spells', note: 'A chaplain asks at dawn, and is answered or is not.' }) : prays;
    }
    if (c.id === 'lantern-warden' && on('powers')) return { ...c, spellcasting: { listId: 'warden-lights', fromLevel: 1, known: { byLevel: [{ level: 1, count: 2 }], listLevel: 1 } } };
    return c;
  });
  const races = pack.races!.map((r): Row => {
    if (r.id !== 'stone-kin' || !on('kindred')) return r;
    const kin = { ...r, firstSpells: { rollTable: 'first-charms', note: 'Each of the stone kin has one charm.' } };
    return marked ? withAbility(kin, { name: 'Old charms', step: 'spells', note: 'The stone kin are born with a charm that no book holds.' }) : kin;
  });
  const lists = pack.spellLists!.map((l): Row => {
    const add = l.id === 'witch-list' && on('twelve') ? TWELVE : l.id === 'chaplain-list' && on('prays') ? PRAYERS.slice(1) : [];
    return { ...l, levels: (l.levels as Row[]).map((at) => (at.level === 1 ? { ...at, spells: [...(at.spells as string[]), ...add.map(slug)] } : at)) };
  });
  return {
    ...pack,
    classes,
    races,
    spellLists: [...lists, ...(on('powers') ? [{ id: 'warden-lights', name: 'Warden lights', classId: 'lantern-warden', levels: [{ level: 1, spells: ['glimmer', 'reed-whisper', 'mire-grip', 'damp-wick'] }] }] : [])],
    spells: [...pack.spells!, ...more].map((s) => ({ ...s, ...(s.id === 'glimmer' ? { reversible: true, reversedName: 'Dousing' } : {}), notes: s.notes ?? TEXTS[String(s.id)] ?? `The whole of what the book says of ${String(s.name)}.` })),
  };
}
