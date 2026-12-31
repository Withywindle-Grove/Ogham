// Purpose: a pack never limits or presumes the gender of a class or a kindred (Francis, 2026-12-30): a field that does,
// and a names table with one gender's names only, are errors; a gendered word in a short line is a warning.
import { describe, expect, it } from 'vitest';
import { genderFindings } from './pack-gender-limits.mjs';
import { ruledFieldFindings } from './pack-ruled-fields.mjs';

const warden = (more) => ({ classes: [{ id: 'lantern-warden', name: 'Lantern Warden', ...more }] });
const levels = (file) => genderFindings(file).map((f) => f.level);
const names = (more, cells = ['Ash', 'Fern', 'Reedley']) => ({
  id: 'reed-names',
  name: 'Reed names',
  die: 'd2',
  uses: ['creation.names'],
  columns: ['Male', 'Female', 'Surname'],
  rows: [{ min: 1, max: 1, cells }, { min: 2, max: 2, cells }],
  ...more,
});

describe('a field that limits gender', () => {
  // Purpose: each way to write the limit is an error that names the entry and the field.
  it.each(['gender', 'genders', 'sex', 'maleOnly', 'femaleOnly', 'menOnly', 'women_only', 'allowedGenders', 'requiredSex', 'male'])('is an error on a class: %s', (key) => {
    const found = genderFindings(warden({ [key]: 'yes' }));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ level: 'error', text: expect.stringContaining(`classes: "lantern-warden": "${key}"`) });
  });

  // Purpose: the field is found on a kindred, and at any depth, a choice's part too.
  it('is found on a kindred and inside its parts', () => {
    expect(levels({ races: [{ id: 'bog-kin', requirements: [{ gender: 'female' }] }] })).toEqual(['error']);
    const found = genderFindings(warden({ byOption: { 'gender-rule=on': { requirements: { maleOnly: true } } } }));
    expect(found.map((f) => f.text)).toEqual([expect.stringContaining('"requirements.maleOnly" (with gender-rule=on)')]);
  });

  // Purpose: an entry that an option brings in is read too, with each of its own choices.
  it('is found on an entry that needs an option', () => {
    expect(levels(warden({ option: 'mire=on', byOption: { 'fen=on': { maleOnly: true } } }))).toEqual(['error']);
  });

  // Purpose: other spellings of the same field are found: with a space, as one word, behind a list member of a patch.
  it.each(['Male only', 'female only', 'maleonly', 'womenonly', 'onlymales', 'genderlock', 'noWomen', 'allowMale', 'excludeFemale', 'forbidWomen', 'isFemale', 'forMen'])('is found as "%s"', (key) => {
    expect(levels(warden({ requirements: { [key]: true } }))).toEqual(['error']);
  });

  // Purpose: an id that holds "men" or "woman" is no field about gender (a class's id in a kindred's level limits).
  it('is not an id with a gendered word in it', () => {
    expect(levels({ races: [{ id: 'bog-kin', classMaxLevels: { 'wise-woman': 9, 'reed-man-at-arms': 7, men: 3, 'man-for-hire': 3 } }] })).toEqual([]);
    expect(levels(warden({ skills: { 'charm-men': 3, 'change-sex': 3, names: { 'Change sex': 'x' } } }))).toEqual([]);
  });

  // Purpose: half of a pair that the entry has whole is no limit under a choice; in a patch, which may change an entry
  // of another pack, a person reads it.
  it('is not one half of a pair that a choice changes, and is a warning in a patch', () => {
    const usual = { height: { male: 60, female: 60 } };
    expect(levels({ races: [{ id: 'bog-kin', usual, byOption: { 'mire=on': { usual: { height: { male: 62 } } } } }] })).toEqual([]);
    expect(levels({ patches: [{ byOption: 'mire=on', match: { kind: 'race', ids: ['bog-kin'] }, change: { 'usual.height.male': 62 } }] })).toEqual(['warning']);
    expect(levels({ patches: [{ byOption: 'mire=on', match: { kind: 'race', ids: ['bog-kin'] }, change: { 'usual.height.male': 62, 'usual.height.female': 62 } }] })).toEqual([]);
  });

  // Purpose: a field that lets in every gender limits nobody.
  it('is not a field that lets everybody in', () => {
    expect(levels(warden({ gender: 'any' }))).toEqual([]);
    expect(levels(warden({ gender: 'none', genders: ['any'] }))).toEqual([]);
    expect(levels({ races: [{ id: 'bog-kin', usual: { change: { male: 0, female: -2 } } }] })).toEqual([]);
    expect(levels(warden({ genders: ['male', 'female'] }))).toEqual([]);
    expect(levels(warden({ genders: ['female'] }))).toEqual(['error']);
  });

  // Purpose: a patch that puts the limit on a class or a kindred is an error too; one on another kind is not.
  it('is found in a patch on a class or a kindred', () => {
    const patch = (kind, change) => ({ patches: [{ byOption: 'mire=on', match: { kind, ids: ['x'] }, change }] });
    expect(genderFindings(patch('class', { 'requirements.gender': 'male' }))[0]).toMatchObject({ level: 'error', text: expect.stringContaining('patches #1: "requirements.gender"') });
    expect(levels(patch('race', { requirements: { maleOnly: true } }))).toEqual(['error']);
    expect(levels(patch(' class ', { 'requirements[id=oath].gender': 'male' }))).toEqual(['error']);
    expect(levels(patch('race', { 'requirements.gender': null }))).toEqual([]);
    expect(levels(patch('item', { gender: 'male' }))).toEqual([]);
  });

  // Purpose: a field for each gender side by side limits nobody, and neither does an empty field or a like word.
  it('is not a pair, an empty field, or a word that only looks like one', () => {
    expect(levels({ races: [{ id: 'bog-kin', usual: { height: { male: 60, female: 60 } } }] })).toEqual([]);
    expect(levels(warden({ maleOnly: false, gender: null, sexes: [], femaleOnly: '' }))).toEqual([]);
    expect(levels(warden({ element: 'x', sextant: 'x', human: 'x', omen: 'x', skills: { notes: { 'Charm men': 'x' } } }))).toEqual([]);
  });

  // Purpose: "only" limits, also when both stand there; and a pair with an empty half is no pair.
  it('is an error for two "only" fields and for a pair with an empty half', () => {
    expect(levels(warden({ maleOnly: true, femaleOnly: true }))).toEqual(['error', 'error']);
    expect(levels({ races: [{ id: 'bog-kin', usual: { male: 60, female: null } }] })).toEqual(['error']);
  });

  // Purpose: a person of the pack may have a gender: only classes and kindreds are read.
  it('is not looked for on a person', () => {
    expect(levels({ npcs: [{ id: 'ash', gender: 'female' }] })).toEqual([]);
  });
});

