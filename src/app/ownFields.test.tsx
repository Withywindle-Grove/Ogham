// @vitest-environment jsdom
// A setting's own fields (#2483): a Yes/No is the toggle, a number stands between − and +. First the shared part on its
// own (CampaignFields), then the pages that save it: Freeform, the full sheet's edit pop-up and the Player tab's Edit
// book. What each looks like: tests/layout/ownFields.spec.ts. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { readFieldInputs, type FieldDefinition, type FieldInputs } from '../modules/characters/fields.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { addOwnFields, fillOwnFields } from '../testing/layoutOwnFields.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { CampaignFields } from './CampaignFields.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const field = (key: string, label: string, type: FieldDefinition['type'], more: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: key, campaignId: 'c', key, label, type, choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: null, ...more,
});
const OATH = field('sworn', 'Oath sworn', 'checkbox');
const OIL = field('oil', 'Lantern oil', 'number');

/** The part on a page of its own; `saved()` is what saving would write now. */
function open(fields: FieldDefinition[], start: FieldInputs = {}, help = {}) {
  let now = start;
  function Page() {
    const [inputs, setInputs] = useState(start);
    now = inputs;
    return <CampaignFields fields={fields} inputs={inputs} help={help} onField={(key, value) => setInputs((was) => ({ ...was, [key]: value }))} />;
  }
  render(
    <ToastHost>
      <Page />
    </ToastHost>,
  );
  return { user: userEvent.setup(), saved: () => readFieldInputs(fields, now) };
}
const oil = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Lantern oil' });
const press = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('button', { name }));

