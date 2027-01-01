// The at-times lines' test characters for the layout page (pp-24; plan dec-15-save-bonus "Test characters"; frames
// 42-29, 42-25 and 64-A1 to A4): Brannoch's kindred and class given save and armour class bonuses, by `?p1=`. At
// level 3 his saves are Mire 11, Drowning 12, Fever 13, Wisps 14 and Barrow 15 before any bonus. Every name, word and
// number is invented (hard rule 2).
//   `saves`: page 42's usual case and 64-A1's tile: Fever 13 (11 vs venom, on its sheet), Wisps 12 counted (+2 always), and the
//     Armour class tile's "in the dark" line (+1 from the class).
//   `savesmessy`: two conditions on Mire; one condition from two sources on Fever (ruling 6: one row, both counted);
//     a long condition that wraps on Wisps' sheet; a very long word on Barrow's; no tile says any of it; Drowning 10 counted; two armour class lines, one long.
//   `savesshort` (pp-15, ticket #628; frames 64-B1 and 64-B3): an older pack's short words, "rot" for "marsh-rot
//     fever" on Fever 13 (the kindred's) and "smoke" for "choking marsh smoke" on Barrow 15 (the class's),
//     ignored since #2574, as no tile has a line for them (#2568).
//   `savesstop` (pp-30, ticket #635; frames 42-25 and 42-26's fifth sheet, 42-20's Mire): where the number stops. Mire
//     11, +6 from the kindred and +6 from the class, both always: 5, then held at 1 ("no lower than 1"); Fever 13 with
//     +14 against venom from the kindred and +1 from the class (one row naming both), held at 1; Barrow 15 with −6
//     against venom: "→ 21", as worked. Fever has its own line from the pack (as `savenotes`).
//   `classfacts` (#2583, #2594): no save bonus; the kindred's two armour class bonuses, one against bog lurkers and a
//     penalty in deep water, and a class that cannot read up to level 3.
//   `savesall` (#2568): Francis's case of 30 Dec 2026, one bonus that reaches every save in one situation (+2 against "bog
//     spores or venom" from the kindred): each of the five pop-ups says it, no tile does.
//   With `savesmessy` and `savesshort` Drowning's tile word is "Drown" (the rules set's `short`, layoutP1Character.ts).

import type { FakeWorld } from './fakeDb.ts';

/** The long condition (`savesmessy`, Wisps). */
export const P1_LONG_CONDITION = 'barrow-lights and will-o’-the-wisps';
/** The very long word (`savesmessy`, Barrow). */
export const P1_UNBREAKABLE_CONDITION = 'Fenfirelanternwardensbane';
/** The long armour class `when` (`savesmessy`). */
export const P1_LONG_AC_WHEN = 'when wading against bog lurkers in deep water';

export const SAVE_BONUS_HEADS = ['saves', 'savesmessy', 'savesshort', 'savesstop', 'savesall', 'classfacts'] as const;
type SaveBonusHead = (typeof SAVE_BONUS_HEADS)[number];

const RACE: Record<SaveBonusHead, Record<string, unknown>> = {
  saves: {
    saveBonus: [
      { bonus: 2, vs: 'venom', saves: ['fever'] },
      { bonus: 2, saves: ['wisp'] },
    ],
  },
  savesmessy: {
    saveBonus: [
      { bonus: 2, vs: 'venom', saves: ['mire'] },
      { bonus: 4, vs: 'marsh-rot', saves: ['mire'] },
      { bonus: 2, saves: ['drown'] },
      { bonus: 2, vs: 'venom', saves: ['fever'] },
      { bonus: 2, vs: P1_LONG_CONDITION, saves: ['wisp'] },
      { bonus: 3, vs: P1_UNBREAKABLE_CONDITION, saves: ['barrow'] },
    ],
    acBonus: { value: 1, when: 'in the dark' },
  },
  savesshort: { saveBonus: { bonus: 3, vs: 'marsh-rot fever', short: 'rot', saves: ['fever'] } },
  savesstop: {
    saveBonus: [
      { bonus: 6, saves: ['mire'] },
      { bonus: 14, vs: 'venom', saves: ['fever'] },
      { bonus: -6, vs: 'venom', saves: ['barrow'] },
    ],
  },
  savesall: { saveBonus: { bonus: 2, vs: 'bog spores or venom' } },
  // Two armour class bonuses of one kindred (#2583): one against a kind of foe, and a penalty in one situation.
  classfacts: { acBonus: [{ value: 3, when: 'against bog lurkers' }, { value: -2, when: 'in deep water' }] },
};

