// Attack and damage bonuses on the P1-like character (#2598; frames situation-attack, -weapon, -sling and -page,
// approved 2026-12-30), by `?p1=`. Every name, word and number is invented (hard rule 2).
//   `situations`: the frames' own case: +1 with any missile weapon from the kindred, and three situations; an eel dart
//     pinned beside the eel knife, so a melee and a missile weapon each have a page.
//   `situationsmessy`: a situation of 120 letters for three named weapons, 999 to hit, other dice, a situation that
//     both the kindred and the class name (the better number alone counts), and damage doubled at all times for the dart.
// Each has an attack of the body too (#2601), from an ability of the class; the messy one has a bonus of its own.
//   `oddgear`: the option for gear the class does not allow is on (#2643), and the class allows neither the coat worn nor
//     the eel knife pinned: the Armour class pop-up and the knife's page each have the row that names the reason.

export const SITUATION_HEADS = ['situations', 'situationsmessy'] as const;
export const isSituationHead = (head: string): boolean => (SITUATION_HEADS as readonly string[]).includes(head);

export const ODD_GEAR_HEAD = 'oddgear';
const ODD_GEAR = { id: 'fen-odd-gear', name: 'Odd gear', default: 'on', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] };

/** The long situation (`situationsmessy`): 120 letters. */
export const P1_LONG_SITUATION = 'from the dark water below the outermost causeway, on a foe who carries a lit lantern and has not yet heard the reeds move';

const RACE: Record<string, unknown[]> = {
  situations: [
    { with: 'missile', attack: 1 },
    { when: 'in bright light', attack: -1 },
  ],
  situationsmessy: [
    { with: ['eel-dart'], damage: { times: 2 } },
    { when: 'in bright light', attack: -2 },
    { when: 'against bog lurkers', attack: 2 },
  ],
};
const CLASS: Record<string, unknown[]> = {
  situations: [
    { when: 'from behind, on a foe who has not seen you', with: ['eel-knife'], attack: 3, damage: { times: 2 } },
    { when: 'against bog lurkers', attack: 1, damage: 1 },
  ],
  situationsmessy: [
    { when: P1_LONG_SITUATION, with: ['eel-knife', 'eel-dart', 'reed-spear'], attack: 999, damage: { dice: '3d4' } },
    { when: 'against bog lurkers', attack: 1, damage: 1 },
    { when: 'underground', with: ['causeway-breath'], attack: 2 },
  ],
};

const EEL_DART = { id: 'eel-dart', name: 'Eel dart', category: 'weapon', slot: 'hand', weapon: { damage: '1d4', qualities: ['Missile'] }, notes: 'A weighted point on a reed shaft.' };

/** The class's ability with an attack of the body (#2601; frame situation-page, "Stone fists"); messy: a long name, a range, many dice. */
const BODY: Record<string, Record<string, unknown>> = {
  situations: { name: 'Hands of stone', fromLevel: 1, note: 'Your hands are hard as river stone.', attacks: [{ id: 'stone-fists', name: 'Stone fists', damage: { byLevel: [{ level: 1, value: '1d3' }, { level: 3, value: '1d4' }] }, kind: 'melee' }] },
  situationsmessy: {
    name: 'Breath of the deep causeway',
    fromLevel: 1,
    note: 'You breathe out the cold of the water under the causeway. All who stand before you feel it, and the reeds bend.',
    attacks: [{ id: 'causeway-breath', name: 'Breath of the deep and drowned causeway stones', damage: '12d12+99', kind: 'missile', range: { unit: 'paces', bands: [{ name: 'Short', upTo: 10, toHit: 1 }, { name: 'Long', upTo: 999, toHit: -1 }] } }],
  },
};

/** The kindred (`bog-folk`) or class (`lantern-warden`) with the head's bonuses; any other entry as it is. */
export function withSituations(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (kind === 'race' && data.id === 'bog-folk' && RACE[head]) return { ...data, bonuses: RACE[head] };
  if (kind === 'class' && data.id === 'lantern-warden' && CLASS[head]) return { ...data, bonuses: CLASS[head], abilities: [...(Array.isArray(data.abilities) ? (data.abilities as unknown[]) : []), BODY[head]] };
  if (head === ODD_GEAR_HEAD && data.id === 'fen-rules') return { ...data, disallowedGear: { option: ODD_GEAR.id, attack: -3, armourClass: -1 } };
  if (head === ODD_GEAR_HEAD && kind === 'class' && data.id === 'lantern-warden') return { ...data, armourAllowed: { types: [], shields: false }, weaponsAllowed: { mode: 'list', ids: ['reed-spear'] } };
  return data;
}

type Line = (id: string, name: string, extra: Record<string, unknown>) => unknown;

/** The eel dart in the setting and pinned, or the option of `oddgear`; called with the page's own makers. */
export function addSituationDart(head: string, entry: (packId: string, kind: string, data: Record<string, unknown>) => void, line: Line) {
  if (head === ODD_GEAR_HEAD) entry('pack-p1-fen', 'option', ODD_GEAR);
  if (!isSituationHead(head)) return;
  entry('pack-p1-fen', 'item', EEL_DART);
  line('line-p1-dart', 'Eel dart', { category: 'weapon', weight_coin: 5, pinned: true, item_data: EEL_DART, source_pack_id: 'pack-p1-fen', source_entry_id: 'eel-dart' });
}
