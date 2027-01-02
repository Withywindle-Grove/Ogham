// @vitest-environment jsdom
// Two choices of the level-up page (#2569, part 1; sheets approved 2026-12-30): a class's roll at each level on its own
// table, and one more language. Invented class, signs and languages only (hard rule 2). In plain words:
//   1. Both stand among the choices in the drawn words and order, and Confirm sends what the player made.
//   2. A row that leads to a second table opens it in the same pop-up; another first row closes it again.
//   3. A miss is a made choice; a sign the character has may come again.
//   4. What this device can't resolve says why at the tap; a table it can't read keeps the choice waiting.
//   5. The book holds each sign once, so a repeat stands in the level's record alone; an undone level's record gives the
//      roll and the language back.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { levelRollPlan } from '../modules/characters/levelRoll.ts';
import { addTraitOther } from '../modules/characters/traitLists.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview, type LevelUpCharacter } from './LevelUpPreview.tsx';
import { languageField, levelConfirmOf, picksOfRecord } from './levelUpConfirm.ts';
import { levelLanguages, moreLanguages } from './moreLanguages.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });

const WARDEN = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  hitDie: 'd6',
  progression: [{ level: 1, hitDice: '1d6' }, { level: 3, hitDice: '3d6' }, { level: 4, hitDice: '4d6' }, { level: 5, hitDice: '5d6' }],
  languagesAtLevels: { levels: [4, 8, 12] },
  spellcasting: { listId: 'fen-signs', runeRoll: 'new-sign' },
};
const BRIGHT = [['herons-eye', 'Heron’s Eye'], ['cold-wick', 'Cold Wick'], ['marsh-door', 'Marsh Door'], ['quiet-oar', 'Quiet Oar']] as const;
const TABLES = [
  {
    id: 'new-sign', name: 'A new sign', die: '2d4', gmOnly: false, note: 'Wardens of levels 4 to 7 add 1 to the roll.',
    rows: [
      { roll: '2-3', result: 'The lamps stay dark: no sign' },
      { roll: '4-6', result: 'One small sign', tableId: 'lost-table' },
      { roll: '7-8', result: 'One bright sign', tableId: 'bright-signs' },
      { roll: '9+', result: 'The Drowned Bell', spells: ['drowned-bell'] },
    ],
  },
  { id: 'bright-signs', name: 'Bright signs', die: 'd4', gmOnly: false, rows: BRIGHT.map(([id, result], i) => ({ min: i + 1, max: i + 1, result, spells: [id] })) },
];

function settingWith({ klass = WARDEN as Record<string, unknown>, tables = TABLES as Record<string, unknown>[] } = {}): CampaignSetting {
  return {
    all: [
      entry('class', klass),
      entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice'] }),
      entry('traitList', { id: 'fen-knack', name: 'Fen knack', atLevels: [1, 4, 8], forClasses: ['lantern-warden'], entries: [{ id: 'eel-grip', name: 'Eel grip', blurb: 'Hold what slips.' }] }),
      entry('spellList', { id: 'fen-signs', name: 'Fen signs', levelNames: { 1: { one: 'sign', many: 'signs' } }, levels: [{ level: 1, spells: BRIGHT.map(([id]) => id) }] }),
      ...BRIGHT.map(([id, name]) => entry('spell', { id, name, blurb: 'Drawn in wet ash.' })),
      ...tables.map((t) => entry('table', t)),
    ],
    rulesSets: [{ id: 'fen-rules', languages: { common: ['Common'], list: [{ id: 'eelish', name: 'Eelish' }, { id: 'heronspeech', name: 'Heronspeech' }, { id: 'low-marsh', name: 'Low Marsh' }] } }],
    packs: [{ packId: 'fen', shortName: 'Fen Almanac', name: 'Fen Almanac' }],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  } as unknown as CampaignSetting;
}

const wren = (over: Partial<LevelUpCharacter> = {}): LevelUpCharacter => ({ name: 'Wren', level: 3, hpMax: 22, fields: { languages: 'Common, Eelish' }, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: ['cold-wick'], ...over });