const CLASS: Record<SaveBonusHead, Record<string, unknown>> = {
  saves: { acBonus: { value: 1, when: 'in the dark' } },
  savesmessy: { saveBonus: { bonus: 1, vs: 'venom', saves: ['fever'] }, acBonus: { value: 2, when: P1_LONG_AC_WHEN } },
  savesshort: { saveBonus: { bonus: 2, vs: 'choking marsh smoke', short: 'smoke', saves: ['barrow'] } },
  savesstop: {
    saveBonus: [
      { bonus: 6, saves: ['mire'] },
      { bonus: 1, vs: 'venom', saves: ['fever'] },
    ],
  },
  savesall: {},
  // A class that cannot read up to level 3, Brannoch's own (#2594), though his Wits of 10 would.
  classfacts: { literacy: { value: 'Cannot read', toLevel: 3 } },
};

const isHead = (head: string): head is SaveBonusHead => (SAVE_BONUS_HEADS as readonly string[]).includes(head);

/** The kindred (`bog-folk`) or class (`lantern-warden`) entry with the head's bonuses; any other entry as it is. */
export function withSaveBonuses(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (!isHead(head)) return data;
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, ...RACE[head] };
  if (kind === 'class' && data.id === 'lantern-warden') return { ...data, ...CLASS[head] };
  return data;
}

// The armour class by level's head (pp-8, ticket #622; frame 64-A2 of december/64, approved 2026-12-05), `?p1=acbylevel`:
// Brannoch, a level 3 Lantern Warden, wears no armour (his waxed coat stays in the pack, layoutP1Character.ts) and a
// reed shield, so his armour class is the class's figure for level 3 (12), with the shield's +1, his Nimbleness +1 and
// his kindred's +1 added: 15; the class's +1 in the dark is at times ("16 in the dark").

export const AC_BY_LEVEL_HEAD = 'acbylevel';

/** The class (`lantern-warden`) with an armour class by level, and the kindred (`bog-folk`) with a bonus that always counts. */
export function withAcByLevel(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (head !== AC_BY_LEVEL_HEAD) return data;
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, acBonus: 1 };
  if (kind !== 'class' || data.id !== 'lantern-warden' || !Array.isArray(data.progression)) return data;
  const byLevel: Record<number, number> = { 1: 11, 3: 12 };
  return {
    ...data,
    acBonus: { value: 1, when: 'in the dark' },
    progression: (data.progression as Record<string, unknown>[]).map((row) => (typeof row.level === 'number' && byLevel[row.level] ? { ...row, armourClass: byLevel[row.level] } : row)),
  };
}

// The bonuses counted head (pp-14, ticket #626; frames 64-A1, A2, A4 and A5 of december/64, approved 2026-12-05),
// `?p1=traits`: Brannoch wears no armour (his waxed coat stays in the pack, layoutP1Character.ts), so his armour class
// is the class's figure for level 3 (12), with his Nimbleness +1, his kindred's +1 and the picked Bark hide's +1 added:
// 15. The second gift, named at 48 letters, adds 1 in the dark (at times: "16 in the dark") and 1 to Fever. His kindred
// gives 10% experience and Bark hide 5%.

export const TRAITS_HEAD = 'traits';
/** The 48-letter picked trait (the spec's messy data, seam 3). */
export const P1_LONG_TRAIT = 'Gift of the Long Halls beneath the Drowned Cairn';
/** The field that keeps the picks (a list field naming the list), and what it keeps: both entries, the list rolled twice. */
export const P1_TRAIT_FIELD = { key: 'gift', label: 'Hedge gifts', listId: 'p1-hedge-gifts', value: 'bark-hide; long-halls' };

/** The list Brannoch picked from: rolled twice; Bark hide and the long-named gift. */
export const P1_HEDGE_GIFTS = {
  id: 'p1-hedge-gifts',
  name: 'Hedge gifts',
  rolls: 2,
  entries: [
    { id: 'bark-hide', name: 'Bark hide', notes: 'Your skin toughens like old bark when you rest among trees.', acBonus: 1, xpBonus: 5 },
    { id: 'long-halls', name: P1_LONG_TRAIT, notes: 'You see by the faintest glow under the hills.', acBonus: { value: 1, when: 'in the dark' }, saveBonus: { bonus: 1, saves: ['fever'] } },
  ],
};