describe('a names table offered in creation', () => {
  // Purpose: a Male and no Female list is an error, and the other way round, whether the column is absent or empty.
  it('is an error with one of the two lists only', () => {
    const [found] = genderFindings({ tables: [names({}, ['Ash', '', 'Reedley'])] });
    expect(found).toEqual({ level: 'error', text: expect.stringMatching(/^tables: "reed-names": .*Male names and no Female names/) });
    expect(genderFindings({ tables: [names({}, ['', 'Fern', 'Reedley'])] })[0].text).toContain('Female names and no Male names');
    expect(levels({ tables: [names({ columns: ['Male', 'Unisex'] }, ['Ash', 'Reed'])] })).toEqual(['error']);
  });

  // Purpose: both lists, or no list by gender, is fine.
  it('is fine with both lists or with none', () => {
    expect(levels({ tables: [names()] })).toEqual([]);
    expect(levels({ tables: [names({ columns: ['Given', 'Pool'] }, ['Ash', 'Fern'])] })).toEqual([]);
    expect(levels({ tables: [names({}, ['', '', 'Reedley'])] })).toEqual([]);
  });

  // Purpose: rows that key their cells by column name are read as the app reads them.
  it('reads cells keyed by column', () => {
    expect(levels({ tables: [names({ rows: [{ min: 1, max: 2, Male: 'Ash', Surname: 'Reedley' }] })] })).toEqual(['error']);
    expect(levels({ tables: [names({ rows: [{ min: 1, max: 2, Male: 'Ash', Female: 'Fern' }] })] })).toEqual([]);
  });

  // Purpose: only a table that creation offers is read: by `uses`, or named by a kindred, by its choice or by a patch.
  it('is read only when creation offers it', () => {
    const table = names({ uses: ['people.names'] }, ['Ash', '', '']);
    expect(levels({ tables: [table] })).toEqual([]);
    expect(genderFindings({ tables: [table], races: [{ id: 'bog-kin', tables: { names: 'reed-names' } }] })).toEqual([{ level: 'error', text: expect.stringContaining('"bog-kin"') }]);
    expect(levels({ tables: [table], races: [{ id: 'bog-kin', byOption: { 'mire=on': { tables: { names: 'reed-names' } } } }] })).toEqual(['error']);
    expect(levels({ tables: [table], patches: [{ byOption: 'mire=on', match: { kind: 'race' }, change: { 'tables.names': 'reed-names' } }] })).toEqual(['error']);
    expect(levels({ tables: [table], patches: [{ byOption: 'mire=on', match: { kind: 'race' }, change: { tables: { names: 'reed-names' } } }] })).toEqual(['error']);
  });

  // Purpose: a table for each gender, offered to the same kindred, is fine; one without its partner is an error.
  it('may be one table for each gender, for the same kindred', () => {
    const one = (id, name, forRaces) => names({ id, name, forRaces, columns: undefined, rows: [{ min: 1, max: 2, result: 'Ash' }] });
    const male = one('reed-m', 'Reed names, male', ['bog-kin']);
    expect(levels({ tables: [male, one('reed-f', 'Reed names, female', ['bog-kin'])] })).toEqual([]);
    expect(levels({ tables: [male] })).toEqual(['error']);
    expect(levels({ tables: [male, one('reed-f', 'Reed names, female', ['fen-kin'])] })).toEqual(['error', 'error']);
    expect(levels({ tables: [one('reed-mf', 'Reed names, male and female', ['bog-kin'])] })).toEqual([]);
  });

  // Purpose: a people called "men" is no gender: only "male" and "female" count in a table's name.
  it('is not judged by "men" in its name', () => {
    expect(levels({ tables: [names({ name: 'Names of the Marsh Men', columns: ['Given', 'Pool'] }, ['Ash', 'Fern'])] })).toEqual([]);
  });

  // Purpose: "Boys" and "Girls", and "M" and "F", are Male and Female columns too.
  it.each([['Boys', 'Girls'], ['M', 'F'], ['Masculine', 'Feminine']])('reads the columns %s and %s', (male, female) => {
    expect(levels({ tables: [names({ columns: [male, female] }, ['Ash', ''])] })).toEqual(['error']);
    expect(levels({ tables: [names({ columns: [male, female] }, ['Ash', 'Fern'])] })).toEqual([]);
  });

  // Purpose: lettered columns, and a people in a heading, are no genders.
  it('is not judged by lettered columns or by "Men" inside a heading', () => {
    expect(levels({ tables: [names({ columns: ['D', 'E', 'F'] })] })).toEqual([]);
    expect(levels({ tables: [names({ columns: ['Marsh Men', 'Reed Folk'] }, ['Ash', 'Fern'])] })).toEqual([]);
    expect(levels({ tables: [names({ columns: ['Male names', 'Surname'] }, ['Ash', 'Reedley'])] })).toEqual(['error']);
    expect(levels({ tables: [names({ columns: ['Men', 'Surname'] }, ['Ash', 'Reedley'])] })).toEqual(['error']);
  });

  // Purpose: a table that a choice or a patch puts in creation, or takes the Female names from, is read as the app has it.
  it('is read as a choice or a patch leaves it', () => {
    const quiet = names({ uses: [] }, ['Ash', '', 'Reedley']);
    const rows = [{ min: 1, max: 2, cells: ['Ash', 'Reedley'] }];
    expect(levels({ tables: [quiet] })).toEqual([]);
    expect(genderFindings({ tables: [{ ...quiet, byOption: { 'mire=on': { uses: ['creation.names'] } } }] })).toEqual([{ level: 'error', text: expect.stringContaining('(with mire=on)') }]);
    expect(levels({ tables: [quiet], patches: [{ byOption: 'mire=on', match: { kind: 'table', ids: ['reed-names'] }, change: { uses: ['creation.names'] } }] })).toEqual(['error']);
    expect(levels({ tables: [names({ byOption: { 'mire=on': { columns: ['Male', 'Surname'], rows } } })] })).toEqual(['error']);
  });

  // Purpose: a partner table that an option can take away does not stand in for the missing names.
  it('is an error when its partner is there only with an option', () => {
    const one = (id, name, more) => names({ id, name, columns: undefined, rows: [{ min: 1, max: 2, result: 'Ash' }], ...more });
    const female = one('reed-f', 'Reed names, female', { option: 'mire=on' });
    expect(levels({ tables: [one('reed-m', 'Reed names, male'), female] })).toEqual(['error']);
    expect(levels({ tables: [one('reed-m', 'Reed names, male', { option: 'mire=on' }), female] })).toEqual([]);
  });

  // Purpose: a partner bound to the same kindred counts, however the kindred names its own table: by a choice beside it,
  // by a patch, or by an old id.
  it('finds the partner as the app does', () => {
    const one = (id, name, forRaces) => names({ id, name, ...(forRaces ? { forRaces } : { uses: [] }), columns: undefined, rows: [{ min: 1, max: 2, result: 'Ash' }] });
    const mine = one('reed-f', 'Reed names, female');
    const bound = one('reed-m', 'Reed names, male', ['bog-kin']);
    expect(levels({ tables: [mine, bound], races: [{ id: 'bog-kin', tables: { names: 'reed-f' }, byOption: { 'mire=on': { tables: { details: ['bog-looks'] } } } }] })).toEqual([]);
    expect(levels({ tables: [one('reed-f', 'Reed names, female', ['old-bog']), bound], races: [{ id: 'bog-kin', replaces: ['old-bog'] }] })).toEqual([]);
    const patched = genderFindings({ tables: [mine, bound], patches: [{ byOption: 'mire=on', match: { kind: 'race', ids: ['bog-kin'] }, change: { 'tables.names': 'reed-f' } }] });
    // Without the choice only the male table is bound: that is the one fault, and the patched-in female table is none.
    expect(patched.map((f) => f.text)).toEqual([expect.stringContaining('tables: "reed-m"')]);
  });

  // Purpose: a whole table beside it does not fill the missing half of a table ("noble" with Male only).
  it('is an error beside a table that has both', () => {
    const found = genderFindings({ tables: [names(), names({ id: 'reed-noble', name: 'Reed names, noble' }, ['Ash', '', 'Reedley'])] });
    expect(found.map((f) => f.text)).toEqual([expect.stringContaining('"reed-noble"')]);
  });

  // Purpose: a fault is said once, however many kindreds the table is offered to.
  it('is said once for a table', () => {
    const table = names({ forRaces: ['bog-kin', 'fen-kin'] }, ['Ash', '', '']);
    const found = genderFindings({ tables: [table], races: [{ id: 'bog-kin' }, { id: 'fen-kin' }] });
    expect(found).toHaveLength(1);
    expect(found[0].text).toContain('"bog-kin", "fen-kin"');
  });
});

