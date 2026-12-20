// @vitest-environment jsdom
// The spell's sheet (loop 9a, RC-7 #985; spec magic-tab-read-and-cast, Solution: The spell's sheet and Cast; frame
// 84-F1 without "What it does in play", approved 2026-12-10, mt-7, mt-19, mt-37). Invented names only (hard rule 2).
// Purposes:
//   1. The sheet reads as the book: one line of labelled facts (Level with the caster's kind, Range, Duration, Save),
//      the description, the source line, and a plain ✕.
//   2. A reversible spell shows its reversed form under its own sub-heading, with the reversed form's own figures.
//   3. A class whose pack says what casting needs shows the "To cast" Notice; without it the Notice is left out.
//   4. A reversible spell chosen at the cast asks which way: Cast on its row opens the sheet with two buttons, and the
//      way chosen is cast once, with no toast; the log's Undo gives the casting back.
//   5. A reversible spell chosen when memorised casts at once from its row, the normal way, as before.
//   6. A pinned reversible spell's Cast At hand asks which way on the same sheet, and casts the way chosen.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let aldoAsUser: CurrentUser;
let aldoCampaign = '';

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

/**
 * Brother Aldo, a level 1 Lantern Warden, a divine caster, with Unmake fear (reversible: Make fear, its own range) ready
 * twice and Marsh light once. `casting` adds to the class's `spellcasting` (its `castingNeeds`, its `reverseAt`).
 */
async function aldo(casting: Record<string, unknown> = {}, { pins = [] as { kind: string; key: string }[], tab = 'Magic' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'divine', castingType: 'divine', ...casting },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [3] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'unmake-fear', 'Unmake fear', {
    range: '60 ft',
    duration: '1 turn',
    saves: ['spells'],
    notes: 'A held breath of courage spreads from the caster. Each ally in range shakes off one fear.',
    reversible: true,
    reversed: { name: 'Make fear', range: '30 ft' },
    source: 'Fen rules p. 9',
  });
  entry('spell', 'marsh-light', 'Marsh light', { range: '30 ft' });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['unmake-fear', 'marsh-light'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: [
      { spell: 'unmake-fear', level: 1 },
      { spell: 'unmake-fear', level: 1 },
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
  aldoAsUser = { id: me, roles: { [campaign]: 'player' } };
  aldoCampaign = campaign;
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (tab === 'Magic') await openTab(user, 'Magic');
  return user;
}

const level = async () => within(await screen.findByRole('region', { name: 'Level 1, 3 a day' }));

async function openUnmakeFear(user: ReturnType<typeof userEvent.setup>) {
  await user.click((await level()).getByRole('button', { name: /^Unmake fear, \d of 2 left/ }));
  return within(await screen.findByRole('dialog', { name: 'Unmake fear' }));
}

describe('the spell’s sheet in the book format (RC-7; 84-F1)', () => {
  it('reads one line of labelled facts, the description, the source and a plain ✕', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    const facts = sheet.getByText((_, el) => !!el?.classList.contains('spell-sheet__facts'));
    expect(facts.textContent).toBe('Level 1, divine, Range 60 ft, Duration 1 turn, Save spells');
    expect([...facts.querySelectorAll('.book-label')].map((l) => l.textContent)).toEqual(['Level', 'Range', 'Duration', 'Save']);
    expect(sheet.getByText(/A held breath of courage/)).toBeTruthy();
    expect(sheet.getByText('From your setting’s rules: Fen rules p. 9.')).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Close' }).textContent).toBe('✕');
  });

  it('shows the reversed form under its own sub-heading, with its own figures', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    expect(sheet.getByRole('heading', { name: 'Reversed: Make fear' })).toBeTruthy();
    const line = sheet.getByText((_, el) => !!el?.classList.contains('spell-sheet__reversed-facts'));
    expect(line.textContent).toBe('Range 30 ft');
  });

  // Purpose: the "To cast" Notice where the pack writes it, none where it does not. #1133 C-75 (Francis, 2026-12-19):
  // "Once cast, it leaves your memory." is off the Notice's face, behind an ⓘ at its end.
  it('says what casting needs in a Notice where the pack writes it, and leaves the Notice out where it does not', async () => {
    const user = await aldo({ castingNeeds: 'Speak and move your hands freely; see the target.' });
    const sheet = await openUnmakeFear(user);
    const notice = sheet.getByRole('note');
    expect(notice.textContent).toBe('To cast: Speak and move your hands freely; see the target. ⓘ');
    await user.click(within(notice).getByRole('button', { name: 'Once cast, it leaves your memory.' }));
    const once = await screen.findByRole('dialog', { name: 'Once cast' });
    expect(within(once).getByText('Once cast, it leaves your memory.')).toBeTruthy();
    await user.click(within(once).getByRole('button', { name: 'Got it' }));
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    const again = await openUnmakeFear(await aldo());
    expect(again.queryByRole('note')).toBeNull();
    expect(again.queryByText(/To cast/)).toBeNull();
  });
});

