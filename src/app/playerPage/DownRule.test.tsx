// @vitest-environment jsdom
// The Down rule behind the Down ring, and Dies in the GM's view (#1841; docs/specs/player-tab.md, PLT8), as a player and
// the GM use them on the app's own screen. Its layout is tests/layout/playerDownRule.spec.ts's; that Dies is refused to a
// player's direct call, and that the log's Undo leaves the same row as the toast's, is the shared scenario
// characterDies.scenario.ts's. Invented names only (hard rule 2).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { downRuleOf } from './DownRule.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const RULE = 'A character with 0 hit points or fewer sinks.';

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A tablet held sideways (jsdom has no layout).
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const row = () => world.tables.actors.find((a) => a.id === brannoch)!;

/** The setting's `death` (07) and Brannoch's hit points. */
function setDown(hp: number, death: Record<string, unknown> = { at: 0, note: RULE, source: 'Harm and healing, p. 52' }) {
  const rules = world.tables.library_entries.find((e) => e.kind === 'rulesSet' && e.pack_entry_id === 'lantern-road-rules')!;
  rules.data = { ...(rules.data as Record<string, unknown>), death };
  Object.assign(row(), { hp_current: hp });
}

async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

async function asGm() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

const RING = { name: 'Down. Details' };
const rule = () => screen.findByRole('dialog', { name: 'Down' });

