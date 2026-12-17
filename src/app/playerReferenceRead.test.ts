// What a player's device receives of a rules set's GM pages (FX2-1, G3, #742; hard rule 5; spec fixes-loop-2, seam 1).
// A rules set may hold a GM reference, a section marked GM-only (`"gmOnly": true`), sections its own `gmOnly` list
// names (here `lore` and `weather`), and an optional rule's override (`byOption`) carrying each. Through the real
// import and attach commands on the fake database (which mirrors the database's split, private.overrides_for_players and
// private.hidden_keys), a player of the campaign reads the campaign's entries, and the rules browser's list is built from
// that read as the Rules screen builds it (the setting in play's bookView). The database's own proof is
// supabase/tests/m5b-gm-reference.test.ts. Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { bookView } from '../modules/library/settingInPlay.ts';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

const PANEL = 'The heron feast hides the smugglers';
const OVERRIDE_PANEL = 'At high tide the crypt door opens';
const OMEN = 'Three crows mean the bridge will fall';
const OVERRIDE_OMEN = 'At high tide the crows lie';
const LORE = 'The ferryman is the drowned abbot';
const OVERRIDE_LORE = 'At high tide the abbot walks the causeway';
const WEATHER = 'The fog hides the reavers';
const OVERRIDE_WEATHER = 'At high tide the fog brings the reavers ashore';
const SECRETS = [PANEL, OVERRIDE_PANEL, OMEN, OVERRIDE_OMEN, LORE, OVERRIDE_LORE, WEATHER, OVERRIDE_WEATHER];

// Each panel here is marked GM-only: since LR-10 (#1054, G-247) an unmarked one reaches players (openPanels.test.tsx).
const panel = (text: string) => [{ id: 'saints', title: "Saints' days", gmOnly: true, entries: [{ heading: 'Feast of the Heron', text }] }];

const pack = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heron Rules', version: '1', kind: 'setting', id: 'heron-rules' },
  rulesSets: [
    {
      id: 'heron-rules',
      name: 'Heron rules',
      initiative: { note: 'Each side rolls.' },
      gmOnly: ['lore', 'weather'],
      lore: { text: LORE },
      weather: { note: WEATHER },
      omens: { gmOnly: true, text: OMEN },
      gmReference: panel(PANEL),
      byOption: {
        'tides=on': {
          initiative: { note: 'Tides first.' },
          gmReference: panel(OVERRIDE_PANEL),
          omens: { text: OVERRIDE_OMEN },
          lore: { text: OVERRIDE_LORE },
          weather: { note: OVERRIDE_WEATHER },
        },
      },
    },
  ],
  gmReference: [{ id: 'harbour', title: 'The harbour', gmOnly: true, entries: [{ heading: 'Smugglers', text: PANEL }] }],
});

let world: FakeWorld;
let campaignId: string;
let player: string;

beforeEach(async () => {
  world = createFakeDb();
  const gm = world.addPerson('wren@lantern.example', 'Wren');
  campaignId = world.addCampaign('The Heron Road', gm);
  player = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaignId, player, 'player');
  world.signInAs(gm);
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(createAppRegistry(), world.db, user, command, input);
  const read = readPackJson(pack);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
});

describe('a player’s Reference (G3)', () => {
  // Purpose: a player's rules browser lists no GM panel, and the rules set it shows carries no GM reference, no GM-only
  // section and no optional rule's override of either, while the rest of the rules set, override included, still shows.
  it('lists no GM panel and no GM-only section, in the rules set or its override', async () => {
    world.signInAs(player);
    const read = await loadCampaignPacksAndEntries(world.db, null, campaignId);
    if (!read) throw new Error('the campaign did not load');
    const listed = bookView(read.packs, read.entries);
    expect(listed.map((e) => e.kind)).not.toContain('gmReferencePanel');
    const rules = listed.find((e) => e.kind === 'rulesSet');
    expect(rules?.data).toMatchObject({ initiative: { note: 'Each side rolls.' } });
    expect(rules?.data.byOption).toEqual({ 'tides=on': { initiative: { note: 'Tides first.' } } });
    const seen = JSON.stringify(listed);
    for (const secret of SECRETS) expect(seen).not.toContain(secret);
  });

  // Purpose: the GM still reads every part whole, so the fix hides from players only.
  it('gives the GM every part whole', async () => {
    const read = await loadCampaignPacksAndEntries(world.db, null, campaignId);
    const seen = JSON.stringify(bookView(read!.packs, read!.entries));
    for (const secret of SECRETS) expect(seen).toContain(secret);
  });
});