const FIELDS: FieldDefinition[] = [{ id: 'f', campaignId: 'c', key: 'languages', label: 'Languages', type: 'text', choices: [], group: 'Notes', order: 1, showOnCard: false, hidden: false, fill: null, required: false, from: null }];

function open(setting = settingWith(), character = wren()) {
  render(
    <ToastHost>
      <LevelUpPreview setting={setting} character={character} levels={[4]} onClose={() => {}} />
    </ToastHost>,
  );
  return { sheet: screen.getByRole('dialog', { name: 'Wren reaches level 4' }) };
}

/** The same page over the stand-in database, so Confirm takes the level. */
async function openToTake() {
  const world = createFakeDb();
  const gm = world.addPerson('gm@example.test');
  const player = world.addPerson('player@example.test');
  const campaign = world.addCampaign('The Reed Marches', gm);
  const actor = world.addCharacter(campaign, 'Wren', { ownerId: player });
  world.addMember(campaign, player, 'player', actor);
  const character = wren();
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 6000 }], hp_max: 22, hp_current: 22, fields: character.fields, spell_book: ['cold-wick'] });
  world.signInAs(player);
  const taking = { db: world.db as unknown as Db, user: { id: player, roles: { [campaign]: 'player' as const } }, who: { id: actor, campaignId: campaign, ownerUserId: player }, needsMet: true, fieldDefs: FIELDS };
  render(
    <ToastHost>
      <LevelUpPreview setting={settingWith()} character={character} levels={[4]} onClose={() => {}} taking={taking} />
    </ToastHost>,
  );
  return { world, actor, sheet: await screen.findByRole('dialog', { name: 'Wren reaches level 4' }) };
}

