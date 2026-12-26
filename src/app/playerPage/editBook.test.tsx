// @vitest-environment jsdom
// ⋯ and Edit on the new Player tab (#1844; docs/specs/player-tab.md, PLT11; page 99, 99-P27 to P29, Q16, Q17), as the
// player uses them in the app. The layout at each width is tests/layout/playerEdit.spec.ts's. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addPoints } from '../../testing/layoutPlayerPage.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  setWidth(1180);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function setUp({ points }: { points?: '1' | 'messy' } = {}) {
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  if (points) addPoints(world, { character: brannoch, flag: points });
}

async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

type User = Awaited<ReturnType<typeof asSam>>;
const actor = () => world.tables.actors.find((a) => a.id === brannoch)!;
const lines = (type: string) => world.tables.events.filter((e) => e.type === type);
const requests = () => world.tables.sheet_changes.map((c) => [c.field, c.to_value, c.status]);
const menuRow = async (user: User, name: string) => {
  await user.click(await screen.findByRole('button', { name: 'Character options' }));
  await user.click(await screen.findByRole('button', { name }));
};
const book = () => screen.findByRole('dialog', { name: 'Edit' });
const openEdit = async (user: User) => {
  await menuRow(user, 'Edit');
  return within(await book());
};
/** A row's figure between − and +, as it is read aloud. */
const figure = (name: string) => within(screen.getByRole('group', { name })).getByRole('status').textContent;