describe('the Down ring and its rule (#1841)', () => {
  // Purpose: at the mark the ring leads, and one tap reads the setting's own words with their source; a player has no Dies.
  it('leads the rings, and opens the rule with its source, with no Dies for a player', async () => {
    setDown(0);
    const user = await asSam();
    const ring = await screen.findByRole('button', RING);
    expect(ring.closest('.status-ring-row')!.querySelector('.status-ring')).toBe(ring);
    await user.click(ring);
    const pop = await rule();
    expect(pop.textContent).toContain(RULE);
    expect(pop.textContent).toMatch(/, Harm and healing, p\. 52$/);
    expect(within(pop).queryByRole('button', { name: 'Dies' })).toBeNull();
  });

  // Purpose: with the mark and no words in the pack, the pop-up says that and nothing else.
  it('says only that hit points are at or under the mark, where the pack has no words', async () => {
    setDown(-4, { at: -3 });
    const user = await asSam();
    await user.click(await screen.findByRole('button', RING));
    expect((await rule()).textContent).toBe('Down✕Hit points are at or under -3.');
  });

  // Purpose: at the mark and under it Down shows; one hit point over it does not, and a point gained takes it away.
  it('goes with a hit point gained, and nothing dies by itself', async () => {
    setDown(1);
    const user = await asSam();
    expect(screen.queryByRole('button', RING)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Take 1 damage' }));
    expect(await screen.findByRole('button', RING)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Heal 1' }));
    expect(screen.queryByRole('button', RING)).toBeNull();
    expect(row().status).toBe('active');
  });

  // Purpose: the GM's Dies marks the character dead at once and closes; the toast's Undo puts the character back, and
  // Dies with it; a dead character's rule has no second Dies.
  it('gives the GM Dies and its Undo, and no Dies on a dead character', async () => {
    setDown(0);
    const user = await asGm();
    const dies = async () => {
      await user.click(await screen.findByRole('button', RING));
      await user.click(await within(await rule()).findByRole('button', { name: 'Dies' }));
      await waitFor(() => expect(row().status).toBe('dead'));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Down' })).toBeNull());
      expect(await screen.findByText(`${P1_CHARACTER} has died.`)).toBeTruthy();
    };
    await dies();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(row().status).toBe('active'));

    await dies();
    await user.click(screen.getByRole('button', RING));
    const again = await rule();
    expect(again.textContent).toContain(RULE);
    await waitFor(() => expect(within(again).queryByRole('button', { name: 'Dies' })).toBeNull());
  });

  // Purpose (#1870): what someone took from the Party Stash since the death stays theirs, and the toast's Undo names each
  // thing and coin that did not come back, the coin in the setting's own words.
  it('says after Undo what did not come back, and who took it', async () => {
    setDown(0);
    const wren = 'actor-wren';
    world.tables.actors.push({ ...row(), id: wren, name: 'Wren', status: 'active' });
    const rules = world.tables.library_entries.find((e) => e.kind === 'rulesSet' && e.pack_entry_id === 'lantern-road-rules')!;
    rules.data = { ...(rules.data as Record<string, unknown>), currency: [{ key: 'heron', label: 'hr', unitName: 'heron', pluralName: 'herons', valueInBase: 1 }] };
    world.tables.purses.push({ id: 'purse-brannoch', campaign_id: row().campaign_id, actor_id: brannoch, location_id: null, coins: { heron: 12 }, version: 1 });
    const user = await asGm();
    await user.click(await screen.findByRole('button', RING));
    await user.click(await within(await rule()).findByRole('button', { name: 'Dies' }));
    await waitFor(() => expect(world.tables.inventory_lines.some((l) => l.actor_id === brannoch)).toBe(false));

    const taken = await world.db!.from('inventory_lines').update({ actor_id: wren, location_id: null }).eq('id', 'line-p1-spear');
    expect(taken.error).toBeNull();
    Object.assign(world.tables.purses.find((p) => p.location_id)!, { coins: {} });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Reed spear did not come back. Wren took it. 12 herons did not come back.')).toBeTruthy();
    expect(row().status).toBe('active');
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!.actor_id).toBe(wren);
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-p1-knife')!.actor_id).toBe(brannoch);
  });

  // Purpose: a refusal is said in words, and the rule stays open.
  it('says why when Dies is refused', async () => {
    setDown(0);
    const user = await asGm();
    await user.click(await screen.findByRole('button', RING));
    const dies = within(await rule()).getByRole('button', { name: 'Dies' });
    // Marked dead from elsewhere, before this screen has heard of it: as the command arrives, and not before the tap.
    // The screen reads the character again by itself, and a dead character has no Dies to tap (#2729).
    const rpc = world.db!.rpc.bind(world.db);
    vi.spyOn(world.db!, 'rpc').mockImplementation(((name: string, args?: Record<string, unknown>) => {
      if (name === 'character_dies') Object.assign(row(), { status: 'dead' });
      return rpc(name as never, args as never);
    }) as never);
    // The search starts with no wait after the tap: the screen's next read takes Dies away, and the words that stand at it.
    fireEvent.click(dies);
    expect(await screen.findByText(`${P1_CHARACTER} is dead already.`)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Down' })).toBeTruthy();
  });
});

describe('downRuleOf (#1841)', () => {
  const setting = (...sets: { packId: string; optionOff?: string; rules: Record<string, unknown> }[]) =>
    ({ rulesSetsByPack: sets, packs: [{ packId: 'low', shortName: 'Fen sample' }, { packId: 'high', shortName: 'Marsh book' }] }) as unknown as CampaignSetting;
  const low = { packId: 'low', rules: { death: { at: 0, note: 'The fen takes you.', source: 'p. 4' } } };

  // Purpose: the words come from the rules set that gives the mark, never from a higher one that gives words alone or that
  // an option switches off.
  it('reads the top rules set that gives the mark, with its pack’s name', () => {
    const high = { packId: 'high', rules: { death: { at: -3, note: 'The marsh takes you.', source: 'p. 9' } } };
    expect(downRuleOf(setting(low, high))).toMatchObject({ packId: 'high', source: 'Marsh book, p. 9' });
    expect(downRuleOf(setting(low, { ...high, optionOff: 'grim' }))).toMatchObject({ packId: 'low', source: 'Fen sample, p. 4' });
    expect(downRuleOf(setting(low, { packId: 'high', rules: { death: { note: 'No mark here.' } } }))).toMatchObject({ packId: 'low' });
    // A higher mark with no words does not borrow the lower pack's words.
    expect(downRuleOf(setting(low, { packId: 'high', rules: { death: { at: -3 } } }))).toBeNull();
  });

  // Purpose: the rule is whole: the note, then the note of a dying rule in force.
  it('gives the note, then the dying rule’s note', () => {
    const found = downRuleOf(setting({ packId: 'low', rules: { death: { at: 0, note: 'You fall.', dying: { startAt: 0, note: 'You breathe while the lamp burns.' } } } }));
    expect(found?.section.entries.map((e) => e.text)).toEqual(['You fall.', 'You breathe while the lamp burns.']);
  });
});
