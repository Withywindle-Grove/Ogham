// @vitest-environment jsdom
// A place's rules and its own check as a player gets them (December dec-7 piece 3; rg-5, mc-51, mc-49a, mc-39b, pf-12d;
// mockups 02-20-players-rule-aid, 02-22-players-rule-sheet, 02-23-rules-open-and-closed). The GM's side is the Region
// sheet's (gmPlacePage.test.tsx).
// Invented places and words only, on the stand-in database. What it checks, in plain words:
//   * a place's own check switched off by the GM is logged and reaches no player (the setting's holds), until it is
//     switched on again; the pack's own sentence for a check never reaches a player (gpp-7);
//   * a player at the shown spot gets the open rule, whose sheet is the book's words with nothing to run (their place
//     card draws the words whole: playersPlaceCard.test.tsx); a rule the pack keeps for the GM never reaches their device until the GM opens it, and closing an eye
//     takes a rule away again;
//   * before the place is shown to them, a player reads no rules and no place check;
//   * a rule or check of a place the party sits in but was never shown (the harbour) comes under the shown place's own
//     name, and the harbour's name and id never reach the player (⚑ b, ruled 2026-11-13); once the harbour itself has
//     been shown to them, its name may come with its rule;
//   * a rule's own button (pf-12e) reaches the player as the pack gives it, link marks stripped, or not at all; no screen
//     draws it since the old place card went (#1693).
import { cleanup, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { loadPlayersCheck, loadPlayersRules, setCheckInForce, setRuleEye } from '../modules/expedition/placeRules.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { RuleSheet, useLastGoodRules } from './PlaceRules.tsx';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let playerId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const HARBOUR = {
  id: 'drowned-harbour',
  name: 'The Drowned Harbour',
  type: 'region',
  playerView: { text: 'A silted harbour of five spots, crossed by boat or by swimming.' },
  encounterCheck: { name: 'Encounters on the water', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, tableId: 'harbour-encounters' },
  rules: [
    {
      id: 'falling-in',
      name: 'Falling into the harbour',
      button: 'Someone fell in',
      text: { blocks: [{ p: 'A character in the water is cold at once.' }, { table: { title: 'Hauled out', columns: ['By', 'Takes'], rows: [['A rope from the jetty', '1 turn']] } }, { source: 'p. 40' }] },
    },
    { id: 'tidewife-bargain', name: 'What the Tidewife’s bargain costs', gmOnly: true, button: 'The bargain', text: 'A name, given freely, and never asked back.' },
  ],
};
const JETTY = { id: 'the-jetty', name: '1 The jetty', type: 'area', parentId: 'drowned-harbour', playerView: { text: 'Black piles, a mooring ring, weed to the waterline.' }, hazards: [{ name: 'Slick planks', appearance: 'The last planks shine with weed.' }] };

function seed() {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const data of [HARBOUR, JETTY]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
}

/** The party at the jetty (a pack place, its description hidden); `shown` shows the description to the party. */
async function atTheJetty(shown: boolean) {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: 'the-jetty', name: '1 The jetty', data: JETTY } });
  if (!moved.ok) throw new Error(moved.message);
  let row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  if (shown) {
    const done = await runCommand(registry, world.db, gm(), showPiece, { campaignId: campaign, row, piece: row.pieces[0]! });
    if (!done.ok) throw new Error(done.message);
    row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  }
  return { trip, row };
}

const asPlayer = async <T,>(read: () => Promise<T>): Promise<T> => {
  world.signInAs(playerId);
  try {
    return await read();
  } finally {
    world.signInAs(gmId);
  }
};

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  playerId = world.addPerson('ash@lantern.example', 'Ash');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, playerId, 'player');
  world.addCharacter(campaign, 'Wren the Ferrywarden', { ownerId: playerId, approval: 'approved' });
  world.signInAs(gmId);
  forgetPackPlaces();
  seed();
});
afterEach(cleanup);

