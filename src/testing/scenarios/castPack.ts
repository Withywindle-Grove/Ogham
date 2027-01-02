// The invented pack of the casts that put statuses on people (MGT3, #1002; hard rule 2: invented names only), used by
// castStatuses.scenario.ts on both databases and by supabase/tests/mgt3-1002-cast-statuses.test.ts.
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { CastAgainCase } from '../castAgainCases.ts';

/** What no player may read of the secret condition: its id is in the spell's own entry, its name and notes are not. */
export const CAST_SECRETS = ['Rook-claimed', 'The rooks know the way'] as const;

const CONDITIONS = [
  { id: 'reed-warded', name: 'Reed-warded', notes: 'The reeds bend away' },
  { id: 'fen-bold', name: 'Fen-bold', stacks: true },
  { id: 'mud-slowed', name: 'Mud-slowed', levels: [{ id: 'slow', name: 'Slow' }, { id: 'stuck', name: 'Stuck' }, { id: 'sunk', name: 'Sunk' }] },
  { id: 'moth-led', name: 'Moth-led', durationHidden: true },
  { id: 'frighted', name: 'Frighted' },
  { id: 'rook-claimed', name: 'Rook-claimed', appearsAs: 'Uneasy', notes: 'The rooks know the way', gmOnly: ['name', 'notes'] },
  { id: 'rusted', name: 'Rusted', appliesTo: 'item' },
  // Each has an old id that a patch names; "dew-cold" is still another condition's own, so that patch is not on "Dew-chilled".
  { id: 'bog-held', name: 'Bog-held', replaces: [' mire-held '] },
  { id: 'dew-cold', name: 'Dew-cold' },
  { id: 'dew-chilled', name: 'Dew-chilled', replaces: ['dew-cold'] },
];
export const conditionFor = (grows: CastAgainCase['grows']) => ({ stacks: 'fen-bold', levels: 'mud-slowed', neither: 'reed-warded' })[grows];
/** The spell that casts one case of CAST_AGAIN_CASES. */
export const spellFor = (c: Pick<CastAgainCase, 'cumulative' | 'grows'>) => `again-${c.grows}-${c.cumulative ?? 'absent'}`;

const FRIENDS = { text: 'up to eight friends', mayIncludeCaster: true };
const spell = (id: string, name: string, fields: object) => ({ id, name, level: 1, targets: FRIENDS, duration: { value: 2, unit: 'turn' }, ...fields });
const LATE = { per: 'day', byLevel: [{ level: 3, times: 1 }] };

const SPELLS = [
  ...(['stacks', 'levels', 'neither'] as const).flatMap((grows) =>
    [true, false, null].map((cumulative) => spell(spellFor({ grows, cumulative }), 'Reed song', { conditionId: conditionFor(grows), ...(cumulative === null ? {} : { cumulative }) })),
  ),
  spell('fen-ward', 'Ward of the fen', { conditionId: 'reed-warded', cumulative: false }),
  spell('moth-call', 'Moth call', { conditionId: 'moth-led', cumulative: false }),
  spell('own-shell', 'Own shell', { conditionId: 'reed-warded', targets: 'self' }),
  spell('rook-mark', 'Rook mark', { conditionId: 'rook-claimed' }),
  spell('rust-word', 'Rust word', { conditionId: 'rusted' }),
  spell('unmake-fear', 'Unmake fear', { reversed: { name: 'Make fear', conditionId: 'frighted' } }),
  spell('steady-flame', 'Steady flame', { conditionId: 'fen-bold', concentration: true }),
  spell('long-gaze', 'Long gaze', { duration: 'concentration' }),
  spell('plain-spark', 'Plain spark', {}),
  { id: 'glimmer', name: 'Glimmer', level: 0 },
  // Powers picked from a list, two uses a day by the class; "Heron step" has its own limit, by level; "Eel grip" is on the list at level 2.
  spell('crow-step', 'Crow step', { conditionId: 'reed-warded' }),
  spell('heron-step', 'Heron step', { usage: { per: 'day', byLevel: [{ level: 1, times: 1 }, { level: 3, times: 3 }] } }),
  spell('eel-grip', 'Eel grip', { level: 2 }),
  // Its limit in the book's words alone (#2520): no count of its own, so the class's.
  spell('mud-tongue', 'Mud tongue', { usage: { text: 'Once per traveller' } }),
  // Powers whose own first level is 3; an option starts "Early tide" at level 1, and gives "Odd tide" its levels.
  spell('late-tide', 'Late tide', { usage: LATE }),
  spell('early-tide', 'Early tide', { usage: LATE, byOption: { 'bold-rule=on': { usage: { per: 'day', byLevel: [{ level: 1, times: 1 }] } } } }),
  spell('odd-tide', 'Odd tide', { byOption: { 'bold-rule=on': { usage: LATE } } }),
  spell('bog-grip', 'Bog grip', { conditionId: 'bog-held' }),
  spell('dew-breath', 'Dew breath', { conditionId: 'dew-chilled' }),
];

const PACK = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heronmere Charms', version: '1.0.0' },
  conditions: CONDITIONS,
  spells: SPELLS,
  patches: [
    { id: 'gaze-patch', name: 'Bold gaze', byOption: 'bold-rule=on', match: { kind: 'spell', ids: ['long-gaze'] }, change: { conditionId: 'fen-bold' } },
    // Players are not sent these two: each names a spell that no pack has.
    { id: 'spark-patch', name: 'Bold spark', byOption: 'bold-rule=on', match: { kind: 'spell', ids: ['plain-spark', 'lost-to-the-fen'] }, change: { conditionId: 'fen-bold' } },
    { id: 'ward-patch', name: 'Held ward', byOption: 'bold-rule=on', match: { kind: 'spell', ids: ['fen-ward', 'lost-to-the-fen'] }, change: { concentration: true } },
    { id: 'bog-patch', name: 'Quiet bog', byOption: 'bold-rule=on', match: { kind: 'condition', ids: ['mire-held'] }, change: { gmOnly: ['notes'] } },
    { id: 'dew-patch', name: 'Quiet dew', byOption: 'bold-rule=on', match: { kind: 'condition', ids: ['dew-cold'] }, change: { gmOnly: ['notes'] } },
  ],
  spellLists: [{ id: 'mere-powers', name: 'Powers of the mere', levels: [{ level: 1, spells: ['crow-step', 'heron-step', 'late-tide', 'early-tide', 'odd-tide', 'mud-tongue'] }, { level: 2, spells: ['eel-grip'] }] }],
  classes: [{ id: 'mere-walker', name: 'Mere walker', spellcasting: { known: { listId: 'mere-powers', listLevel: 1, usesPerDay: 2, memorise: 'all', byLevel: [{ level: 1, count: 2 }] } } }],
};

/** What a pack may hold beside the charms. */
export interface CastPackParts {
  conditions?: object[];
  spells?: object[];
  patches?: object[];
}

/** One more spell for `CastPackParts`, in the shape of the charms. */
export const charm = spell;

export function castPack({ conditions = [], spells = [], patches = [] }: CastPackParts = {}): ReadPack {
  const read = readPackJson(JSON.stringify({ ...PACK, conditions: [...CONDITIONS, ...conditions], spells: [...SPELLS, ...spells], patches: [...PACK.patches, ...patches] }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
