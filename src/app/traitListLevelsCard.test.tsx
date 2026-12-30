// The To finish card and a trait list with set levels (07 `atLevels`, ZS-F5; #2102). Invented content only.
import { describe, expect, it, vi } from 'vitest';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { finishSteps } from './FinishCreation.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const field: FieldDefinition = { id: 'tricks', campaignId: 'c1', key: 'tricks', label: 'Tricks', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'lamp-tricks' };
const list = (more: Record<string, unknown>) => entryOf('traitList', { id: 'lamp-tricks', name: 'Lamp tricks', entries: [{ id: 'long-wick', name: 'Long wick' }], ...more });
const klass = (id: string, name: string) => entryOf('class', { id, name, progression: [{ level: 1 }] });
const card = (more: Record<string, unknown>, classRef: string | null, level = 5, fields: Record<string, unknown> = {}) =>
  finishSteps({ creation: { toFinish: ['lamp-tricks'] }, classRef, raceRef: null, fieldDefs: [field], setting: settingOfEntries([klass('lantern-warden', 'Lantern Warden'), klass('reed-smith', 'Reed Smith'), list(more)]), level, weaponSkills: [], fields }).map((s) => s.name);

describe('the To finish card and a trait list with set levels', () => {
  const levels = { atLevels: [4, 8], forClasses: ['lantern-warden'] };

  // Purpose: the line stays for a character with a pick to make, and for one whose class is not known.
  it('lists it for a character who has a pick to make', () => {
    expect(card(levels, 'lantern-warden')).toEqual(['Lamp tricks']);
    expect(card(levels, null)).toEqual(['Lamp tricks']);
  });

  // Purpose: a list put off before the app read its levels, by a character it gives no pick, leaves no line that
  // cannot be opened.
  it('leaves out one that gives this character no pick', () => {
    expect(card(levels, 'reed-smith')).toEqual([]);
    expect(card(levels, 'lantern-warden', 3)).toEqual([]);
  });

  // Purpose: every pick is made (a level-up made the last one), so nothing is left to finish; one still to make keeps
  // the line, and so does a pick whose spell is still to roll.
  it('leaves out one whose picks are all made', () => {
    expect(card(levels, 'lantern-warden', 5, { tricks: 'long-wick' })).toEqual([]);
    expect(card(levels, 'lantern-warden', 8, { tricks: 'long-wick' })).toEqual(['Lamp tricks']);
    const rolls = { ...levels, entries: [{ id: 'long-wick', name: 'Long wick', spells: { roll: { listId: 'reed-songs', level: 1 } } }] };
    expect(card(rolls, 'lantern-warden', 5, { tricks: 'long-wick' })).toEqual(['Lamp tricks']);
  });

  // Purpose: a list without levels stays on the card as before, for any class and level.
  it('keeps a list without levels', () => {
    expect(card({}, 'reed-smith', 1)).toEqual(['Lamp tricks']);
  });
});