describe("the GM's switches, as a player reads them", () => {
  // Purpose (rg-5): a place's own check that the GM switched off stays off, and is logged: a player reads no place check
  // (the setting's own is in force); switched on again, they read it. No screen writes this switch since #1693, and a
  // stored one still counts.
  it("a place's own check switched off reaches no player, and comes back switched on", async () => {
    await atTheJetty(true);
    const turn = (on: boolean) => runCommand(registry, world.db, gm(), setCheckInForce, { campaignId: campaign, packId: 'pack-reed', entryId: 'drowned-harbour', on });
    expect((await turn(false)).ok).toBe(true);
    expect(world.tables.events.filter((e) => e.type === 'placeRule.inForce')).toHaveLength(1);
    expect(await asPlayer(() => loadPlayersCheck(world.db, campaign))).toEqual([]);
    expect((await turn(true)).ok).toBe(true);
    // The harbour was never shown to the party: its check comes under the jetty's name (⚑ b, ruled 2026-11-13).
    expect(await asPlayer(() => loadPlayersCheck(world.db, campaign))).toEqual([{ group: 1, placeName: '1 The jetty', eachMove: true, every: null, chance: { die: 'd6', on: [1] }, none: false }]);
  });

  // Purpose (gpp-7, gpp-15; hard rule 5): the pack's own sentence for a check, a "none" check's too, never reaches a
  // player, in their check's read or their rules'.
  it.each([
    ['a check', HARBOUR.encounterCheck],
    ['a “none” check', { none: true }],
  ])("%s's own sentence never reaches a player", async (_, encounterCheck) => {
    const harbour = world.tables.library_entries.find((e) => e.pack_entry_id === 'drowned-harbour')!;
    harbour.data = { ...HARBOUR, encounterCheck: { ...encounterCheck, note: 'Roll when a boat crosses the open water at night.' } };
    await atTheJetty(true);
    const [check, rules] = await asPlayer(() => Promise.all([loadPlayersCheck(world.db, campaign), loadPlayersRules(world.db, campaign)]));
    expect([check!.length, rules!.length]).toEqual([1, 1]);
    for (const read of [check, rules]) expect(JSON.stringify(read)).not.toContain('boat crosses');
  });

  // Purpose (rp-3): the database refuses to open a rule the pack keeps for the GM, and the player never receives it.
  it("a rule the pack keeps for the GM can't be opened", async () => {
    await atTheJetty(true);
    const forced = await runCommand(registry, world.db, gm(), setRuleEye, { campaignId: campaign, packId: 'pack-reed', entryId: 'drowned-harbour', ruleId: 'tidewife-bargain', open: true });
    expect(forced).toMatchObject({ ok: false, message: 'The book keeps this for the GM: players never see it.' });
    expect(JSON.stringify(await asPlayer(() => loadPlayersRules(world.db, campaign)))).not.toContain('Tidewife');
  });
});

