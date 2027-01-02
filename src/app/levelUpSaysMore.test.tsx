// @vitest-environment jsdom
// What a new level says (#2641; page 124, frames 4a, 4b; clw-7, clw-8). Invented names only (hard rule 2). In plain words:
//   1. An armour class that the level changes is a row, worked out as the sheet does, with what is worn; armour worn over
//      the class's own armour class gives no row.
//   2. Spells a day take the list's own word for a level; a class that prays has prayers a day.
//   3. A daily use that begins at the level is Changed, 0 → 1 a day; new words that the pack writes for the level are
//      Changed too; a power of the book grows the same way.
//   4. The first prayers are New, once; a level with something new never says "Nothing new".
//   5. A challenge stands first, in the book's words, and Confirm still works.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WornGear } from '../modules/characters/play.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview } from './LevelUpPreview.tsx';
import { levelUpFor } from './levelUpPickers.tsx';

afterEach(cleanup);

const CHALLENGE = 'Only four wardens hold a great lantern. To reach this level, win a challenge.';
const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });

const warden = (extra: Record<string, unknown> = {}) => ({
  id: 'warden',
  name: 'Lantern Warden',
  progression: [
    { level: 1, armourClass: 11 },
    { level: 4, armourClass: 12, hpGain: { fixed: 1, addCon: false }, challenge: CHALLENGE },
  ],
  abilities: [
    { name: 'Call the heron', note: 'A grey heron carries you.', uses: { per: 'day', byLevel: [{ level: 4, count: 1 }] } },
    { name: 'Lamp lore', note: 'You know lamps.' },
  ],
  ...extra,
});
const PRAYS = { progression: [{ level: 1 }, { level: 4, spellSlots: [1], hpGain: { fixed: 1, addCon: false } }], abilities: [], spellcasting: { listId: 'prayers', type: 'divine', castingType: 'divine', fromLevel: 4 } };
const kin = { id: 'kin', name: 'Stone kin', abilities: [{ name: 'Reed hands', note: 'Your reeds hold a cup.', byLevel: [{ level: 4, note: 'Your reeds now hold a rope.' }] }] };

const settingOf = (klass: Record<string, unknown>, more: ReturnType<typeof entry>[] = []) =>
  ({
    all: [entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] }), entry('class', klass), entry('race', kin), entry('spellList', { id: 'prayers', name: 'Lantern prayers', levels: [{ level: 1, spells: ['blessing'] }] }), entry('spell', { id: 'blessing', name: 'Blessing' }), ...more],
    rulesSets: [{ attack: { style: 'ascending', unarmouredAC: 10 } }],
    packs: [],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  }) as unknown as CampaignSetting;
const odo = (spellBook: string[] = []) => ({ name: 'Odo', level: 3, hpMax: 9, fields: {}, creation: {}, classRef: 'warden', raceRef: 'kin', spellBook });
const previewOf = (klass = warden(), more: ReturnType<typeof entry>[] = [], worn?: WornGear[] | null) => levelUpFor(settingOf(klass, more), odo(['hum']), 4, [], worn).preview;
const rows = (p: ReturnType<typeof previewOf>) => p.changes.map((c) => [c.what.replace(/\u00a0/g, ' '), c.now, c.then]);
const abilities = (p: ReturnType<typeof previewOf>) => p.abilities.map((a) => [a.name, a.tag, a.change, a.note]);

