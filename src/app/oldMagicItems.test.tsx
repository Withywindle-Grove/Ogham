// A magic item owned from before a pack update gives the same figures as one added after it (#2207). The old pack wrote
// the whole bonus into the item's plain figure (a shield's `acBonus: 2`); the new pack splits it (`acBonus: 1,
// magicBonus: 1`). The owned line keeps its copy of the old figure, so the new `magicBonus` counted a second time.
// Invented items only (hard rule 2): the Fen Rules' Reed shield, Bog mail and Eel spear.
import { describe, expect, it } from 'vitest';
import { weaponBreakdown, weaponMagic, workOutAc } from '../modules/characters/play.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { wornGearOf } from './EquipWarning.tsx';
import { lineInPlay } from './lineInPlay.ts';

type Block = Record<string, unknown>;
type Style = 'ascending' | 'descending';

const FEN: CampaignPack = { id: 'link-fen', campaignId: 'c-1', packId: 'pack-fen', name: 'Fen Rules', shortName: 'Fen Rules', version: '0.2', kind: 'setting', optionChoices: { metals: 'bone' }, priority: 1, overrides: {}, campaignHomebrew: false };

const entry = (kind: string, id: string, data: Block): CampaignEntry => ({ kind, packEntryId: id, name: id, packId: 'pack-fen', data: { id, ...data } }) as CampaignEntry;

/** The Fen Rules after the update, in one AC direction, with one item in them. */
function fen(style: Style, item: Block, more: CampaignEntry[] = []) {
  const rules = { attack: { style, unarmouredAC: style === 'ascending' ? 10 : 9 } };
  return settingInPlay([FEN], [entry('rulesSet', 'fen-rules', rules), entry('item', 'the-item', { category: 'armour', ...item }), ...more], {});
}

/** An option that makes things of bone, in play, and its patch on one figure of the item. */
const bonePatch = (path: string, delta: number): CampaignEntry[] => [
  entry('option', 'metals', { default: 'steel', choices: [{ id: 'steel', name: 'Steel' }, { id: 'bone', name: 'Bone' }] }),
  entry('patch', 'bone-things', { byOption: 'metals=bone', match: { kind: 'item', ids: ['the-item'] }, change: { [path]: { delta } } }),
];

/** The item on a character, with its own copy of its details. */
const owned = (name: string, details: Block): InventoryLine =>
  ({ id: 'line-1', name, category: 'armour', details, sourceEntryId: 'the-item', sourcePackId: 'pack-fen', equipped: true, baseArmourId: null, version: 1 }) as unknown as InventoryLine;

/** Armour class with the one item worn: as the GM reads it, or as its player does. */
const acOf = (setting: ReturnType<typeof fen>, name: string, details: Block, seesHidden = true) =>
  workOutAc({ rulesSets: setting.rulesSets, chosenStyle: null, worn: wornGearOf([owned(name, details)], setting), filled: {}, abilityName: (k) => k, seesHidden });

/** A Reed shield of this magic, copied before the update, gives `value` and the same Breakdown as one copied after it. */
function expectOldShield(style: Style, magic: number, value: number) {
  const armour = { acBonus: 1, magicBonus: magic };
  const setting = fen(style, { slot: 'shield', armour });
  const fresh = acOf(setting, 'Reed shield', { slot: 'shield', armour });
  const old = acOf(setting, 'Reed shield', { slot: 'shield', armour: { acBonus: 1 + magic } });
  expect([old.value, old]).toEqual([value, fresh]);
}

/** Bog mail +2, copied before the update, gives `value`. */
function expectOldMail(style: Style, now: Block, before: Block, value: number) {
  const setting = fen(style, { slot: 'armour', armour: { ...now, magicBonus: 2 } });
  expect(acOf(setting, 'Bog mail', { slot: 'armour', armour: before }).value).toBe(value);
}

