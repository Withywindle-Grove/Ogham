// What a worn suit carries as in the armour mode (al-1, G-145; #2448). Purposes, in plain words:
//   The app's one reading gives every case of the shared table (src/testing/suitCases.ts) its load word, with the setting
//   read as the app reads it; the database runs the same table (supabase/tests/fix-2448-suits-carry-as.test.ts).
//   The load names each worn suit that counts in another row than it is worn in, and no other; never one that is not
//   identified.
//   The heaviest row of several worn suits counts.
//   The loads by weight and by slots stay as they are.
// Invented rules, names and numbers only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { tierWords } from '../../app/packHelpers.ts';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { SUIT_BASES, SUIT_CASES, SUIT_RULES, type SuitCase } from '../../testing/suitCases.ts';
import { acBonusCounts, armourStateOf } from '../characters/bonuses.ts';
import type { CampaignPack } from '../library/campaignPacks.ts';
import { settingInPlay } from '../library/settingInPlay.ts';
import { campaignLoad, readCarried } from './carriedReading.ts';
import { equipBlocks } from './equipWarnings.ts';
import type { InventoryLine } from './inventory.ts';

const WREN = 'actor-wren';
const PACK = { id: 'link-reeds', campaignId: 'camp-fen', packId: 'row-reeds', metaId: 'reeds', refId: 'reeds', name: 'Reed Rules', shortName: 'Reeds', version: '1', kind: 'homebrew', optionChoices: {}, priority: 0, overrides: {}, campaignHomebrew: false } as CampaignPack;

const rulesOf = (encumbrance: unknown) =>
  settingInPlay(
    [PACK],
    [
      { packId: PACK.packId, kind: 'rulesSet', packEntryId: 'reed-rules', name: 'Reed rules', data: { id: 'reed-rules', name: 'Reed rules', encumbrance } },
      ...SUIT_BASES.map((data) => ({ packId: PACK.packId, kind: 'item' as const, packEntryId: data.id, name: data.name, data })),
    ],
    null,
  ).encumbrance;

let next = 0;
const worn = ({ suit, base, identified = true }: Pick<SuitCase, 'suit' | 'base' | 'identified'>, name = 'Gleamwoven mail') =>
  ({ id: `line-${++next}`, actorId: WREN, name, category: 'armour', slots: 2, weightCoin: 300, stack: 1, qty: 1, containerLineId: null, equipped: true, approval: 'approved', details: { slot: 'armour', ...suit }, baseArmourId: base ?? null, identified, perUnits: 1 }) as unknown as InventoryLine;

const loadOf = (lines: InventoryLine[], encumbrance: unknown, mode: EncumbranceMode = 'armour') =>
  readCarried({ campaign: campaignLoad(rulesOf(encumbrance), mode), lines, carrierId: WREN, purse: null, scores: null }).load;
const saidBy = (lines: InventoryLine[], encumbrance: unknown) => (loadOf(lines, encumbrance) as { carriesAs?: unknown }).carriesAs;

describe('what a worn suit carries as', () => {
  it.fails('every case of the shared table has its word and its reason', () => {
    const read = SUIT_CASES.map((one) => ({ what: one.what, word: tierWords(loadOf([worn(one)], SUIT_RULES[one.rules])), says: saidBy([worn(one)], SUIT_RULES[one.rules]) }));
    expect(read).toEqual(SUIT_CASES.map((one) => ({ what: one.what, word: one.word, says: one.says ? [{ name: 'Gleamwoven mail', as: one.says }] : undefined })));
  });

  it.fails('the heaviest of the worn suits counts, each by what it carries as', () => {
    const light = worn({ suit: { armourType: 'mail', armour: { type: 'light' } } });
    const none = worn({ suit: { armourType: 'quilted', armour: { type: 'none' } } }, 'Gossamer coat');
    expect(tierWords(loadOf([none, light], SUIT_RULES.mapped))).toBe('Move 80 ft');
    expect(saidBy([none, light], SUIT_RULES.mapped)).toEqual([
      { name: 'Gossamer coat', as: 'none' },
      { name: 'Gleamwoven mail', as: 'light' },
    ]);
  });

  it.fails('a class that may wear only light armour still cannot wear a suit that only carries as light', () => {
    const suit = { name: 'Gleamwoven mail', slot: 'armour', armourType: 'mail', armour: { type: 'light' } };
    const warden = { class: { name: 'Lantern Warden', armourAllowed: { types: ['quilted'], shields: false } } };
    expect(tierWords(loadOf([worn({ suit })], SUIT_RULES.mapped))).toBe('Move 80 ft');
    expect(equipBlocks(warden, suit)).toEqual(["Lantern Warden can't use Gleamwoven mail."]);
  });

  // A light suit that its book makes lighter still is a worn light suit for a kindred's or a class's bonus.
  it.fails('a suit that carries as no armour is worn as light, never as no armour', () => {
    const state = armourStateOf({ armour: { base: 3, type: 'none' } });
    expect(state).toBe('light');
    const bonus = (when: string) => acBonusCounts({ source: 'Bog folk', value: 1, when }, state);
    expect([bonus('light'), bonus('unarmoured')]).toEqual(['counts', 'not-now']);
  });
});

describe('the loads by weight and by slots', () => {
  it.fails('read the suit’s own weight and slots, whatever it carries as in the armour mode', () => {
    expect(tierWords(loadOf([worn({ suit: { armourType: 'mail', armour: { type: 'light' } } })], SUIT_RULES.mapped))).toBe('Move 80 ft');
    const levels = { coin: { maxLoadCoin: 900, tiers: [{ label: 'Easy', max: 900 }] }, slot: { tiers: [{ label: 'Easy', maxSlots: 9 }] } };
    for (const type of ['light', 'heavy', 'none']) {
      const suit = worn({ suit: { armourType: 'mail', armour: { type } } });
      expect(loadOf([suit], levels, 'coin')).toMatchObject({ load: 300, tier: { label: 'Easy' } });
      expect(loadOf([suit], levels, 'slot')).toMatchObject({ load: 2, tier: { label: 'Easy' } });
      expect(loadOf([suit], levels, 'coin')).not.toHaveProperty('carriesAs');
    }
  });
});
