// The player's and the GM's pop-up of the ways of living, drawn alone for the layout checks (#2275;
// tests/layout/lifestyle.spec.ts) until the pages of a town open them. What the database would send is made here, so each
// state is one address; the rules behind it are tested on the stand-in (src/app/lifestylePopUps.test.tsx). Invented words.
//   ?lifestyle=player | gm
//   &state=picked   the player lives in one of the ways; long: a long name, long words, high prices and 0; off: the rule is off
//   &people=many    the GM's: all of the party in one way
//   &rules          the setting has a rule of that name: the open book
//   &read=wait | fail
//   &refuse         a pick is refused: the way is not in play any more
import { createAppRegistry } from '../app/commandRegistry.ts';
import { CampaignLog } from '../app/campaignLog.tsx';
import { GmLifestylePopUp } from '../app/GmLifestylePopUp.tsx';
import { LifestylePopUp } from '../app/LifestylePopUp.tsx';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { pickLifestyle } from '../modules/requests/townLifestyle.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownPage } from './layoutTownPage.ts';

const PACK = 'pack-lake';
const ON = 'lake-living=on';
const way = (name: string, rate: unknown, note: string) => ({ name, rate, per: 'day', option: ON, note });
const WAYS = [
  way('Poor', '–', 'Under an upturned boat, with what the gulls leave. No wound heals there.'),
  way('Common', { heron: 2 }, 'A bed over a net shed, and a bowl of what the lake gave.'),
  way('Fancy', { crown: 1 }, 'Two rooms with a stove on the dry side of the landing, and somebody who carries the water up the stairs.'),
  way('Drifter', { heron: 1 }, 'A bench in a different boat each night.'),
];
const LONG = [
  way('A guest of the Guild of Net Menders, Bargemen and Keepers of the Seventh Lantern', { crown: 999, heron: 9, bit: 9 }, `${WAYS[2]!.note} ${WAYS[2]!.note}`),
  way('Sluicekeeperswidowslodgingsovertheweir', { bit: 0 }, ''),
  way('Barter', 'What the host asks', 'Work for a bed.'),
];

export interface LifestyleSceneProps {
  db: Db;
  campaignId: string;
  reader: string;
  asGm: boolean;
  wren: string;
}

/** The lake town's ways of living and the option that they stand behind: on the town's own pages too (layoutTownDays.tsx). `state`: off, long, or as they are. */
export function addWaysOfLiving(world: FakeWorld, state: string | null): void {
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  entry('rulesSet', { id: 'lake-living-rules', name: 'Lake rules', currency: [{ key: 'crown', label: 'crown', valueInBase: 100 }, { key: 'heron', label: 'heron', valueInBase: 10 }, { key: 'bit', label: 'bit', valueInBase: 1 }], downtime: { lifestyles: state === 'long' ? LONG : WAYS } });
  entry('option', { id: 'lake-living', name: 'Living costs', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off' });
  world.tables.campaign_packs.find((link) => link.pack_id === PACK)!.option_choices = { 'lake-living': state === 'off' ? 'off' : 'on' };
}

export async function lifestyleScene(world: FakeWorld, { campaign, gm, sam, jo, wren }: Record<'campaign' | 'gm' | 'sam' | 'jo' | 'wren', string>, query: URLSearchParams): Promise<Omit<LifestyleSceneProps, 'db'>> {
  await addTownPage(world, { campaign, gm }, new URLSearchParams('townPage=inn&between=1'));
  const [asGm, state, read] = [query.get('lifestyle') === 'gm', query.get('state'), query.get('read')];
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  addWaysOfLiving(world, state);
  if (query.has('rules')) entry('gmReferencePanel', { id: 'lake-lifestyle', name: 'Lifestyle', title: 'Lifestyle', rulesFor: 'adventuring', entries: [{ heading: 'By the day', text: 'Whoever stays in a town pays for each day of it.' }] });
  world.tables.purses = [
    ...world.tables.purses.filter((purse) => purse.actor_id !== wren),
    { id: 'purse-living', campaign_id: campaign, actor_id: wren, location_id: null, coins: state === 'long' ? { crown: 99999, heron: 999, bit: 999 } : { crown: 6, heron: 4, bit: 9 }, version: 1 },
  ];
  const lives = async (id: string, actor: string, ref: string) => {
    world.signInAs(id);
    const user = { id, roles: { [campaign]: 'player' } } as CurrentUser;
    const done = await runCommand(createAppRegistry(), world.db, user, pickLifestyle, { buyer: { id: actor, campaignId: campaign, ownerUserId: id }, ref });
    if (!done.ok || !done.value.picked) throw new Error(`The pick of ${ref} did not go through`);
  };
  if (state !== 'off' && state !== 'long' && (asGm || state === 'picked')) {
    await lives(sam, wren, 'common');
    if (query.get('people') === 'many') {
      const briar = world.addCharacter(campaign, 'Briar', { ownerId: jo, approval: 'approved' });
      const moss = world.addCharacter(campaign, 'Moss of the Long Causeway', { ownerId: jo, approval: 'approved' });
      for (const one of [briar, moss]) await lives(jo, one, 'common');
    }
  }
  const reader = asGm ? gm : sam;
  world.signInAs(reader);
  const page = window as unknown as { __livingReads?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  const refuse = query.has('refuse');
  if (read || refuse)
    Object.assign(world.db, {
      rpc: (name: string, args?: unknown) => {
        if (refuse) return name === 'pick_lifestyle' ? Promise.resolve({ data: null, error: { code: 'GR427', message: 'Nobody lives this way here now. Nothing changed.' } }) : rpc(name, args);
        // `window.__livingReads = true` lets the next read through.
        if (!name.startsWith('lifestyles_for') || page.__livingReads) return rpc(name, args);
        return read === 'wait' ? new Promise(() => undefined) : Promise.resolve({ data: null, error: { message: 'no answer' } });
      },
    });
  return { campaignId: campaign, reader, asGm, wren };
}

export function LifestyleScene({ db, campaignId, reader, asGm, wren }: LifestyleSceneProps) {
  const user = { id: reader, roles: { [campaignId]: asGm ? 'gm' : 'player' } } as CurrentUser;
  const props = { db, user, campaignId, onClose: () => undefined };
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <main className="time-strip" style={{ margin: 'var(--space-4)' }}>
            <h1 className="visually-hidden">The town</h1>
            <BookFaces>
              <ScenePopUpScope.Provider value>{asGm ? <GmLifestylePopUp {...props} /> : <LifestylePopUp {...props} character={{ id: wren, campaignId, ownerUserId: reader, name: 'Wren' }} />}</ScenePopUpScope.Provider>
            </BookFaces>
          </main>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