describe('a gendered word in a short line', () => {
  // Purpose: the word is a warning, never an error, on a class and a kindred, in `blurb` or the older `summary`.
  it.each([
    ['A wandering brother of the mire.', 'brother'],
    ['She keeps the lamps lit.', 'She'],
    ['A swordsman of the fen.', 'swordsman'],
    ['Men of the old marsh oath.', 'Men'],
  ])('is a warning: %s', (blurb, word) => {
    const [found, ...rest] = genderFindings(warden({ blurb }));
    expect(rest).toEqual([]);
    expect(found).toEqual({ level: 'warning', text: expect.stringContaining(`classes: "lantern-warden": blurb says "${word}"`) });
    expect(levels({ races: [{ id: 'bog-kin', summary: blurb }] })).toEqual(['warning']);
  });

  // Purpose: `blurb` wins over `summary`, as in the app, so a word in the unread one is not said.
  it('is read in the line the app shows', () => {
    expect(levels(warden({ blurb: 'Keeps the lamps lit.', summary: 'He keeps the lamps lit.' }))).toEqual([]);
  });

  // Purpose: words for both genders together presume neither; one of a different pair does not cover it.
  it('is not said for both words of a pair', () => {
    expect(levels(warden({ blurb: 'Wandering monks and nuns of the mire.' }))).toEqual([]);
    expect(levels(warden({ blurb: 'He or she keeps the lamps.' }))).toEqual([]);
    expect(levels(warden({ blurb: 'A brother to the women of the mire.' }))).toEqual(['warning']);
  });

  // Purpose: words that hold a gendered word inside, and the entry's own name, are not said.
  it('is not said for "human", "shaman" or the name of the class', () => {
    expect(levels(warden({ blurb: 'A human shaman, there with a theme and an omen.' }))).toEqual([]);
    expect(levels({ classes: [{ id: 'reed-monk', name: 'Reed Monk', blurb: 'A monk of the reeds.' }] })).toEqual([]);
    expect(levels({ classes: [{ id: 'reed-monk', name: 'Reed Monk', blurb: 'Monks of the reeds.' }] })).toEqual([]);
    expect(levels({ patches: [{ byOption: 'mire=on', match: { kind: 'class', ids: ['reed-monk'] }, change: { blurb: 'A monk who keeps bees.' } }] })).toEqual([]);
  });

  // Purpose: "priest" is a word for anybody; "priestess" is not.
  it('is not said for "priest", and is for "priestess"', () => {
    expect(levels(warden({ blurb: 'A priest of the mire.' }))).toEqual([]);
    expect(levels(warden({ blurb: 'A priestess of the mire.' }))).toEqual(['warning']);
  });

  // Purpose: a line that a choice or a patch puts on is read too.
  it('is read in a choice and in a patch', () => {
    expect(levels(warden({ byOption: { 'mire=on': { blurb: 'He digs.' } } }))).toEqual(['warning']);
    expect(genderFindings({ patches: [{ byOption: 'mire=on', match: { kind: 'class' }, change: { blurb: 'He digs.' } }] })).toEqual([{ level: 'warning', text: expect.stringContaining('patches #1: blurb says "He"') }]);
  });
});

describe('the checker', () => {
  // Purpose: the findings reach the command, where an error gives exit code 1.
  it('says the findings among the ruled fields', () => {
    expect(ruledFieldFindings(warden({ maleOnly: true }))).toEqual([{ level: 'error', text: expect.stringContaining('"maleOnly"') }]);
  });

  // Purpose: a broken file never makes the check throw.
  it('never throws on a broken file', () => {
    expect(genderFindings({ classes: 'x', races: [null, 3], tables: [{ uses: ['creation.names'] }], patches: [null, { match: 3 }, { match: { kind: 'race' }, change: 'x' }] })).toEqual([]);
  });
});