describe('what changes', () => {
  // Purpose: the class's armour class by level is a figure like the others.
  it('names the armour class that the level changes', () => {
    expect(rows(previewOf())).toContainEqual(['Armour class', '11', '12']);
  });

  // Purpose: it stands under the hit dice where the attack does not change, never above them.
  it('puts the armour class under the hit dice', () => {
    const setting = settingOf(warden({ progression: [{ level: 1, armourClass: 11, hitDice: '1d6' }, { level: 4, armourClass: 12, hitDice: '4d6', saves: { mire: 9 }, hpGain: { fixed: 1, addCon: false } }] }), [entry('hook', { id: 'fill-dice', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'saves'] })]);
    const names = rows(levelUpFor(setting, odo(), 4, [], undefined).preview).map((r) => r[0]);
    expect(names.indexOf('Armour class')).toBe(names.indexOf('Hit dice') + 1);
    expect(names).toContain('Hit dice');
  });

  // Purpose: with mail worn the class's own armour class is not read, so nothing changes and nothing is said; while what
  // is worn is unknown no figure is guessed.
  it('reads it with what is worn', () => {
    const mail = [{ name: 'Mail', slot: 'armour', armour: { ac: 15 } }] as unknown as WornGear[];
    expect(rows(previewOf(warden(), [], mail)).map((r) => r[0])).not.toContain('Armour class');
    expect(rows(previewOf(warden(), [], null)).map((r) => r[0])).not.toContain('Armour class');
  });

  // Purpose: a class that prays has prayers, by the level's own word; a book caster's list with a word for its level has that word.
  it('says prayers, and the setting’s own word for a spell level', () => {
    expect(rows(previewOf(warden(PRAYS)))).toContainEqual(['Prayers a day, level 1', '0', '1']);
    const book = warden({ ...PRAYS, spellcasting: { listId: 'rings', type: 'book', castingType: 'arcane', fromLevel: 1 } });
    const rings = entry('spellList', { id: 'rings', name: 'Ring spells', levels: [], levelNames: { 1: { one: 'ring 1', many: 'ring 1' } } });
    expect(rows(previewOf(book, [rings]))).toContainEqual(['Spells a day, Ring 1', '0', '1']);
    expect(previewOf(book, [rings]).abilities.map((a) => a.name)).not.toContain('Ring spells');
  });
});

describe('abilities and traits', () => {
  // Purpose: an ability held since level 1 whose first use a day comes now is named; one that stays is not.
  it('names a daily use that begins, and new words that the pack writes', () => {
    expect(abilities(previewOf())).toEqual([
      ['Call the heron', 'Changed', '0 → 1 a day', 'A grey heron carries you.'],
      ['Reed hands', 'Changed', null, 'Your reeds now hold a rope.'],
    ]);
    // The change says the count already: no row of uses beside it (124-4a).
    expect(previewOf().abilities[0]!.uses).toBeNull();
  });

  // Purpose: a power in the book grows by its own rows; one that is not held is not named.
  it('names a power of the book that grows', () => {
    const spell = (id: string) => entry('spell', { id, name: id, blurb: 'A hum.', usage: { per: 'day', byLevel: [{ level: 1, times: 1 }, { level: 4, times: 2 }] }, byLevel: [{ level: 4, note: 'The hum is louder.' }] });
    const grown = abilities(previewOf(warden({ abilities: [] }), [spell('hum'), spell('drone')]));
    expect(grown).toContainEqual(['hum', 'Changed', '1 → 2 a day', 'The hum is louder.']);
    expect(grown.map((a) => a[0])).not.toContain('drone');
  });

  // Purpose: the first prayers are New by the list's name; a class whose own ability says so already has one row, not two.
  it('names the first prayers once', () => {
    expect(abilities(previewOf(warden(PRAYS)))).toContainEqual(['Lantern prayers', 'New', null, 'You pray at dawn, from this level on.']);
    const said = previewOf(warden({ ...PRAYS, abilities: [{ name: 'Lantern prayers', fromLevel: 4, note: 'You may pray.' }] }));
    expect(abilities(said).filter((a) => a[0] === 'Lantern prayers')).toEqual([['Lantern prayers', 'New', null, 'You may pray.']]);
  });
});

describe('a challenge (124-4b)', () => {
  const open = (klass: Record<string, unknown>) => {
    const onConfirm = vi.fn();
    render(
      <ToastHost>
        <LevelUpPreview setting={settingOf(klass)} character={odo()} levels={[4]} onConfirm={onConfirm} onClose={() => {}} />
      </ToastHost>,
    );
    return { onConfirm, sheet: screen.getByRole('dialog', { name: 'Odo reaches level 4' }) };
  };

  // Purpose: the book's words stand before the hit points, and the level can be taken all the same.
  it('stands first and locks nothing', async () => {
    const { onConfirm, sheet } = open(warden());
    expect(within(sheet).getByRole('region', { name: 'A challenge' }).textContent).toContain(CHALLENGE);
    expect(within(sheet).getAllByRole('heading', { level: 3 })[0]!.textContent).toBe('A challenge');
    await userEvent.setup().click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  // Purpose: a level with none has no such heading.
  it('is not there when the pack writes none', () => {
    expect(within(open(warden(PRAYS)).sheet).queryByText('A challenge')).toBeNull();
  });
});