describe('⋯ on the new Player tab (#1844)', () => {
  // Purpose: a player's ⋯ has its two rows and no other, and every row it had before is under ≡, Messages included.
  it('holds Edit and Your characters, and the menu ≡ holds the rest', async () => {
    await setUp();
    const user = await asSam();
    const dots = await screen.findByRole('button', { name: 'Character options' });
    await user.click(dots);
    const panel = document.getElementById(dots.getAttribute('aria-controls')!)!;
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Edit', 'Your characters']);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const drawer = within(await screen.findByRole('navigation', { name: 'Menu' }));
    await user.click(drawer.getByRole('button', { name: /App settings, sign out/ }));
    for (const row of [/^Messages/, 'Your characters', 'Setting rules', /Rules library/, /About this app/, 'Sign out']) expect(drawer.getByRole('button', { name: row }), String(row)).toBeTruthy();
    expect(drawer.getByText('Theme')).toBeTruthy();
    expect(drawer.getByText('Text size')).toBeTruthy();
    await user.click(drawer.getByRole('button', { name: /^Messages/ }));
    expect(await screen.findByRole('dialog', { name: /Messages/ })).toBeTruthy();
  });

  // Purpose: Messages has its button in the bar on every other tab, so ≡ has no second one there.
  it('has no Messages row in ≡ on the Pack tab', async () => {
    await setUp();
    const user = await asSam();
    await openTab(user, /Pack/);
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    expect(within(await screen.findByRole('navigation', { name: 'Menu' })).queryByRole('button', { name: /^Messages/ })).toBeNull();
  });

  // Purpose: Your characters is the pop-up over the page, with the character in play marked (#1847).
  it('opens Your characters as a pop-up', async () => {
    await setUp();
    const user = await asSam();
    await menuRow(user, 'Your characters');
    const sheet = within(await screen.findByRole('dialog', { name: 'Your characters' }));
    expect(sheet.getByText(P1_CHARACTER)).toBeTruthy();
    expect(sheet.getByText('Playing now')).toBeTruthy();
  });

  // Purpose: the GM's view keeps its own rows and has no Edit: the GM edits on the GM's own form.
  it('has today’s rows and no Edit in the GM’s view', async () => {
    await setUp({ points: '1' });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
    await user.click(await screen.findByRole('button', { name: 'Character options' }));
    const more = within(await screen.findByRole('dialog', { name: 'More' }));
    expect(more.getByRole('button', { name: /^Messages/ })).toBeTruthy();
    expect(more.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});

describe('Edit, Skills (99-P28)', () => {
  // Purpose: one skill down and one up are one change in the log, the figures before struck through until Done; the
  // toast's Undo puts both back.
  it('moves points in one change on Done, with Undo', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    expect(edit.getByRole('heading', { name: 'Skills' })).toBeTruthy();
    expect(edit.getByText(/points left/).textContent).toBe('0 points left');
    await user.click(edit.getByRole('button', { name: 'Less points on Climb a mast' }));
    expect(edit.getByText(/point left/).textContent).toBe('1 point left');
    await user.click(edit.getByRole('button', { name: 'More points on Move unheard' }));
    expect(figure('points on Climb a mast')).toBe('was 67% 50%');
    expect(figure('points on Move unheard')).toBe('was 33% 50%');
    expect(figure('points on Hark')).toBe('33%');
    expect(actor().expertise).toEqual({ HK: 1, MU: 1, CM: 3, RW: 1 });
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());
    expect(actor().expertise).toEqual({ HK: 1, MU: 2, CM: 2, RW: 1 });
    expect(lines('character.movePoints')).toHaveLength(1);
    const toast = (await screen.findByText('Expertise: Move unheard 50%, Climb a mast 50%.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(actor().expertise).toEqual({ HK: 1, MU: 1, CM: 3, RW: 1 }));
    // Opened again, it starts from the points as they are now.
    await openEdit(user);
    await waitFor(() => expect(figure('points on Climb a mast')).toBe('67%'));
  });

  // Purpose: a step that can't be taken says why and changes nothing, whatever stops it: no point left, none to take
  // back, the skill at its best with points left over.
  it('says why at each limit', async () => {
    await setUp({ points: '1' });
    actor().expertise = { CM: 4, HK: 2 };
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'More points on Hark' }));
    // The tap after a reason closes it and does nothing else (ButtonTip.tsx).
    const heading = edit.getByRole('heading', { name: 'Skills' });
    expect(await screen.findByText('All 6 points spent: take one back first.')).toBeTruthy();
    await user.click(heading);
    await user.click(edit.getByRole('button', { name: 'Less points on Swim in mail' }));
    expect(await screen.findByText('Swim in mail has no points to take back.')).toBeTruthy();
    await user.click(heading);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'More points on Climb a mast' }));
    expect(await screen.findByText('Climb a mast is at its best: 83%.')).toBeTruthy();
    expect(figure('points on Climb a mast')).toBe('83%');
  });

  // Purpose: ✕ saves nothing, and Done with nothing changed writes nothing.
  it('writes nothing on ✕, or on Done with nothing changed', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'Close' }));
    edit = await openEdit(user);
    expect(figure('points on Hark')).toBe('33%');
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull();
    expect(lines('character.movePoints')).toHaveLength(0);
  });

  // Purpose: points moved on another device meanwhile are never overwritten: Done says so, and the rows show the latest.
  it('says when the points changed elsewhere, and shows the latest', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    actor().expertise = { MU: 2, CM: 3, RW: 1 };
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
    await waitFor(() => expect(figure('points on Move unheard')).toBe('50%'));
    expect(actor().expertise).toEqual({ MU: 2, CM: 3, RW: 1 });
  });

  // Purpose: a class with no points rule has no Skills part: the book opens on Scores.
  it('has no Skills part without a points rule', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    const contents = within(edit.getByRole('navigation', { name: 'Contents' }));
    expect(contents.getAllByRole('button').map((b) => b.textContent)).toEqual(['Scores', 'Hit points', 'Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory']);
    expect(edit.getByRole('heading', { name: 'Scores' })).toBeTruthy();
  });
});

describe('Edit, Scores (99-P29)', () => {
  // Purpose: a changed score is the built request to the GM, the sheet keeps its figure, and the row still says it waits
  // when Edit is opened again; stepped back to the sheet's figure, the request is taken back.
  it('asks the GM for a score, says it waits, and takes it back', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    expect(edit.queryByText('Waits for the GM')).toBeNull();
    await user.click(edit.getByRole('button', { name: 'More Muscle' }));
    expect(figure('Muscle')).toBe('was 15 16');
    expect(edit.getAllByText('Waits for the GM')).toHaveLength(1);
    expect(edit.queryByText(/points left/)).toBeNull();
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['MUS', 16, 'waiting']]));
    expect((actor().fields as Record<string, unknown>).MUS).toBe(15);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());

    edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    await waitFor(() => expect(figure('Muscle')).toBe('was 15 16'));
    expect(edit.getAllByText('Waits for the GM')).toHaveLength(1);
    await user.click(edit.getByRole('button', { name: 'Less Muscle' }));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['MUS', 16, 'withdrawn']]));
  });

  // Purpose: one Done saves both parts: the points at once, the score as a request.
  it('saves the points and the score with one Done', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    await user.click(edit.getByRole('button', { name: 'Less Wit' }));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['WIT', 9, 'waiting']]));
    expect(actor().expertise).toEqual({ MU: 1, CM: 3, RW: 1 });
  });

  // Purpose: when the GM can't be asked, the book stays open with the change on it and says why.
  it('stays open and says why when a request is refused', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'More Muscle' }));
    (actor().fields as Record<string, unknown>).MUS = 16;
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText("That's the figure already.")).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Edit' })).toBeTruthy();
    expect(requests()).toEqual([]);
  });
});