describe('the roll at a level (#2569)', () => {
  // Purpose: a class with its powers on one list and its runes on a second (`runesListId`, #2521) rolls for a rune: the
  // choice has the runes' name and word, not the powers'.
  it('names the roll by the list of runes, for a class that has one', () => {
    const klass = { ...WARDEN, spellcasting: { known: { listId: 'reed-charms', listLevel: 0, byLevel: [{ level: 1, count: 1 }] }, runesListId: 'fen-signs', runeRoll: 'new-sign' } };
    const setting = settingWith({ klass });
    const charms = entry('spellList', { id: 'reed-charms', name: 'Reed charms', levelNames: { 0: { one: 'charm', many: 'charms' } }, levels: [{ level: 0, spells: ['quiet-oar'] }] });
    const { sheet } = open({ ...setting, all: [...setting.all, charms] } as unknown as CampaignSetting);
    expect(within(sheet).getByRole('button', { name: 'Fen signs, roll' })).toBeTruthy();
    expect(within(sheet).getByText('A roll for a new sign')).toBeTruthy();
  });

  // Purpose: the choices stand in the drawn order and words, each with its own act.
  it('names the roll by the class’s list and its word for one, before the knack and the language', () => {
    const { sheet } = open();
    const acts = within(sheet).getAllByRole('button', { name: /, (choose|roll)$/i }).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(acts).toEqual(['Fen signs, roll', 'Fen knack, choose', 'Languages, choose']);
    expect(within(sheet).getByText('A roll for a new sign')).toBeTruthy();
    expect(within(sheet).getByText('Pick 1 more. You pick at levels 4, 8 and 12')).toBeTruthy();
  });

  // Purpose: the first table's row opens the second one in the same pop-up, the table's own note is read, Done waits for
  // the second roll, and the made row keeps both.
  it('opens the second table under the first, and says what came of both', async () => {
    const user = userEvent.setup();
    const { sheet } = open();
    await user.click(within(sheet).getByRole('button', { name: 'Fen signs, roll' }));
    const pop = screen.getByRole('dialog', { name: 'Fen signs at level 4' });
    expect(within(pop).getByText('Wardens of levels 4 to 7 add 1 to the roll.')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(await tipSays('Roll 2d4')).toBeTruthy();
    await closeTip(user);
    await user.click(within(pop).getByRole('radio', { name: /One bright sign/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(await tipSays('Roll d4')).toBeTruthy();
    await closeTip(user);
    // A sign Wren has says so, and can be tapped all the same.
    expect(within(pop).getByText('Already yours')).toBeTruthy();
    await user.click(within(pop).getByRole('radio', { name: /Cold Wick/ }));
    await user.click(within(pop).getByRole('radio', { name: /Marsh Door/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(within(sheet).getByText('Fen signs: Marsh Door')).toBeTruthy();
    expect(within(sheet).getByText('One bright sign')).toBeTruthy();
    expect(within(sheet).getByText('1 of 3 made')).toBeTruthy();
  });

  // Purpose: a miss is a made choice, with no line under it; another first row closes the second table.
  it('takes a miss as a made choice, and closes the second table when another first row is tapped', async () => {
    const user = userEvent.setup();
    const { sheet } = open();
    await user.click(within(sheet).getByRole('button', { name: 'Fen signs, roll' }));
    const pop = screen.getByRole('dialog', { name: 'Fen signs at level 4' });
    await user.click(within(pop).getByRole('radio', { name: /One bright sign/ }));
    expect(within(pop).getByRole('group', { name: 'Bright signs' })).toBeTruthy();
    await user.click(within(pop).getByRole('radio', { name: /no sign/ }));
    expect(within(pop).queryByRole('group', { name: 'Bright signs' })).toBeNull();
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(within(sheet).getByText('Fen signs: The lamps stay dark: no sign')).toBeTruthy();
    expect(within(sheet).queryByText('A roll for a new sign')).toBeNull();
  });

  // Purpose: a row whose spell or table this device lacks says why at the tap, and is not taken.
  it('says why a row that names a missing table or a missing spell can’t be taken', async () => {
    const user = userEvent.setup();
    const { sheet } = open();
    await user.click(within(sheet).getByRole('button', { name: 'Fen signs, roll' }));
    const pop = screen.getByRole('dialog', { name: 'Fen signs at level 4' });
    await user.click(within(pop).getByRole('radio', { name: /One small sign/ }));
    expect(await tipSays("One small sign isn't among your setting's tables. Ask your GM.")).toBeTruthy();
    await closeTip(user);
    await user.click(within(pop).getByRole('radio', { name: /The Drowned Bell/ }));
    expect(await tipSays("The Drowned Bell isn't among your setting's spells. Ask your GM.")).toBeTruthy();
    expect(within(pop).queryAllByRole('radio', { checked: true })).toEqual([]);
  });

  // Purpose: a row with no words of its own opens the table its `tableId` names, under that table's name; a second table
  // with no rows can't be rolled on, so its row says so like a missing one.
  it('reads a row that has a table and no words, and a second table without rows', () => {
    const table = (id: string, rows: unknown[]) => ({ ...entry('table', { id, name: id === 'bright' ? 'Bright signs' : id, die: 'd4', rows }) });
    const plan = levelRollPlan(WARDEN, 4, { spells: BRIGHT.map(([id, name]) => entry('spell', { id, name })), lists: [], tables: [table('new-sign', [{ roll: '1-2', tableId: 'bright' }, { roll: '3-4', result: 'A bare one', tableId: 'bare' }]), table('bright', [{ roll: '1-4', result: 'Marsh Door', spells: ['marsh-door'] }]), table('bare', [])] as never }, [])!;
    expect(plan.tables['new-sign']!.rows.map((r) => [r.result, r.next, r.lacks])).toEqual([['Bright signs', 'bright', null], ['A bare one', null, 'table']]);
  });

  // Purpose: with the first table missing on this device the choice still waits, so the level is not taken without it.
  it('keeps the choice when the table can’t be read', () => {
    const { sheet } = open(settingWith({ tables: [] }));
    expect(within(sheet).getByText('0 of 3 made')).toBeTruthy();
    expect(within(sheet).getByText('A roll, as at every level')).toBeTruthy();
  });

  // Purpose: a class that casts from a later level makes no roll before it.
  it('asks no roll before the level the class casts from', () => {
    const { sheet } = open(settingWith({ klass: { ...WARDEN, spellcasting: { ...WARDEN.spellcasting, fromLevel: 5 } } }));
    expect(within(sheet).getByText('0 of 2 made')).toBeTruthy();
  });
});

describe('what Confirm sends (#2569)', () => {
  // Purpose: Confirm sends the rows tapped, the language, and the Languages field with it added; a sign Wren has already,
  // rolled again, stays out of the spells.
  it('sends the roll and the language with the level, and a sign rolled again in the roll alone', async () => {
    const user = userEvent.setup();
    const { world, actor, sheet } = await openToTake();
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(sheet).getByRole('button', { name: 'Fen signs, roll' }));
    const roll = screen.getByRole('dialog', { name: 'Fen signs at level 4' });
    await user.click(within(roll).getByRole('radio', { name: /One bright sign/ }));
    await user.click(within(roll).getByRole('radio', { name: /Cold Wick/ }));
    await user.click(within(roll).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Fen knack, choose' }));
    const knack = screen.getByRole('dialog', { name: 'Fen knack' });
    await user.click(within(knack).getByRole('checkbox', { name: /Eel grip/ }));
    await user.click(within(knack).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Languages, choose' }));
    const tongues = screen.getByRole('dialog', { name: 'Languages at level 4' });
    expect(within(tongues).queryByRole('checkbox', { name: /Eelish/ })).toBeNull();
    await user.click(within(tongues).getByRole('checkbox', { name: /Heronspeech/ }));
    await user.click(within(tongues).getByRole('button', { name: 'Done' }));
    expect(within(sheet).getByText('Languages: Heronspeech')).toBeTruthy();
    expect(within(sheet).queryByText(/You pick at levels 4, 8 and 12/)).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(world.tables.level_ups).toHaveLength(1));
    // Wren has Cold Wick: the record keeps the repeat, and the book, which holds each once, is not sent it again.
    expect(world.tables.level_ups[0]!.picks).toMatchObject({
      spells: [],
      roll: { steps: [{ table: 'new-sign', row: '7–8' }, { table: 'bright-signs', row: '2' }], spells: ['cold-wick'], added: [] },
      language: [{ entryId: 'heronspeech' }],
    });
    expect(world.tables.actors.find((a) => a.id === actor)).toMatchObject({ level: 4, spell_book: ['cold-wick'], fields: { languages: 'Common, Eelish, Heronspeech' } });
  });

  // Purpose: a sign the character does not have goes among the level's spells, which the database adds to the book, and
  // one learned at the same level is not sent twice.
  it('sends a new sign with the spells, and one of each kind only', () => {
    const picks = { hp: { text: '', touched: false }, traits: {}, spells: ['quiet-oar'], cantrips: [], expertise: null, roll: [{ table: 'bright-signs', row: '3' }] };
    const sent = levelConfirmOf({ who: {} as never, preview: { to: 4, hp: { kind: 'none' } } as never, picks, gains: [], trainingId: null, rolled: ['marsh-door', 'quiet-oar', 'cold-wick'], book: ['cold-wick'] });
    expect(sent.picks).toMatchObject({ spells: ['quiet-oar', 'marsh-door'], roll: { spells: ['marsh-door', 'quiet-oar', 'cold-wick'], added: ['marsh-door'] } });
  });
});

describe('the language at a level (#2569)', () => {
  // Purpose: a language typed in Other… is refused when the sheet has it, and when it holds a comma, which the sheet
  // would read as two; another one is taken.
  it('refuses a typed language the sheet has, and two at once', () => {
    const list = levelLanguages(settingWith(), { raceRef: null, fields: { languages: 'Common, Eelish' } }, WARDEN);
    expect(addTraitOther(list, [], ' eelish', '')).toEqual({ problem: 'eelish is already yours.' });
    expect(addTraitOther(list, [], 'Croak, Hiss', '')).toEqual({ problem: "Add one at a time: a name can't hold a comma." });
    expect(addTraitOther(list, [], 'Croak', '')).toEqual({ picks: [{ other: 'Croak', note: '' }] });
  });

  // Purpose: `from` limits the pick, `also` adds to what the step offers, and what the sheet holds is left out.
  it('offers the languages the class may learn', () => {
    const offered = (languagesAtLevels: Record<string, unknown>) =>
      levelLanguages(settingWith(), { raceRef: null, fields: { languages: 'Common, Eelish' } }, { ...WARDEN, languagesAtLevels }).entries.map((e) => e.id);
    expect(offered({ levels: [4] })).toEqual(['heronspeech', 'low-marsh']);
    expect(offered({ levels: [4], from: ['eelish', 'low-marsh'] })).toEqual(['low-marsh']);
    expect(offered({ levels: [4], from: ['eelish'], also: ['heronspeech'] })).toEqual(['heronspeech']);
  });

  // Purpose: the sheet's "N more to choose" counts each language level reached, so one made above level 1 is asked for it.
  it('counts the class’s language levels reached on the sheet', () => {
    const more = (level: number, languages: string) => moreLanguages(settingWith(), { raceRef: null, classRef: 'lantern-warden', level }, FIELDS as never, { languages }, {});
    expect([more(3, 'Common'), more(4, 'Common'), more(8, 'Common'), more(8, 'Common, Eelish, Low Marsh')]).toEqual([0, 1, 2, 0]);
  });

  // Purpose: with no Languages field in the campaign there is nothing to write.
  it('writes the language after those held, and nothing without a field', () => {
    expect(languageField('languages', { languages: 'Common' }, 'Low Marsh')).toEqual({ languages: 'Common, Low Marsh' });
    expect(languageField(undefined, { languages: 'Common' }, 'Low Marsh')).toEqual({});
    expect(languageField('languages', { languages: 'Common' }, null)).toEqual({});
  });
});

describe('an undone level (lu-31)', () => {
  // Purpose: a language the sheet has got since the Undo, picked or typed, does not come back, or Confirm would write it
  // a second time; nor does one where the level asks for none.
  it('leaves out a language the sheet has since got', () => {
    const preview = { hp: { kind: 'set', gain: 2 }, choices: [] } as never;
    const at = (language: unknown[], languages: string | null) =>
      picksOfRecord({ picks: { language } } as never, preview, { spells: [], cantrips: [], languages: languages === null ? null : levelLanguages(settingWith(), { raceRef: null, fields: { languages } }, WARDEN) });
    expect(at([{ entryId: 'heronspeech' }], 'Common').language).toEqual([{ entryId: 'heronspeech' }]);
    expect(at([{ entryId: 'heronspeech' }], 'Common, Heronspeech')).not.toHaveProperty('language');
    expect(at([{ other: 'Croak', note: '' }], 'Common').language).toEqual([{ other: 'Croak', note: '' }]);
    expect(at([{ other: 'Croak', note: '' }], 'Common, Croak')).not.toHaveProperty('language');
    expect(at([{ entryId: 'heronspeech' }], null)).not.toHaveProperty('language');
  });

  // Purpose: the record's spells hold those the roll added too; each comes back in its own place, and the roll's sign does
  // not use up the one spell the level lets the player learn (#2607).
  it('gives the roll and the language back, and does not count the roll’s sign as a learned spell', () => {
    const preview = { hp: { kind: 'set', gain: 2 }, choices: [{ kind: 'spell', count: 1 }] } as never;
    const picks = { spells: ['marsh-door', 'quiet-oar'], roll: { steps: [{ table: 'new-sign', row: '9+' }, { table: 3 }], spells: ['marsh-door', 'quiet-oar'], added: ['marsh-door'] }, language: [{ entryId: 'heronspeech' }] };
    const languages = levelLanguages(settingWith(), { raceRef: null, fields: { languages: 'Common' } }, WARDEN);
    const back = picksOfRecord({ picks } as never, preview, { spells: ['quiet-oar', 'marsh-door'], cantrips: [], languages });
    expect(back.spells).toEqual(['quiet-oar']);
    expect(back.roll).toEqual([{ table: 'new-sign', row: '9+' }]);
    expect(back.language).toEqual([{ entryId: 'heronspeech' }]);
  });
});
