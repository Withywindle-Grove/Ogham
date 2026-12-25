// @vitest-environment jsdom
// Arcana and Divinity on the Magic tab (specs/magic-tab.md, MGT11, #2142; page 104, frames 104-E1 to E8 and Q12 to Q15,
// approved 2026-12-23 and 2026-12-24). Rendered on the stand-in database with the real commands: the pack is imported
// and attached as a GM does it, and the page is a player's session unless a test says otherwise. Invented names only
// (hard rule 2): the Fen Rules; Wenna, a Reed-reader (arcane) or a Lantern Warden (divine). Each test's purpose is its
// name, or the line over it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: make } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: make() };
});

let world: FakeWorld;
let me: string;
let gm: string;
let campaign: string;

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

const MENTOR = { id: 'mentor', name: 'Learn from a mentor', castingTypes: ['arcane'], icon: 'book-cover', button: 'Seek counsel', duration: { amount: 1, unit: 'week' }, costs: [{ amount: 'a favour' }], rules: { blocks: [{ p: 'A mentor teaches one spell.' }, { p: 'You write it in your book.' }] }, source: 'p. 30' };
const RESEARCH = { id: 'research', name: 'Research a spell', castingTypes: ['arcane', 'divine'], button: 'Research', duration: { amount: 3, unit: 'week' }, costs: [{ amount: { heron: 400 }, per: 'level' }], roll: { dice: 'd20', bands: [{ range: '8+', label: 'Found', result: 'The spell is yours.' }] }, blurb: 'Find a spell of your own.' };
const SECRETS = ['The vault under the mere', 'The drowned abbot listens'];
const HIDDEN = [
  { id: 'dig', name: 'Dig by night', castingTypes: ['arcane', 'divine'], progress: { secret: true, steps: [{ name: SECRETS[0] }] } },
  { id: 'plot', name: 'Whisper to the well', castingTypes: ['arcane', 'divine'], gmOnly: true, rules: SECRETS[1] },
];
const TURNING = { name: 'Send back the restless', note: 'Hold up the lantern and roll.', source: 'p. 19', uses: { count: 2, per: 'day' }, turning: { outcomes: ['sent back'] } };
const FLAME = { name: 'Steady flame', note: 'No wind puts out your lamp.', icon: 'moon', blurb: 'while the lamp burns', source: 'p. 20', uses: { count: 1, per: 'day' } };

/** Wenna's Magic tab, `kind` of caster, with the pack's `activities` and her class's `abilities`; `as` a player or the GM. */
async function magicTab(kind: 'arcane' | 'divine', { activities = [] as unknown[], abilities = [] as unknown[], options = [] as unknown[], spent = {} as Record<string, number>, as = 'player' as 'player' | 'gm' } = {}) {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  me = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const file = {
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
    rulesSets: [{ id: 'fen-rules', name: 'Fen rules', abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] }],
    classes: [
      {
        id: 'reed-reader',
        name: kind === 'arcane' ? 'Reed-reader' : 'Lantern Warden',
        spellcasting: { listId: 'fen-list', type: kind === 'arcane' ? 'book' : 'divine', castingType: kind, recover: kind === 'arcane' ? 'restAndStudy' : 'prayer' },
        abilities,
        progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [1] }],
      },
    ],
    hooks: [{ id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] }],
    spells: [{ id: 'glimmer', name: 'Glimmer', notes: 'A small green light.' }],
    spellLists: [{ id: 'fen-list', name: 'Fen spells', levels: [{ level: 1, spells: ['glimmer'] }] }],
    options,
    downtime: { activities },
  };
  world.signInAs(gm);
  const read = readPackJson(JSON.stringify(file));
  if (!read.ok) throw new Error(read.message);
  const asGm: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(createAppRegistry(), world.db, asGm, command, input);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId: campaign, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);

  const actor = world.addCharacter(campaign, 'Wenna Rook', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }], spell_book: ['glimmer'] });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }], spells_cast: {}, uses_spent: spent, ac_override: null, form_id: null, version: 1, rested_once: true });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'gm') {
    await openTab(user, 'Players');
    await user.click(await screen.findByRole('button', { name: /Wenna Rook’s magic/ }));
  } else await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const tile = (name: 'Arcana' | 'Divinity') => within(screen.getByRole('group', { name: 'Magic today' })).getByRole('button', { name });
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name });
/** The list's rows as a screen reader names them, in order. */
const rowsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>('.magic-list__open')].map((row) => row.textContent);
const events = () => world.tables.events.length;
const spentNow = () => world.tables.character_play[0]!.uses_spent;

