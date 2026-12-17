// @vitest-environment jsdom
// Players read the GM reference panels a pack does not mark GM-only (LR-10, #1054; 11 G-247; 07 7c-18; spec
// pack-tab-lists-and-rules, B7). Through the real import and attach commands on the fake database (which mirrors the
// database's read rule, its split and private.overrides_for_players), a player of the campaign reads the campaign's
// entries: the open panels arrive, at the pack's top level, in a rules set and in an optional rule's override; a panel
// marked `"gmOnly": true` never does, nor a rules set's whole GM reference when its own gmOnly list names it (hard rule
// 5). The player's device keeps what it receives, and the equipment chapter (LR-3) reads it. The database's own proof
// is supabase/tests/lr10-open-panels.test.ts. Invented content only (hard rule 2).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { equipmentChapter } from '../modules/library/gearRules.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { bookView, settingInPlay } from '../modules/library/settingInPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryPackStore } from '../testing/memoryPackStore.ts';
import { forgetCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { claimDevice, storeSettled, usePackStore } from './packCache.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

afterEach(cleanup);

const OPEN_GEAR = 'A pack of reeds weighs as much as a lantern';
const SECRET_GEAR = 'The eel-sellers buy stolen lanterns after dark';
const OPEN_OVERRIDE = 'In the wet season every pack weighs double';
const SECRET_OVERRIDE = 'In the wet season the eel-sellers pay double';
const OPEN_TOP = 'Causeways are walked in single file';
const SECRET_TOP = 'The third causeway ends in a drowned chapel';
const LISTED = 'The ferry runs only for those who know the word';
const LISTED_OVERRIDE = 'In the wet season the word is heron';
const OPEN = [OPEN_GEAR, OPEN_OVERRIDE, OPEN_TOP];
// A mark that is neither true nor false keeps a panel the GM's (read fail-closed).
const ODD = 'The toll-keeper can be paid in eels';
const ODD_TOP = 'The fourth causeway is not on any map';
// The same odd mark beside a provenance: the import must not swap the mark for a list that hides only the provenance
// (review finding 1 of PR 1053), or the panel opens.
const ODD_SIGNED = 'The fifth causeway floods at the new moon';
const WHO = 'Written up by a friend of the table';
const SECRETS = [SECRET_GEAR, SECRET_OVERRIDE, SECRET_TOP, LISTED, LISTED_OVERRIDE, ODD, ODD_TOP, ODD_SIGNED, WHO];

const entry = (heading: string, text: string) => ({ heading, text });
const pack = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      initiative: { note: 'Each side rolls.' },
      gmReference: [
        // Open, with a provenance: the panel reaches players, its provenance never does (F14).
        { id: 'gear', title: 'Gear and coin', rulesFor: 'gear', provenance: WHO, entries: [entry('Reeds', OPEN_GEAR)] },
        { id: 'stock', title: 'Hidden stock', rulesFor: 'gear', gmOnly: true, entries: [entry('Eel-sellers', SECRET_GEAR)] },
        { id: 'toll', title: 'Tolls', gmOnly: 'yes', entries: [entry('Paying', ODD)] },
      ],
      byOption: {
        'wet=on': {
          initiative: { note: 'The wet side first.' },
          gmReference: [
            { id: 'wet-gear', title: 'Wet gear', entries: [entry('Weight', OPEN_OVERRIDE)] },
            { id: 'wet-stock', title: 'Wet stock', gmOnly: true, entries: [entry('Prices', SECRET_OVERRIDE)] },
          ],
        },
      },
    },
    {
      id: 'ferry-rules',
      name: 'Ferry rules',
      initiative: { note: 'The ferry moves last.' },
      gmOnly: ['gmReference'],
      gmReference: [{ id: 'ferry', title: 'The ferry', entries: [entry('The word', LISTED)] }],
      byOption: { 'wet=on': { gmReference: [{ id: 'wet-ferry', title: 'The wet ferry', entries: [entry('The word', LISTED_OVERRIDE)] }] } },
    },
  ],
  gmReference: [
    { id: 'roads', title: 'Roads', entries: [entry('Walking', OPEN_TOP)] },
    { id: 'chapel', title: 'The drowned chapel', gmOnly: true, entries: [entry('Below', SECRET_TOP)] },
    { id: 'fourth', title: 'The fourth causeway', gmOnly: 'yes', entries: [entry('Where', ODD_TOP)] },
    { id: 'fifth', title: 'The fifth causeway', gmOnly: 'true', provenance: WHO, entries: [entry('When', ODD_SIGNED)] },
    { id: 'sixth', title: 'The sixth causeway', gmOnly: 1, provenance: WHO, entries: [entry('When', ODD_SIGNED)] },
  ],
});

let world: FakeWorld;
let campaignId: string;
let gm: string;
let player: string;
let stranger: string;

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  campaignId = world.addCampaign('The Fen Road', gm);
  player = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaignId, player, 'player');
  stranger = world.addPerson('ash@lantern.example', 'Ash');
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

async function campaignAs(person: string) {
  world.signInAs(person);
  const read = await loadCampaignPacksAndEntries(world.db, null, campaignId);
  if (!read) throw new Error('the campaign did not load');
  return read;
}

