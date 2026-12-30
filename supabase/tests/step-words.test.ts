// The words of a creation step reach a player (#2492; 07, "The words of a creation step"), on the real database: the marks
// `step`, `choice` and `optionalRule` on an entry of a GM reference panel, and on one lead block of a class's ability,
// arrive with the app's own read, and the shared reader (stepWords.ts) gives a player the same words as the GM. A panel
// that is the GM's alone gives neither of them a word (hard rule 5). Invented content only (hard rule 2). The page itself
// is checked in src/app/methodStepWords.test.tsx.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { plainLinks } from '../../src/modules/library/linkMarks.ts';
import type { CampaignSetting } from '../../src/modules/library/settingInPlay.ts';
import { markedWords, stepPage, stepWords } from '../../src/modules/library/stepWords.ts';
import { METHOD_PANEL } from '../../src/testing/stepWordsPack.ts';
import { buildWorld, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}

const SECRET = 'The third way is known to the drowned alone';
const PRAYER = { lead: 'Prayer.', text: 'A chaplain prays [[mark:i|at dawn]].', step: 'spells' };
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Marked Fen Rules', version: '1' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      gmReference: [METHOD_PANEL, { id: 'third', title: 'The third way', gmOnly: true, entries: [{ heading: 'The Third Way', text: SECRET, step: 'method', choice: 'calling-only' }] }],
    },
  ],
  gmReference: [{ id: 'more', title: 'More ways', entries: [{ heading: 'Late Marshers', text: 'They are made at the ferry.', step: 'method' }] }],
  classes: [{ id: 'marsh-chaplain', name: 'Marsh Chaplain', hitDie: 'd6', abilities: [{ name: 'Rites', note: { blocks: [{ p: 'Bells first.' }, PRAYER] } }] }],
});

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId: made.value });
  if (!attached.ok) throw new Error(attached.message);
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const entriesOf = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId)) as unknown as CampaignSetting['all'];

describe('the marked words of a creation step', () => {
  // Purpose: a player's read brings every mark, whole and in the pack's order, and never a word of the GM's own panel; the
  // GM's page is the same.
  it('reach a player as the GM has them, without the panel of the GM alone', async () => {
    for (const person of [world.playerA, world.gm]) {
      const all = await entriesOf(person);
      const page = stepPage(stepWords({ all, choices: {} }, 'method'), ['kindred-first', 'calling-only'])!;
      expect(page.intro?.title).toBe('Two Ways to Begin');
      expect(page.of('kindred-first').map((s) => s.title)).toEqual(['Kindred, then calling', 'Kindred and Calling Apart']);
      expect(page.of('calling-only').map((s) => s.title)).toEqual(['Calling as kindred', 'Where They Were Born']);
      expect(page.rules.map((s) => s.title).sort()).toEqual(['For and Against', 'Late Marshers', 'Which Way to Take']);
      // The words whole, read as words: this test says nothing of their bold and italics.
      expect(plainLinks(JSON.stringify(page.of('kindred-first')))).toContain('picks a kindred and a calling');
      const on = stepWords({ all, choices: { 'fen-two-bands': 'on', 'fen-omens': 'on' } }, 'method').map((s) => s.title);
      expect(on).toEqual(expect.arrayContaining(['Two Callings at Once', 'Rules a Table May Add']));
      expect(on).not.toContain('The Third Way');
    }
    expect(JSON.stringify(await entriesOf(world.playerA))).not.toContain(SECRET);
  });

  // Purpose: the mark on one paragraph inside a class's ability reaches a player too.
  it('reach a player from one paragraph of an ability', async () => {
    const chaplain = (await entriesOf(world.playerA)).find((e) => e.packEntryId === 'marsh-chaplain')!;
    const [rites] = chaplain.data.abilities as Record<string, unknown>[];
    const words = markedWords(rites!, 'spells', {}, { key: 'k', packId: chaplain.packId, title: 'Marsh Chaplain' });
    expect(words.map((s) => s.title)).toEqual(['Prayer']);
    expect(plainLinks(JSON.stringify(words))).toContain('A chaplain prays at dawn.');
  });
});
