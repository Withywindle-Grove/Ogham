// @vitest-environment jsdom
// Embers on the spell rows (loop 9a, RC-5 #983; spec magic-tab-read-and-cast, Solution: Embers and The spells in
// memory; frames 84-A1, 84-B1, 84-L1, 84-M, approved 2026-12-10). Invented names only (hard rule 2). Purposes:
//   1. A divine caster's spell ready twice shows two gold embers on its Magic tab row, and a screen reader hears
//      "2 of 2 left"; after a cast, one ember and one cold ring.
//   2. Each row starts with the pin star, named for its spell; a tap pins the spell at once with no toast, and
//      the star is filled, pressed and glows once.
//   3. A reversible spell whose way is chosen at the cast says its other way on the line under its name.
//   4. A pinned spell's block At hand shows the same embers as its row.
//   5. A class with no casting kind keeps the embers in the muted ink.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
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

const marks = (root: Element) => [...root.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

/**
 * Brother Aldo, a level 1 Lantern Warden (a divine caster unless `castingType` says otherwise), with Mend wounds
 * (reversible: Open wounds) ready twice and Marsh light once; `pins` already stored.
 */
async function aldo({ castingType = 'divine' as string | null, pins = [] as { kind: string; key: string }[], tab = 'Magic' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'divine', ...(castingType ? { castingType } : {}) },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [3] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'mend-wounds', 'Mend wounds', { range: 'Touch', reversible: true, reversedName: 'Open wounds' });
  entry('spell', 'marsh-light', 'Marsh light', { range: '30 ft' });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['mend-wounds', 'marsh-light'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: [
      { spell: 'mend-wounds', level: 1 },
      { spell: 'mend-wounds', level: 1 },
      { spell: 'marsh-light', level: 1 },
    ],
    spells_cast: {},
    uses_spent: {},
    ac_override: null,
    form_id: null,
    pins,
    version: 1,
  });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (tab === 'Magic') await openTab(user, 'Magic');
  return user;
}

const level = async () => within(await screen.findByRole('region', { name: 'Level 1, 3 a day' }));

describe('embers on the Magic tab’s rows (RC-5; 84-M)', () => {
  it('draws a divine caster’s castings as gold embers, and a cast one as a cold ring', async () => {
    const user = await aldo();
    const rows = await level();
    const mend = rows.getByRole('button', { name: /^Mend wounds, 2 of 2 left/ });
    expect(marks(mend)).toEqual(['ember', 'ember']);
    expect(mend.querySelector('.embers--divine')).not.toBeNull();
    // A spell ready once has no marks (mt-4).
    expect(marks(rows.getByRole('button', { name: /^Marsh light, / }))).toEqual([]);

    // Mend wounds is reversed at the cast: its row's Cast asks which way on its pop-up first (104-B2).
    await user.click(rows.getByRole('button', { name: 'Cast Mend wounds' }));
    const ways = within(await screen.findByRole('dialog', { name: 'Mend wounds, 2 of 2 left today' }));
    await user.click(ways.getByRole('button', { name: 'Cast Mend wounds' }));
    await waitFor(() => expect(marks(rows.getByRole('button', { name: /^Mend wounds, 1 of 2 left/ }))).toEqual(['ember', 'ring']));
  });

  it('keeps the embers in the muted ink for a class with no casting kind', async () => {
    await aldo({ castingType: null });
    const mend = (await level()).getByRole('button', { name: /^Mend wounds, 2 of 2 left/ });
    expect(mend.querySelector('.embers--none')).not.toBeNull();
  });

  it('says a reversible spell’s other way under its name', async () => {
    await aldo();
    const mend = (await level()).getByRole('button', { name: /^Mend wounds, 2 of 2 left/ });
    expect(mend.textContent).toContain('⇄ or Open wounds, chosen at the cast');
  });

  // Purpose: each row starts with its pin star; a tap pins the spell with no toast, and the star fills, presses and glows.
  it('starts each row with its pin star, which pins the spell with no toast', async () => {
    const user = await aldo();
    const rows = await level();
    const star = rows.getByRole('button', { name: 'Pin Mend wounds to top' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    expect(rows.getByRole('button', { name: 'Pin Marsh light to top' })).toBeTruthy();
    await user.click(star);
    await waitFor(() => expect(world.tables.character_play[0]!.pins).toEqual([{ kind: 'spell', key: 'mend-wounds' }]));
    const filled = await rows.findByRole('button', { name: 'Unpin Mend wounds' });
    expect(filled.getAttribute('aria-pressed')).toBe('true');
    expect(filled.classList.contains('reveal-glow')).toBe(true);
    expect(screen.queryByText('Mend wounds pinned to the top')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('embers on a pinned spell’s block At hand (RC-5)', () => {
  it('shows the castings left as embers beside the name', async () => {
    await aldo({ pins: [{ kind: 'spell', key: 'mend-wounds' }], tab: 'Player' });
    const block = (await screen.findByRole('list', { name: 'Pinned spells' })).querySelector('li')!;
    expect(block.textContent).toContain('Ready, 2 of 2 left');
    expect(marks(block)).toEqual(['ember', 'ember']);
    expect(block.querySelector('.embers--divine')).not.toBeNull();
  });
});