describe('Arcana (104-E1 to E5)', () => {
  // Purpose: the list has the caster's activities with their time and cost; it has no title on the screen, no button of
  // its own but the ✕, no star and no embers.
  it('lists the caster’s activities, with no button and no embers', async () => {
    const user = await magicTab('arcane', { activities: [MENTOR, RESEARCH, { id: 'vigil', name: 'Keep a vigil', castingTypes: ['divine'] }] });
    await user.click(tile('Arcana'));
    const list = await dialog('Arcana');
    expect(rowsOf(list)).toEqual(['Learn from a mentor, 1 week, a favour', 'Research a spell, 3 weeks, 400 herons a level']);
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([...rowsOf(list), 'Close']);
    expect(list.querySelector('.embers, .pin-star, .dialog__title')).toBeNull();
  });

  // Purpose: a row opens the activity: its rule, its time, cost and roll, its results, its page, and one button in the
  // pack's word. The button says that downtime is not in the app yet, and stores nothing. Closing it shows the list.
  it('opens an activity, whose button says downtime is not in the app yet and stores nothing', async () => {
    const user = await magicTab('arcane', { activities: [MENTOR, RESEARCH] });
    await user.click(tile('Arcana'));
    await user.click(within(await dialog('Arcana')).getByRole('button', { name: /^Learn from a mentor/ }));
    const sheet = await dialog('Learn from a mentor');
    for (const words of ['A mentor teaches one spell.', 'You write it in your book.', 'Fen Rules, p. 30']) expect(within(sheet).getByText(words)).toBeTruthy();
    expect(sheet.textContent).toMatch(/A mentor teaches one spell\..*Time.*1 week.*Cost.*a favour.*You write it in your book\./);
    const before = [events(), structuredClone(world.tables.character_play)];
    await user.click(within(sheet).getByRole('button', { name: /^Seek counsel/ }));
    const said = (await screen.findByText('Downtime is not in the app yet.')).closest('[role="status"]')!;
    expect(said.textContent).toContain('Tell your GM what you want to do.');
    expect([events(), world.tables.character_play]).toEqual(before);
    // The first tap away closes what the button said, as every such pop-up.
    await user.click(document.body);
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Learn from a mentor' })).toBeNull());
    await user.click(within(await dialog('Arcana')).getByRole('button', { name: /^Research a spell/ }));
    const research = await dialog('Research a spell');
    expect(research.textContent).toMatch(/Roll.*d20/);
    expect(research.textContent).toContain('The spell is yours.');
    expect(within(research).getByRole('button', { name: /^Research/ })).toBeTruthy();
  });

  // Purpose: an activity marked as the GM's, or with secret steps, never reaches the player's device, so the list does
  // not name it, and nothing of it is in what the device read (hard rule 5).
  it('never shows a player what a pack keeps for the GM', async () => {
    const user = await magicTab('arcane', { activities: [MENTOR, ...HIDDEN] });
    await user.click(tile('Arcana'));
    expect(rowsOf(await dialog('Arcana'))).toHaveLength(1);
    const read = await loadCampaignPacksAndEntries(world.db, null, campaign);
    const seen = JSON.stringify(read);
    expect(seen).toContain('A mentor teaches one spell.');
    for (const secret of [...SECRETS, 'Dig by night', 'Whisper to the well']) expect(seen).not.toContain(secret);
  });

  it('leaves out an activity whose option is off', async () => {
    const user = await magicTab('arcane', {
      activities: [{ ...MENTOR, option: 'mentors=on' }, RESEARCH],
      options: [{ id: 'mentors', name: 'Mentors', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
    });
    await user.click(tile('Arcana'));
    expect(rowsOf(await dialog('Arcana'))).toEqual(['Research a spell, 3 weeks, 400 herons a level']);
  });

  it('says so when the setting gives nothing', async () => {
    const user = await magicTab('arcane');
    await user.click(tile('Arcana'));
    expect(within(await dialog('Arcana')).getByText('Nothing in Arcana yet.')).toBeTruthy();
  });

  // Purpose: an arcane caster who turns has both tiles: the activities stay in Arcana, and Divinity opens the turning.
  it('keeps the activities for an arcane caster who turns too', async () => {
    const user = await magicTab('arcane', { activities: [RESEARCH], abilities: [TURNING] });
    await user.click(tile('Divinity'));
    await user.click(within(await dialog(/^Send back the restless/)).getByRole('button', { name: 'Close' }));
    await user.click(tile('Arcana'));
    expect(rowsOf(await dialog('Arcana'))).toHaveLength(1);
  });
});

describe('Divinity (104-E6 to E8)', () => {
  // Purpose: the turning comes first, then the powers, then the activities; the turning and the powers have their star
  // before them and the activity has none; there are no embers.
  it('lists the turning, the powers, then the activities', async () => {
    const user = await magicTab('divine', { activities: [RESEARCH, MENTOR], abilities: [FLAME, TURNING, { name: 'Lamp craft', note: 'Trims wicks.' }] });
    await user.click(tile('Divinity'));
    const list = await dialog('Divinity');
    expect(rowsOf(list)).toEqual(['Send back the restless, Twice a day', 'Steady flame, Once a day, while the lamp burns', 'Research a spell, 3 weeks, 400 herons a level']);
    expect([...list.querySelectorAll('.magic-list__row')].map((row) => row.querySelector('.pin-star') !== null)).toEqual([true, true, false]);
    expect(list.querySelector('.embers')).toBeNull();
  });

  // Purpose: a link in a power's one line, or in an activity's length, shows its words and never its code (#2203).
  it('shows the words of a link in a row’s line', async () => {
    const user = await magicTab('divine', { activities: [{ ...RESEARCH, duration: '[[spell:glimmer|three weeks]]' }], abilities: [{ ...FLAME, blurb: 'while the [[item:lamp|lamp]] burns' }] });
    await user.click(tile('Divinity'));
    expect(rowsOf(await dialog('Divinity'))).toEqual(['Steady flame, Once a day, while the lamp burns', 'Research a spell, three weeks, 400 herons a level']);
  });

  // Purpose: Use in a power's pop-up spends one use and closes it, with no toast; the list stays; the Log's Undo gives
  // the use back.
  it('Use spends a power’s use, and the Log’s Undo gives it back', async () => {
    const user = await magicTab('divine', { abilities: [TURNING, FLAME] });
    await user.click(tile('Divinity'));
    await user.click(within(await dialog('Divinity')).getByRole('button', { name: /^Steady flame/ }));
    const power = await dialog('Steady flame, 1 of 1 left today');
    expect(within(power).getByText('No wind puts out your lamp.')).toBeTruthy();
    await user.click(within(power).getByRole('button', { name: 'Use Steady flame' }));
    await waitFor(() => expect(spentNow()).toEqual({ 'Steady flame': 1 }));
    expect(screen.queryByRole('dialog', { name: /^Steady flame/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(await dialog('Divinity')).toBeTruthy();
    expect((await undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.useAbility')).ok).toBe(true);
    expect(spentNow()).toEqual({});
  });

  it('with no use left, Use spends nothing and says why', async () => {
    const user = await magicTab('divine', { abilities: [TURNING, FLAME], spent: { 'Steady flame': 1 } });
    await user.click(tile('Divinity'));
    await user.click(within(await dialog('Divinity')).getByRole('button', { name: /^Steady flame/ }));
    const before = events();
    await user.click(within(await dialog('Steady flame, 0 of 1 left today')).getByRole('button', { name: 'Use Steady flame' }));
    const said = (await screen.findByText('No uses of Steady flame left.')).closest('[role="status"]')!;
    expect(said.textContent).toContain('They come back each day.');
    expect([events(), spentNow()]).toEqual([before, { 'Steady flame': 1 }]);
  });

  // Purpose: with one power and no activity a list would only be a tap more, so the tile opens the power, and its ✕
  // goes back to the page.
  it('opens the one power at once', async () => {
    const user = await magicTab('divine', { abilities: [FLAME] });
    await user.click(tile('Divinity'));
    await user.click(within(await dialog('Steady flame, 1 of 1 left today')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // Purpose: one activity alone is still a list: only a power opens at once.
  it('one activity alone is a list', async () => {
    const user = await magicTab('divine', { activities: [RESEARCH] });
    await user.click(tile('Divinity'));
    expect(rowsOf(await dialog('Divinity'))).toHaveLength(1);
  });

  it('says so when the class has nothing', async () => {
    const user = await magicTab('divine');
    await user.click(tile('Divinity'));
    expect(within(await dialog('Divinity')).getByText('Nothing in Divinity yet.')).toBeTruthy();
  });

  it('is the same list in the GM’s view of the character', async () => {
    const user = await magicTab('divine', { activities: [RESEARCH], abilities: [TURNING], as: 'gm' });
    await user.click(tile('Divinity'));
    expect(rowsOf(await dialog('Divinity'))).toEqual(['Send back the restless, Twice a day', 'Research a spell, 3 weeks, 400 herons a level']);
  });
});
