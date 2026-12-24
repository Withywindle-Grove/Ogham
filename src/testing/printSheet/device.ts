// A player's device for the Print pop-up's tests (#1979): what it keeps while the tabs are open, and a connection that a
// test takes away.
import { loadCampaignSetting } from '../../app/campaignSetting.ts';
import { claimDevice, deviceCopy } from '../../app/packCache.ts';
import { readPlayerTabForPlayers } from '../../app/playerTabForPlayers.ts';
import { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE } from '../../app/storeSlices.ts';
import type { Db } from '../../core/supabase.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { readPackForPlayers } from '../../modules/inventory/packForPlayers.ts';

/** What the device keeps for a player with the campaign open: the setting, and the campaign store's slices (useCampaignStore.ts). */
export async function keepOnDevice(db: Db, userId: string, campaignId: string): Promise<void> {
  await claimDevice(userId);
  await loadCampaignSetting(db, userId, campaignId);
  const [scene, tab, pack] = await Promise.all([readSceneForPlayers(db, campaignId), readPlayerTabForPlayers(db, campaignId), readPackForPlayers(db, campaignId)]);
  for (const [slice, read] of [[SCENE_SLICE, scene], [PLAYER_TAB_SLICE, tab], [PACK_SLICE, pack]] as const) {
    if (!read || read === 'refused') continue;
    await deviceCopy.write({ userId, campaignId, slice, value: 'kept' in read ? read.kept : read.value, tick: read.tick, savedAt: new Date().toISOString() });
  }
}

/**
 * How a database behind this connection answers:
 *   live     all is answered; what was held arrives
 *   held     an empty page's picture gives no answer yet (101-6)
 *   lost     an empty page's picture gets no answer (101-7)
 *   offline  nothing gets an answer
 */
export type Net = 'live' | 'held' | 'lost' | 'offline';

/** The database behind a connection that a test sets with `net`. */
export function behind(db: Db, first: Net = 'live'): { db: Db; net: (next: Net) => void } {
  let now = first;
  let arrive: () => void = () => {};
  const arrived = new Promise<void>((done) => (arrive = done));
  const failed = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
  // A query or a storage call with no answer: each further step is one too, and it fails, as a fetch does, when awaited.
  const dead: unknown = new Proxy(() => dead, {
    get: (_target, property) => (property === 'then' ? (done: (answer: typeof failed) => unknown) => Promise.resolve(failed).then(done) : dead),
    apply: () => dead,
  });
  const storage = {
    from: (bucket: string) => {
      const files = db.storage.from(bucket);
      const download = async (path: string, options?: object) => {
        if (now === 'held') await arrived;
        return now === 'lost' ? failed : files.download(path, options);
      };
      return new Proxy(files, { get: (target, property) => (property === 'download' ? download : (Reflect.get(target, property) as unknown)) });
    },
  };
  return {
    db: new Proxy(db, {
      get: (target, property) => {
        if (now === 'offline' && ['from', 'rpc', 'storage'].includes(String(property))) return property === 'storage' ? dead : () => dead;
        return property === 'storage' ? storage : (Reflect.get(target, property) as unknown);
      },
    }),
    net: (next) => {
      now = next;
      if (next === 'live') arrive();
    },
  };
}
