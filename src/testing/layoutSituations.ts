// Attack and damage bonuses on the P1-like character (#2598; frames situation-attack, -weapon, -sling and -page,
// approved 2026-12-30), by `?p1=`. Every name, word and number is invented (hard rule 2).
//   `situations`: the frames' own case: +1 with any missile weapon from the kindred, and three situations; an eel dart
//     pinned beside the eel knife, so a melee and a missile weapon each have a page.
//   `situationsmessy`: a situation of 120 letters for three named weapons, 999 to hit, other dice, a situation that
//     both the kindred and the class name (the better number alone counts), and damage doubled at all times for the dart.
// Scores and saves on the same two (#2600; frame situation-score, approved 2026-12-30), with a loyalty and an open doors
// column in the score table:
//   `situations`: Charm 13 with marsh traders (16 at most), a better reaction with herons, loyalty −1 from the class, open
//     doors read one step higher; +2 on every save while the lantern ward burns, +4 on Fever against venom.
//   `situationsmessy`: Charm and every save in the long situation, 999 on a reaction, loyalty from both givers.

export const SITUATION_HEADS = ['situations', 'situationsmessy'] as const;
export const isSituationHead = (head: string): boolean => (SITUATION_HEADS as readonly string[]).includes(head);

/** The long situation (`situationsmessy`): 120 letters. */
export const P1_LONG_SITUATION = 'from the dark water below the outermost causeway, on a foe who carries a lit lantern and has not yet heard the reeds move';

const RACE: Record<string, unknown[]> = {
  situations: [
    { with: 'missile', attack: 1 },
    { when: 'in bright light', attack: -1 },
    { when: 'with marsh traders', scores: { CHARM: 2 }, most: 16 },
    { when: 'with herons', reaction: 1 },
    { columnSteps: { GRT: { openDoors: 1 } } },
    { when: 'while the lantern ward burns', saves: 2 },
    { vs: 'venom', saves: { fever: 4 } },
  ],
  situationsmessy: [
    { with: ['eel-dart'], damage: { times: 2 } },
    { when: 'in bright light', attack: -2 },
    { when: 'against bog lurkers', attack: 2 },
    { when: P1_LONG_SITUATION, scores: { CHARM: 2 }, most: 16, reaction: 999, saves: 2 },
    { loyalty: -1 },
    { when: 'while the lantern ward burns', vs: 'the breath of the drowned barrow-lights', saves: 20 },
  ],
};
const CLASS: Record<string, unknown[]> = {
  situations: [
    { when: 'from behind, on a foe who has not seen you', with: ['eel-knife'], attack: 3, damage: { times: 2 } },
    { when: 'against bog lurkers', attack: 1, damage: 1 },
    { loyalty: -1 },
  ],
  situationsmessy: [
    { when: P1_LONG_SITUATION, with: ['eel-knife', 'eel-dart', 'reed-spear'], attack: 999, damage: { dice: '3d4' } },
    { when: 'against bog lurkers', attack: 1, damage: 1 },
    { loyalty: 2 },
  ],
};

const EEL_DART = { id: 'eel-dart', name: 'Eel dart', category: 'weapon', slot: 'hand', weapon: { damage: '1d4', qualities: ['Missile'] }, notes: 'A weighted point on a reed shaft.' };

/** The score table's two columns that the fixture lacks, lowest row first: what loyalty starts at, and a chance in words. */
const LOYALTY = [5, 6, 7, 8, 9];
const OPEN_DOORS = ['1-in-6', '1-in-6', '2-in-6', '3-in-6', '4-in-6'];
function withScoreColumns(rules: Record<string, unknown>): Record<string, unknown> {
  const table = rules.abilityModifiers as Record<string, Record<string, unknown>[]>;
  const add = (key: string, column: string, values: readonly unknown[]) => ({ [key]: table[key]!.map((row, i) => ({ ...row, [column]: values[i] })) });
  return { ...rules, abilityModifierColumns: { ...(rules.abilityModifierColumns as Record<string, unknown> | undefined), loyalty: 'value' }, abilityModifiers: { ...table, ...add('CHARM', 'loyalty', LOYALTY), ...add('GRT', 'openDoors', OPEN_DOORS) } };
}

/** The kindred (`bog-folk`) or class (`lantern-warden`) with the head's bonuses, and the rules with the two columns; any other entry as it is. */
export function withSituations(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (kind === 'race' && data.id === 'bog-folk' && RACE[head]) return { ...data, bonuses: RACE[head] };
  if (kind === 'class' && data.id === 'lantern-warden' && CLASS[head]) return { ...data, bonuses: CLASS[head] };
  if (kind === 'rulesSet' && data.id === 'fen-rules' && isSituationHead(head)) return withScoreColumns(data);
  return data;
}

type Line = (id: string, name: string, extra: Record<string, unknown>) => unknown;

/** The eel dart in the setting and pinned; called with the page's own makers. */
export function addSituationDart(head: string, entry: (packId: string, kind: string, data: Record<string, unknown>) => void, line: Line) {
  if (!isSituationHead(head)) return;
  entry('pack-p1-fen', 'item', EEL_DART);
  line('line-p1-dart', 'Eel dart', { category: 'weapon', weight_coin: 5, pinned: true, item_data: EEL_DART, source_pack_id: 'pack-p1-fen', source_entry_id: 'eel-dart' });
}
