// The GM reference panels are the GM's (ruled 2026-11-01, M5 gate B4; docs/07 `gmReference`, G-45). TEST project
// only; invented content. A rules set's `gmReference` panel marked `"gmOnly": true` (and one inside an optional rule's
// override) never reaches a player's device; the GM gets it whole; the rest of the rules set still reaches players.
// An unmarked panel reaches players since LR-10 (#1054, G-247): lr10-open-panels.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const SECRET = 'The heron feast hides the smugglers';
const OVERRIDE_SECRET = 'At high tide the crypt door opens';
const OMEN = 'Three crows mean the bridge will fall';
const OVERRIDE_OMEN = 'At high tide the crows lie';
const LORE = 'The ferryman is the drowned abbot';
const OVERRIDE_LORE = 'At high tide the abbot walks the causeway';
const WEATHER = 'The fog hides the reavers';
const OVERRIDE_WEATHER = 'At high tide the fog brings the reavers ashore';
const LISTED_SECRETS = [OMEN, OVERRIDE_OMEN, LORE, OVERRIDE_LORE, WEATHER, OVERRIDE_WEATHER];
// Marked GM-only: since LR-10 (#1054, G-247) an unmarked panel reaches players (lr10-open-panels.test.ts).
const panel = (text: string) => [{ id: 'saints', title: "Saints' days", gmOnly: true, entries: [{ heading: 'Feast of the Heron', text }] }];

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Heron Rules', version: '1' },
      rulesSets: [
        {
          id: 'heron-rules',
          name: 'Heron rules',
          initiative: { note: 'Each side rolls.' },
          gmReference: panel(SECRET),
          byOption: { 'tides=on': { gmReference: panel(OVERRIDE_SECRET), initiative: { note: 'Tides first.' } } },
        },
        // FX2-1 (G3, #742): sections the rules set's own gmOnly list names, one marked "gmOnly": true, and an override
        // carrying each.
        {
          id: 'heron-lore',
          name: 'Heron lore',
          initiative: { note: 'Each side rolls.' },
          gmOnly: ['lore', 'weather'],
          lore: { text: LORE },
          weather: { note: WEATHER },
          omens: { gmOnly: true, text: OMEN },
          gmReference: panel(SECRET),
          byOption: {
            'tides=on': {
              initiative: { note: 'Tides first.' },
              gmReference: panel(OVERRIDE_SECRET),
              omens: { text: OVERRIDE_OMEN },
              lore: { text: OVERRIDE_LORE },
              weather: { note: OVERRIDE_WEATHER },
            },
          },
        },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const rulesOf = async (person: Person, id = 'heron-rules') =>
  ((await loadCampaignEntries(asDb(person), world.campaignId)) ?? []).find((e) => e.kind === 'rulesSet' && e.packEntryId === id);

describe('a rules set’s GM reference panels', () => {
  it('never reach a player’s device, in the rules set or in an optional rule’s override; the rest still does', async () => {
    const seen = await rulesOf(world.playerA);
    expect(seen?.data).toMatchObject({ initiative: { note: 'Each side rolls.' } });
    expect(seen?.data).not.toHaveProperty('gmReference');
    expect(seen?.data.byOption).toEqual({ 'tides=on': { initiative: { note: 'Tides first.' } } });
    const raw = JSON.stringify(must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', packId)));
    expect(raw).not.toContain(SECRET);
    expect(raw).not.toContain(OVERRIDE_SECRET);
  });

  it('reach the GM whole', async () => {
    const whole = await rulesOf(world.gm);
    expect(whole?.data.gmReference).toEqual(panel(SECRET));
    expect(whole?.data.byOption).toMatchObject({ 'tides=on': { gmReference: panel(OVERRIDE_SECRET) } });
  });
});

describe('a rules set’s GM-only sections, named in its gmOnly list or marked (FX2-1, G3, #742)', () => {
  // Purpose: a player of the campaign reads no GM reference, no GM-only section (marked, or named in the rules set's
  // gmOnly list, weather included) and no optional rule's override carrying any of them, in the campaign's read or in
  // the table itself; the rest of the rules set and of its override still reaches them.
  it('never reach a player’s device, in the rules set or in an optional rule’s override', async () => {
    const seen = await rulesOf(world.playerA, 'heron-lore');
    expect(seen?.data).toMatchObject({ initiative: { note: 'Each side rolls.' } });
    expect(seen?.data.byOption).toEqual({ 'tides=on': { initiative: { note: 'Tides first.' } } });
    const read = JSON.stringify(seen);
    const raw = JSON.stringify(must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', packId)));
    for (const secret of [SECRET, OVERRIDE_SECRET, ...LISTED_SECRETS]) {
      expect(read).not.toContain(secret);
      expect(raw).not.toContain(secret);
    }
  });

  // Purpose: the GM still reads every section and override whole.
  it('reach the GM whole', async () => {
    const whole = JSON.stringify(await rulesOf(world.gm, 'heron-lore'));
    for (const secret of [SECRET, OVERRIDE_SECRET, ...LISTED_SECRETS]) expect(whole).toContain(secret);
  });
});

describe('a rules set’s special seasons named in its gmOnly list (#764, review finding 1)', () => {
  // Purpose: when a rules set names `specialSeasons` in its own gmOnly list, a player of the campaign reads no special
  // season at all, neither the rules set's own (its names included, not only its start chances) nor an optional
  // rule's override's, in the campaign's read or in the table itself; the GM still reads both whole. (The override
  // case was already kept by #742; it is checked here beside the top level, which was not.)
  it('never reach a player’s device, at the top level or in an override; the GM reads them whole', async () => {
    const TOP_SEASON = 'The Drowning Moon';
    const OVERRIDE_SEASON = 'The Low Causeway Weeks';
    const read = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Heron Seasons', version: '1' },
        rulesSets: [
          {
            id: 'heron-seasons',
            name: 'Heron seasons',
            initiative: { note: 'Each side rolls.' },
            gmOnly: ['specialSeasons'],
            specialSeasons: [
              { id: 'drowning-moon', name: TOP_SEASON, start: { text: 'At the first new moon, 1 in 6.', chance: { die: 'd6', on: [1] } } },
              { id: 'stillwater', name: 'Stillwater' },
            ],
            byOption: {
              'tides=on': {
                initiative: { note: 'Tides first.' },
                specialSeasons: [{ id: 'low-causeway', name: OVERRIDE_SEASON, start: { text: 'At the spring tide, 1 in 6.', chance: { die: 'd6', on: [1] } } }],
              },
            },
          },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const made = await as(world.gm, importPack, { pack: read.pack });
    if (!made.ok) throw new Error(made.message);
    await as(world.gm, attachPack, { campaignId: world.campaignId, packId: made.value });

    const seen = await rulesOf(world.playerA, 'heron-seasons');
    expect(seen?.data).toMatchObject({ initiative: { note: 'Each side rolls.' } });
    expect(seen?.data).not.toHaveProperty('specialSeasons');
    expect(seen?.data.byOption).toEqual({ 'tides=on': { initiative: { note: 'Tides first.' } } });
    const raw = JSON.stringify(must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', made.value)));
    for (const secret of [TOP_SEASON, OVERRIDE_SEASON, 'Stillwater']) {
      expect(JSON.stringify(seen)).not.toContain(secret);
      expect(raw).not.toContain(secret);
    }

    const whole = JSON.stringify(await rulesOf(world.gm, 'heron-seasons'));
    for (const secret of [TOP_SEASON, OVERRIDE_SEASON, 'Stillwater']) expect(whole).toContain(secret);
  }, 300_000);
});