describe('Edit, Hit points (#1845)', () => {
  // Purpose: the most hit points wait for the GM as a score does: the sheet keeps its figure, the row says it waits
  // when Edit opens again, and stepped back it is taken back. The scores' own part has no such row.
  it('asks the GM for the most hit points, says it waits, and takes it back', async () => {
    await setUp();
    const user = await asSam();
    let edit = await openEdit(user);
    expect(screen.queryByRole('group', { name: 'Max HP' })).toBeNull();
    await user.click(edit.getByRole('button', { name: 'Hit points' }));
    expect(edit.getAllByRole('group')).toHaveLength(1);
    await user.click(edit.getByRole('button', { name: 'More Max HP' }));
    expect(figure('Max HP')).toBe('was 16 17');
    expect(edit.getByText('Waits for the GM')).toBeTruthy();
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['hpMax', 17, 'waiting']]));
    expect(actor().hp_max).toBe(16);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());

    edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Hit points' }));
    await waitFor(() => expect(figure('Max HP')).toBe('was 16 17'));
    await user.click(edit.getByRole('button', { name: 'Less Max HP' }));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['hpMax', 17, 'withdrawn']]));
  });

  // Purpose: at one hit point − says why and changes nothing.
  it('says why at its least', async () => {
    await setUp();
    actor().hp_max = 1;
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Hit points' }));
    await user.click(edit.getByRole('button', { name: 'Less Max HP' }));
    expect(await screen.findByText('Max HP is at least 1.')).toBeTruthy();
    expect(figure('Max HP')).toBe('1');
  });
});

