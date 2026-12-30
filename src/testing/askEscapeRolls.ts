// Escape rolls the GM asked for, for the tests of what comes after: the player's roll and the GM's answer. No screen of
// the new Scene asks for them (pts-21, #1669), but the command and the requests it makes stay. The caller is signed in
// as the GM, with an expedition under way.
import type { Json } from '../core/database.types.ts';
import { hasRoll, readDungeonExit } from '../modules/expedition/dungeonExit.ts';
import { escapePromptOf } from '../modules/requests/requests.ts';
import type { FakeWorld } from './fakeDb.ts';

/** One roll for each character, `levelsDown` below the first, from the leaving rule of the campaign's setting. */
export async function askEscapeRolls(world: FakeWorld, campaign: string, levelsDown = 0) {
  const rulesSets = world.tables.library_entries.filter((e) => e.kind === 'rulesSet').map((e) => e.data as Record<string, unknown>);
  const rule = readDungeonExit(rulesSets);
  if (!rule || !hasRoll(rule)) throw new Error('The setting has no escape roll.');
  const { error } = await world.db.rpc('ask_requests', { campaign, kind: 'escapeRoll', who: rule.who, prompt: escapePromptOf(rule, levelsDown) as unknown as Json, body: '' });
  if (error) throw new Error(error.message);
}
