// @vitest-environment jsdom
// The one pop-up for a spell and a power (specs/magic-tab.md, MGT5, #2132; page 104, frames 104-B1, B2, G4, Q8 and A8).
// Invented names only (hard rule 2). Purposes:
//   1. The first row is the icon, the name and its embers; the embers' count is in the spoken name and not in words on
//      the screen. Under it Duration, Range and Save are a line each, then the text, then the source as the pack has it.
//   2. A reversible spell shows its reversed form under its own sub-heading, with that form's own figures and words.
//   3. A class whose pack says what casting needs shows "To cast" as a labelled line; without it there is no line.
//   4. A reversible spell chosen at the cast asks which way: Cast on its row opens the pop-up with two buttons, the
//      spell's own at the right, and the way chosen is cast once, with no toast; the log's Undo gives the casting back.
//   5. A reversible spell chosen when memorised casts at once from its row, the normal way, as before.
//   6. With none left Cast stays and says why.
//   7. A pinned reversible spell's Cast At hand asks which way on the same pop-up, which says the count in words there.
//   8. A power has the same pop-up with Use; a power with no limit has no embers and no Use.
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
import { PowerSheet, type CastingsLeft } from './SpellSheet.tsx';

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
 * twice and Marsh light once. `casting` adds to the class's `spellcasting` (its `castingNeeds`, its `reverseAt`),
 * `reversed` to Unmake fear's reversed form; `wayMemorised` readies Unmake fear its reversed way.
 */
