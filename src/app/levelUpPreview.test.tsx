// @vitest-environment jsdom
// The level-up preview's screen (the level-up loop, LU11, #833; Seam 3; page 75, frames 75-E1, E2, E3 and RA). An
// invented class and setting only (hard rule 2). In plain words:
//   1. 75-E1: the sheet for Wren at level 4: the roll on the average, said to a screen reader alone, What changes as a book table with
//      its source, a New ability and a Changed one each with Read, one choice to make, and the foot saying what is
//      left; Confirm stays tappable and says what is left, in the pop-up from Confirm (#1406, 92-8).
//   2. 75-E2: the roll typed and the knack picked in creation's picker: the hit points follow the roll, the choice row
//      keeps the pick and reads Change, the foot says Ready, and Confirm says from itself that it comes next.
//   3. 75-E3: a set gain (no roll, and why), the score's modifier stopping as a What changes row, nothing to choose.
//   4. Read on an ability opens its words in a pop-up of its own; the open book beside ✕ opens the class.
//      An ability written in blocks is set out as the book prints it, a link opening its entry over it (#2021).
//   5. Two levels waiting give two previews in turn; closing keeps the level waiting (nothing is handed on).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readOptions } from '../modules/library/options.ts';
import type { PackEntry } from '../modules/library/packFile.ts';
import { ruleGroupsOf } from '../modules/library/ruleGroups.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { readTraitNote } from '../modules/library/ruleText.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import type { BookDetail } from './BookDetail.tsx';
import { LevelUpPreview, type LevelUpCharacter } from './LevelUpPreview.tsx';
import { ReadAbility } from './levelUpPreviewParts.tsx';

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });

const WARDEN = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  hitDie: 'd6',
  source: 'p. 20',
  progression: [
    { level: 1, hitDice: '1d6', attack: 0 },
    { level: 3, hitDice: '3d6', attack: 2 },
    { level: 4, hitDice: '4d6', attack: 3 },
    { level: 5, hitDice: '5d6', attack: 3 },
    { level: 9, hitDice: '9d6', attack: 5 },
    { level: 10, hitDice: '9d6+2', attack: 5, hpGain: { fixed: 2, addCon: false } },
  ],
  abilities: [
    { name: 'Beacon call', fromLevel: 4, uses: { count: 1, per: 'day' }, notes: 'Your lantern’s light reaches twice as far for a turn.' },
    { name: 'Hark', notes: 'When wading.', byLevel: [{ level: 1, chance: '6+ on d6' }, { level: 4, chance: '5+ on d6' }] },
  ],
};

