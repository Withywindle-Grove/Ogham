// The pages of the Player tab's Details (#1839; ptb-3, ptb-14; 99-P12 to P14): what each says, in which order, and what
// it never says. How the book draws them is playerPageDetails.test.tsx's. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { detailPages, type DetailsInput, type WeaponSkillsInput } from './detailPages.ts';
import type { FieldDefinition } from './fields.ts';
import type { EntryContext, ListedEntry } from './listEntries.ts';
import { readPatron } from './patrons.ts';

const entry = (kind: string, packEntryId: string, name: string, data: Record<string, unknown>): ListedEntry => ({ kind, packEntryId, name, packId: 'fen', data });
const BLESSING = { title: 'Blessings', columns: ['Level', 'Blessing'], rows: [['1', 'A dry bed'], ['2', 'A full net']] };
const race = (data: Record<string, unknown>) => entry('race', 'bog-folk', 'Bog folk', { source: 'p. 12', ...data });
const klass = (data: Record<string, unknown>) => entry('class', 'lantern-warden', 'Lantern Warden', { source: 'p. 20', ...data });
const patron = (data: Record<string, unknown>) => entry('patron', 'sedge', 'Old Mother Sedge', { title: 'The Grey Aunt', source: 'p. 22', cult: 'The eel-wives', statBlockId: 'sedge-stats', ...data });
const trades = entry('traitList', 'trades', 'Trades', {
  source: 'p. 19',
  entries: [
    { id: 'eel-catcher', name: 'Eel catcher', blurb: 'Knows the channels.', notes: 'Starts each day dry.' },
    { id: 'rope-walker', name: 'Rope walker', blurb: 'Crosses the mire on lines.', spread: { blocks: [{ p: 'You walk a rope as others walk a road.' }, { source: 'p. 21' }] } },
  ],
});
const rulesSets = [
  {
    languages: { common: ['fen-common'], list: [{ id: 'fen-common', name: 'Fen common', blurb: 'What everyone speaks.', source: 'p. 9' }, { id: 'old-lantern', name: 'Old lantern', blurb: 'The wardens’ chant.', note: 'Only wardens learn it.' }] },
    alignmentNotes: { general: 'Which way you lean when the lights go out.', Lantern: 'Keeps the lights lit.' },
  },
];
const field = (key: string, more: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: key, campaignId: 'c', key, label: key, type: 'text', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: null, ...more });
const own = (key: string, label: string, words: string, more: object = {}) => ({ key, label, words, own: words, ...more });

function pagesWith(all: ListedEntry[], more: Partial<DetailsInput<string>> = {}) {
  const ctx: EntryContext = { all, rulesSets, packName: () => 'Fen rules', scores: {}, label: (k) => k, raceRef: 'bog-folk', classRef: 'lantern-warden' };
  const found = all.find((e) => e.kind === 'patron');
  return detailPages<string>({
    ctx,
    fieldDefs: [],
    values: {},
    race: { label: 'Kindred', name: '' },
    klass: { label: 'Calling', name: '' },
    alignment: null,
    patron: { label: 'Patron', names: { words: { tile: 'Patron', said: 'patron', symbol: 'Token', realm: 'Home' } as never, spell: () => undefined, klass: () => 'Lantern Warden' }, found: found ? readPatron({ ...found, packId: 'fen' }) : null, gone: '' },
    languages: null,
    weaponSkills: null,
    fields: [],
    own: [],
    hidden: [],
    ...more,
  });
}
const page = (pages: ReturnType<typeof pagesWith>, key: string) => [...pages.who, ...pages.own, ...pages.hidden].find((p) => p.key === key)!;
const words = (pages: ReturnType<typeof pagesWith>) => JSON.stringify(pages);

