// The GM's view as the player shows a hidden magic thing's face category, as the player's own device holds it (third
// delta review of PR 1060, finding 3; MG-4 ⚑ 1, #1034; hard rule 5). Invented names only.
import { describe, expect, it } from 'vitest';
import type { InventoryLine } from './inventory.ts';
import { asPlayerSees, faceCategory } from './playerFace.ts';
import { isWeaponByKind, typeHidden } from './packView.ts';

const line = (over: Partial<InventoryLine> = {}): InventoryLine =>
  ({
    id: 'line-ring',
    campaignId: 'c',
    carrier: { actorId: 'wren', locationId: null },
    name: 'Ring of the still pool',
    category: 'magic-ring',
    qty: 1,
    details: { category: 'magic-ring', slot: 'ring' },
    identified: false,
    revealedFields: [],
    ...over,
  }) as unknown as InventoryLine;

describe('what the GM’s view as the player shows of a hidden magic thing', () => {
  // Purpose: the face takes the magic word off wherever it stands, as private.face_category does.
  it('takes the magic word off a category, wherever it stands', () => {
    expect(faceCategory('magic-ring')).toBe('ring');
    expect(faceCategory('misc-magic')).toBe('misc');
    expect(faceCategory('magic')).toBe('');
    expect(faceCategory('magical-junk')).toBe('magical-junk');
  });

  // Purpose: #2669, a magic thing with attack numbers of its own reads as a weapon before its magic is told, as it does
  // after; ammunition, a thing made on a base, "magic" alone, a plain flask and a thing with no attack numbers do not.
  it('shows a magic weapon filed under another kind as a weapon', () => {
    const weapon = { damage: '1d8' };
    expect(faceCategory('magic-misc', { weapon })).toBe('weapon');
    expect(faceCategory('magic-weapons', { weapon })).toBe('weapons');
    expect(faceCategory('magic-arrows', { weapon })).toBe('arrows');
    expect(faceCategory('magic-misc', { weapon, baseId: 'pike' })).toBe('misc');
    expect(faceCategory('magic', { weapon })).toBe('');
    expect(faceCategory('misc', { weapon })).toBe('misc');
    expect(faceCategory('magic-misc', {})).toBe('misc');
    const pike = line({ category: 'magic-misc', details: { category: 'magic-misc', weapon } });
    expect([pike, asPlayerSees(pike)].map(isWeaponByKind)).toEqual([true, true]);
    expect(asPlayerSees(pike).details.category).toBe('weapon');
  });

  // Purpose: with the true name told and the spark shut (B5, B6), the GM's overlay carries "magic-ring", but the player's
  // device holds "ring"; the view as the player shows "ring" on the column and the copy, so its sheet says "Type Ring"
  // as the player's does, not no Type.
  it('shows the face’s category when the true name is told and the spark shut, as the player’s device holds it', () => {
    const shut = asPlayerSees(line({ identified: true, revealedFields: ['name'] }));
    expect(shut.category).toBe('ring');
    expect(shut.details.category).toBe('ring');
    expect(typeHidden(shut, false)).toBe(false);
  });

  // Purpose: untold, the view shows the face's category too, and still no type; told "magic", or a magic item never
  // hidden, keeps its true category, as the database sends it.
  it('shows the face while untold, and the true category once magic is told or never hidden', () => {
    const untold = asPlayerSees(line());
    expect(untold.category).toBe('ring');
    expect(typeHidden(untold, false)).toBe(true);
    expect(asPlayerSees(line({ revealedFields: ['magic'] })).category).toBe('magic-ring');
    expect(asPlayerSees(line({ identified: true })).category).toBe('magic-ring');
    expect(asPlayerSees(line({ category: 'weapon', details: {} })).category).toBe('weapon');
  });
});
