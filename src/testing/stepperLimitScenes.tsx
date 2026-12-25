// The layout page's scenes for the steppers' limits (#1474; `?stepperLimit=<scene>`): the pop-ups no other scene reaches,
// the app's own camp card and activity buttons drawn alone, with no page frame round them, so their pictures can be taken
// (tests/layout/stepperLimits.spec.ts). The stand-in answers each read with the packs below and saves nothing: seeding
// the layout page's own world would need a running expedition and a camp for two sheets that only read a pack. Invented names and rules only (hard rule 2).
//   camp      a player's camp with firewood and food in the pack: Add firewood from packs, and Cook
//   activity  a player's activity whose result is counted: Gather reeds
//   roll      a player's activity rolled on a "2-in-6" skill with two bonuses (#1891; tests/layout/figure-popups-tf.spec.ts)
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { skillOdds } from '../modules/characters/skillOdds.ts';
import type { ActorFacts } from '../modules/expedition/activities.ts';
import type { CampRow } from '../modules/expedition/campPlay.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { ActivityButtons } from '../app/ActivityButtons.tsx';
import { CampCard } from '../app/CampCard.tsx';
import { campInfo } from '../app/campView.ts';
import type { TravelView } from '../app/travelView.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
// The activity sheet's styles are in the travel card's file, which only that card loads.
import '../app/TravelCard.css';
import { entryOf, settingOfEntries } from './settingFixture.ts';

const nothing = () => undefined;

const rules = {
  id: 'stepper-limit-rules',
  name: 'Reedwalk rules',
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 },
  exploration: {
    modes: [
      {
        id: 'roam',
        name: 'Roaming',
        step: { value: 1, unit: 'day' },
        procedure: [],
        movement: { kind: 'budget', name: 'Travel points', unit: 'point' },
        activities: [{ id: 'gather-reeds', name: 'Gather reeds', icon: 'forage', cost: { budget: 1 }, who: 'one', yields: { item: 'reed-bundle', dice: '1d3' } }],
        camp: {
          procedure: [{ id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' }],
          fire: { lightTypeId: 'reed-fire' },
          cooking: { portions: 2 },
        },
      },
      {
        id: 'watch',
        name: 'Watching',
        step: { value: 1, unit: 'day' },
        procedure: [],
        movement: { kind: 'budget', name: 'Travel points', unit: 'point' },
        activities: [
          { id: 'listen-sluice', name: 'Listen at the sluice', icon: 'search', cost: { budget: 1 }, who: 'one', chance: { skill: 'hear' }, result: 'You hear who is on the far side.', modifiers: [{ when: 'fullDay', add: 1 }, { ifPartyHas: { class: 'lantern-warden' }, add: 1 }] },
        ],
      },
    ],
  },
};
const exploration = readExploration([rules]);
const mode = exploration.modes[0]!;
const watch = exploration.modes[1]!;
const units = campaignUnits(null, [rules]);
const setting = settingOfEntries([
  entryOf('rulesSet', rules),
  entryOf('lightType', { id: 'reed-fire', name: 'Reed fire', duration: 2, unit: 'hour', fuelItemId: 'bog-wood' }),
  entryOf('item', { id: 'eel', name: 'Eel', food: 'fresh' }),
  entryOf('item', { id: 'bog-wood', name: 'Bog-wood bundle' }),
]);

/** A stand-in whose every read gives the same rows, and whose requests answer nothing. */
function standIn(rows: Record<string, unknown>[]): Db {
  const chain: Record<string, unknown> = {};
  for (const step of ['select', 'eq', 'order', 'limit', 'in']) chain[step] = () => chain;
  chain.maybeSingle = async () => ({ data: null, error: null });
  chain.then = (resolve: (value: unknown) => void) => resolve({ data: rows, error: null });
  return { rpc: async () => ({ data: null, error: null }), from: () => chain } as unknown as Db;
}

export function StepperLimitScene({ scene, campaignId }: { scene: string; campaignId: string }) {
  const user: CurrentUser = { id: 'sam', roles: { [campaignId]: 'player' } };
  const campaign = { id: campaignId, name: 'The Drowned Marches', role: 'player' as const, line: null };
  const reed = { id: 'actor-reed', name: 'Reed of the Long Sedge Causeway' };
  const line = (id: string, entry: string, name: string, qty: number, food?: string) => ({
    id, campaign_id: campaignId, actor_id: reed.id, location_id: null, name, category: 'gear', stack: 1, qty, item_data: food ? { food } : {}, source_entry_id: entry, approval: 'approved', version: 1,
  });
  const camp: CampRow = { id: 'camp-limits', campaignId, expeditionId: 'e-limits', group: 1, day: 0, quick: false, fireTypeId: 'reed-fire', fireName: 'Reed fire', fuelItem: 'bog-wood', appliedAt: null, createdBy: 'gm' };
  const view = {
    expeditionId: 'e-limits', mode: scene === 'roll' ? watch : mode, rules: exploration, travel: mode.wild.travel!, day: 0, weatherTags: [], tags: new Map(), rows: new Map(), lost: new Map(),
    travellers: new Map([[1, [{ ...reed, ownerUserId: 'sam', speed: 20 }]]]), gettingLost: { enabled: false }, units, season: null, choices: {},
  } as unknown as TravelView;
  const actor: ActorFacts = {
    ...reed, skills: new Set(['hear']), items: new Set(), classId: 'lantern-warden', className: 'Lantern Warden',
    skillShown: new Map([['hear', { name: 'Hear noise', ...skillOdds(2, 'd6'), chance: { hits: 2, sides: 6 } }]]),
  };
  const bundle = { item: { libraryEntryId: 'entry-reed-bundle', name: 'Reed bundle', category: 'goods', weightCoin: null, slots: 1, stack: 10 }, bundle: 1, unitName: null };
  return (
    <ToastHost>
      <main className="stepper-limit">
        <h1>The Drowned Marches</h1>
        {scene === 'camp' ? (
          <CampCard
            db={standIn([line('line-wood', 'bog-wood', 'Bog-wood bundle', 3), line('line-eel', 'eel', 'Eel', 2, 'fresh')])}
            user={user}
            campaign={campaign}
            groupLabel={null}
            info={campInfo({ setting, mode, modes: exploration.modes, units, choices: {}, gm: false })!}
            camp={camp}
            entries={[]}
            members={[{ ...reed, ownerUserId: 'sam' }]}
            now={0}
            hour={3600}
            onChanged={nothing}
          />
        ) : (
          <ActivityButtons db={standIn([])} user={user} campaign={campaign} group={1} view={view} row={{ total: 5, spent: 0, pending: null, forced: 0, terrainId: null }} actor={actor} itemOf={() => bundle} onChanged={nothing} />
        )}
      </main>
    </ToastHost>
  );
}