function settingWith(klass: Record<string, unknown> = WARDEN): CampaignSetting {
  return {
    all: [
      entry('class', klass),
      entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack'] }),
      entry('hook', { id: 'fill-mods', kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers' }),
      entry('traitList', { id: 'fen-knack', name: 'Fen knack', atLevels: [1, 4, 8], forClasses: ['lantern-warden'], entries: [{ id: 'reed-step', name: 'Reed-step', blurb: 'Walk the soft fen at full speed.' }, { id: 'eel-grip', name: 'Eel grip', blurb: 'Hold what slips.' }] }),
    ],
    rulesSets: [{ id: 'fen-rules', abilityModifiers: { GRT: [{ range: '3-12', hp: 0 }, { range: '13-18', hp: 1 }] }, abilities: [{ key: 'GRT', name: 'Grit', short: 'GRT' }] }],
    packs: [{ packId: 'fen', shortName: 'Fen Almanac', name: 'Fen Almanac' }],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  } as unknown as CampaignSetting;
}

const wren = (over: Partial<LevelUpCharacter> = {}): LevelUpCharacter => ({ name: 'Wren', level: 3, hpMax: 22, fields: {}, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [], ...over });

function open({ setting = settingWith(), character = wren(), levels = [4], onConfirm }: { setting?: CampaignSetting; character?: LevelUpCharacter; levels?: number[]; onConfirm?: (level: number) => void } = {}) {
  const onClose = vi.fn();
  render(
    <ToastHost>
      <LevelUpPreview setting={setting} character={character} levels={levels} onClose={onClose} {...(onConfirm ? { onConfirm: (level: number) => onConfirm(level) } : {})} />
    </ToastHost>,
  );
  return { onClose };
}

describe('the level-up preview (75-E1 to E3)', () => {
  // Purpose (stories 56, 57, 59 to 61, 66; 75-E1, RA; #1330 D6): everything level 4 brings on one sheet, its source
  // line behind ⓘ as the ⓘ's name, and Confirm says what is left in the pop-up from Confirm, with no toast (#1406, 92-8).
  it('draws E1: the roll on the average, What changes, the source behind ⓘ, New and Changed, one choice, the foot; Confirm says Not ready yet from itself', async () => {
    const user = userEvent.setup();
    open();
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    expect(within(sheet).getByRole('textbox', { name: 'Hit points rolled' })).toHaveProperty('value', '3');
    // Only a screen reader hears that it is the average (std-25, #2457); left alone, the roll is still to be made.
    expect(within(sheet).queryByText(/^Average|Type what you rolled/)).toBeNull();
    expect(within(sheet).getByText('Starts at the average.').className).toBe('visually-hidden');
    expect(within(sheet).getByText('Hit points 22 → 25')).toBeTruthy();
    const table = within(sheet).getByRole('table', { name: 'What changes at level 4' });
    expect(within(table).getAllByRole('row').slice(1).map((r) => r.textContent)).toEqual(['Hit dice3d64d6', 'Attack23']);
    expect(within(sheet).queryByText(/^From your setting/)).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'From your setting: Fen Almanac, p. 20' }).className).toBe('info-button');
    expect(within(sheet).getByRole('button', { name: 'Read Beacon call' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Read Hark' })).toBeTruthy();
    // Hark's change, with a die beside each roll (Francis: a die icon beside each roll; #2514).
    const change = within(sheet).getByRole('button', { name: 'Read Hark' }).closest('.list-row')!.querySelector('.list-row__value') as HTMLElement;
    expect(change.textContent).toBe('6+ on d6 → 5+ on d6');
    expect(change.querySelectorAll('[data-die="6"]')).toHaveLength(2);
    expect(within(sheet).getByText('0 of 1 made')).toBeTruthy();
    expect(within(sheet).getByText('Pick 1 of 2. You pick at levels 1, 4 and 8')).toBeTruthy();
    expect(within(sheet).getByText('Still to do: your roll and 1 choice')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    expect(await tipSays('Not ready yet')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Not ready yet' })).toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
  });

  // Purpose (stories 57, 63, 66; 75-E2): the roll typed and the choice made in creation's picker, the made choice
  // keeping a description line (the pick's own words); the foot says Ready; Confirm says it comes next in the pop-up
  // from Confirm (#1406, 92-8).
  it('draws E2: the roll typed, the knack picked and kept with its words, Ready, and Confirm comes next from itself', async () => {
    const user = userEvent.setup();
    open();
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Lower Hit points rolled' }));
    expect(within(sheet).queryByText('Starts at the average.')).toBeNull();
    expect(within(sheet).getByText('Hit points 22 → 24')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Fen knack, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Fen knack' });
    await user.click(within(picker).getByRole('checkbox', { name: /Reed-step/ }));
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Fen knack' })).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Fen knack: Reed-step, change' })).toBeTruthy();
    expect(within(sheet).getByText('Walk the soft fen at full speed.')).toBeTruthy();
    expect(within(sheet).getByText('1 of 1 made')).toBeTruthy();
    expect(within(sheet).getByText('Ready')).toBeTruthy();
    // The pick is kept when the picker opens again.
    await user.click(within(sheet).getByRole('button', { name: 'Fen knack: Reed-step, change' }));
    expect(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('checkbox', { name: /Reed-step/ }).getAttribute('aria-checked')).toBe('true');
    await user.click(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    expect(await tipSays('Confirm comes next')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Confirm comes next' })).toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
  });

  // Purpose (story 58; E44, 75-E3): a set gain needs no roll and says why; the score's modifier stops; nothing to choose.
  it('draws E3: a set gain, the modifier stopping, nothing to choose', () => {
    open({ character: wren({ level: 9, hpMax: 41, fields: { GRT: 14 } }), levels: [10] });
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 10' });
    expect(within(sheet).queryByRole('textbox', { name: 'Hit points rolled' })).toBeNull();
    expect(within(sheet).getByText('+2 hit points, no roll: from level 10 your class gains a set number. Hit points 41 → 43')).toBeTruthy();
    expect(within(sheet).getByText('Nothing to choose at level 10.')).toBeTruthy();
    expect(within(sheet).getByText('none at this level')).toBeTruthy();
    expect(within(sheet).getByText('Ready')).toBeTruthy();
  });

  // Purpose (stories 61, 62; lu-21): Read opens the ability's words; the class's level rules are one tap away, on
  // the open book beside ✕, which a screen reader hears in words (#2514).
  it('opens Read, and the class’s level rules from the open book, in their own pop-ups', async () => {
    const user = userEvent.setup();
    open();
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Read Beacon call' }));
    const read = screen.getByRole('dialog', { name: 'Beacon call' });
    expect(within(read).getByText('Your lantern’s light reaches twice as far for a turn.')).toBeTruthy();
    expect(within(read).getByText('1 use, back each day.')).toBeTruthy();
    await user.click(within(read).getByRole('button', { name: /Close/ }));
    await user.click(within(sheet).getByRole('button', { name: 'Your class’s level rules' }));
    expect(await screen.findByRole('dialog', { name: 'Lantern Warden' })).toBeTruthy();
  });

  // Purpose (#2021): Read sets an ability in blocks out as the book does (sub-heading, labelled line, list, its table and
  // the setting's own), with the preview's own lines after it, and no roll control.
  it('sets out an ability written in blocks in Read', async () => {
    const user = userEvent.setup();
    const blocks = [
      { p: 'Feed it with [[item:beacon-oil|beacon oil]].' },
      { h: 'Who sees it' },
      { lead: 'By night', text: 'Everybody.' },
      { list: ['Hood it.', 'Lift the hood.'] },
      { table: { title: 'How far', columns: ['Level', 'Feet'], rows: [['4', '200']] } },
      { tableRef: 'who-answers' },
    ];
    const setting = settingWith({ ...WARDEN, abilities: [{ name: 'Beacon call', fromLevel: 4, uses: { count: 1, per: 'day' }, note: { blocks } }] });
    (setting.all as unknown[]).push(entry('table', { id: 'who-answers', name: 'Who answers', die: 'd4', rows: [{ min: 1, max: 4, result: 'A ferryman' }] }));
    open({ setting });
    await user.click(screen.getByRole('button', { name: 'Read Beacon call' }));
    const read = within(screen.getByRole('dialog', { name: 'Beacon call' }));
    expect(read.getByRole('heading', { name: 'Who sees it' })).toBeTruthy();
    expect(read.getByText('By night').className).toContain('book-label');
    expect(read.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Hood it.', 'Lift the hood.']);
    expect(read.getByRole('table', { name: 'How far' })).toBeTruthy();
    expect(read.getByText('A ferryman')).toBeTruthy();
    expect(read.getByText('1 use, back each day.')).toBeTruthy();
    expect(read.queryByText(/doesn't describe/)).toBeNull();
    // With nothing to open it, the link is its label.
    expect(read.getByText(/Feed it with beacon oil\./)).toBeTruthy();
    expect(read.queryByRole('button', { name: /roll/i })).toBeNull();
  });

  // Purpose (#2021): a link whose entry this person can open is a tap that opens it over Read, in blocks and in plain
  // words; one that finds nothing stays its label. Closing the entry leaves Read open.
  it.each([
    ['blocks', { blocks: [{ p: 'Feed it with [[item:beacon-oil|beacon oil]], never [[item:whale-fat|whale fat]].' }] }],
    ['plain words', 'Feed it with [[item:beacon-oil|beacon oil]], never [[item:whale-fat|whale fat]].'],
  ])('opens a link’s entry over Read: %s', async (_, note) => {
    const user = userEvent.setup();
    const ability = { key: 'a', name: 'Beacon call', tag: 'New' as const, from: 'class' as const, sub: '', note: '', words: readTraitNote(note).blocks ?? (note as string), uses: null, change: null };
    const oil: BookDetail = { name: 'Beacon oil', shown: layOutStatBlock({}, null), source: null };
    const links = (link: { id: string }) => (link.id === 'beacon-oil' ? oil : null);
    render(<ReadAbility ability={ability} source={null} book={{ setting: { all: [] }, packId: 'fen', links }} onClose={() => undefined} />);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['beacon oil']);
    expect(screen.getByText(/whale fat/)).toBeTruthy();
    await user.click(screen.getByRole('link', { name: 'beacon oil' }));
    const over = screen.getByRole('dialog', { name: 'Beacon oil' });
    await user.click(within(over).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog', { name: 'Beacon oil' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Beacon call' })).toBeTruthy();
  });

  // Purpose (#2664): the class's rules opened here know the character's scores: one that meets the class's requirement
  // reads its own score and no word on the GM's approval; one that does not reads both.
  it.each([
    [14, false],
    [8, true],
  ])('the class’s rules read the character’s own score: GRT %i', async (score, needsGm) => {
    const user = userEvent.setup();
    open({ setting: settingWith({ ...WARDEN, requirements: { GRT: 9 } }), character: wren({ fields: { GRT: score } }) });
    await user.click(screen.getByRole('button', { name: 'Your class’s level rules' }));
    const words = (await screen.findByRole('dialog', { name: 'Lantern Warden' })).textContent!;
    expect(words).toContain(`you have ${score}`);
    expect(words).not.toContain('you have not entered');
    expect(/GM.s special approval/.test(words)).toBe(needsGm);
  });

  // Purpose (#2632): a class that begins to cast from a book at this level learns there as many spells as the campaign's
  // spell-book table gives for the score; with the rule off, as many as its own row says.
  it.each([
    ['advanced-books', 'Learn 3 spells', '3 spells to go'],
    ['standard', 'Learn a spell', '1 spell to go'],
  ])('asks a late caster for the first spells its score gives: %s', async (choice, words, left) => {
    const user = userEvent.setup();
    const late = { ...WARDEN, spellcasting: { listId: 'lamp-lore', type: 'book', fromLevel: 4, firstSpells: { given: [] }, learnByLevel: [{ level: 4, count: 1 }] }, progression: WARDEN.progression.map((r) => ({ ...r, spellSlots: r.level >= 4 ? [1] : [] })) };
    const books = { id: 'fen-books', name: 'Book learning', ruleKey: 'spell-books', default: 'standard', choices: [{ id: 'standard', name: 'Standard books' }, { id: 'advanced-books', name: 'Advanced books', tableId: 'fen-learning', ability: 'GRT', firstSpellsColumn: 'First spells' }] };
    const base = settingWith(late);
    const names = ['Dim lamp', 'Fog bell', 'Marsh light', 'Warm stones'];
    const idOf = (name: string) => name.toLowerCase().replace(' ', '-');
    const all = [
      ...base.all,
      entry('option', books),
      entry('table', { id: 'fen-learning', name: 'Book learning', columns: ['First spells'], rows: [{ key: '9-15', values: ['3'] }] }),
      entry('spellList', { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 1, spells: names.map(idOf) }] }),
      ...names.map((name) => entry('spell', { id: idOf(name), name })),
    ] as PackEntry[] & CampaignSetting['all'];
    const ruleGroups = ruleGroupsOf([{ packId: 'fen', name: 'Fen Almanac', shortName: 'Fen Almanac', kind: 'setting', rules: readOptions(all), choices: { 'fen-books': choice } }]);
    open({ setting: { ...base, all, ruleGroups } as CampaignSetting, character: wren({ fields: { GRT: 12 } }) });
    await user.click(screen.getByRole('button', { name: `${words}, choose` }));
    const picker = screen.getAllByRole('dialog').at(-1)!;
    expect(within(picker).getAllByRole('checkbox')).toHaveLength(4);
    expect(picker.textContent).toContain(left);
  });

  // Purpose (stories 67, 69): two levels waiting give two previews in turn; closing hands nothing on.
  it('gives a second preview after the first is confirmed, and closing hands nothing on', async () => {
    const user = userEvent.setup();
    const confirmed: number[] = [];
    const { onClose } = open({ character: wren({ xp: 0 } as Partial<LevelUpCharacter>), levels: [4, 5], onConfirm: (level) => confirmed.push(level) });
    const first = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(first).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(first).getByRole('button', { name: 'Fen knack, choose' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('checkbox', { name: /Eel grip/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('button', { name: 'Done' }));
    await user.click(within(first).getByRole('button', { name: 'Confirm level 4' }));
    expect(confirmed).toEqual([4]);
    const second = await screen.findByRole('dialog', { name: 'Wren reaches level 5' });
    expect(within(second).getByText('Still to do: your roll')).toBeTruthy();
    await user.click(within(second).getByRole('button', { name: /Close/ }));
    expect(onClose).toHaveBeenCalled();
    expect(confirmed).toEqual([4]);
  });
});

describe('the preview’s refusals are said from the tapped button (92-8)', () => {
  // Purpose (review 4 of the level-up loop, Important 2): − past the die's lowest face says the die's range in the
  // pop-up from that − (as creation's stepper does), and no toast shows.
  it('says the hit point stepper’s limit from the tapped −, with no toast', async () => {
    const user = userEvent.setup();
    open();
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    const lower = within(sheet).getByRole('button', { name: 'Lower Hit points rolled' });
    await user.click(lower);
    await user.click(lower);
    expect(within(sheet).getByRole('textbox', { name: 'Hit points rolled' })).toHaveProperty('value', '1');
    await user.click(lower);
    const words = await screen.findByText(/gives 1–6\.$/, { selector: '.button-tip strong' });
    expect(words.closest('[role="status"]')).not.toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(within(sheet).getByRole('textbox', { name: 'Hit points rolled' })).toHaveProperty('value', '1');
  });

  // Purpose (review 4 of the level-up loop, nit 4): a choice's picker opened from the preview, Done with nothing picked,
  // says why in the pop-up from Done and keeps the picker open, with no toast.
  it('says why from Done when a picker is closed with nothing picked, with no toast', async () => {
    const user = userEvent.setup();
    open();
    const sheet = screen.getByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Fen knack, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Fen knack' });
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    const words = await screen.findByText('Pick one to go on.', { selector: '.button-tip strong' });
    expect(words.closest('[role="status"]')).not.toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Fen knack' })).toBeTruthy();
  });
});