describe('the pages of Details', () => {
  // Purpose: who they are comes first, in the frames' order and the pack's words, whatever order the sheet has them in;
  // then the player's own; a category this character does not have, or a value of "—", has no page.
  it('lists only what the character has, who they are first', () => {
    const trade = field('trade', { from: 'trades', type: 'list' });
    const pages = pagesWith([race({}), klass({}), patron({}), trades], {
      fieldDefs: [trade],
      values: { trade: 'eel-catcher' },
      alignment: { field: field('alignment', { label: 'Leaning' }), name: 'Lantern' },
      languages: { label: 'Tongues', value: 'Fen common', literacy: '', more: 0 },
      fields: [own('motto', 'Motto', 'Never ask.'), own('trade', 'Trade', 'eel-catcher'), own('eyes', 'Eyes', '—')],
      own: [own('who:name', 'Name', 'Wren'), own('who:party', 'Party', '')],
    });
    expect(pages.who.map((p) => [p.key, p.label, p.heading])).toEqual([
      ['race', 'Kindred', 'Bog folk'],
      ['class', 'Calling', 'Lantern Warden'],
      ['patron', 'Patron', 'Old Mother Sedge'],
      ['alignment', 'Leaning', 'Lantern'],
      ['languages', 'Tongues', 'Tongues'],
      ['trade', 'Trade', 'Eel catcher'],
    ]);
    expect(pages.own.map((p) => p.key)).toEqual(['who:name', 'motto']);
    expect(page(pages, 'trade').words).toBe('Eel catcher');
  });

  // Purpose: an entry with a `spread` reads as that alone, in its order, with the text that holds from a later level and
  // its own page; the fields beside it, which the app calculates with, are not said a second time.
  it('shows a spread whole, and nothing beside it', () => {
    const pages = pagesWith([
      race({}),
      klass({
        blurb: 'A blurb of the fields.',
        restrictions: ['Never bows.'],
        spread: { blocks: [{ lead: 'Hit dice', text: 'd6' }, { h: 'Oath' }, { list: ['One.', 'Two.'] }, { table: BLESSING }, { source: 'p. 31' }] },
        afterLevel: [{ level: 8, text: 'You may keep a light-house.' }],
      }),
    ]);
    const { blocks, source } = page(pages, 'class');
    expect(blocks.map((b) => b.kind)).toEqual(['lead', 'h', 'list', 'table', 'h', 'p']);
    expect(source).toBe('Fen rules, p. 31');
    expect(words(pages)).not.toMatch(/A blurb of the fields|Never bows/);
  });

  // Purpose (#554): with no `spread`, the pack's own text: its words, its figures by name, each ability, a table under
  // its bullet in its place, and the class's restrictions; and none of creation's sentences on the player's scores.
  it('shows the fields’ text where there is no spread, a class’s restrictions with it', () => {
    const pages = pagesWith([
      race({ blurb: 'Hard to drown.', languages: ['old-lantern'], classMaxLevels: { 'lantern-warden': 8 } }),
      klass({
        blurb: 'Keeps the light.',
        requirements: { GRT: 7 },
        primeRequisites: ['MUS'],
        hitDie: 'd8',
        armour: 'Light only',
        weapons: 'Any blunt',
        abilities: [{ name: 'Oath', note: 'Never douse a light.' }, { name: 'Blessed', note: { blocks: [{ p: 'By level:' }, { table: BLESSING }] } }],
        restrictions: ['Never bows to a stranger.', 'Owns one lamp.'],
      }),
    ]);
    expect(page(pages, 'class').blocks).toEqual([
      { kind: 'p', text: 'Keeps the light.' },
      { kind: 'lead', lead: 'Requirement', text: 'GRT 7' },
      { kind: 'lead', lead: 'Prime requisite', text: 'MUS' },
      { kind: 'lead', lead: 'Hit die', text: 'd8' },
      { kind: 'lead', lead: 'Armour', text: 'Light only' },
      { kind: 'lead', lead: 'Weapons', text: 'Any blunt' },
      { kind: 'lead', lead: 'Oath', text: 'Never douse a light.' },
      { kind: 'h', text: 'Blessed' },
      { kind: 'p', text: 'By level:' },
      { kind: 'table', die: null, ...BLESSING },
      { kind: 'list', items: ['Never bows to a stranger.', 'Owns one lamp.'], numbered: false },
    ]);
    expect(page(pages, 'race').blocks).toEqual([{ kind: 'p', text: 'Hard to drown.' }, { kind: 'lead', lead: 'Languages', text: 'Old lantern' }]);
    expect(page(pages, 'race').source).toBe('Fen rules, p. 12');
  });

  // Purpose: a pick from a list shows its own whole entry where it has one, else the list's words; two picks stand on
  // one page, each under its name.
  it('shows a pick’s spread, and two picks under their names', () => {
    const trade = field('trade', { from: 'trades', type: 'list' });
    const having = (value: string) => page(pagesWith([race({}), klass({}), trades], { fieldDefs: [trade], values: { trade: value }, fields: [own('trade', 'Trade', value)] }), 'trade');
    expect(having('rope-walker')).toMatchObject({ heading: 'Rope walker', blocks: [{ kind: 'p', text: 'You walk a rope as others walk a road.' }], source: 'Fen rules, p. 21' });
    expect(having('eel-catcher')).toMatchObject({ blocks: [{ kind: 'p', text: 'Knows the channels.' }, { kind: 'p', text: 'Starts each day dry.' }], source: 'Fen rules, p. 19' });
  });

  // Purpose: each language by its name with the pack's words on it, one the pack does not have by its name alone, then
  // the line on reading, then how many more there are to choose; with none known and some to choose, still a page.
  it('says each language, then how many more to choose', () => {
    const tongues = (value: string, more: number) => pagesWith([race({}), klass({})], { languages: { label: 'Tongues', value, literacy: 'Reads and writes.', more } });
    expect(page(tongues('Fen common, old-lantern, Heron-talk', 2), 'languages')).toMatchObject({
      words: 'Fen common, Old lantern, Heron-talk',
      blocks: [
        { kind: 'lead', lead: 'Fen common', text: 'What everyone speaks.' },
        { kind: 'lead', lead: 'Old lantern', text: 'The wardens’ chant.' },
        { kind: 'p', text: 'Only wardens learn it.' },
        { kind: 'p', text: 'Heron-talk' },
        { kind: 'p', text: 'Reads and writes.' },
        { kind: 'p', text: '2 more to choose' },
      ],
    });
    expect(page(tongues('', 1), 'languages').blocks.at(-1)).toEqual({ kind: 'p', text: '1 more to choose' });
    expect(page(tongues('', 0), 'languages')).toBeUndefined();
    expect(JSON.stringify(page(tongues('Fen common', 0), 'languages'))).not.toContain('more to choose');
  });
});

