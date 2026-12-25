// @vitest-environment jsdom
// Where the destination list starts (B19): the last place used for that kind of item, else the first with room.
import { beforeEach, describe, expect, it } from 'vitest';
import { keptKind, rememberedPlace, rememberPlace, startingPlace } from './lastPlace.ts';

const places = [
  { id: 'stash' },
  { id: 'satchel', blocked: 'Full' },
  { id: 'wren' },
];

beforeEach(() => localStorage.clear());

describe('the starting place', () => {
  it('is the first place with room when nothing is remembered', () => {
    expect(startingPlace('give', 'gear', places)).toBe('stash');
    expect(startingPlace('put', 'gear', [{ id: 'satchel', blocked: 'Full' }, { id: 'carried' }])).toBe('carried');
  });

  it('is the last place used for that kind of item, per action', () => {
    rememberPlace('give', 'ammunition', 'wren');
    expect(startingPlace('give', 'ammunition', places)).toBe('wren');
    expect(startingPlace('give', 'gear', places)).toBe('stash');
    expect(startingPlace('put', 'ammunition', places)).toBe('stash');
  });

  it("falls back to the first with room when the remembered place is full or gone", () => {
    rememberPlace('put', 'gear', 'satchel');
    expect(startingPlace('put', 'gear', places)).toBe('stash');
    rememberPlace('put', 'gear', 'old-sack');
    expect(startingPlace('put', 'gear', places)).toBe('stash');
  });

  it('is null when every place is blocked', () => {
    expect(startingPlace('put', 'gear', [{ id: 'satchel', blocked: 'Full' }])).toBeNull();
  });
});

describe('the kind a thing is kept by', () => {
  // Purpose: a thing whose magic isn't told is kept as "untold"; once told, or for a plain thing, by its category.
  it.each([
    ['unidentified', { identified: false }, 'untold'],
    ['named, its magic not told', { identified: true, revealedFields: ['name'] }, 'untold'],
    ['named and told to be magic', { identified: true, revealedFields: ['name', 'magic'] }, 'magic-ring'],
    ['not named, but told to be magic', { identified: false, revealedFields: ['magic'] }, 'magic-ring'],
    ['plain', {}, 'magic-ring'],
  ])('keeps a thing that is %s by its kind', (_, line, kind) => {
    expect(keptKind({ category: 'magic-ring', ...line })).toBe(kind);
  });

  // Purpose: a store of another format starts empty at the first read, and one of this format is kept.
  it('starts empty from a store of another format', () => {
    localStorage.setItem('grimoire.lastPlace', JSON.stringify({ 'give:gear': 'wren' }));
    expect(rememberedPlace('give', 'gear', ['wren'])).toBeNull();
    expect(localStorage.getItem('grimoire.lastPlace')).toBeNull();
    rememberPlace('give', 'coin', 'wren');
    expect(rememberedPlace('give', 'coin', ['wren'])).toBe('wren');
  });
});