// The Counts line head (pp-14, ticket #627; frames 64-A3 and 64-A6), `?p1=traitcounts`: as `traits`, but the 48-letter
// gift is picked first, so its entry is the one Details opens, and it counts every figure the line says: 1 in the
// dark, 1 to Fever, 5% experience, 1 to retainers' loyalty and bonus hit points by level (2d4 at level 3).
export const TRAIT_COUNTS_HEAD = 'traitcounts';
/** The long gift's Counts line, as the entry says it at level 3. */
export const P1_LONG_TRAIT_COUNTS =
  '+1 to armour class, in the dark only (shown on your Armour class tile). +1 to your Fever save. +5% to experience (in your Experience bonus). +1 to your retainers’ loyalty. Temporary hit points at your level (3): 2d4, until you rest.';
const COUNTS_GIFTS = {
  ...P1_HEDGE_GIFTS,
  entries: P1_HEDGE_GIFTS.entries.map((e) =>
    e.id === 'long-halls' ? { ...e, xpBonus: 5, retainerLoyaltyBonus: 1, grantsTempHp: { byLevel: [{ level: 1, dice: '1d4' }, { level: 3, dice: '2d4' }], duration: 'until rest' } } : e,
  ),
};

// The Picked chip group head (ticket #691; frames 64-A1, A4 and A5), `?p1=pickedlong`: one pick, Bark hide, from a
// list named at length, so the group's label wraps (the spec's messy data, seam 3).
export const PICKED_LONG_HEAD = 'pickedlong';
/** The long list name (58 letters). */
export const P1_LONG_LIST = 'Hedge gifts of the Long Halls beneath the Drowned Causeway';

// A picked trait's better chance at a skill (#2662), `?p1=traitskill`: with `traits`' two picks, Bark hide gives Hark a
// better number at all times and the 48-letter gift one for a situation.
export const TRAIT_SKILL_HEAD = 'traitskill';
const SKILL_GIFTS = { ...P1_HEDGE_GIFTS, entries: P1_HEDGE_GIFTS.entries.map((e) => ({ ...e, skillTargets: { hark: e.id === 'bark-hide' ? 3 : { value: 2, when: 'rowing at night' } } })) };

// The Picked chips of an entry that asks a second choice (#2107, G-207), `?p1=pickedfoe`: Bark hide taken twice, with a
// short foe and one of 60 letters.
export const PICKED_FOE_HEAD = 'pickedfoe';
export const P1_FOES = ['bog lurkers', 'Drowned wardens of the outermost causeway and their lanterns'] as const;
const FOE_GIFTS = { ...P1_HEDGE_GIFTS, entries: P1_HEDGE_GIFTS.entries.map((e) => (e.id === 'bark-hide' ? { ...e, choose: { label: 'Kind of foe', free: true } } : e)) };

/**
 * The `traits` head's list, the field that keeps the picks, and Brannoch's picks (`entry` adds a library entry to the
 * fixture pack); with `traitcounts`, the long gift first and counting every figure; with `pickedlong`, Bark hide alone
 * from the long-named list. Called once he is made.
 */
