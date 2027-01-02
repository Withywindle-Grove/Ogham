// @vitest-environment jsdom
// The Magic tab of a class with powers and no spell slots (specs/magic-tab.md, MGT6, #1998; mgt-66; page 104, frames
// 104-A8 and 104-Q17, approved 2026-12-24), and the Arcana tile of a class with its own kind of magic (Francis, 25 Dec
// 2026). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): Sedge, a Marsh
// keeper with powers from the Moss knacks; a lamp is that class's own kind of magic. Purposes stand over each test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { readDowntime } from '../modules/library/packDowntime.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openSections, openTab } from '../testing/playerTabs.ts';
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

const POWERS = { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: 1, count: 5 }] } };
const COUNSEL = { id: 'counsel', name: 'Ask the old lamps', button: 'Ask' };

interface Table {
  /** The class's `spellcasting`; null for a class with no magic. */
  casting?: Record<string, unknown> | null;
  slots?: number[];
  /** The class turns from level 1. */
  turns?: boolean;
  /** The pack's downtime activities, as its import keeps them. */
  activities?: Record<string, unknown>[];
  cast?: Record<string, number>;
  as?: 'player' | 'gm';
  /** A power's `usage` in place of its own, by its id. */
  usage?: Record<string, unknown>;
  /** The spell book, in place of the five moss knacks. */
  book?: string[];
  /** The powers pinned to the Player tab. */
  pins?: string[];
  /** Whom Still as a heron may go on, in place of its own words. */
  targets?: string;
}

/** Sedge, a level 2 Marsh keeper, in the campaign as its player or its GM opens it. */
async function sedge({ casting = POWERS, slots = [], turns = false, activities = [], cast = {}, as = 'player', usage = {}, pins = [], targets, book = ['call-the-eels', 'read-the-mud', 'still-as-a-heron', 'reed-breath', 'tide-call'] }: Table = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { $downtime: readDowntime({ activities }).downtime ?? {} } });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] });
  entry('class', 'marsh-keeper', 'Marsh keeper', {
    ...(casting ? { spellcasting: casting } : {}),
    ...(turns ? { abilities: [{ name: 'Send back the restless', note: 'Roll d20.', turningTableId: 'sending', turning: { outcomes: ['sent back'] } }] } : {}),
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: slots }],
  });
  entry('table', 'sending', 'Sending back the restless', { kind: 'matrix', columns: ['1 HD'], rows: [{ level: '1+', results: ['7'] }] });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('option', 'lamp-lore', 'Lamp lore', { ruleKey: 'lamp-lore', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] });
  entry('condition', 'heron-still', 'Heron-still', {});
  entry('spellList', 'moss-knacks', 'Moss knacks', { levels: [{ level: 1, spells: ['call-the-eels', 'read-the-mud', 'still-as-a-heron', 'reed-breath', 'tide-call'] }], levelNames: { '1': { one: 'moss knack', many: 'moss knacks' } } });
  entry('spell', 'call-the-eels', 'Call the eels', { icon: 'eel', usage: { times: 2, per: 'day' }, duration: '1 turn', range: '60 paces', notes: 'The eels of the water come to your hand.' });
  entry('spell', 'read-the-mud', 'Read the mud', { duration: 'At once', notes: 'You know who walked here.' });
  entry('spell', 'still-as-a-heron', 'Still as a heron', { usage: { times: 1, per: 'rest' }, conditionId: 'heron-still', targets: targets ?? { text: 'a friend', mayIncludeCaster: true }, notes: 'Nobody sees you.' });
  entry('spell', 'reed-breath', 'Reed breath', { usage: { times: 1, per: 'week' }, notes: 'You breathe through a reed.' });
  entry('spell', 'tide-call', 'Tide call', { usage: { per: 'day', byLevel: [{ level: 3, times: 1 }] }, notes: 'The tide comes early.' });
  entry('spellList', 'eel-runes', 'Eel runes', { levels: [{ level: 1, spells: ['rune-of-the-knot'] }, { level: 2, spells: ['rune-of-salt'] }, { level: 3, spells: ['rune-of-tides'] }], levelNames: { '1': { one: 'lesser rune', many: 'lesser runes' } } });
  entry('spellList', 'reed-charms', 'Reed charms', { levels: [{ level: 1, spells: ['reed-whisper'] }] });
  entry('spell', 'rune-of-the-knot', 'Rune of the knot', { duration: '1 hour', notes: 'A rope holds.' });
  entry('spell', 'rune-of-salt', 'Rune of salt', { usage: { times: 1, per: 'day', text: 'Once a season.' }, notes: 'The water keeps nothing.' });
  entry('spell', 'rune-of-tides', 'Rune of tides', { notes: 'The tide waits.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { notes: 'A reed speaks.' });
  for (const [id, own] of Object.entries(usage)) (world.tables.library_entries.find((e) => e.id === `entry-${id}`)!.data as Record<string, unknown>).usage = own;
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 2,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'marsh-keeper', level: 2, xp: 0 }],
    spell_book: casting ? book : [],
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], chosen: null, spells_cast: cast, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: false, pins: pins.map((key) => ({ kind: 'spell', key })) });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

