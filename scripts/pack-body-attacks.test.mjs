// npm run pack:check on `attacks` (#2601): errors for an attack of the body that the app passes over. Every name is invented.
import { describe, expect, it } from 'vitest';
import { bodyAttackErrors, bodyAttackOwners } from './pack-body-attacks.mjs';
import { bonusNameNotes } from './pack-bonuses.mjs';
import { packFormatErrors } from './pack-format-errors.mjs';

const fists = { id: 'stone-fists', name: 'Stone fists', damage: '1d4', kind: 'melee' };
const pack = (race, more = {}) => ({ items: [{ id: 'eel-knife', name: 'Eel knife' }], races: [{ id: 'bog-folk', name: 'Bog folk', ...race }], ...more });

describe("pack:check on a pack's attacks of the body", () => {
  // Purpose: good attacks on a kindred, a class's ability and a trait pass with nothing said, and are counted.
  it('says nothing of good attacks', () => {
    const file = pack({ attacks: [fists] }, { classes: [{ id: 'lantern-warden', abilities: [{ name: 'Kick', attacks: [{ ...fists, damage: { byLevel: [{ level: 1, value: '1d4' }] } }] }] }], traitLists: [{ id: 'gifts', entries: [{ id: 'bark-hide', attacks: [fists] }] }] });
    expect(bodyAttackErrors(file)).toEqual([]);
    expect(bodyAttackOwners(file)).toBe(3);
  });

  // Purpose: a fault is an error of the command, and its line names the entry, the ability and the place in the list.
  it('refuses a bad attack, and names where it stands', () => {
    const file = pack({ abilities: [{ name: 'Hands of stone', attacks: [fists, { ...fists, id: 'tail', kind: 'thrown' }] }] });
    expect(bodyAttackErrors(file)).toEqual([expect.stringMatching(/^races: "bog-folk": abilities "Hands of stone": attacks #2: kind "thrown" should be/)]);
    expect(packFormatErrors('bog.json', file, [])).toEqual(expect.arrayContaining(bodyAttackErrors(file)));
    expect(bodyAttackErrors(pack({ attacks: fists }))).toEqual(['races: "bog-folk": attacks should be a list; the app doesn\'t read it.']);
  });

  // Purpose: what the app would lose in silence is said: one id twice on one entry, a trait's ability with no name.
  it('refuses one id twice, and a trait’s ability with no name', () => {
    expect(bodyAttackErrors(pack({ attacks: [fists], abilities: [{ name: 'Slam', attacks: [fists] }] }))).toEqual(['races: "bog-folk": attacks has "stone-fists" more than once; the app shows the last one alone.']);
    expect(bodyAttackErrors(pack({}, { traitLists: [{ id: 'gifts', entries: [{ id: 'bark-hide', abilities: [{ attacks: [fists] }] }] }] }))).toEqual([expect.stringMatching(/has attacks and no name/)]);
  });

  // Purpose: a bonus may name an attack of the body as its weapon; a name that is neither is still noted.
  it('lets a bonus name an attack of the body', () => {
    const notes = (id) => bonusNameNotes(pack({ attacks: [fists], bonuses: [{ with: [id], attack: 1 }] }));
    expect(notes('stone-fists')).toEqual([]);
    expect(notes('no-fists')).toEqual([expect.stringMatching(/with names "no-fists"/)]);
  });
});
