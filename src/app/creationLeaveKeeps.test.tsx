// @vitest-environment jsdom
// Save and leave keeps the open step's picks (#2653, point 1), through the real app on the invented fixture pack
// scripts/fixtures/m5b-creation.fixture.json. Every name and number is invented.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

type User = ReturnType<typeof userEvent.setup>;
let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const KINDS: Record<string, string> = { rulesSets: 'rulesSet', races: 'race', classes: 'class', spellLists: 'spellList', spells: 'spell', tables: 'table', items: 'item', traitLists: 'traitList', fieldTemplates: 'fieldTemplate' };

/** The fixture's setting with one optional rule, the weapon drill, on, and a field for the languages and for the background. */
function fenWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  for (const [list, kind] of Object.entries(KINDS))
    for (const data of pack[list] ?? [])
      world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const drill = pack.options!.find((o) => o.id === 'fen-weapon-drill')!;
  world.tables.library_entries.push({ id: 'entry-option-drill', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'fen-weapon-drill', name: 'Weapon drill', data: drill });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: { 'fen-weapon-drill': 'on' }, overrides: {}, priority: 1 });
  const field = (key: string, label: string, order: number) =>
    world.tables.field_definitions.push({ id: `field-${key}`, campaign_id: campaign, applies_to: 'pc', key, label, type: 'text', choices: [], field_group: 'Story', sort_order: order, show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' });
  field('languages', 'Languages', 0);
  field('background', 'Background', 1);
  world.signInAs(me);
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const tam = () => world.tables.actors.find((a) => a.name === 'Tam')!;
const settle = () => new Promise((r) => setTimeout(r, 30));

/** Sam makes Tam, a bog folk Reed Witch when not said, up to the step with this title: each step before it put off, or passed. */
async function toStep(user: User, title: string, { kindred, klass } = { kindred: 'Bog folk', klass: 'Reed Witch' }) {
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  const walked: string[] = [];
  for (let n = 0; n < 16 && heading() !== title; n++) {
    const here = heading();
    walked.push(here);
    if (here === 'Kindred') await user.click(screen.getByRole('checkbox', { name: `Pick ${kindred}` }));
    else if (here === 'Class') await user.click(screen.getByRole('checkbox', { name: `Pick ${klass}` }));
    else if (here === 'Languages') await user.click(screen.getAllByRole('checkbox', { name: /^Pick / })[0]!);
    else if (here === 'Who they are') await user.type(screen.getByLabelText('Name'), 'Tam');
    await settle();
    if (heading() === here) await user.click(screen.queryByRole('button', { name: 'Decide later' }) ?? screen.getByRole('button', { name: 'Next' }));
    await settle();
  }
  expect(heading(), `walked ${walked.join(', ')}`).toBe(title);
}

/** The bar's ⋯, then this item of it. */
async function fromMenu(user: User, name: RegExp) {
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(within(screen.getByRole('dialog', { name: 'More' })).getByRole('button', { name }));
}
const saveAndLeave = (user: User) => fromMenu(user, /^Save and leave/);
const left = () => waitFor(() => expect(screen.queryByRole('button', { name: 'Next' })).toBeNull());
/** How many edits of the character the log holds. */
const edits = () => world.tables.events.filter((e) => e.kind === 'character.edit' || e.kind === 'creation.spellBook.set').length;

/** Saves on the character fail from now on, until the returned call. */
function savesFail() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table) as { update: (v: Record<string, unknown>) => { failing: (error: { message: string }) => unknown } };
    const update = query.update.bind(query);
    if (table === 'actors') query.update = (v) => update(v).failing({ message: 'The lamp went out.' }) as ReturnType<typeof update>;
    return query;
  }) as never);
  return () => spy.mockRestore();
}

/** Saves on the character wait from now on, until the returned call. */
function savesWait() {
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table) as { update: (v: Record<string, unknown>) => PromiseLike<unknown> };
    const update = query.update.bind(query);
    if (table === 'actors')
      query.update = (v) => {
        const saving = update(v);
        const then = saving.then.bind(saving);
        saving.then = ((done: never, fail: never) => gate.then(() => then(done, fail))) as typeof saving.then;
        return saving;
      };
    return query;
  }) as never);
  return () => {
    spy.mockRestore();
    release();
  };
}
const knives = () => world.tables.inventory_lines.filter((l) => l.name === 'Eel knife').reduce((sum, l) => sum + Number(l.qty), 0);