/** Sedge's Magic tab, open. */
async function magicTab(table: Table = {}) {
  const user = await sedge(table);
  if (table.as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Sedge’s magic' }));
  } else await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const tileNames = () => within(screen.getByRole('group', { name: 'Magic today' })).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
const list = () => within(screen.getByRole('region', { name: 'Spells' }));
const rowNames = () => list().getAllByRole('listitem').map((li) => li.querySelector('.prepared-spell__open')!.getAttribute('aria-label'));
const use = (name: string) => list().getByRole('button', { name: `Use ${name}` });
const embers = () => [document.querySelectorAll('.prepared-spells .embers__ember').length, document.querySelectorAll('.prepared-spells .embers__spent').length];
const castsStored = () => world.tables.character_play[0]!.spells_cast;
/** The small pop-up from the tapped button, whole. */
const said = async (words: string) => (await screen.findByText(words)).closest('[role="status"]')!.textContent;

describe('the tab of a class with powers and no slots (104-A8, Q17)', () => {
  // Purpose: the portrait and Spellcasting alone, then the powers in the order picked, each with its list, its uses and
  // its facts; one of a later level does not show, and nothing of a caster's page does.
  it('the portrait, Spellcasting and the powers as rows', async () => {
    await magicTab();
    expect(tileNames()).toEqual(['Sedge, open the Player tab', 'Spellcasting']);
    expect(rowNames()).toEqual([
      'Call the eels, 2 of 2 left today, Moss knack, twice a day, 1 turn, 60 paces',
      'Read the mud, Moss knack, at will, At once',
      'Still as a heron, 1 of 1 left today, Moss knack, once a rest',
      'Reed breath, 1 of 1 left today, Moss knack, once a week',
    ]);
    expect(screen.queryByText('Nothing ready')).toBeNull();
    expect(screen.queryByRole('group', { name: 'More magic' })).toBeNull();
  });

  // Purpose: a power with no limit has no embers and no Use, on its row and in its pop-up.
  it('no limit: no embers and no Use', async () => {
    const user = await magicTab();
    expect(list().queryByRole('button', { name: 'Use Read the mud' })).toBeNull();
    await user.click(list().getByRole('button', { name: /^Read the mud/ }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Read the mud/ }));
    expect(sheet.getByText('You know who walked here.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^Use/ })).toBeNull();
  });

  // Purpose (#2520): a limit in the book's words stands in its row as the book says it, in the place of "at will", with no
  // embers and no Use when the pack gives no count; beside a count it stands in the count's words, and the count works. A
  // power for which the pack writes no limit still says "at will".
  it("a limit in the book's words", async () => {
    const user = await magicTab({ usage: { 'read-the-mud': { text: 'Once per track.' }, 'call-the-eels': { times: 2, per: 'day', text: 'Twice between dawn and dusk' }, 'reed-breath': undefined } });
    expect(rowNames()).toEqual([
      'Call the eels, 2 of 2 left today, Moss knack, Twice between dawn and dusk, 1 turn, 60 paces',
      'Read the mud, Moss knack, Once per track, At once',
      'Still as a heron, 1 of 1 left today, Moss knack, once a rest',
      'Reed breath, Moss knack, at will',
    ]);
    expect(list().queryByRole('button', { name: 'Use Read the mud' })).toBeNull();
    expect(embers()).toEqual([3, 0]);
    await user.click(use('Call the eels'));
    await waitFor(() => expect(castsStored()).toEqual({ '1:call-the-eels': 1 }));
  });

  const DAILY = { ...POWERS, known: { ...POWERS.known, usesPerDay: 3 } };
  const ALWAYS = { 'read-the-mud': { text: 'Permanent (always active)' } };

  // Purpose (#2661): where the class gives a count, a power with words alone says its words, with no embers and no Use, in
  // its row and in its pop-up; a power with no usage of its own keeps the class's count and its Use.
  it("words alone win over the class's count: nothing to use", async () => {
    const user = await magicTab({ casting: DAILY, usage: { ...ALWAYS, 'reed-breath': undefined } });
    expect([rowNames()[1], rowNames()[3]]).toEqual(['Read the mud, Moss knack, Permanent (always active), At once', 'Reed breath, 3 of 3 left today, Moss knack, 3 times a day']);
    expect(use('Reed breath')).toBeTruthy();
    expect(list().queryByRole('button', { name: 'Use Read the mud' })).toBeNull();
    await user.click(list().getByRole('button', { name: /^Read the mud/ }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Read the mud/ }));
    expect(sheet.queryByRole('button', { name: /^Use/ })).toBeNull();
  });

  // Purpose (#2520, #2661): a pinned power with its limit in words alone is a row to read: its words, and no Cast in the row
  // or in its pop-up. One for which the pack writes no limit says "At will" and keeps its Cast.
  it('a pinned power with words alone has no Cast', async () => {
    const user = await sedge({ usage: { ...ALWAYS, 'reed-breath': undefined }, pins: ['read-the-mud', 'reed-breath'] });
    const open = await screen.findByRole('button', { name: /^Read the mud/ });
    const line = open.closest('.hand-row')!.textContent;
    expect(line).toContain('Permanent (always active)');
    expect(line).not.toContain('At will');
    expect(screen.getByRole('button', { name: 'Cast Reed breath' }).closest('.hand-row')!.textContent).toContain('At will');
    expect(screen.queryByRole('button', { name: 'Cast Read the mud' })).toBeNull();
    await user.click(open);
    const sheet = within(await screen.findByRole('dialog', { name: /^Read the mud/ }));
    expect(sheet.getByText('You know who walked here.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^Cast/ })).toBeNull();
  });

  // Purpose (#2661): the pin of a power stays where the class gives a count, without its Cast; a pinned power with words
  // beside a count of its own keeps the count and its Cast.
  it("pinned, where the class gives a count: words alone have no Cast, words beside a count keep it", async () => {
    await sedge({ casting: DAILY, usage: { ...ALWAYS, 'call-the-eels': { times: 2, per: 'day', text: 'Twice between dawn and dusk' } }, pins: ['read-the-mud', 'call-the-eels'] });
    expect((await screen.findByRole('button', { name: /^Read the mud/ })).closest('.hand-row')!.textContent).toContain('Permanent (always active)');
    expect(screen.queryByRole('button', { name: 'Cast Read the mud' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cast Call the eels' })).toBeTruthy();
  });

  // Purpose: Use spends one use at once, with no question and no toast; with none left the row is grey and Use says why,
  // on the row and in the pop-up, and spends nothing.
  it('Use spends one use; with none left it says why', async () => {
    const user = await magicTab();
    expect(embers()).toEqual([4, 0]);
    await user.click(use('Call the eels'));
    await waitFor(() => expect(castsStored()).toEqual({ '1:call-the-eels': 1 }));
    await waitFor(() => expect(embers()).toEqual([3, 1]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(list().getByRole('button', { name: /^Call the eels/ }));
    await user.click(within(await screen.findByRole('dialog', { name: /^Call the eels/ })).getByRole('button', { name: /^Use/ }));
    await waitFor(() => expect(embers()).toEqual([2, 2]));
    expect(use('Call the eels').getAttribute('aria-disabled')).toBe('true');
    await user.click(use('Call the eels'));
    expect(await said('None left today.')).toBe('None left today.It comes back after a night’s rest.');
    await user.click(document.body);
    await user.click(list().getByRole('button', { name: /^Call the eels/ }));
    await user.click(within(await screen.findByRole('dialog', { name: /^Call the eels/ })).getByRole('button', { name: /^Use/ }));
    expect(await said("Can't use Call the eels")).toBe("Can't use Call the eelsNone left today. It comes back after a night’s rest.");
    expect(castsStored()).toEqual({ '1:call-the-eels': 2 });
  });

  // Purpose: a power that comes back each week never says that a night's rest brings it back.
  it('none left of a weekly power: it comes back each week', async () => {
    const user = await magicTab({ cast: { '1:reed-breath': 1 } });
    await user.click(use('Reed breath'));
    expect(await said('None left.')).toBe('None left.It comes back each week.');
  });

  const statuses = () => world.tables.character_statuses.filter((s) => !s.undone).map((s) => s.name);

  // Purpose: Use of a power that puts a status on someone asks who, as on the Player tab (#2691): nothing is spent before
  // the answer, the use and the status are one change, and one Undo takes back both.
  it('a power whose pack names a status: Use asks who, and one Undo takes back the use and the status', async () => {
    const user = await magicTab();
    await user.click(use('Still as a heron'));
    const ask = within(await screen.findByRole('dialog', { name: 'Still as a heron' }));
    await user.click(within(await ask.findByRole('list', { name: 'Who it goes on' })).getByRole('button', { name: 'Sedge' }));
    expect(castsStored()).toEqual({});
    await user.click(ask.getByRole('button', { name: /^Cast / }));
    await waitFor(() => expect(castsStored()).toEqual({ '1:still-as-a-heron': 1 }));
    expect(statuses()).toEqual(['Heron-still']);
    const { campaign_id: campaign, owner_user_id: sam } = world.tables.actors[0] as { campaign_id: string; owner_user_id: string };
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } }, campaign, 'character.castSpell')).ok).toBe(true);
    expect(castsStored()).toEqual({});
    expect(statuses()).toEqual([]);
  });

  // Purpose: the same power sends the same change from the Magic tab and from its pin on the Player tab.
  it('sends the same from the Player tab', async () => {
    const user = await sedge({ pins: ['still-as-a-heron'] });
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Cast Still as a heron' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Still as a heron' }));
    await user.click(within(await ask.findByRole('list', { name: 'Who it goes on' })).getByRole('button', { name: 'Sedge' }));
    await user.click(ask.getByRole('button', { name: /^Cast / }));
    await waitFor(() => expect(castsStored()).toEqual({ '1:still-as-a-heron': 1 }));
    expect(statuses()).toEqual(['Heron-still']);
  });

  // Purpose: a power on the user alone asks nobody, and its status goes on the user.
  it('a power on the user alone does not ask', async () => {
    const user = await magicTab({ targets: 'self' });
    await user.click(use('Still as a heron'));
    await waitFor(() => expect(statuses()).toEqual(['Heron-still']));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(castsStored()).toEqual({ '1:still-as-a-heron': 1 });
  });

  // Purpose: the GM opens the same page from Players, and Use works there.
  it('the GM’s view is the same page', async () => {
    const user = await magicTab({ as: 'gm' });
    expect(tileNames()).toEqual(['Sedge, open the Player tab', 'Spellcasting']);
    await user.click(use('Call the eels'));
    await waitFor(() => expect(castsStored()).toEqual({ '1:call-the-eels': 1 }));
  });
});

