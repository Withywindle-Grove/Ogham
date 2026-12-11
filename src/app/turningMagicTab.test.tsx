// @vitest-environment jsdom
// The Player screen gives a class that turns but casts nothing the Magic tab, from the level it turns at (spec
// magic-tab-read-and-cast, The readers: who has the tab; stories 35, 36; `hasSpells`'s one reader). Invented names only
// (hard rule 2): a Lantern Warden who sends back the restless from level 2, with no spells. Purposes:
//   At level 2 the Main navigation offers Magic, and the tab opens.
//   At level 1 it does not.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Reed, a Lantern Warden of `level` who turns from level 2 and casts nothing, on the Player screen. */
async function reedAt(level: number) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    abilities: [{ name: 'Send back the restless', note: 'Hold up the lantern and roll d20.', fromLevel: 2, turningTableId: 'sending', turning: { outcomes: ['sent back'] } }],
    progression: [
      { level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 } },
      { level: 2, hitDice: '2d8', thac0: 19, saves: { R: 11 } },
    ],
  });
  entry('table', 'sending', 'Sending back the restless', { kind: 'matrix', columns: ['1 HD', '2 HD'], rows: [{ level: '2+', results: ['7', '10'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level, xp: 0 }] });
  world.tables.character_play.push({ actor_id: reed, campaign_id: campaign, prepared: [], spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1 });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
  return { user, nav };
}

describe('a turner’s Magic tab (hasSpells on the Player screen)', () => {
  it('at the level it turns from, the Main navigation offers Magic and it opens', async () => {
    const { user, nav } = await reedAt(2);
    await user.click(nav.getByRole('button', { name: 'Magic' }));
    expect(nav.getByRole('button', { name: 'Magic' }).getAttribute('aria-current')).toBe('page');
  });

  it('before that level, no Magic', async () => {
    const { nav } = await reedAt(1);
    expect(nav.getByRole('button', { name: 'Pack' })).toBeTruthy();
    expect(nav.queryByRole('button', { name: 'Magic' })).toBeNull();
  });
});
