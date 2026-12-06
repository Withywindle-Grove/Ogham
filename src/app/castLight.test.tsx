// @vitest-environment jsdom
// A cast that starts a light (the magic loop, MG6 #668; spec docs/specs/magic-loop.md, SB-8, SB-9; page 68, frames
// 68-F1 to 68-F3). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the
// Fen Rules, Wren a Lantern Warden whose glimmer Spark of the Fen names the light type "fen-glow", and her rushlights.
// Purposes:
//   Cast on a glimmer that brings light lights Wren's light with it: the toast "Spark of the Fen cast" with Undo, and
//   At hand's light block shows the spell's light, lit for the light type's 6 turns (its own duration is words), its
//   ring "Put out Spark of the Fen", its name opening the spell's entry, and no Keep lit row. The rushlight lit before
//   is put out with its time kept.
//   The cast's Undo puts the spell's light out and relights the rushlight as it was.
//   When the light has run out, At hand says "Ended" under the spell's name, the still ring read "Spark of the Fen,
//   ended", with Light another where the pack holds a light.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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

const TURN = 600;

/**
 * Wren, a level 1 Lantern Warden whose glimmers are always ready, with Spark of the Fen in her book and three
 * rushlights in her pack, one lit 2 turns ago (4 of its 6 turns left). `light` replaces her light row's state.
 */
function wrenWithASpark(light: Record<string, unknown> | null = null) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'book', known: { listLevel: 0, count: 3, memorise: 'all' } },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('lightType', 'fen-glow', 'Fen glow', { duration: 6, unit: 'turn', radius: '20 ft', warnAt: 1 });
  entry('lightType', 'rushlight', 'Rushlight', { duration: 6, unit: 'turn', warnAt: 1, consumed: true });
  entry('spell', 'spark-of-the-fen', 'Spark of the Fen', { range: 'Touch', duration: 'Instant', lightTypeId: 'fen-glow', notes: 'A small green light on the tip of a finger.' });
  entry('spell', 'mire-lamp', 'Mire lamp', { range: '30 paces', duration: '6 turns' });
  entry('spellList', 'warden-list', 'Warden spells', {
    levelNames: { '0': { one: 'glimmer', many: 'glimmers' } },
    levels: [
      { level: 0, spells: ['spark-of-the-fen'] },
      { level: 1, spells: ['mire-lamp'] },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    spell_book: ['spark-of-the-fen', 'mire-lamp'],
  });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'mire-lamp', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  world.addMember(campaign, me, 'player', wren);
  world.tables.inventory_lines.push({ id: 'line-rush', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Rushlights', category: 'light', qty: 3, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 2 * TURN;
  world.tables.character_lights.push({
    id: 'light-wren', actor_id: wren, campaign_id: campaign, line_id: 'line-rush', type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: 6 * TURN,
    full_seconds: 6 * TURN, warn_seconds: TURN, left_seconds: null, consumed: true, fuel_item: null, keep_lit: false, out_at: null, spell_id: null, before_cast: null, version: 1,
    ...light,
  });
  return { me, campaign, wren };
}

async function open(person: string, tab: 'Player' | 'Magic') {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await toTab(user, tab);
  return user;
}

async function toTab(user: ReturnType<typeof userEvent.setup>, tab: 'Player' | 'Magic') {
  await user.click(within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('button', { name: tab }));
}

const light = () => world.tables.character_lights.find((l) => l.id === 'light-wren')!;

describe('a cast that starts a light (68-F1)', () => {
  it('lights the spell light; At hand shows it, its name opening the spell, with no Keep lit; the rushlight keeps its time', async () => {
    const { me } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Cast Spark of the Fen' }));
    await screen.findByText('Spark of the Fen cast');
    expect(light()).toMatchObject({ line_id: null, spell_id: 'spark-of-the-fen', type_id: 'fen-glow', name: 'Spark of the Fen', lit_at: 2 * TURN, burn_seconds: 6 * TURN });
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds).toBe(4 * TURN);

    await toTab(user, 'Player');
    expect(await screen.findByRole('button', { name: 'Put out Spark of the Fen' })).toBeTruthy();
    expect(screen.getByText('Lit, 6 turns left')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Keep lit' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Spark of the Fen' }));
    const sheet = await screen.findByRole('dialog', { name: 'Spark of the Fen' });
    expect(within(sheet).getByText('A small green light on the tip of a finger.')).toBeTruthy();
  });

  it("the cast's Undo puts the spell light out and relights the rushlight as it was", async () => {
    const { me } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Cast Spark of the Fen' }));
    const toast = (await screen.findByText('Spark of the Fen cast')).closest('[role="status"]') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(light()).toMatchObject({ line_id: 'line-rush', spell_id: null, name: 'Rushlight', lit_at: 2 * TURN, burn_seconds: 4 * TURN }));
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds ?? null).toBeNull();
    await toTab(user, 'Player');
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });
});

describe('the light ended (68-F2)', () => {
  it('says "Ended" under the spell name, the still ring read as ended, with Light another', async () => {
    const { me } = wrenWithASpark({ line_id: null, spell_id: 'spark-of-the-fen', type_id: 'fen-glow', name: 'Spark of the Fen', lit_at: null, burn_seconds: 6 * TURN, consumed: false, out_at: 2 * TURN });
    await open(me, 'Player');
    expect(await screen.findByRole('img', { name: 'Spark of the Fen, ended' })).toBeTruthy();
    expect(screen.getByText('Ended')).toBeTruthy();
    expect(screen.queryByText(/Burnt out/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Light another' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Spark of the Fen' })).toBeTruthy();
  });
});