describe('the runes of the class’s second list, under its powers (#2521; 104-A8)', () => {
  const RUNES = { ...POWERS, runesListId: 'eel-runes' };
  const held = ['rune-of-tides', 'rune-of-the-knot', 'read-the-mud', 'rune-of-salt', 'reed-whisper'];

  // Purpose: each rune held is a row under the class's powers, by the list's level, with the rune list's own word for it
  // (the list's name where it names no level) and its limit in the book's words; one with a count in the pack has no
  // embers and no Use, one with no words never says "at will", and a spell of a third list has no row.
  it('rows by level, to read', async () => {
    await magicTab({ casting: RUNES, book: held });
    expect(rowNames()).toEqual(['Read the mud, Moss knack, at will, At once', 'Rune of the knot, Lesser rune, 1 hour', 'Rune of salt, Eel runes, Once a season', 'Rune of tides, Eel runes']);
    expect(list().queryByRole('button', { name: /^(Use|Cast) / })).toBeNull();
    expect(embers()).toEqual([0, 0]);
    expect(document.querySelector('.prepared-spell--blocked')).toBeNull();
    expect(tileNames()).toEqual(['Sedge, open the Player tab', 'Spellcasting']);
  });

  // Purpose: a tap opens the rune with the book's words and no Use, and its star pins it.
  it('a tap opens it, and the star pins it', async () => {
    const user = await magicTab({ casting: RUNES, book: held });
    await user.click(list().getByRole('button', { name: /^Rune of salt/ }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Rune of salt/ }));
    expect(sheet.getByText('The water keeps nothing.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^(Use|Cast)/ })).toBeNull();
    await user.click(sheet.getByRole('button', { name: /pin/i }));
    await waitFor(() => expect(world.tables.character_play[0]!.pins).toEqual([{ kind: 'spell', key: 'rune-of-salt' }]));
  });

  // Purpose: a pinned rune on the Player tab opens to read and offers no Cast, in its row and in its pop-up; it says its
  // limit in the book's words, or nothing, never "At will".
  it('pinned: a row to read, with no Cast', async () => {
    const user = await sedge({ casting: RUNES, book: held, pins: ['rune-of-salt', 'rune-of-tides'] });
    const row = async (name: RegExp) => (await screen.findByRole('button', { name })).closest('.hand-row')!;
    expect((await row(/^Rune of salt/)).textContent).toContain('Once a season');
    expect((await row(/^Rune of tides/)).textContent).not.toMatch(/at will|ready/i);
    expect(screen.queryByRole('button', { name: /^Cast Rune/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Rune of salt/ }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Rune of salt/ }));
    expect(sheet.queryByRole('button', { name: /^Cast/ })).toBeNull();
  });

  const LATER = { ...RUNES, known: { ...POWERS.known, byLevel: [{ level: 5, count: 1 }] } };

  // Purpose: where the class's picks start later, one who holds a rune has the tab, as its player and as the GM opens it.
  it.each(['player', 'gm'] as const)('the first power is a rune: the tab, for the %s', async (as) => {
    await magicTab({ casting: LATER, book: ['rune-of-the-knot'], as });
    expect(rowNames()).toEqual(['Rune of the knot, Lesser rune, 1 hour']);
    expect(screen.queryByText('Nothing ready')).toBeNull();
  });

  // Purpose: one who holds no rune yet has no tab, so nobody opens a page that says "Nothing ready".
  it('no rune and no pick yet: no tab', async () => {
    const user = await sedge({ casting: LATER, book: [] });
    const sections = await openSections(user);
    expect(await sections.findByRole('button', { name: /^Player/ })).toBeTruthy();
    expect(sections.queryByRole('button', { name: /^Magic/ })).toBeNull();
  });
});