describe('a magic item owned from before a pack update split its bonus (#2207)', () => {
  // Purpose: with a +1, +2, +3 or cursed −2 shield in hand, armour class and its Breakdown are the same whether the
  // shield was added before or after the update, in both AC directions.
  it.fails('a +1 shield from before counts as a new one, ascending', () => expectOldShield('ascending', 1, 12));
  it.fails('a +1 shield from before counts as a new one, descending', () => expectOldShield('descending', 1, 7));
  it.fails('a +2 shield from before counts as a new one, ascending', () => expectOldShield('ascending', 2, 13));
  it.fails('a +2 shield from before counts as a new one, descending', () => expectOldShield('descending', 2, 6));
  it.fails('a +3 shield from before counts as a new one, ascending', () => expectOldShield('ascending', 3, 14));
  it.fails('a +3 shield from before counts as a new one, descending', () => expectOldShield('descending', 3, 5));
  it.fails('a cursed −2 shield from before counts as a new one, ascending', () => expectOldShield('ascending', -2, 9));
  it.fails('a cursed −2 shield from before counts as a new one, descending', () => expectOldShield('descending', -2, 10));

  // Purpose: worn armour has the same fault through `aac`, `ac` and `base`, and gets the same repair.
  it.fails('Bog mail +2 from before counts as a new one by its aac', () => expectOldMail('ascending', { aac: 14, ac: 5 }, { aac: 16, ac: 3 }, 16));
  it.fails('Bog mail +2 from before counts as a new one by its ac', () => expectOldMail('descending', { aac: 14, ac: 5 }, { aac: 16, ac: 3 }, 3));
  it.fails('Bog mail +2 from before counts as a new one by its base, ascending', () => expectOldMail('ascending', { base: 14 }, { base: 16 }, 16));
  it.fails('Bog mail +2 from before counts as a new one by its base, descending', () => expectOldMail('descending', { base: 5 }, { base: 3 }, 3));

  // Purpose: a weapon has the same fault in its damage ("1d6+1" on the line, the pack's magic +1 added again).
  it.fails('a magic weapon from before deals the damage of a new one', () => {
    const setting = fen('ascending', { category: 'weapon', slot: 'hand', weapon: { damage: '1d6', qualities: ['Melee'], magicBonus: 1 } });
    const data = lineInPlay(setting, { ...owned('Eel spear', { slot: 'hand', weapon: { damage: '1d6+1', qualities: ['Melee'] } }), category: 'weapon' }).details;
    const magic = weaponMagic({ name: 'Eel spear', data }, [], true);
    expect(weaponBreakdown(data, {}, null, 1, [], { magic }).filter((row) => row.label.startsWith('Damage'))).toEqual([
      { label: 'Damage', value: '1d6' },
      { label: 'Damage, Eel spear, magic +1', value: '1d6+1' },
    ]);
  });

  // Purpose: with a patch in play on the shield's figure, the Breakdown's rows still add up to the total: the shield's
  // row is its plain figure, not the old whole one.
  it.fails('the Breakdown of a patched shield from before is that of a new one', () => {
    const setting = fen('ascending', { slot: 'shield', armour: { acBonus: 1, magicBonus: 1 } }, bonePatch('armour.acBonus', 1));
    const old = acOf(setting, 'Reed shield', { slot: 'shield', armour: { acBonus: 2 } });
    expect([old.value, old.lines]).toEqual([13, ['Unarmoured: 10', 'Reed shield: +1', 'AC bonus +1: Bone, Fen Rules', 'Reed shield, magic: +1']]);
  });

  // Purpose: the same for worn armour, whose first row is read another way.
  it.fails('the Breakdown of patched armour from before is that of a new one', () => {
    const setting = fen('ascending', { slot: 'armour', armour: { aac: 14, magicBonus: 2 } }, bonePatch('armour.aac', -1));
    const old = acOf(setting, 'Bog mail', { slot: 'armour', armour: { aac: 16 } });
    expect([old.value, old.lines]).toEqual([15, ['Bog mail: 14', 'AC −1: Bone, Fen Rules', 'Bog mail, magic: +2']]);
  });
});

describe('what a pack corrects on other figures still waits for its ruling (fp-1)', () => {
  // Purpose: a pack that corrects only the plain figure leaves an owned item's own figure in place, as ruled on
  // 2026-11-10: with no magic bonus at all, and with one the line has already.
  it('a corrected acBonus alone does not reach a shield already owned', () => {
    const plain = fen('ascending', { slot: 'shield', armour: { acBonus: 1 } });
    expect(acOf(plain, 'Reed shield', { slot: 'shield', armour: { acBonus: 2 } }).value).toBe(12);
    const magic = fen('ascending', { slot: 'shield', armour: { acBonus: 1, magicBonus: 1 } });
    expect(acOf(magic, 'Reed shield', { slot: 'shield', armour: { acBonus: 2, magicBonus: 1 } }).value).toBe(13);
  });

  // Purpose: the copy of an unidentified item never holds its magic bonus, so its absence alone does not say the copy is
  // an old one: a plain figure that is not the pack's figure with the bonus in it stays the line's own.
  it('an unidentified shield’s own plain figure stays, and the GM still counts its bonus once', () => {
    const setting = fen('ascending', { slot: 'shield', armour: { acBonus: 1, magicBonus: 1 } });
    expect(acOf(setting, 'Reed shield', { slot: 'shield', armour: { acBonus: 1 } }).value).toBe(12);
    const corrected = fen('ascending', { slot: 'shield', armour: { acBonus: 3, magicBonus: 1 } });
    expect(acOf(corrected, 'Reed shield', { slot: 'shield', armour: { acBonus: 1 } }).value).toBe(12);
  });

  // Purpose: a player's device has only the face of an unidentified item's entry (no magic bonus), or no entry at all, so
  // an old copy reads there as before the update: its whole figure, once. #2208 is the database's part.
  it('the player of an old unidentified shield reads its own figure, once', () => {
    const face = fen('ascending', { slot: 'shield', armour: { acBonus: 1 } });
    expect(acOf(face, 'Reed shield', { slot: 'shield', armour: { acBonus: 2 } }, false).value).toBe(12);
    const none = settingInPlay([FEN], [entry('rulesSet', 'fen-rules', { attack: { style: 'ascending', unarmouredAC: 10 } })], {});
    expect(acOf(none, 'Reed shield', { slot: 'shield', armour: { acBonus: 2 } }, false).value).toBe(12);
  });
});