describe('Cast, which way, for a spell reversed at the cast (RC-7; mt-5, G-250)', () => {
  // Purpose: Cast on the row asks which way; the way chosen is cast once, the sheet closes, no toast shows, and the log's Undo gives the casting back.
  it('asks on the sheet, casts the way chosen once, with no toast, and the log’s Undo gives it back', async () => {
    const user = await aldo();
    await user.click((await level()).getByRole('button', { name: 'Cast Unmake fear' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Unmake fear' }));
    // Asking cast nothing yet.
    expect(world.tables.character_play[0]!.spells_cast).toEqual({});
    const ways = within(sheet.getByRole('group', { name: 'Cast which way' }));
    expect(ways.getAllByRole('button').map((b) => b.textContent)).toEqual(['Cast Unmake fear', 'Cast Make fear']);
    await user.click(ways.getByRole('button', { name: 'Cast Make fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByRole('dialog', { name: 'Unmake fear' })).toBeNull();
    expect(screen.queryByText('Make fear cast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, aldoAsUser, aldoCampaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({}));
  });

  // Purpose: the sheet's first button casts the normal way, with no toast.
  it('casts the normal way from the sheet’s first button, with no toast', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    await user.click(within(sheet.getByRole('group', { name: 'Cast which way' })).getByRole('button', { name: 'Cast Unmake fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByText('Unmake fear cast')).toBeNull();
  });

  // Purpose: where the class chooses the way when memorising, Cast on the row casts at once the normal way, asks nothing and shows no toast.
  it('casts at once from the row, the normal way, with no toast, where the class chooses the way when memorising', async () => {
    const user = await aldo({ reverseAt: 'memorise' });
    await user.click((await level()).getByRole('button', { name: 'Cast Unmake fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByText('Unmake fear cast')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    const sheet = await openUnmakeFear(user);
    expect(sheet.queryByRole('group', { name: 'Cast which way' })).toBeNull();
    expect(sheet.getByRole('button', { name: 'Cast Unmake fear' })).toBeTruthy();
  });
});

describe('Cast, which way, At hand (RC-7)', () => {
  it('asks which way from a pinned spell’s block, and casts the way chosen', async () => {
    const user = await aldo({}, { pins: [{ kind: 'spell', key: 'unmake-fear' }], tab: 'Player' });
    const block = within(await screen.findByRole('list', { name: 'Pinned spells' }));
    await user.click(block.getByRole('button', { name: 'Cast Unmake fear' }));
    const ways = within(await screen.findByRole('group', { name: 'Cast which way' }));
    expect(world.tables.character_play[0]!.spells_cast).toEqual({});
    await user.click(ways.getByRole('button', { name: 'Cast Make fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByText('Make fear cast')).toBeNull();
  });
});