export function addTraitPicks(world: FakeWorld, campaign: string, actorId: string, entry: (kind: string, data: Record<string, unknown>) => void, head: string = TRAITS_HEAD) {
  const counts = head === TRAIT_COUNTS_HEAD;
  const long = head === PICKED_LONG_HEAD;
  const foe = head === PICKED_FOE_HEAD;
  entry('traitList', head === TRAIT_SKILL_HEAD ? SKILL_GIFTS : foe ? FOE_GIFTS : counts ? COUNTS_GIFTS : isBonusHpHead(head) ? BONUS_GIFTS : long ? { ...P1_HEDGE_GIFTS, name: P1_LONG_LIST } : P1_HEDGE_GIFTS);
  world.tables.field_definitions.push({ id: `field-p1-${P1_TRAIT_FIELD.key}`, campaign_id: campaign, applies_to: 'pc', key: P1_TRAIT_FIELD.key, label: P1_TRAIT_FIELD.label, type: 'list', choices: [], field_group: 'Who they are', sort_order: 99, show_on_card: false, hidden: false, fill: null, required: false, from_list: P1_TRAIT_FIELD.listId, created_at: '2026-11-15T12:00:00Z' });
  const actor = world.tables.actors.find((a) => a.id === actorId)!;
  actor.fields = { ...(actor.fields as Record<string, unknown>), [P1_TRAIT_FIELD.key]: foe ? P1_FOES.map((f) => `bark-hide (${f})`).join('; ') : counts ? 'long-halls; bark-hide' : long ? 'bark-hide' : P1_TRAIT_FIELD.value };
  if (head === 'bonushpheld') Object.assign(actor, { bonus_hp: 4, bonus_hp_source: { id: 'bark-hide', name: 'Bark hide' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
  // #715 (B8; page 72, frame 72-E1): +4 from Bark hide that the clock ends, the P1 clock at 2 turns (1200 s): 3300 s left
  // reads "6 turns left"; 7200 s left, "2 hours left".
  if (head === 'bonushptimed' || head === 'bonushphours')
    Object.assign(actor, { bonus_hp: 4, bonus_hp_source: { id: 'bark-hide', name: 'Bark hide' }, bonus_hp_until_rest: false, bonus_hp_ends_at: 1200 + (head === 'bonushptimed' ? 3300 : 7200) });
  if (head === 'bonushp999') Object.assign(actor, { hp_current: 999, hp_max: 999, bonus_hp: 999, bonus_hp_source: { id: 'long-halls', name: P1_LONG_TRAIT }, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
}

// The bonus hit points heads (pp-33, ticket #637; page 66 of december, approved 2026-12-06), by `?p1=`, picks as
// `traits` makes them: Bark hide grants bonus hit points by level (2d4 at level 3), until he rests; the long gift 1d6.
//   `bonushp`: none held yet (66-A1, A2, B1, E1, E2).
//   `bonushpheld`: +4 held from Bark hide, until he rests (66-B2, B3, C1, C3, C4, D1, D3, D4).
//   `bonushp999`: 999 of 999 hit points and +999 held from the 48-letter gift (66-C2, C5: one block, the name wrapping).
//   `bonushptimed`, `bonushphours`: +4 from Bark hide that the clock ends, 6 turns and 2 hours left (#715; 72-E1).
export const BONUS_HP_HEADS = ['bonushp', 'bonushpheld', 'bonushp999', 'bonushptimed', 'bonushphours'] as const;
export const isBonusHpHead = (head: string): boolean => (BONUS_HP_HEADS as readonly string[]).includes(head);

/** Bark hide's grant: 1d4 from level 1, 2d4 from level 3, until a rest. */
export const BARK_HIDE_GRANT = { byLevel: [{ level: 1, dice: '1d4' }, { level: 3, dice: '2d4' }], duration: 'until rest' };

const BONUS_GIFTS = {
  ...P1_HEDGE_GIFTS,
  entries: P1_HEDGE_GIFTS.entries.map((e) => ({ ...e, grantsTempHp: e.id === 'bark-hide' ? BARK_HIDE_GRANT : { dice: '1d6', duration: 'until rest' } })),
};

/** The class (`lantern-warden`) with an armour class by level; the kindred (`bog-folk`) with a bonus that always counts and an experience bonus. */
export function withTraitBonuses(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (head !== TRAITS_HEAD && head !== TRAIT_COUNTS_HEAD) return data;
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, acBonus: 1, xpBonus: 10 };
  if (kind !== 'class' || data.id !== 'lantern-warden' || !Array.isArray(data.progression)) return data;
  const byLevel: Record<number, number> = { 1: 11, 3: 12 };
  return { ...data, progression: (data.progression as Record<string, unknown>[]).map((row) => (typeof row.level === 'number' && byLevel[row.level] ? { ...row, armourClass: byLevel[row.level] } : row)) };
}

// The star heads (FX2-6, #747; page 72, frame 72-B1, approved 2026-12-07; used by layoutP1Character.ts),
// with the two gifts picked as `traits` picks them: `starmoves`, three pinned, Oath of light, the 48-letter picked gift
// (the long name in the middle) and Steady flame; `starfull`, the pins at their limit
// (24, spells no longer in the book, so the list shows none of them), so a star says why it can't pin.
export const isStarHead = (head: string): boolean => head === 'starmoves' || head === 'starfull';
export const starPins = (head: string) =>
  head === 'starfull'
    ? Array.from({ length: 24 }, (_, i) => ({ kind: 'spell', key: `p1-gone-spell-${i}` }))
    : [{ kind: 'trait', key: 'Oath of light' }, { kind: 'trait', key: P1_LONG_TRAIT }, { kind: 'trait', key: 'Steady flame' }];