describe('a Yes/No field', () => {
  // Purpose: it is the toggle, said as a switch with the field's name and its state; on is saved as true, off as nothing.
  it('is a switch, saved as true and then absent', async () => {
    const { user, saved } = open([OATH]);
    const toggle = screen.getByRole('switch', { name: 'Oath sworn' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await user.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(saved()).toEqual({ ok: true, values: { sworn: true } });
    await user.click(toggle);
    expect(saved()).toEqual({ ok: true, values: {} });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  // Purpose: its explanation is an ⓘ right after the name and its hint stands under it, read with the toggle; the ⓘ
  // opens the words and never turns the toggle, while a tap on the name does (#2403).
  it('shows its ⓘ and its hint, and the ⓘ leaves the toggle alone', async () => {
    const { user } = open([OATH], {}, { sworn: { hint: 'Only once in a life.', about: 'An oath sworn at the first lantern.' } });
    const toggle = screen.getByRole('switch', { name: 'Oath sworn' });
    expect(document.getElementById(toggle.getAttribute('aria-describedby')!)?.textContent).toBe('Only once in a life.');
    const info = screen.getByText('Oath sworn').nextElementSibling as HTMLElement;
    expect(info.tagName).toBe('BUTTON');
    expect(toggle.contains(info)).toBe(false);
    await user.click(info);
    expect(await screen.findByText('An oath sworn at the first lantern.')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await user.click(screen.getByText('Oath sworn'));
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });
});

describe('a number field', () => {
  // Purpose: it is typed, stepped both ways and cleared, each saved as a whole number or as nothing; − and + carry its name.
  it('is typed, stepped up, stepped down and cleared', async () => {
    const { user, saved } = open([OIL]);
    await user.type(oil(), '3');
    expect(saved()).toEqual({ ok: true, values: { oil: 3 } });
    await press(user, 'Raise Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: 4 } });
    await press(user, 'Lower Lantern oil');
    await press(user, 'Lower Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: 2 } });
    await user.clear(oil());
    expect(saved()).toEqual({ ok: true, values: {} });
  });

  // Purpose: only a number of four digits or more when the page opens is a plain box; 0, 999 and a negative one step.
  it.each([
    ['', true],
    ['0', true],
    ['999', true],
    ['-7', true],
    ['-999', true],
    ['1000', false],
    ['-1000', false],
  ])('opened with "%s" has − and +: %s', (start, stepped) => {
    open([OIL], { oil: start });
    expect(oil().value).toBe(start);
    expect(screen.queryAllByRole('button')).toHaveLength(stepped ? 2 : 0);
  });

  // Purpose: the control stays as it opened while a person types past four digits, or under them.
  it('never changes its control while a person types', async () => {
    const { user, saved } = open([OIL], { oil: '999' });
    await press(user, 'Raise Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: 1000 } });
    const box = oil();
    await user.type(box, '5');
    expect(oil()).toBe(box);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    cleanup();
    const long = open([OIL], { oil: '1000' });
    await long.user.clear(oil());
    await long.user.type(oil(), '5');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(long.saved()).toEqual({ ok: true, values: { oil: 5 } });
  });

  // Purpose: a number the rules work out has no − or +, whatever it is, so no tap replaces it by accident.
  it.each(['', '0', '999', '1000', '-2'])('shows the rules’ figure "%s" in a plain box', (start) => {
    open([{ ...OIL, fill: 'movement' }], { oil: start });
    expect(oil().value).toBe(start);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  // Purpose: an empty number is saved as nothing until a tap, which counts it as 0; −1 stepped up is 0, not nothing.
  it('stays empty until a tap: + gives 1, − gives −1', async () => {
    const { user, saved } = open([OIL]);
    expect(oil().value).toBe('');
    expect(saved()).toEqual({ ok: true, values: {} });
    await press(user, 'Raise Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: 1 } });
    await user.clear(oil());
    await press(user, 'Lower Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: -1 } });
    await press(user, 'Raise Lantern oil');
    expect(saved()).toEqual({ ok: true, values: { oil: 0 } });
  });

  // Purpose: over words that are no whole number a tap changes nothing and says why, in the words of saving.
  it('says why a tap can’t count from words', async () => {
    const { user } = open([OIL], { oil: 'lots' });
    await press(user, 'Raise Lantern oil');
    expect(await screen.findByText('Lantern oil must be a whole number (it can be negative).')).toBeTruthy();
    expect(oil().value).toBe('lots');
  });

  // Purpose: the hint under the field is read out with the box, and its ⓘ stands right after the name.
  it('keeps its hint and its ⓘ', () => {
    open([OIL], {}, { oil: { hint: 'One flask burns four hours.', about: 'What you carry.' } });
    expect(document.getElementById(oil().getAttribute('aria-describedby')!)?.textContent).toBe('One flask burns four hours.');
    expect(screen.getByText('Lantern oil').nextElementSibling?.tagName).toBe('BUTTON');
  });
});

describe('the pages that save them', () => {
  let world: FakeWorld;
  let gm = '';
  let sam = '';
  const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

  beforeEach(() => {
    world = createFakeDb();
    forgetCampaignSetting();
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState(null, '', '/?new=player');
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  async function openCampaign(name: string | RegExp) {
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name }));
    return user;
  }

  /** Sam's approved character, with the lamp on, three kin and a year of four digits. */
  async function own() {
    const id = await addP1Character(world, { gm, sam, fenPack });
    const actor = world.tables.actors.find((a) => a.id === id)!;
    addOwnFields(world, { campaign: String(actor.campaign_id), flag: 'long' });
    fillOwnFields(world, id);
    const before = structuredClone(actor.fields) as Record<string, unknown>;
    const user = await openCampaign(new RegExp(P1_CAMPAIGN));
    await screen.findByRole('region', { name: 'Scores' });
    return { user, before, now: () => world.tables.actors.find((a) => a.id === id)!.fields as Record<string, unknown> };
  }
  const KIN = 'Kin still living beyond the Saltwick breakwater';
  const LAMP = 'Carries a lamp for the drowned bells of the Lower Causeway';

  // Purpose: a required number left empty still stops Send with today's words, and a tap on + is enough to go on.
  it('Freeform: a required number that is empty stops Send', async () => {
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, sam, 'player');
    world.tables.field_definitions.push({ id: 'field-oil', campaign_id: campaign, applies_to: 'pc', key: 'oil', label: 'Lantern oil', type: 'number', choices: [], field_group: '', sort_order: 0, show_on_card: false, hidden: false, required: true, created_at: '2026-10-19T12:00:00Z' });
    const user = await openCampaign(/The Ash Barrows/);
    await user.click(await screen.findByRole('button', { name: 'Create your character' }));
    await user.type(await screen.findByLabelText('Name'), 'Hollis');
    await screen.findByRole('textbox', { name: 'Lantern oil' });
    await user.click(screen.getByRole('button', { name: 'Send to the GM' }));
    expect(await screen.findByText('Lantern oil is needed.')).toBeTruthy();
    expect(world.tables.actors).toHaveLength(0);
    await user.keyboard('{Escape}');
    await press(user, 'Raise Lantern oil');
    await user.click(screen.getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.name === 'Hollis')?.fields).toEqual({ oil: 1 }));
  });

  // Purpose: the edit pop-up saves a stepped number and a toggle turned off, and opened and closed it saves nothing.
  it('the full sheet’s edit pop-up saves the new value, and nothing on ✕', async () => {
    const { user, before, now } = await own();
    await openFullSheetFromMenu(user);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const row = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name}:`) });
    const sheet = async (name: string) => within(await screen.findByRole('dialog', { name }));
    const events = world.tables.events.length;
    await user.click(await row(KIN));
    await user.click((await sheet(KIN)).getByRole('button', { name: 'Close' }));
    expect(now()).toEqual(before);
    expect(world.tables.events).toHaveLength(events);

    await user.click(await row(KIN));
    await press(user, `Raise ${KIN}`);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(now()).toMatchObject({ kin: 4, lamp: true, born: 1207 }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: KIN })).toBeNull());
    await user.click(await row(LAMP));
    await user.click((await sheet(LAMP)).getByRole('switch', { name: LAMP }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(now()).not.toHaveProperty('lamp'));
    expect(now().kin).toBe(4);
  });

  // Purpose: Done in the Edit book saves both, and Done after only looking saves nothing.
  it('the Player tab’s Edit book saves the new values on Done, and nothing after a look', async () => {
    const { user, before, now } = await own();
    const openBook = async () => {
      await user.click(await screen.findByRole('button', { name: 'Character options' }));
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      return within(await screen.findByRole('dialog', { name: 'Edit' }));
    };
    const turnTo = async (book: Awaited<ReturnType<typeof openBook>>, part: string) => {
      const back = book.queryByRole('button', { name: 'Back to Edit' });
      if (back) await user.click(back);
      await user.click(await book.findByRole('button', { name: part }));
    };
    const events = world.tables.events.length;
    let book = await openBook();
    await turnTo(book, 'Figures');
    await turnTo(book, 'Background');
    await user.click(book.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());
    expect(now()).toEqual(before);
    expect(world.tables.events).toHaveLength(events);

    book = await openBook();
    await turnTo(book, 'Figures');
    await press(user, `Lower ${KIN}`);
    await turnTo(book, 'Background');
    await user.click(book.getByRole('switch', { name: LAMP }));
    await user.click(book.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(now().kin).toBe(2));
    await waitFor(() => expect(now()).not.toHaveProperty('lamp'));
    expect(now().born).toBe(1207);
  });
});