async function aldo(casting: Record<string, unknown> = {}, { pins = [] as { kind: string; key: string }[], tab = 'Magic', reversed = {} as Record<string, unknown>, wayMemorised = false } = {}) {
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
    reversed: { name: 'Make fear', range: '30 ft', ...reversed },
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
      { spell: 'unmake-fear', level: 1, ...(wayMemorised ? { reversed: true } : {}) },
      { spell: 'unmake-fear', level: 1, ...(wayMemorised ? { reversed: true } : {}) },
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

const level = async () => within(await screen.findByRole('region', { name: 'Spells' }));

async function openUnmakeFear(user: ReturnType<typeof userEvent.setup>) {
  await user.click((await level()).getByRole('button', { name: /^Unmake fear, \d of 2 left/ }));
  return within(await screen.findByRole('dialog', { name: /^Unmake fear, \d of 2 left today$/ }));
}

/** The pop-up's labelled lines from its top ("Range 60 ft"), the reversed form's and To cast with them. */
const linesOf = (sheet: Pick<typeof screen, 'getAllByText'>) => sheet.getAllByText((_, el) => !!el?.classList.contains('cast-sheet__fact')).map((l) => l.textContent);
/** Its foot's buttons from the left: their words, and which are the accent. */
const footOf = (dialog: HTMLElement) => [...dialog.querySelectorAll('.thing-popup__foot button')].map((b) => [b.textContent, b.className.includes('primary')]);

describe('the spell’s pop-up (104-B1)', () => {
  // Purpose: the first row has the name with its embers right after it; the count is spoken, never written.
  it('draws the embers beside the name, their count in the spoken name only', async () => {
    const user = await aldo();
    await openUnmakeFear(user);
    const dialog = screen.getByRole('dialog', { name: 'Unmake fear, 2 of 2 left today' });
    const heading = within(dialog).getByRole('heading', { level: 2 });
    expect(heading.querySelectorAll('.embers--divine .embers__ember')).toHaveLength(2);
    const onScreen = dialog.cloneNode(true) as HTMLElement;
    onScreen.querySelectorAll('.visually-hidden').forEach((el) => el.remove());
    expect(onScreen.textContent).not.toMatch(/left today/);
    expect(footOf(dialog)).toEqual([
      ['Make fear', false],
      ['Unmake fear', false],
    ]);
  });

  // Purpose: Duration, Range and Save are a line each, in that order, with no level and no kind of caster.
  it('reads a line for each fact, the description, the source as the pack has it and a plain ✕', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    expect(linesOf(sheet)).toEqual(['Duration 1 turn', 'Range 60 ft', 'Save spells', 'Range 30 ft']);
    expect(sheet.queryByText(/Level 1|divine/)).toBeNull();
    expect(sheet.getByText(/A held breath of courage/)).toBeTruthy();
    expect(sheet.getByText('Fen rules p. 9')).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Close' }).textContent).toBe('✕');
  });

  it('shows the reversed form under its own sub-heading, with its own figures', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    const heading = sheet.getByRole('heading', { name: 'Reversed: Make fear' });
    expect(heading.nextElementSibling?.textContent).toBe('Range 30 ft');
  });

  // Purpose (#1293): a reversed form with words of its own shows them under its sub-heading, after the spell's own; a
  // text keyed by class reads this class's.
  it('shows the reversed form’s own words, those of the character’s class', async () => {
    const user = await aldo({}, { reversed: { text: { 'lantern-warden': 'A cold hush falls. Each foe in range flees.', 'ash-priest': 'Never seen here.' } } });
    const sheet = await openUnmakeFear(user);
    const heading = sheet.getByRole('heading', { name: 'Reversed: Make fear' });
    const words = sheet.getByText('A cold hush falls. Each foe in range flees.');
    expect(heading.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet.getByText(/A held breath of courage/).compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet.queryByText('Never seen here.')).toBeNull();
  });

  // Purpose (#1293): memorised the reversed way, the pop-up reads that way first: its figures and words, then the
  // spell's own form under its name.
  it('puts the reversed form’s words first where the spell is memorised that way', async () => {
    const user = await aldo({ reverseAt: 'memorise' }, { wayMemorised: true, reversed: { text: 'A cold hush falls.' } });
    await user.click((await level()).getByRole('button', { name: /^Unmake fear/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Make fear, 2 of 2 left today' });
    const sheet = within(dialog);
    expect(linesOf(sheet)).toEqual(['Range 30 ft', 'Duration 1 turn', 'Range 60 ft', 'Save spells']);
    const own = sheet.getByRole('heading', { name: 'Unmake fear' });
    expect(sheet.getByText('A cold hush falls.').compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(own.compareDocumentPosition(sheet.getByText(/A held breath of courage/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(footOf(dialog)).toEqual([['Cast', true]]);
  });

  // Purpose: "To cast" is a labelled line where the pack writes it, none where it does not. #1133 C-75 (Francis,
  // 2026-12-19): "Once cast, it leaves your memory." is off the line's face, behind an ⓘ at its end.
  it('says what casting needs in a labelled line where the pack writes it, and leaves the line out where it does not', async () => {
    const user = await aldo({ castingNeeds: 'Speak and move your hands freely; see the target.' });
    const sheet = await openUnmakeFear(user);
    expect(linesOf(sheet)).toContain('To cast Speak and move your hands freely; see the target. ⓘ');
    await user.click(sheet.getByRole('button', { name: 'Once cast, it leaves your memory.' }));
    const once = await screen.findByRole('dialog', { name: 'Once cast' });
    expect(within(once).getByText('Once cast, it leaves your memory.')).toBeTruthy();
    await user.click(within(once).getByRole('button', { name: 'Close' }));
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    const again = await openUnmakeFear(await aldo());
    expect(again.queryByText(/To cast/)).toBeNull();
  });

  // Purpose: with no casting left Cast stays in the pop-up; a tap casts nothing and says why (hard rule 10).
  it('keeps Cast with none left, and says why', async () => {
    const user = await aldo();
    await user.click((await level()).getByRole('button', { name: 'Cast Marsh light' }));
    await user.click(await (await level()).findByRole('button', { name: /^Marsh light, 0 of 1 left today/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Marsh light, 0 of 1 left today' });
    expect(dialog.querySelectorAll('.dialog__title .embers__spent')).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Cast Marsh light' }));
    const why = (await screen.findByText("Can't cast Marsh light")).closest('[role="status"]')!;
    expect(why.textContent).toBe("Can't cast Marsh lightNone left today. It comes back after a night’s rest.");
    expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:marsh-light': 1 });
  });
});

describe('Cast, which way, for a spell reversed at the cast (104-B2; mt-5, G-250)', () => {
  // Purpose: Cast on the row asks which way; the way chosen is cast once, the pop-up closes, no toast shows, and the log's Undo gives the casting back.
  it('asks on the pop-up, casts the way chosen once, with no toast, and the log’s Undo gives it back', async () => {
    const user = await aldo();
    await user.click((await level()).getByRole('button', { name: 'Cast Unmake fear' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unmake fear, 2 of 2 left today' });
    // Asking cast nothing yet.
    expect(world.tables.character_play[0]!.spells_cast).toEqual({});
    await user.click(within(dialog).getByRole('button', { name: 'Cast Make fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByRole('dialog', { name: /^Unmake fear/ })).toBeNull();
    expect(screen.queryByText('Make fear cast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, aldoAsUser, aldoCampaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({}));
  });

  // Purpose: the pop-up's right-hand button casts the normal way, with no toast.
  it('casts the normal way from the right-hand button, with no toast', async () => {
    const user = await aldo();
    const sheet = await openUnmakeFear(user);
    await user.click(sheet.getByRole('button', { name: 'Cast Unmake fear' }));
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
    await openUnmakeFear(user);
    expect(footOf(screen.getByRole('dialog', { name: /^Unmake fear/ }))).toEqual([['Cast', true]]);
  });
});

describe('Cast, which way, At hand (RC-7; 99-P19)', () => {
  // Purpose: the Player tab's pop-up is the same one, but it still writes the count in words (question 6 of the spec).
  it('asks which way from a pinned spell’s block, says the count in words, and casts the way chosen', async () => {
    const user = await aldo({}, { pins: [{ kind: 'spell', key: 'unmake-fear' }], tab: 'Player' });
    const block = within(await screen.findByRole('list', { name: 'Pinned spells' }));
    await user.click(block.getByRole('button', { name: 'Cast Unmake fear' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Unmake fear' }));
    expect(sheet.getByText('2 of 2 left today')).toBeTruthy();
    expect(world.tables.character_play[0]!.spells_cast).toEqual({});
    await user.click(sheet.getByRole('button', { name: 'Cast Make fear' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:unmake-fear': 1 }));
    expect(screen.queryByText('Make fear cast')).toBeNull();
  });
});

describe('a power’s pop-up (104-A8)', () => {
  const FEN_SIGHT = { name: 'Fen sight', icon: 'sun' as const, facts: [{ label: 'Range', text: '60 ft' }], blocks: [{ kind: 'p' as const, lead: '', text: 'You see through still water.' }], source: 'Fen rules p. 3' };
  function open(uses: CastingsLeft | null) {
    const onUse = vi.fn();
    render(<PowerSheet power={FEN_SIGHT} uses={uses} onUse={onUse} onClose={() => undefined} />);
    return { onUse, dialog: screen.getByRole('dialog') };
  }

  // Purpose: a power with uses has the spell's pop-up: its embers beside the name, its line, its words, and Use.
  it('has embers, its words and Use', async () => {
    const { onUse, dialog } = open({ left: 1, times: 3 });
    expect(dialog.getAttribute('aria-label')).toBe('Fen sight, 1 of 3 left today');
    expect(dialog.querySelectorAll('.dialog__title .embers--plain .embers__ember')).toHaveLength(1);
    expect(dialog.querySelectorAll('.dialog__title .embers--plain .embers__spent')).toHaveLength(2);
    expect(linesOf(within(dialog))).toEqual(['Range 60 ft']);
    expect(within(dialog).getByText('You see through still water.')).toBeTruthy();
    expect(footOf(dialog)).toEqual([['Use', true]]);
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Use Fen sight' }));
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  // Purpose: with none left Use stays a button that answers a tap; its caller says why.
  it('keeps Use with none left', async () => {
    const { onUse, dialog } = open({ left: 0, times: 1 });
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Use Fen sight' }));
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  // Purpose: a power with no limit is only to read: no embers, no count spoken, no Use.
  it('has no embers and no Use where the power has no limit', () => {
    const { dialog } = open(null);
    expect(dialog.getAttribute('aria-label')).toBe('Fen sight');
    expect(dialog.querySelector('.embers')).toBeNull();
    expect(footOf(dialog)).toEqual([]);
  });
});