describe("a player's rule and its sheet (02-20, 02-22)", () => {
  // Purpose: at the shown spot the player gets the open rule and nothing the GM keeps; its sheet is the book's words.
  it("gives the open rule at the shown spot; its sheet is the book's words with nothing to run", async () => {
    await atTheJetty(true);
    const rules = await asPlayer(() => loadPlayersRules(world.db, campaign));
    // The GM's own rule never reaches the player's device: not its name, not its words. Nor does the name or id of the
    // harbour, which the party was never shown (⚑ b, ruled 2026-11-13): its rules come under the jetty's name.
    for (const secret of ['Tidewife', 'given freely', 'Drowned Harbour', 'drowned-harbour', 'falling-in']) expect(JSON.stringify(rules)).not.toContain(secret);
    expect(rules!.map((r) => r.placeName)).toEqual(['1 The jetty']);
    expect(rules!.map((r) => [r.name, r.button])).toEqual([['Falling into the harbour', 'Someone fell in']]);
    render(<RuleSheet placeName={rules![0]!.placeName} name={rules![0]!.name} blocks={rules![0]!.blocks} onClose={() => undefined} />);
    const sheet = within(await screen.findByRole('dialog', { name: 'Falling into the harbour' }));
    expect(sheet.getByText('1 The jetty. Rules')).toBeTruthy();
    expect(sheet.getByText('A character in the water is cold at once.')).toBeTruthy();
    // No eye, no toggle, nothing that runs: the only button is the ✕.
    expect(sheet.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close']);
  });

  // Purpose (review of #726): a failed read of the rules (null) keeps the last good list, so an open rule's words never go
  // because of a network blip; a good read, an empty one too, always replaces it.
  it('a failed read keeps the rules as last read well', async () => {
    await atTheJetty(true);
    const good = (await asPlayer(() => loadPlayersRules(world.db, campaign))) ?? [];
    expect(good).toHaveLength(1);
    const { result, rerender } = renderHook((rules: readonly PlayersRule[] | null) => useLastGoodRules(rules), { initialProps: good as readonly PlayersRule[] | null });
    expect(result.current).toEqual(good);
    rerender(null);
    expect(result.current).toEqual(good);
    rerender([]);
    expect(result.current).toEqual([]);
    rerender(null);
    expect(result.current).toEqual([]);
  });

  // Purpose (rp-8): a rule the GM closes stops reaching the player, and comes back whole when the GM opens it again.
  it('a rule the GM closes stops reaching the player, until it is opened again', async () => {
    await atTheJetty(true);
    const read = () => asPlayer(() => loadPlayersRules(world.db, campaign));
    const before = await read();
    const eye = (open: boolean) => runCommand(registry, world.db, gm(), setRuleEye, { campaignId: campaign, packId: 'pack-reed', entryId: 'drowned-harbour', ruleId: 'falling-in', open });
    expect((await eye(false)).ok).toBe(true);
    expect(await read()).toEqual([]);
    expect((await eye(true)).ok).toBe(true);
    expect(await read()).toEqual(before);
  });

  it('before the place is shown to them, a player reads no rules and no place check (mc-39b: the setting’s holds)', async () => {
    await atTheJetty(false);
    expect(await asPlayer(() => loadPlayersRules(world.db, campaign))).toEqual([]);
    expect(await asPlayer(() => loadPlayersCheck(world.db, campaign))).toEqual([]);
  });

  it('a region shown to the group earlier lends its rule its own name; one never shown does not', async () => {
    const { trip } = await atTheJetty(true);
    expect((await asPlayer(() => loadPlayersRules(world.db, campaign)))?.map((r) => r.placeName)).toEqual(['1 The jetty']);
    // The GM moves the party to the harbour itself and shows it, then back to the jetty and shows that.
    for (const data of [HARBOUR, JETTY]) {
      const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
      if (!moved.ok) throw new Error(moved.message);
      const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
      if (row.pieces[0] && !row.pieces[0].shown) await runCommand(registry, world.db, gm(), showPiece, { campaignId: campaign, row, piece: row.pieces[0] });
    }
    const rules = await asPlayer(() => loadPlayersRules(world.db, campaign));
    expect(rules?.map((r) => r.placeName)).toEqual(['The Drowned Harbour']);
  });

  it('a player can’t read or set the GM’s switches', async () => {
    await atTheJetty(true);
    await runCommand(registry, world.db, gm(), setRuleEye, { campaignId: campaign, packId: 'pack-reed', entryId: 'drowned-harbour', ruleId: 'falling-in', open: true });
    const read = await asPlayer(async () => world.db.from('place_rule_switches').select('id'));
    expect(read.data).toEqual([]);
    const set = await asPlayer(() => runCommand(registry, world.db, { id: playerId, roles: { [campaign]: 'player' } } as CurrentUser, setRuleEye, { campaignId: campaign, packId: 'pack-reed', entryId: 'drowned-harbour', ruleId: 'tidewife-bargain', open: true }));
    expect(set.ok).toBe(false);
  });
});

describe("a rule's button as the pack gives it (dec-7 piece 2; pf-12c, pf-12e)", () => {
  // Purpose: a button that names an icon with its words reaches the player whole through the database's read.
  it('an icon button reaches the player with its words', async () => {
    const entry = world.tables.library_entries.find((e) => e.id === 'entry-drowned-harbour')!;
    entry.data = { ...HARBOUR, rules: [{ ...HARBOUR.rules[0], button: { icon: 'water-splash', words: 'Someone fell in' } }, HARBOUR.rules[1]] };
    await atTheJetty(true);
    const rules = (await asPlayer(() => loadPlayersRules(world.db, campaign)))!;
    expect(rules.map((r) => r.button)).toEqual([{ icon: 'water-splash', words: 'Someone fell in' }]);
  });

  // Purpose: an object button's words pass the players' link-mark strip as JSON text: a label with a quote or a
  // backslash stays escaped and reads back whole; an unclosed mark at the end of the words swallows the JSON's closing
  // (the strip drops up to a "]" or a space), and the player then gets no button, never raw JSON.
  it('an object button survives the link-mark strip, or is no button when the strip breaks it', async () => {
    const entry = world.tables.library_entries.find((e) => e.id === 'entry-drowned-harbour')!;
    const withWords = (words: string) => {
      entry.data = { ...HARBOUR, rules: [{ ...HARBOUR.rules[0], button: { icon: 'water-splash', words } }, HARBOUR.rules[1]] };
      return asPlayer(() => loadPlayersRules(world.db, campaign)).then((r) => r!.map((rule) => rule.button));
    };
    await atTheJetty(true);
    expect(await withWords('Ask [[npc:old-ferris|"Old" Ferris \\ the boatman]]')).toEqual([{ icon: 'water-splash', words: 'Ask "Old" Ferris \\ the boatman' }]);
    expect(await withWords('Ask [[npc:old-ferris')).toEqual([null]);
  });
});