describe('what a player of the campaign receives', () => {
  // Purpose: a panel with no gmOnly reaches the player, at the top level, in a rules set and in an optional rule's
  // override; one marked "gmOnly": true does not, anywhere, nor a GM reference the rules set's gmOnly list names.
  it('gets every open panel and no GM-only one', async () => {
    const read = await campaignAs(player);
    const fen = read.entries.find((e) => e.kind === 'rulesSet' && e.packEntryId === 'fen-rules');
    expect((fen?.data.gmReference as { id: string }[]).map((p) => p.id)).toEqual(['gear']);
    expect(fen?.data.byOption).toEqual({
      'wet=on': { initiative: { note: 'The wet side first.' }, gmReference: [{ id: 'wet-gear', title: 'Wet gear', entries: [entry('Weight', OPEN_OVERRIDE)] }] },
    });
    const ferry = read.entries.find((e) => e.kind === 'rulesSet' && e.packEntryId === 'ferry-rules');
    expect(ferry?.data).not.toHaveProperty('gmReference');
    expect(ferry?.data.byOption).toEqual({ 'wet=on': {} });
    expect(read.entries.filter((e) => e.kind === 'gmReferencePanel').map((e) => e.packEntryId)).toEqual(['roads']);
    const seen = JSON.stringify(read.entries);
    for (const words of OPEN) expect(seen).toContain(words);
    for (const secret of SECRETS) expect(seen).not.toContain(secret);
  });

  // Purpose: a plain read of the pack's entries (not only the campaign's read) gives a player the same, and someone
  // outside the campaign reads neither the open panels nor the GM's.
  it('is the same in a plain read; a stranger reads neither', async () => {
    world.signInAs(player);
    const mine = JSON.stringify((await world.db.from('library_entries').select('kind, data')).data);
    for (const words of OPEN) expect(mine).toContain(words);
    for (const secret of SECRETS) expect(mine).not.toContain(secret);
    world.signInAs(stranger);
    const theirs = JSON.stringify((await world.db.from('library_entries').select('kind, data')).data ?? []);
    for (const words of [...OPEN, ...SECRETS]) expect(theirs).not.toContain(words);
  });

  // Purpose: the GM still reads every panel whole, the GM-only ones included.
  it('leaves the GM every panel', async () => {
    const seen = JSON.stringify((await campaignAs(gm)).entries);
    for (const words of [...OPEN, ...SECRETS]) expect(seen).toContain(words);
  });
});

describe("the player's device", () => {
  afterEach(() => usePackStore(null));

  // Purpose: the copy a player's device stores of the campaign's packs holds the open panels and no GM-only one, so
  // the chapter reads them offline too.
  it('keeps the open panels it receives and no GM-only one', async () => {
    forgetCampaignSetting();
    const store = memoryPackStore();
    usePackStore(store);
    world.signInAs(player);
    await claimDevice(player);
    await loadCampaignPacksAndEntries(world.db, player, campaignId);
    await storeSettled();
    const kept = [...store.state.packs.values()];
    expect(kept.map((copy) => copy.userId)).toEqual([player]);
    const words = JSON.stringify(kept);
    for (const open of OPEN) expect(words).toContain(open);
    for (const secret of SECRETS) expect(words).not.toContain(secret);
  });
});

describe("a player's equipment chapter (LR-3's reader)", () => {
  // Purpose: the chapter built from what the player's device keeps shows the open gear panel word for word and not
  // the GM's; the GM's chapter has both, the GM's marked.
  it('shows the open gear rules word for word and keeps the GM-only one out', async () => {
    const chapter = (read: Awaited<ReturnType<typeof campaignAs>>) =>
      equipmentChapter(settingInPlay(read.packs, read.entries, null).ruleSources, (packId) => read.entries.filter((e) => e.packId === packId));
    const players = chapter(await campaignAs(player));
    expect(players.flatMap((p) => p.sections.map((s) => [s.title, s.gmOnly, s.entries.map((e) => e.text)]))).toEqual([['Gear and coin', false, [OPEN_GEAR]]]);
    const gms = chapter(await campaignAs(gm));
    expect(gms.flatMap((p) => p.sections.map((s) => [s.title, s.gmOnly]))).toEqual([
      ['Gear and coin', false],
      ['Hidden stock', true],
    ]);
  });
});

describe("a player's Rules list", () => {
  // Purpose: no approved mockup draws the panels in a player's Rules list, so it looks as before: no panel listed and
  // no panel's words on a rules set's page, though the device holds them; the GM's list is unchanged.
  it('lists no panel and shows no panel words on a rules set', async () => {
    const read = await campaignAs(player);
    render(<RulesBrowser gm={false} stack={read.packs} entries={bookView(read.packs, read.entries)} />);
    expect(screen.queryByRole('button', { name: /^Roads/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Fen rules/ }));
    expect(document.body.textContent).not.toContain(OPEN_GEAR);
    expect(document.body.textContent).not.toContain(OPEN_OVERRIDE);
  });

  // Purpose: the GM's list still lists the pack's panels.
  it("still lists the GM's panels", async () => {
    const read = await campaignAs(gm);
    render(<RulesBrowser gm stack={read.packs} entries={bookView(read.packs, read.entries)} />);
    expect(screen.getByRole('button', { name: /^Roads/ })).toBeTruthy();
  });
});