describe('Save and leave keeps the picks of the open step (#2653)', () => {
  // Purpose: a tap on Next, or on Decide later, while Save and leave still saves the same pick saves nothing more, so
  // the background's gear goes in once.
  it.each(['Next', 'Decide later'])('gives a background’s gear once when %s is tapped while it saves', async (button) => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Eel catcher/ }));
    const go = savesWait();
    await saveAndLeave(user);
    expect((await screen.findByRole('status', { name: 'Step status' })).textContent).toBe('Saving…');
    await user.click(screen.getByRole('button', { name: button }));
    go();
    await left();
    await settle();
    expect(knives()).toBe(1);
    expect((tam().fields as Record<string, string>).background).toBe('Eel catcher');
  });

  // Purpose: Save and leave tapped while the step's own Next still saves waits for it, then leaves.
  it('gives a background’s gear once when tapped while Next saves', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Eel catcher/ }));
    const go = savesWait();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await saveAndLeave(user);
    expect(heading()).toBe('Bog folk backgrounds');
    expect(knives()).toBe(0);
    go();
    await waitFor(() => expect(knives()).toBe(1));
    await left();
    await settle();
    expect(knives()).toBe(1);
    expect((tam().fields as Record<string, string>).background).toBe('Eel catcher');
  });

  // Purpose: Back while Next still saves, then Save and leave from the step before, gives the gear once too.
  it('gives a background’s gear once when Back is tapped while Next saves, then Save and leave', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Eel catcher/ }));
    const go = savesWait();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(heading()).not.toBe('Bog folk backgrounds'));
    await saveAndLeave(user);
    go();
    await left();
    await waitFor(() => expect(knives()).toBe(1));
    await settle();
    expect(knives()).toBe(1);
    expect((tam().fields as Record<string, string>).background).toBe('Eel catcher');
  });

  // Purpose: when the pick is saved but its gear is not, Save and leave says so and stays, so the words can be read.
  it('stays when the background’s gear could not go in', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Eel catcher/ }));
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { insert: (v: unknown) => { failing: (error: { message: string }) => unknown } };
      const insert = query.insert.bind(query);
      if (table === 'inventory_lines') query.insert = (v) => insert(v).failing({ message: 'The pack fell in the bog.' }) as ReturnType<typeof insert>;
      return query;
    }) as never);
    await saveAndLeave(user);
    expect((await screen.findAllByText("Your last picks weren't saved. The pack fell in the bog.")).length).toBeGreaterThan(0);
    expect(heading()).toBe('Bog folk backgrounds');
    // The next Save and leave tries the gear again.
    spy.mockRestore();
    await saveAndLeave(user);
    await left();
    await waitFor(() => expect(knives()).toBe(1));
  });

  // Purpose: the one stay after a save that failed is for each set of picks: once they are kept, a later pick whose save
  // fails says so and stays again.
  it('stays once more for a later pick, after the first ones were saved', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Reed cutter/ }));
    let works = savesFail();
    await saveAndLeave(user);
    await screen.findAllByText(/The lamp went out\./);
    works();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(heading()).not.toBe('Bog folk backgrounds'));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(heading()).toBe('Bog folk backgrounds'));
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Lantern child/ }));
    works = savesFail();
    await saveAndLeave(user);
    expect((await screen.findAllByText("Your last picks weren't saved. The lamp went out.")).length).toBeGreaterThan(0);
    works();
    expect(heading()).toBe('Bog folk backgrounds');
  });

  // Purpose: a spell picked and not passed with Next is in the spell book after Save and leave, and To finish stays as it was.
  it('keeps a spell picked on First spells', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    await saveAndLeave(user);
    await left();
    expect(tam().spell_book).toContain('mire-grip');
    expect((tam().creation as { toFinish?: string[] }).toFinish ?? []).not.toContain('spells');
  });

  // Purpose: with nothing touched, leaving saves nothing and logs nothing.
  it('saves nothing when nothing was picked', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    const before = edits();
    await saveAndLeave(user);
    await left();
    expect(edits()).toBe(before);
  });

  // Purpose: picks left behind by Back on a later step are kept too, beside the open step's.
  it('keeps the picks of a step that Back passed', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Languages');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Reedspeak' }));
    while (heading() !== 'First spells') {
      await user.click(screen.getByRole('button', { name: 'Back' }));
      await settle();
    }
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    await saveAndLeave(user);
    await left();
    expect(tam().spell_book).toContain('mire-grip');
    expect((tam().fields as Record<string, string>).languages).toContain('Reedspeak');
  });

  // Purpose: a weapon skill picked, put off with Decide later (which saves none) and still shown after Back, is kept.
  it('keeps a weapon skill still picked after Decide later and Back', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Weapon skills');
    await user.click(screen.getAllByRole('checkbox', { name: /^Pick / })[0]!);
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    await waitFor(() => expect(heading()).not.toBe('Weapon skills'));
    expect((tam().weapon_skills as unknown[] | undefined) ?? []).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(heading()).toBe('Weapon skills'));
    await saveAndLeave(user);
    await left();
    expect(tam().weapon_skills as unknown[]).toHaveLength(1);
  });

  // Purpose: a spell picked is kept too when Back has gone on to Who they are, or to the guided step before it.
  it.each([1, 2])('keeps a spell after Back from its step, %i steps before', async (steps) => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    while (heading() !== 'Who they are') {
      await user.click(screen.getByRole('button', { name: 'Back' }));
      await settle();
    }
    if (steps === 2) {
      await user.click(screen.getByRole('button', { name: 'Back' }));
      await waitFor(() => expect(heading()).not.toBe('Who they are'));
    }
    await saveAndLeave(user);
    await left();
    expect(tam().spell_book).toContain('mire-grip');
  });

  // Purpose: a second choice that the field can't hold is refused as Decide later refuses it, and never saved in pieces.
  it('refuses a second choice with a semicolon', async () => {
    fenWorld();
    const list = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-backgrounds-bog-folk')!;
    const data = list.data as { entries: Record<string, unknown>[] };
    list.data = { ...data, entries: data.entries.map((e) => (e.id === 'reed-cutter' ? { ...e, choose: { label: 'Kind of reed', free: true } } : e)) };
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getByRole('checkbox', { name: /^Pick .*Reed cutter/ }));
    await user.type(await screen.findByRole('textbox', { name: /Kind of reed/ }), 'tall; short');
    await saveAndLeave(user);
    expect((await screen.findAllByText("Your last picks weren't saved. Kind of reed can't hold a semicolon. Use a comma instead.")).length).toBeGreaterThan(0);
    expect(heading()).toBe('Bog folk backgrounds');
    expect((tam().fields as Record<string, string>).background ?? '').toBe('');
  });

  // Purpose: a background picked on its list is on the character's field after Save and leave.
  it('keeps a background', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Bog folk backgrounds');
    await user.click(screen.getAllByRole('checkbox', { name: /^Pick / })[0]!);
    await saveAndLeave(user);
    await left();
    expect((tam().fields as Record<string, string>).background).toBeTruthy();
  });

  // Purpose: a weapon skill picked is on the character after Save and leave.
  it('keeps a weapon skill', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Weapon skills');
    await user.click(screen.getAllByRole('checkbox', { name: /^Pick / })[0]!);
    await saveAndLeave(user);
    await left();
    expect((tam().weapon_skills as unknown[]).length).toBe(1);
  });

  // Purpose: an age stepped on Details is on the character after Save and leave.
  it('keeps an age stepped on Details', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'Details', { kindred: 'Stone kin', klass: 'Lantern Warden' });
    await user.click(screen.getByRole('button', { name: 'Raise Age' }));
    await saveAndLeave(user);
    await left();
    expect(JSON.stringify(tam().fields)).toContain('"age":"120"');
  });

  // Purpose: a save that fails says why and stays on the step once; the next Save and leave leaves without it.
  it('stays once when the save fails, then leaves', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    const works = savesFail();
    await saveAndLeave(user);
    expect((await screen.findAllByText("Your last picks weren't saved. The lamp went out.")).length).toBeGreaterThan(0);
    expect(heading()).toBe('First spells');
    // The first tap closes what it said.
    await user.click(screen.getByRole('heading', { level: 1 }));
    await saveAndLeave(user);
    await left();
    works();
    expect(tam().spell_book ?? []).not.toContain('mire-grip');
  });

  // Purpose: after one save that failed, the next Save and leave still tries to save, so a pick isn't lost once saves work again.
  it('saves on the next try when the save works again', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    const works = savesFail();
    await saveAndLeave(user);
    await screen.findAllByText(/The lamp went out\./);
    works();
    await user.click(screen.getByRole('heading', { level: 1 }));
    await saveAndLeave(user);
    await left();
    expect(tam().spell_book).toContain('mire-grip');
  });

  // Purpose: an item of the app's menu goes where it goes at once, and the pick is kept all the same.
  it("keeps the pick when an item of the app's menu is tapped", async () => {
    fenWorld();
    const user = userEvent.setup();
    await toStep(user, 'First spells');
    await user.click(screen.getByRole('checkbox', { name: 'Pick Mire grip' }));
    await fromMenu(user, /^Rules library/);
    await waitFor(() => expect(tam().spell_book).toContain('mire-grip'));
  });
});