describe('the page on weapon skills (#2212; ptb-30; 99-P37, P38)', () => {
  const special = { attack: 2, damage: 1, source: 'specialised', label: 'Specialised' } as const;
  const outside = { attack: -3, damage: 0, source: "not your class's weapon", label: 'Not your class’s weapon' } as const;
  const unskilled = { attack: -3, damage: 0, source: 'not a weapon skill of yours', label: 'Not a weapon skill of yours' } as const;
  const skills = (more: Partial<WeaponSkillsInput> = {}) =>
    page(
      pagesWith([race({}), klass({})], {
        languages: { label: 'Tongues', value: 'Fen common', literacy: '', more: 0 },
        weaponSkills: { label: 'Drill', picks: [], unpicked: [unskilled], toChoose: 0, notes: ['You learn a few.', 'One may count twice.'], source: 'p. 44', packId: 'fen', ...more },
      }),
      'who:weaponSkills',
    );
  /** Each line as it reads; `~` stands for a space that never breaks. */
  const lines = (more?: Partial<WeaponSkillsInput>) => skills(more).blocks.map((b) => ('lead' in b ? `${b.lead}: ${b.text}` : 'text' in b ? b.text : b.kind).replaceAll('\u00a0', '~'));

  // Purpose: a line for each weapon with what the attack counts for it, one both specialised and outside the class with
  // both; a typed weapon by its name alone; then any other weapon. A figure and its unit never part.
  it('says what each weapon picked brings, then any other', () => {
    const picks = [
      { name: 'Reed spear', modifiers: [special] },
      { name: 'Eel knife', modifiers: [] },
      { name: 'Bog sling', modifiers: [outside] },
      { name: 'Heron bow', modifiers: [special, outside] },
      { name: 'Old ladle', modifiers: null },
    ];
    expect(lines({ picks })).toEqual([
      'Reed spear: Specialised, +2~to~hit, +1~damage',
      'Eel knife: No penalty',
      'Bog sling: Not your class’s weapon, −3~to~hit',
      'Heron bow: Specialised, +2~to~hit, +1~damage; not your class’s weapon, −3~to~hit',
      'Old ladle: ',
      'Any other weapon: −3~to~hit',
    ]);
    expect(skills({ picks })).toMatchObject({ label: 'Drill', unnamed: true, words: 'Reed spear, Eel knife, Bog sling, Heron bow, Old ladle' });
  });

  // Purpose: choices left open the page; with nothing picked the row still stands and says "Any weapon"; choices
  // overspent (under 0) say nothing.
  it('opens with the choices left', () => {
    const knife = [{ name: 'Eel knife', modifiers: [] }];
    expect(lines({ toChoose: 3 })).toEqual(['3 to choose', 'Any weapon: −3~to~hit']);
    expect(lines({ toChoose: 1, picks: knife })[0]).toBe('1 more to choose');
    expect(lines({ toChoose: -2, picks: knife })[0]).toBe('Eel knife: No penalty');
  });

  // Purpose: a pack with no penalty has no "No penalty" and no line on other weapons.
  it('says nothing of a penalty the pack has not', () => {
    expect(lines({ unpicked: [], picks: [{ name: 'Eel knife', modifiers: [] }] })).toEqual(['Eel knife: ']);
  });

  // Purpose: the rule is the pack's words, apart from the lines, with its book and page; with no words there is none.
  it('keeps the pack’s rule apart, with its source', () => {
    expect(skills()).toMatchObject({ rule: [{ kind: 'p', text: 'You learn a few.' }, { kind: 'p', text: 'One may count twice.' }], source: 'Fen rules, p. 44' });
    expect(skills({ notes: [] }).rule).toBeUndefined();
  });
});

