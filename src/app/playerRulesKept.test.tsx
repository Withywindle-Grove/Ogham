// @vitest-environment jsdom
// The delta review of PR 1208 (speed-table), finding 1: the Player screen reads its setting rules again on each forget
// (the rules epoch). Invented names only (hard rule 2). Purpose:
//   1. An open player screen whose rules are forgotten and whose read again gets no answer keeps what its rules gave
//      (here the Magic tab, drawn from the class's spells), never a screen with no rules, which would not heal until
//      the next read.
//   2. The same when the rules are forgotten while the tab is still opening, and it opens before that read again gets
//      no answer (#1271).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

/**
 * The reads of the setting rules: how many were answered, and, while `silent`, how many were asked and got no answer
 * (null, as a read that failed online), each once `until` lets it end.
 */
const reads = vi.hoisted(() => ({ silent: false, answered: 0, unanswered: 0, until: Promise.resolve() }));
vi.mock('./campaignSetting.ts', async (load) => {
  const real = await load<typeof import('./campaignSetting.ts')>();
  return {
    ...real,
    loadCampaignSetting: async (...args: Parameters<typeof real.loadCampaignSetting>) => {
      if (reads.silent) {
        reads.unanswered += 1;
        await reads.until;
        return null;
      }
      const found = await real.loadCampaignSetting(...args);
      reads.answered += 1;
      return found;
    },
  };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';

beforeEach(() => {
  Object.assign(reads, { silent: false, answered: 0, unanswered: 0, until: Promise.resolve() });
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'divine', castingType: 'divine' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'marsh-light', 'Marsh light', { range: '30 ft' });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['marsh-light'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.tables.character_play.push({ actor_id: reed, campaign_id: campaign, prepared: [{ spell: 'marsh-light', level: 1 }], spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1 });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a player screen whose rules are read again with no answer (delta review of PR 1208, finding 1; #1271)', () => {
  it('keeps what its rules gave: the Magic tab still lists the spell', async () => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Magic');
    expect(await screen.findByRole('button', { name: /^Marsh light, / })).toBeTruthy();
    reads.silent = true;
    await act(async () => {
      forgetCampaignSetting(campaign);
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(reads.unanswered).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Marsh light, / })).toBeTruthy();
  });

  it('keeps them when they are forgotten while the tab is still opening', async () => {
    // The tab stays at "Opening…" until its own read is let through.
    let letTabOpen = () => {};
    const tabMayOpen = new Promise<void>((done) => (letTabOpen = done));
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'player_tab_for_players' ? tabMayOpen.then(() => rpc(name, args)) : rpc(name as never, args)) as unknown as typeof world.db.rpc);
    let endSilence = () => {};
    reads.until = new Promise<void>((done) => (endSilence = done));
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findAllByText('Opening…');
    await waitFor(() => expect(reads.answered).toBeGreaterThan(0));
    // Forgotten now: the read again is asked, and gets no answer for a while. Later reads are answered.
    reads.silent = true;
    await act(async () => {
      forgetCampaignSetting(campaign);
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(reads.unanswered).toBeGreaterThan(0);
    reads.silent = false;
    letTabOpen();
    await screen.findByRole('region', { name: 'Vitals' });
    await act(async () => {
      endSilence();
      await new Promise((done) => setTimeout(done, 50));
    });
    // Open, with its rules: no error line, and the tab that only the rules give is there.
    expect(screen.queryByRole('alert')).toBeNull();
    await openTab(user, 'Magic');
    expect(await screen.findByRole('button', { name: /^Marsh light, / })).toBeTruthy();
  });
});
