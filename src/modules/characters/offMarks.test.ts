// The Off mark on a kept class, kindred, patron and spell (ticket #467; page 61, frames 61-3, 61-4 and 61-7, approved
// 2026-12-03). Purpose, one line each test:
//   The identity's Off line names the removed class and kindred in the identity line's order (I8 a), and its pop-up says
//   the character keeps them and still levels up (I9).
//   One removed entry reads "is" and "it"; an entry in play, or one off by a campaign's choice, makes no line.
//   Two packs that each removed one give a line each.
//   The patron's Off line and pop-up: she still gives her ladder, in the sheet's own pronoun, else "the patron and its ladder".
//   Every removed entry's mark comes from one function (`removedOffWords`), so critique 8's date joins in one place.
//   A removed patron is still the character's patron (I9); one off by a campaign's option stays hidden (pt-9).
//   A removed spell's facts on the full sheet's Magic section start with its Off mark.
// Invented names only.
import { describe, expect, it } from 'vitest';
import { REMOVED_OFF, removedOffLabel, removedOffOf, removedOffWords } from '../library/stack.ts';
import { magicOf } from './magic.ts';
import { identityOffNotes, patronOffNote } from './offMarks.ts';
import { patronKept, patronOf } from './patrons.ts';

const packName = (id: string) => ({ 'p-zine': 'The Reed Zine', 'p-fen': 'Fen Rules, Advanced' })[id] ?? 'its pack';
const WREN = 'Wren Ashgrove-Underhill of the Cinder Roads';
const warden = { name: 'Lantern Warden', packId: 'p-zine', optionOff: REMOVED_OFF };
const ashKin = { name: 'Ash-kin', packId: 'p-zine', optionOff: REMOVED_OFF };

describe("the identity's Off line (61-3, 61-7)", () => {
  it('names the class, then the kindred, and says they still level up', () => {
    expect(identityOffNotes([warden, ashKin], packName, WREN)).toEqual([
      {
        line: 'Off: Lantern Warden and Ash-kin, no longer in The Reed Zine',
        title: 'Lantern Warden and Ash-kin are off',
        why: `Lantern Warden and Ash-kin are no longer in The Reed Zine. ${WREN} keeps them and still levels up.`,
      },
    ]);
  });

  it('reads "is" and "it" for one, and makes no line for an entry in play or off by a choice', () => {
    const bronze = { name: 'Lantern Warden', packId: 'p-zine', optionOff: 'fen-damage=bronze' };
    expect(identityOffNotes([bronze, ashKin], packName, 'Pell')).toEqual([
      { line: 'Off: Ash-kin, no longer in The Reed Zine', title: 'Ash-kin is off', why: 'Ash-kin is no longer in The Reed Zine. Pell keeps it and still levels up.' },
    ]);
    expect(identityOffNotes([{ name: 'Lantern Warden', packId: 'p-zine' }, null, undefined], packName, 'Pell')).toEqual([]);
  });

  it('gives a line for each pack that removed one', () => {
    const lines = identityOffNotes([warden, { ...ashKin, packId: 'p-fen' }], packName, 'Pell').map((n) => n.line);
    expect(lines).toEqual(['Off: Lantern Warden, no longer in The Reed Zine', 'Off: Ash-kin, no longer in Fen Rules, Advanced']);
  });
});

describe("the patron's Off line (61-3, 61-7)", () => {
  const mother = { name: 'The Mother of Reeds', packId: 'p-zine', optionOff: REMOVED_OFF };

  it('says she still gives her ladder, in the sheet’s pronoun', () => {
    expect(patronOffNote(mother, packName, WREN, 'her')).toEqual({
      line: 'Off: no longer in The Reed Zine',
      title: 'The Mother of Reeds is off',
      why: `The Mother of Reeds is no longer in The Reed Zine. ${WREN} keeps her patron and her ladder.`,
    });
  });

  it('without a pronoun says "the patron and its ladder", and makes nothing for a patron in play', () => {
    expect(patronOffNote(mother, packName, 'Pell', '')?.why).toBe('The Mother of Reeds is no longer in The Reed Zine. Pell keeps the patron and its ladder.');
    expect(patronOffNote({ name: 'The Mother of Reeds', packId: 'p-zine' }, packName, 'Pell', 'his')).toBeNull();
  });
});

describe('the mark’s words, made in one place', () => {
  it('reads the same on a row and on the sheet’s line', () => {
    expect(removedOffLabel('The Reed Zine')).toBe(removedOffWords('The Reed Zine'));
    expect(removedOffWords('The Reed Zine', 'Ash-kin')).toBe('Off: Ash-kin, no longer in The Reed Zine');
  });

  it('is read only from a removed entry, never from one off by a choice', () => {
    expect(removedOffOf({ optionOff: REMOVED_OFF, offLabel: 'Off: no longer in The Reed Zine' })).toBe('Off: no longer in The Reed Zine');
    expect(removedOffOf({ optionOff: 'fen-damage', offLabel: 'Off: Bronze' })).toBe('');
    expect(removedOffOf(null)).toBe('');
  });
});

describe('a removed patron is still followed (I9)', () => {
  const creation = { patron: { id: 'mother-of-reeds', name: 'The Mother of Reeds' } };
  const entry = (optionOff?: string) => ({ packEntryId: 'mother-of-reeds', name: 'The Mother of Reeds', packId: 'p-zine', data: { followers: { classes: ['lantern-warden'] } }, ...(optionOff ? { optionOff } : {}) });

  it('reads as the patron while removed, and stays hidden while an option switches her off', () => {
    expect(patronOf(creation, [entry(REMOVED_OFF)])?.name).toBe('The Mother of Reeds');
    expect(patronKept(creation, [entry(REMOVED_OFF)])).toBeNull();
    expect(patronOf(creation, [entry('gods-of-the-fen')])).toBeNull();
    expect(patronKept(creation, [entry('gods-of-the-fen')])?.name).toBe('The Mother of Reeds');
  });
});

describe("the full sheet's Magic section (61-3)", () => {
  it("starts a removed spell's facts with its Off mark, and leaves a spell in play as it was", () => {
    const spell = (id: string, name: string, removed: boolean) => ({
      packEntryId: id,
      name,
      data: { duration: '3 turns', range: 'touch' },
      ...(removed ? { optionOff: REMOVED_OFF, offLabel: 'Off: no longer in The Reed Zine' } : {}),
    });
    const magic = magicOf({ klass: null, race: null, level: 1, book: ['mud-step', 'kindle'], prepared: [], slots: [], spells: [spell('mud-step', 'Mud step', true), spell('kindle', 'Kindle', false)], lists: [] });
    const facts = Object.fromEntries((magic?.tabs.flatMap((t) => t.rows) ?? []).map((r) => [r.name, r.facts]));
    expect(facts['Mud step']).toMatch(/^Off: no longer in The Reed Zine, /);
    expect(facts.Kindle).not.toContain('Off');
  });
});