describe('Edit, the parts saved at once (#1845)', () => {
  const fields = () => actor().fields as Record<string, unknown>;
  const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
  const retype = async (user: User, name: string, words: string) => {
    await user.clear(box(name));
    await user.type(box(name), words);
  };
  const done = async (user: User) => {
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());
  };

  /** Brannoch as one of the stone kin, whose names, looks and growths are tables of the invented pack. */
  const asStoneKin = () => {
    for (const data of fenPack.tables ?? []) world.tables.library_entries.push({ id: `entry-table-${String(data.id)}`, pack_id: 'pack-p1-fen', kind: 'table', pack_entry_id: String(data.id), name: String(data.name), data });
    actor().race_ref = 'stone-kin';
  };

  // Purpose: every thing today's form lets a player change is in exactly one part of the book, and no part has more.
  it('holds every row of today’s form, each in its part', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    const held: Record<string, string[]> = {};
    for (const part of ['Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory']) {
      await user.click(edit.getByRole('button', { name: part }));
      const page = within(edit.getByRole('article'));
      held[part] = [...page.queryAllByRole('group').flatMap((g) => g.getAttribute('aria-label') ?? []), ...page.queryAllByRole('textbox').map((b) => b.getAttribute('aria-label') ?? (b as HTMLInputElement).labels![0]!.textContent!), ...page.queryAllByRole('combobox').map((b) => (b as HTMLSelectElement).labels![0]!.textContent!)];
    }
    expect(held).toEqual({
      Figures: ['Armour', 'Attack', 'Save vs mire', 'Hark', 'Spell ward', 'Speed', 'Title', 'Literacy'],
      Name: ['Name'],
      Looks: [],
      Outlook: ['Leaning'],
      Languages: ['Languages'],
      Background: ['Motto', 'Affiliation'],
      Backstory: ['Backstory'],
    });
    cleanup();
    actor().approval = 'pending';
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await menuRow(user, 'Edit');
    const form = within(await screen.findByRole('form', { name: `Edit ${P1_CHARACTER}` }));
    const rows = within(form.getByRole('region', { name: 'Details' })).getAllByRole('button').map((b) => b.getAttribute('aria-label')!.split(':')[0]!);
    expect(rows.sort()).toEqual(Object.values(held).flat().sort());
  });

  // Purpose: a save typed over the setting's figure is kept as typed; stepped back to the setting's own, nothing is.
  it('types a figure over the setting’s, and takes it away again', async () => {
    await setUp();
    const user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Figures' }));
    expect(edit.getByText('Level 3, your GM changes it')).toBeTruthy();
    const given = Number(figure('Save vs mire'));
    expect(given).toBeGreaterThan(0);
    await user.click(edit.getByRole('button', { name: 'Less Save vs mire' }));
    expect(figure('Save vs mire')).toBe(`was ${given} ${given - 1}`);
    expect(edit.queryByText('Waits for the GM')).toBeNull();
    await done(user);
    expect(fields().saveMire).toBe(given - 1);
    expect(requests()).toEqual([]);

    edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Figures' }));
    await waitFor(() => expect(figure('Save vs mire')).toBe(String(given - 1)));
    await user.click(edit.getByRole('button', { name: 'More Save vs mire' }));
    await done(user);
    expect(Object.hasOwn(fields(), 'saveMire')).toBe(false);
  });

  // Purpose: a skill's figure reads as a percent, as the rest of the tab says it (99-P4), before and after a step, and
  // the pack's own number is what is kept.
  it('steps a skill as a percent, and keeps the pack’s number', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Figures' }));
    const before = figure('Hark')!;
    const percentAt = (target: number) => `${Math.round(((7 - target) * 100) / 6)}%`;
    const from = [2, 3, 4, 5, 6].find((target) => percentAt(target) === before)!;
    expect(from).toBeDefined();
    await user.click(edit.getByRole('button', { name: 'Less Hark' }));
    expect(figure('Hark')).toBe(`was ${before} ${percentAt(from - 1)}`);
    await done(user);
    expect(fields().hark).toBe(from - 1);
  });

  // Purpose: an armour class set by hand hides what this field holds, so the box says what the sheet shows.
  it('keeps the box, with what the sheet shows, where the AC is set by hand', async () => {
    await setUp();
    const play = world.tables.character_play.find((p) => p.actor_id === brannoch);
    if (play) play.ac_override = 3;
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Figures' }));
    expect(play).toBeTruthy();
    expect(edit.queryByRole('group', { name: 'Armour' })).toBeNull();
    expect(box('Armour').value).toBe('');
    expect(edit.getByText('The sheet shows 3.')).toBeTruthy();
  });

  // Purpose: words typed in several parts are all saved by one Done, each in its own place, and nothing else changes; a
  // speed typed is marked as typed by hand (mv-2).
  it('saves the words of several parts with one Done', async () => {
    await setUp();
    const user = await asSam();
    const before = { ...fields() };
    delete before.alignment;
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Name' }));
    await retype(user, 'Name', 'Brannoch the Dry');
    await user.click(edit.getByRole('button', { name: 'Outlook' }));
    const outlook = edit.queryByRole('radio', { name: 'Reed' }) ?? edit.getByRole('button', { name: 'Reed' });
    await user.click(outlook);
    await user.click(edit.getByRole('button', { name: 'Languages' }));
    await retype(user, 'Languages', 'Reedish');
    await user.click(edit.getByRole('button', { name: 'Background' }));
    await retype(user, 'Motto', 'Bed before the beacon.');
    await user.click(edit.getByRole('button', { name: 'Backstory' }));
    await user.type(box('Backstory'), 'Raised on the barges.');
    await user.click(edit.getByRole('button', { name: 'Figures' }));
    await retype(user, 'Speed', '90 paces');
    // Turned back to, a part still holds what was typed.
    await user.click(edit.getByRole('button', { name: 'Name' }));
    expect(box('Name').value).toBe('Brannoch the Dry');
    await done(user);
    expect([actor().name, actor().backstory]).toEqual(['Brannoch the Dry', 'Raised on the barges.']);
    expect(fields()).toEqual({ ...before, languages: 'Reedish', motto: 'Bed before the beacon.', movement: '90 paces' });
    // The database keeps the outlook in its own table.
    expect(world.tables.character_alignments.map((a) => [a.actor_id, a.alignment])).toEqual([[brannoch, 'Reed']]);
    expect(actor().edited_fields).toEqual(['movement']);
  });

  // Purpose: a name left empty stops Done before anything is saved, says why, and loses none of what was typed.
  it('saves nothing with no name, and says why', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Background' }));
    await retype(user, 'Motto', 'Dry boots.');
    await user.click(edit.getByRole('button', { name: 'Name' }));
    await user.clear(box('Name'));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Give your character a name.')).toBeTruthy();
    expect(actor().name).toBe(P1_CHARACTER);
    expect(fields().motto).toBe('The beacon before the bed.');
    await user.click(edit.getByRole('heading', { name: 'Name' }));
    await user.click(edit.getByRole('button', { name: 'Background' }));
    expect(box('Motto').value).toBe('Dry boots.');
  });

  // Purpose: when a later save of one Done is refused, the book stays open and says why, what was saved before it is
  // not sent again, and what was refused is still typed, for a second Done.
  it('keeps what a refused save did not take', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Name' }));
    await retype(user, 'Name', 'Brannoch the Dry');
    await user.click(edit.getByRole('button', { name: 'Background' }));
    await retype(user, 'Motto', 'Dry boots.');
    world.failTable('field_definitions', 'Failed to fetch');
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText("Couldn't check the campaign's fields. Try again.")).toBeTruthy();
    expect(actor().name).toBe('Brannoch the Dry');
    expect(fields().motto).toBe('The beacon before the bed.');
    expect(box('Motto').value).toBe('Dry boots.');
    world.failTable('field_definitions', null);
    await user.click(edit.getByRole('heading', { name: 'Background' }));
    await done(user);
    expect(fields().motto).toBe('Dry boots.');
    expect(lines('character.edit').filter((e) => (e.after as { name?: string }).name)).toHaveLength(1);
  });

  // Purpose: the kindred's details and measures are the Looks part. A measure typed there is no longer the average, so
  // the sheet shows it (FB-2), and a growth goes back into the list the sheet reads.
  it('changes the looks, a measure at the average and a growth', async () => {
    await setUp();
    asStoneKin();
    fields()._details = { tables: { 'stone-kin-looks': 'Webbed fingers' }, age: '110', height: '52', averaged: ['age', 'height'], growth: ['Lichen', 'Moss'] };
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Looks' }));
    const boxes = within(edit.getByRole('article')).getAllByRole('textbox') as HTMLInputElement[];
    expect(boxes.map((b) => b.value)).toEqual(['Webbed fingers', '110', '52', 'Lichen, Moss']);
    await user.clear(boxes[1]!);
    await user.type(boxes[1]!, '140');
    await user.clear(boxes[3]!);
    await user.type(boxes[3]!, 'Lichen, Fern');
    await done(user);
    expect(fields()._details).toEqual({ tables: { 'stone-kin-looks': 'Webbed fingers' }, age: '140', height: '52', averaged: ['height'], growth: ['Lichen', 'Fern'] });
  });

  // Purpose: a kindred with a name table offers Roll for a name beside the box, as today's form does; with none, no button.
  it('offers Roll for a name where the kindred has a name table', async () => {
    await setUp();
    let user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Name' }));
    expect(edit.queryByRole('button', { name: 'Roll for a name' })).toBeNull();
    cleanup();
    asStoneKin();
    forgetCampaignSetting();
    user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await screen.findByRole('region', { name: 'Scores' });
    edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Name' }));
    expect(edit.getByRole('button', { name: 'Roll for a name' })).toBeTruthy();
  });

  // Purpose: a part with nothing in it says so, and is not an empty page.
  it('says so where a part has nothing to change', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Looks' }));
    expect(edit.getByText('Your sheet has no looks to change.')).toBeTruthy();
  });

  // Purpose: before the GM approves a character nothing waits, so Edit is today's form, which saves at once.
  it('is today’s form for a character not approved yet', async () => {
    await setUp({ points: '1' });
    actor().approval = 'pending';
    const user = await asSam();
    await menuRow(user, 'Edit');
    expect(await screen.findByRole('form', { name: `Edit ${P1_CHARACTER}` })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull();
  });
});
