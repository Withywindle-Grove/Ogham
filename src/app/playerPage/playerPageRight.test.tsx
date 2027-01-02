// @vitest-environment jsdom
// The new Player tab's right (#1837; page 99, 99-P3 to P7, P32, P33), on the app's own page, as a player and the GM use
// it. Its layout at each width is tests/layout/playerPageRight.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { LATER_ABILITY } from '../../testing/layoutP1Books.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../../testing/layoutP1Character.ts';
import { addPinned, PAGE_GM_RULE, PAGE_RULE, type PinnedFlag } from '../../testing/layoutPlayerPage.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { PinnableBook } from './PinnableBook.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A landscape tablet.
  window.matchMedia = ((query: string) => {
    const matches = /min-width/.test(query) && !/max-|not all/.test(query);
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function open({ head = 'four', pinned, as = 'sam', change }: { head?: P1Head; pinned?: PinnedFlag; as?: 'sam' | 'gm'; change?: () => void } = {}) {
  brannoch = await addP1Character(world, { gm, sam, fenPack, head });
  change?.();
  if (pinned) addPinned(world, { actor: brannoch, flag: pinned });
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('button', { name: 'Character' });
  return user;
}

const tile = (name: string) => screen.getByRole('button', { name });
const FIRST_NAME = 'Brannoch';

describe('what is pinned at the right (99-P4)', () => {
  // Purpose: the star line and the tiles stand in the player's order, with each kind's words; what belongs at the left
  // and what the GM keeps is not among them, nor anywhere on the page.
  it('shows the star line, then each pin with its words', async () => {
    await open({ head: 'skills', pinned: '1' });
    const line = await screen.findByRole('heading', { name: 'Pinned' });
    const tiles = line.nextElementSibling!;
    expect(within(tiles as HTMLElement).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Climb, 35%', 'Hark, 6 or more on d6, 4+ when wading', 'Oath of light', PAGE_RULE]);
    // The detail stands at the foot of the left, under the level and the load (Francis, 29 Dec 2026).
    const details = screen.getByRole('region', { name: 'Pinned details' });
    expect(within(details).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Languages, Reedish, Common']);
    const [leftColumn, rightColumn] = document.querySelectorAll('.player-page__columns > .player-page__column');
    expect(leftColumn!.contains(details)).toBe(true);
    expect(details.previousElementSibling ?? details.parentElement!.previousElementSibling).toBe(leftColumn!.querySelector('.player-page__foot'));
    expect(rightColumn!.contains(line)).toBe(true);
    expect(document.body.textContent).not.toContain(PAGE_GM_RULE);
  });

  // Purpose: with nothing pinned there is no line and no empty box, only the three tiles (99-P3).
  it('shows no star line with nothing pinned', async () => {
    await open();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).toBeNull();
    expect(document.querySelector('.pinned-tiles')).toBeNull();
  });

  // Purpose: a tap opens the book at the thing itself: a skill, an ability, a detail and a rule each at its page.
  it('opens each pinned thing', async () => {
    const user = await open({ head: 'skills', pinned: '1' });
    for (const [name, dialog, page] of [['Climb, 35%', 'Skills', 'Climb'], ['Oath of light', 'Abilities', 'Oath of light'], ['Languages, Reedish, Common', 'Details', 'Languages'], [PAGE_RULE, 'Reference', PAGE_RULE]] as const) {
      await user.click(await screen.findByRole('button', { name }));
      const sheet = await screen.findByRole('dialog', { name: dialog });
      expect(within(sheet).getByRole('heading', { name: page })).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
});

describe('Character, Domain and Rules (99-P4 to P7)', () => {
  // Purpose: one group is open at a time, its three tiles under the row; a second tap closes it.
  it('opens one group at a time, and closes it on a second tap', async () => {
    const user = await open();
    const small = () => ['Skills', 'Abilities', 'Details', 'Purse', 'Retinue', 'Strongholds', 'Notes', 'Reference', 'Magic'].filter((name) => screen.queryByRole('button', { name }) !== null);
    expect(small()).toEqual([]);
    await user.click(tile('Character'));
    expect(small()).toEqual(['Skills', 'Abilities', 'Details']);
    expect(tile('Character').getAttribute('aria-expanded')).toBe('true');
    await user.click(tile('Domain'));
    expect(small()).toEqual(['Purse', 'Retinue', 'Strongholds']);
    await user.click(tile('Rules'));
    expect(small()).toEqual(['Notes', 'Reference', 'Magic']);
    expect(tile('Character').getAttribute('aria-expanded')).toBe('false');
    await user.click(tile('Rules'));
    expect(small()).toEqual([]);
  });

  // Purpose (hard rule 10; 99-P32, 99-P33): a tile with nothing behind it looks unavailable, is never `disabled`, and its
  // tap says why in the centred pop-up.
  it.each([
    ['Domain', 'Retinue', 'Not built yet.'],
    ['Domain', 'Strongholds', 'Not built yet.'],
    ['Rules', 'Magic', `${FIRST_NAME} Fenward has no magic.`],
    ['Rules', 'Reference', 'This setting has no rules marked for it.'],
  ])('%s, %s says why it does not open', async (group, name, why) => {
    const user = await open();
    await user.click(tile(group));
    expect(tile(name).getAttribute('aria-disabled')).toBe('true');
    expect(tile(name).hasAttribute('disabled')).toBe(false);
    await user.click(tile(name));
    expect((await screen.findByRole('dialog', { name })).textContent).toContain(why);
  });

  // Purpose: a tile with something behind it is not marked unavailable: Magic opens the Magic tab for a caster, and
  // Reference the setting's marked rules, never one the GM keeps.
  it('opens the Magic tab, and the rules a pack marks', async () => {
    const user = await open({ head: 'spells', pinned: '1' });
    await user.click(tile('Rules'));
    expect(tile('Reference').hasAttribute('aria-disabled')).toBe(false);
    await user.click(tile('Reference'));
    const reference = await screen.findByRole('dialog', { name: 'Reference' });
    expect(within(reference).getByRole('button', { name: PAGE_RULE })).toBeTruthy();
    expect(reference.textContent).not.toContain(PAGE_GM_RULE);
    await user.keyboard('{Escape}');
    await user.click(tile('Magic'));
    await waitFor(() => expect(document.querySelector('.player-page')!.closest('[hidden]')).not.toBeNull());
  });

  // Purpose: the Purse tile opens the Purse (#1880) on the coin as it is now, and Notes the player's own page.
  it('opens the purse and the player’s notes', async () => {
    const user = await open();
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { gp: 999 };
    await user.click(tile('Domain'));
    await user.click(tile('Purse'));
    expect((await screen.findByRole('dialog', { name: 'Purse' })).textContent).toContain('999');
    await user.keyboard('{Escape}');
    await user.click(tile('Rules'));
    await user.click(tile('Notes'));
    expect(await screen.findByRole('dialog', { name: 'Notes' })).toBeTruthy();
  });

  // Purpose (#1870): the purse offers its coin to the living alone; the dead stand in no Give list of this page.
  it('offers no coin to a dead character', async () => {
    const user = await open();
    const own = world.tables.actors.find((a) => a.id === brannoch)!;
    world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active' }, { ...own, id: 'actor-osk', name: 'Osk', status: 'dead' });
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { gp: 9 };
    await user.click(tile('Domain'));
    await user.click(tile('Purse'));
    await user.type((await screen.findAllByRole('textbox'))[0]!, '1');
    await user.click(screen.getByRole('button', { name: 'Give' }));
    const list = await screen.findByRole('radiogroup', { name: 'Who gets it' });
    expect(within(list).getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(within(list).queryByRole('radio', { name: 'Osk' })).toBeNull();
  });

  // Purpose: with no answer (offline) the purse's pop-up says so, and what to do.
  it('says when the purse can’t be read', async () => {
    const user = await open();
    await user.click(tile('Domain'));
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (table === 'actors') throw new Error('no answer');
      return from(table as never);
    }) as never);
    await user.click(tile('Purse'));
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the purse. Check your connection and try again.');
  });

  // Purpose: a purse read alone that failed says so too, and never shows a purse with no coin in it.
  it('does not show a purse that couldn’t be read as an empty one', async () => {
    const user = await open();
    await user.click(tile('Domain'));
    world.failTable('purses', 'Failed to fetch');
    await user.click(tile('Purse'));
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the purse. Check your connection and try again.');
    expect(screen.queryByRole('dialog', { name: /coin/i })).toBeNull();
  });
});

describe('Skills and Abilities (#1838; 99-P8 to P11, Q5, Q6)', () => {
  async function openBook(user: ReturnType<typeof userEvent.setup>, name: 'Skills' | 'Abilities') {
    await user.click(tile('Character'));
    await user.click(tile(name));
    return within(await screen.findByRole('dialog', { name }));
  }
  type Book = Awaited<ReturnType<typeof openBook>>;
  const names = (book: Book) => within(book.getByRole('navigation', { name: 'Contents' })).getAllByRole('button').filter((b) => b.classList.contains('open-book__entry'));
  const chance = () => document.querySelector('.book-page__chance')?.textContent;

  // Purpose (Francis, 29 Dec 2026; #2532): each check is the roll the book gives, on its own die; a percent stands only
  // for a d100, "or lower"; a chance that is not fixed keeps the pack's form. A target says its roll once, and a roll on
  // the low faces still names them under Roll.
  it('says every skill’s check as its roll, a percent only for a d100', async () => {
    const user = await open({ head: 'skillbook' });
    const book = await openBook(user, 'Skills');
    const pages = [];
    for (const entry of names(book)) {
      await user.click(entry);
      pages.push([entry.textContent, chance()]);
    }
    expect(Object.fromEntries(pages)).toEqual({
      Hark: '6+ on 1d6',
      Climb: '35% or lower',
      'Sound the water': '9+ on 1d12',
      Forage: '2-in-6',
      'Cut reed': '1-in-6',
      'Read the tide': 'Your level in 20',
    });
    const words = () => document.querySelector('.open-book__page')!.textContent;
    await user.click(book.getByRole('button', { name: 'Sound the water' }));
    expect(words()).not.toContain('Succeeds on');
    await user.click(book.getByRole('button', { name: 'Forage' }));
    expect(words()).toContain('Succeeds on 1–2');
  });

  // Purpose: a skill's words written in blocks stand as the book sets them, labels, list and table; one the pack says
  // nothing about says so.
  it('sets a skill’s words out as the book does', async () => {
    const user = await open({ head: 'skillbook' });
    const book = await openBook(user, 'Skills');
    await user.click(book.getByRole('button', { name: 'Climb' }));
    expect(book.getByText('Each hundred feet')).toBeTruthy();
    expect(book.getByText('A rope and a friend above add 10.').closest('ul')).toBeTruthy();
    expect(book.getByRole('table')).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Cut reed' }));
    expect(document.querySelector('.open-book__page')!.textContent).toContain("Your setting doesn't describe what this skill does");
  });

  // Purpose: a secondary skill picked from the setting's list is in the Abilities book, and its page says the list's words.
  it('opens a secondary skill at its own page', async () => {
    const user = await open({
      head: 'skillbook',
      change: () => {
        const campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
        const trades = { id: 'fen-trades', name: 'Trades', source: 'Trades, p. 19', entries: [{ id: 'lamp-mender', name: 'Lamp-mender', blurb: 'You can mend a lamp, a lock or a bell in an hour.' }] };
        world.tables.library_entries.push({ id: 'entry-test-trades', pack_id: 'pack-p1-fen', kind: 'traitList', pack_entry_id: 'fen-trades', name: 'Trades', data: trades });
        world.tables.field_definitions.push({ id: 'field-test-secondary', campaign_id: campaign, applies_to: 'pc', key: 'secondarySkill', label: 'Secondary skill', type: 'list', choices: [], field_group: 'Skills', sort_order: 90, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'fen-trades', created_at: '2026-11-15T12:00:00Z' });
        const who = world.tables.actors.find((a) => a.id === brannoch)!;
        who.fields = { ...(who.fields as object), secondarySkill: 'lamp-mender' };
      },
    });
    const book = await openBook(user, 'Abilities');
    await user.click(book.getByRole('button', { name: /^Secondary skill/ }));
    expect(document.querySelector('.open-book__page')!.textContent).toContain('You can mend a lamp, a lock or a bell in an hour.');
  });

  // Purpose: the star beside a name pins it to the page and takes it off again, and never turns the book's page.
  it('pins a skill and an ability by the star beside the name', async () => {
    const user = await open({ head: 'skillbook' });
    let book = await openBook(user, 'Skills');
    const before = chance();
    await user.click(book.getByRole('button', { name: 'Pin Climb to top' }));
    await book.findByRole('button', { name: 'Unpin Climb' });
    expect(chance()).toBe(before);
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: 'Climb, 35%' })).toBeTruthy();
    await user.click(tile('Abilities'));
    book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: 'Pin Oath of light to top' }));
    await book.findByRole('button', { name: 'Unpin Oath of light' });
    expect(world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins).toEqual(expect.arrayContaining([{ kind: 'skill', key: 'climb' }, { kind: 'trait', key: 'Oath of light' }]));
  });

  // Purpose: a class skill folded into another's row is found under that row, and one pinned before under its own code
  // has a filled star there, whose tap takes that pin off.
  it('shows a folded skill’s pin on the row that stands for it', async () => {
    const user = await open({ head: 'fromclass' });
    world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins = [{ kind: 'skill', key: 'EAR' }];
    cleanup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) })).catch(() => undefined);
    await screen.findByRole('button', { name: /^Hark, \d or more on d6/ });
    const book = await openBook(user, 'Skills');
    expect(book.getByText('From your class')).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Unpin Hark' }));
    await waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins).toEqual([]));
  });

  // Purpose: what is not gained yet stands last, by its level, and muted, and its page says the level it comes at; what is gained says
  // no level. An ability's chance is its roll too, and its words stand as the book sets them.
  it('shows a later ability muted, last, with its level on the page', async () => {
    const user = await open({ head: 'skillbook' });
    const book = await openBook(user, 'Abilities');
    const all = names(book);
    const muted = all.filter((b) => b.classList.contains('open-book__entry--quiet')).map((b) => b.textContent);
    // The pack lists the one of level 9 before the one of level 5.
    expect(muted).toEqual(['Ward of light', LATER_ABILITY]);
    expect(all.slice(-2).map((b) => b.textContent)).toEqual(muted);
    expect(book.queryByText(/^At level/)).toBeNull();
    await user.click(book.getByRole('button', { name: LATER_ABILITY }));
    expect(document.querySelector('.open-book__page')!.textContent).toContain('At level 9');
    expect(chance()).toBe('2-in-6');
    expect(book.getByText('Who comes')).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Water sense' }));
    expect(chance()).toBe('3+ on 1d6');
  });

  // Purpose: an ability's roll that holds in one situation says so wherever the Player tab shows its number: the row
  // with Use, that row's pop-up and the ability's page (#2555); a pinned tile shows no number, so no situation.
  it('says the situation an ability’s roll holds in on its row, its pop-up and its page', async () => {
    const user = await open({
      change: () => {
        const kindred = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-folk')!;
        kindred.data = {
          ...(kindred.data as Record<string, unknown>),
          abilities: [
            { name: 'Still as stone', note: 'Hard to see.', roll: { die: 'd6', target: 5, rollMode: 'equal-or-over', when: 'in tall reeds' } },
            { name: 'Soft step', note: 'Moves without a sound.', uses: { count: 2, per: 'day' }, roll: { die: '%', target: 35, when: 'underground' } },
          ],
        };
        world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins = ['Still as stone', 'Soft step'].map((key) => ({ kind: 'trait', key }));
      },
    });
    // A pinned ability with no Use keeps its name alone (Francis, 30 Dec 2026).
    expect((await screen.findByRole('button', { name: 'Still as stone' })).textContent).toBe('Still as stone');
    const row = document.querySelector<HTMLElement>('.hand-row__line')!;
    expect(row.textContent).toBe('35% when underground, Back each day');
    await user.click(row);
    expect((await screen.findByRole('dialog', { name: 'Soft step, 2 of 2 left' })).querySelector('.ability-roll')!.textContent).toBe('35% when undergroundRoll d100: 35 or lower succeeds.');
    await user.keyboard('{Escape}');
    const book = await openBook(user, 'Abilities');
    await user.click(book.getByRole('button', { name: 'Still as stone' }));
    expect(chance()).toBe('5+ on 1d6 when in tall reeds');
    await user.click(book.getByRole('button', { name: 'Soft step' }));
    expect(chance()).toBe('35% or lower when underground');
    // A percent has its two dice there, as on its Roll line (Francis, 30 Dec 2026: the die beside each roll).
    expect(document.querySelector('.book-page__chance .die-glyph--d100')).not.toBeNull();
  });

  // Purpose: a class's and a kindred's ability with the same name each have their own place in the book, and each opens
  // its own words.
  it('gives two same-named abilities their own rows, each opening its own words', async () => {
    const warned = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = await open({
      change: () => {
        const kindred = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-folk')!;
        kindred.data = { ...(kindred.data as Record<string, unknown>), abilities: [{ name: 'Steady flame', note: 'The kindred’s flame.' }] };
      },
    });
    const book = await openBook(user, 'Abilities');
    const same = () => names(book).filter((b) => b.textContent!.startsWith('Steady flame'));
    expect(same()).toHaveLength(2);
    expect(warned.mock.calls.some((c) => /same key/.test(String(c[0])))).toBe(false);
    const words: string[] = [];
    for (const n of [0, 1]) {
      await user.click(same()[n]!);
      words.push(document.querySelector('.open-book__page')!.textContent!);
    }
    expect(words.filter((w) => w.includes('The kindred’s flame.'))).toHaveLength(1);
    expect(words.filter((w) => w.includes('Relights a dying light once a day.'))).toHaveLength(1);
  });

  // Purpose: a phone shows the names first, then one page with a way back to them.
  it('shows the list, then the words, on a phone', async () => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    const user = await open({ head: 'skillbook' });
    const book = await openBook(user, 'Skills');
    expect(chance()).toBeUndefined();
    await user.click(book.getByRole('button', { name: 'Climb' }));
    expect(chance()).toBe('35% or lower');
    expect(book.queryByRole('navigation', { name: 'Contents' })).toBeNull();
    await user.click(book.getByRole('button', { name: 'Back to Skills' }));
    expect(names(book).length).toBeGreaterThan(3);
  });

  // Purpose: temporary hit points are taken from the ability's page as from its pop-up; the book stays open under the ask.
  it('takes temporary hit points from an ability’s page', async () => {
    const user = await open({ head: 'bonushp' });
    const book = await openBook(user, 'Abilities');
    await user.click(book.getByRole('button', { name: 'Bark hide' }));
    await user.click(book.getByRole('button', { name: 'Take temporary hit points' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    await user.click(ask.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull());
    expect(book.getByRole('heading', { name: 'Bark hide' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Bark hide' })).toBeNull();
  });
});

describe('the edges of Skills and Abilities (#1838)', () => {
  // Purpose: a character with no skills is told so, in a pop-up that says nothing else.
  it('says when there is nothing to list', () => {
    render(<PinnableBook label="Skills" pages={[]} at={null} star={() => null} onClose={() => undefined} />);
    expect(screen.getByRole('dialog', { name: 'Skills' }).textContent).toContain('No skills.');
  });

  // Purpose: the GM's view is the player's own page, so a skill's page there has the points' words and no Move points,
  // which stays the GM's on the full sheet.
  it.each(['gm', 'sam'] as const)('shows the points and no Move points (%s)', async (as) => {
    const user = await open({ head: 'fromclass', as });
    await user.click(tile('Character'));
    await user.click(tile('Skills'));
    const book = within(await screen.findByRole('dialog', { name: 'Skills' }));
    expect(book.getByText('Expertise')).toBeTruthy();
    expect(book.queryByRole('button', { name: 'Move points' })).toBeNull();
  });
});

describe('the GM’s view of the right (99-G1)', () => {
  // Purpose (hard rule 5; pg32-3): the GM reads the player's own page: the same pins, and no section he keeps.
  it('shows the player’s pins and none of the GM’s own sections', async () => {
    await open({ head: 'skills', pinned: '1', as: 'gm' });
    expect(await screen.findByRole('button', { name: PAGE_RULE })).toBeTruthy();
    expect(screen.queryByText(PAGE_GM_RULE)).toBeNull();
  });
});
