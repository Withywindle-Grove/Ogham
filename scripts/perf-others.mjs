// Another player's own change in the request counter's run (#2328): after the counted phases, one player's hit points
// go down, and the devices on the Player and Pack tabs must not read the whole Scene for it (they read it once, 20 to
// 40 s later, for every such change). The players' Scenes read it at once, which shows that the change was heard.
// Gated: no `scene_for_players` on those tabs within the tap. Used by scripts/perf-run.mjs.
import { readsWords, tally } from './perf-count.mjs';
import { settled } from './perf-dungeon.mjs';

/** The screens that let another character's change wait, and the read that waits. */
const PATIENT_SCREENS = ['player-tab', 'pack-tab'];
const SCENE_READ = 'rpc scene_for_players';

/** The hit points of the player on `scene-2` go down by one, tagged as the app's own command (src/core/eventTags.ts). */
async function loseOne({ admin, campaignId, people }) {
  const tag = btoa(JSON.stringify({ type: 'character.setHp', level: 'verbose', requestId: crypto.randomUUID(), fiat: false, reason: null }));
  const { data, error } = await admin.from('actors').update({ hp_current: 6 }).eq('campaign_id', campaignId).eq('owner_user_id', people[2].id).select('id').setHeader('x-grimoire-command', tag);
  if (error || data.length !== 1) throw new Error(`Couldn't change a player's hit points: ${error?.message ?? `${data.length} characters`}`);
}

/** The change, from its start until every device is quiet; or why it could not be made. */
export async function othersTap(devices, quiet, world) {
  const at = Date.now();
  try {
    await settled(devices, quiet, "another player's hit points", () => loseOne(world));
    return { at, endAt: Date.now() };
  } catch (error) {
    return { error: String(error?.message ?? error).split('\n')[0] };
  }
}

/** Its tally for the result; `{ error }` when it could not be made; null when the run made none. */
export function othersResult(before, others, devices) {
  if (!others || others.error) return others ?? null;
  return tally(before(others.endAt), { at: others.at, devices });
}

const sceneReads = (others, id) => others.devices[id].reads[SCENE_READ] ?? 0;

/** What fails the run, one line each: a Player or Pack tab that read the whole Scene, or a change that could not be made. */
export function othersFails({ devices, others }) {
  if (!others) return [];
  if (others.error) return [`another player's hit points: not measured (${others.error})`];
  return devices
    .filter(({ id, screen }) => PATIENT_SCREENS.includes(screen) && sceneReads(others, id) > 0)
    .map(({ id, screen }) => `${id} (${screen}): ${sceneReads(others, id)} reads of the whole Scene on another player's hit points, target 0`);
}

/** The report's lines: each device's requests and reads, whether a players' Scene heard the change, and the verdict. */
export function othersLines(result) {
  const { devices, others } = result;
  if (!others) return [];
  const head = ['', "Another player's hit points (#2328; the Player and Pack tabs held at no read of the whole Scene):"];
  const fails = othersFails(result);
  if (others.error) return [...head, ...fails];
  const heard = devices.some(({ id, screen }) => screen === 'players-scene' && sceneReads(others, id) > 0);
  return [
    ...head,
    ...devices.map(({ id, screen }) => `- ${id} (${screen}): ${others.devices[id].count} requests: ${readsWords(others.devices[id].reads)}`),
    ...(heard ? [] : ["No players' Scene read it, so the change may not have been heard: this proves nothing."]),
    ...(fails.length ? fails : ['Passes.']),
  ];
}