describe('Arcana for a class with its own kind of magic (Francis, 25 Dec 2026)', () => {
  const LAMP = { ...POWERS, castingType: 'lamp' };

  // Purpose: an activity named by the class's own word, or by the class, gives the tile before Spellcasting, and the tile
  // opens a pop-up with that activity.
  it.each([
    ['by its word', { castingTypes: ['lamp'] }],
    ['by the class', { classes: ['marsh-keeper'] }],
  ])('an activity %s: the tile, and what it opens', async (_, whose) => {
    const user = await magicTab({ casting: LAMP, activities: [{ ...COUNSEL, ...whose }] });
    expect(tileNames().slice(1)).toEqual(['Arcana', 'Spellcasting']);
    await user.click(screen.getByRole('button', { name: 'Arcana' }));
    expect(await within(await screen.findByRole('dialog', { name: 'Arcana' })).findByText('Ask the old lamps')).toBeTruthy();
  });

  // Purpose: with no activity for the class there is no tile: none in the pack, one for another kind of magic, one whose
  // option is off, and one the pack keeps for the GM, of which nothing reaches the player's page.
  it.each([
    ['none', []],
    ['another kind’s', [{ ...COUNSEL, castingTypes: ['arcane'] }]],
    ['one whose option is off', [{ ...COUNSEL, castingTypes: ['lamp'], option: 'lamp-lore=on' }]],
    ['one kept for the GM', [{ ...COUNSEL, castingTypes: ['lamp'], gmOnly: true }]],
  ])('no tile: %s', async (_, activities) => {
    await magicTab({ casting: LAMP, activities });
    expect(tileNames().slice(1)).toEqual(['Spellcasting']);
    expect(document.body.textContent).not.toContain('Ask the old lamps');
  });

  // Purpose: where such a class turns, Divinity holds the turning and the activities, and there is no Arcana.
  it('one that turns: Divinity holds the activities', async () => {
    const user = await magicTab({ casting: LAMP, turns: true, activities: [{ ...COUNSEL, castingTypes: ['lamp'] }] });
    expect(tileNames().slice(1)).toEqual(['Divinity', 'Spellcasting']);
    await user.click(screen.getByRole('button', { name: 'Divinity' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Divinity' }));
    expect(await sheet.findByText('Ask the old lamps')).toBeTruthy();
    expect(sheet.getByText('Send back the restless')).toBeTruthy();
  });

  // Purpose: an activity alone gives a class with no magic no Magic tab.
  it('a class with no magic gets no tab from an activity', async () => {
    const user = await sedge({ casting: null, activities: [{ ...COUNSEL, classes: ['marsh-keeper'] }] });
    const sections = await openSections(user);
    expect(await sections.findByRole('button', { name: /^Player/ })).toBeTruthy();
    expect(sections.queryByRole('button', { name: /^Magic/ })).toBeNull();
  });
});
