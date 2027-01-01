// What waits about a room or a day of living in a town, drawn alone for the layout checks (#2271, #2272, #2275;
// tests/layout/innWait.spec.ts); the pages of a town have them by layoutTownDays.tsx. What the database would send is made here,
// so each state is one address; the rules behind it are tested on the stand-in (src/app/innNotices.test.tsx).
//   ?innWait=player | gm
//   &wait=night | day | dayroom | left | after | all | none   a night not paid; a day of living not paid, without and with
//              its room; a room left behind; one paid afterwards; all of them; nothing
//   &many      99 nights over, a long name and a high price
//   &refuse=coins | gone   too little coin; another answer came first
import type { CurrentUser } from '../core/commands.ts';
import { CampaignLog } from '../app/campaignLog.tsx';
import { GmNoticesProvider, GmNoticeTiles } from '../app/gmNotices.tsx';
import { GmInnNotices, PlayersInnNotices } from '../app/InnNotices.tsx';
import type { Db } from '../core/supabase.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownPage } from './layoutTownPage.ts';
import '../app/GmTownPage.css';

export interface InnWaitSceneProps {
  db: Db;
  campaignId: string;
  reader: string;
  asGm: boolean;
}

const DUSK = 14 * 86400 + 18 * 3600;
const LONG = 'The long loft over the boathouse with seven hammocks, a stove and a view of the drowned causeway';

/** Puts the answers of the page's address in place of the database's, and signs the reader in. */
export async function innWaitScene(world: FakeWorld, { campaign, gm, sam, wren }: Record<'campaign' | 'gm' | 'sam' | 'wren', string>, query: URLSearchParams): Promise<Omit<InnWaitSceneProps, 'db'>> {
  await addTownPage(world, { campaign, gm }, new URLSearchParams('townPage=inn&between=1'));
  const asGm = query.get('innWait') === 'gm';
  const reader = asGm ? gm : sam;
  world.signInAs(reader);
  answerInnWaits(world, wren, query);
  return { campaignId: campaign, reader, asGm };
}

/** The three reads of what waits, answered by the page's address: on the town's own pages too (layoutTownDays.tsx). */
export function answerInnWaits(world: FakeWorld, wren: string, query: URLSearchParams): void {
  const [wait, many, refuse] = [query.get('wait') ?? 'night', query.has('many'), query.get('refuse')];
  const name = many ? LONG : 'The attic';
  const price = many ? { crown: 999, heron: 11 } : { heron: 8 };
  const is = (...kinds: string[]) => wait === 'all' || kinds.includes(wait);
  const room = { actor_id: wren, name, price };
  const reads: Record<string, unknown[]> = {
    town_nights_due: is('night') ? [{ ...room, room_id: 'room-1', dusk: DUSK }] : [],
    lifestyle_days_due: is('day', 'dayroom') ? [{ actor_id: wren, day_id: 'day-1', name: many ? LONG : 'Silk and candles', price: many ? price : { heron: 5 }, dusk: DUSK, room: wait === 'dayroom' ? 'room-2' : null }] : [],
    town_rooms_left: is('left', 'after') ? [{ ...room, id: 'left-1', room_id: 'room-3', pay: wait === 'after' ? 'afterwards' : 'byDay', nights: many ? 99 : wait === 'after' ? 3 : 0 }] : [],
  };
  const endedBy: Record<string, string> = { pay_town_night: 'town_nights_due', give_up_town_room: 'town_nights_due', pay_lifestyle_day: 'lifestyle_days_due', answer_town_leaving: 'town_rooms_left' };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (asked: string, args?: unknown) => {
      const [answer, ends] = [reads[asked], endedBy[asked]];
      if (answer) return Promise.resolve({ data: answer, error: null });
      if (!ends) return rpc(asked, args);
      if (refuse === 'coins') return Promise.resolve({ data: null, error: { code: 'GR425', message: 'Too little coin.', details: JSON.stringify({ missing: { heron: 3 } }) } });
      reads[ends] = [];
      if (refuse) return Promise.resolve({ data: null, error: { code: 'GR427', message: 'This is settled already. Nothing was paid.' } });
      return Promise.resolve({ data: 'answer-1', error: null });
    },
  });
}

export function InnWaitScene({ db, campaignId, reader, asGm }: InnWaitSceneProps) {
  const user = { id: reader, roles: { [campaignId]: asGm ? 'gm' : 'player' } } as CurrentUser;
  const props = { db, user, campaignId, active: true };
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <main className="time-strip" style={{ margin: 'var(--space-4)' }}>
            <h1 className="visually-hidden">The town</h1>
            <BookFaces>
              <ScenePopUpScope.Provider value>
                {asGm ? (
                  <GmNoticesProvider>
                    <GmInnNotices {...props} />
                    <GmNoticeTiles />
                  </GmNoticesProvider>
                ) : (
                  // The area of the player's town page, which sets the space between two tiles.
                  <div className="town-page__area">
                    <PlayersInnNotices {...props} />
                  </div>
                )}
              </ScenePopUpScope.Provider>
            </BookFaces>
          </main>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