describe('what a page never says (hard rule 5)', () => {
  // Purpose: neither the patron's cult nor its stat block is on the page, with a spread or without; a heading or a box
  // that held only the stat block goes with it, so no empty one shows that a thing is left out; one that holds more stays.
  it('has no cult, no stat block and no empty heading', () => {
    const statLine = { statLine: 'Armour 9, 60 hit points', statBlockId: 'sedge-stats' };
    const pages = pagesWith([
      race({}),
      klass({}),
      patron({ spread: { blocks: [{ h: 'Old Mother Sedge' }, { p: 'The Grey Aunt' }, { p: 'She waits.' }, { h: 'In the water' }, { p: 'She is quick.' }, statLine, { h: 'When she walks' }, statLine, { h: 'Her heron' }, { box: [statLine] }, { h: 'Gifts' }, { p: 'A feather.' }, { h: 'At the last' }, statLine] } }),
    ]);
    expect(page(pages, 'patron')).toMatchObject({ byname: 'The Grey Aunt' });
    expect(page(pages, 'patron').blocks.map((b) => 'text' in b && b.text)).toEqual(['She waits.', 'In the water', 'She is quick.', 'Gifts', 'A feather.']);
    const plain = pagesWith([race({}), klass({}), patron({ blurb: 'She waits.', approval: 'gm', holySymbol: 'A feather', holyGarb: [{ atSpellLevel: 0, text: 'A grey shawl', costGp: 5 }], prayer: 'Still water.', marks: [{ atSpellLevel: 3, text: 'Wet footprints.' }] })]);
    expect(page(plain, 'patron').blocks.map((b) => ('lead' in b ? `${b.lead}: ${b.text}` : 'text' in b && b.text))).toEqual(['She waits.', 'Who follows: ', 'Token: A feather', 'Prayer: Still water.', 'Holy garb', 'At creation: A grey shawl', 'Marks', 'From level-3 spells: Wet footprints.'].filter((w) => w !== 'Who follows: '));
    for (const all of [pages, plain]) expect(words(all)).not.toMatch(/eel-wives|sedge-stats|60 hit points|approve|given free/);
  });

  // Purpose: a field the GM keeps hidden stands in its own group and carries its mark, so no star and no pin takes it.
  it('keeps the GM’s hidden fields apart', () => {
    const pages = pagesWith([race({}), klass({})], { hidden: [own('curse', 'Curse', 'The drowned know him')] });
    expect(pages.hidden).toMatchObject([{ key: 'curse', hidden: true, own: 'The drowned know him' }]);
    expect(JSON.stringify([pages.who, pages.own])).not.toContain('drowned know');
  });

  // Purpose: a figure the app works out is the player's own row, never read as a pick from a list.
  it('never reads a worked-out figure as a pick', () => {
    const trade = field('trade', { from: 'trades', type: 'list' });
    const pages = pagesWith([race({}), klass({}), trades], { fieldDefs: [trade], values: { trade: 'eel-catcher' }, fields: [own('trade', 'Trade', '7', { figure: true })] });
    expect(pages.own.map((p) => p.own)).toEqual(['7']);
  });
});

// Purpose: a patron whose pack is gone is still named, and a race or class the setting has lost shows its name.
it('names a thing whose pack is gone', () => {
  const pages = pagesWith([], { race: { label: 'Kindred', name: 'Bog folk' }, patron: { label: 'Patron', names: {} as never, found: null, gone: 'Old Mother Sedge (pack not attached)' } });
  expect(pages.who.map((p) => [p.key, p.heading, p.blocks])).toEqual([['race', 'Bog folk', []], ['patron', 'Old Mother Sedge (pack not attached)', []]]);
});
