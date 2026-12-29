// @vitest-environment jsdom
// The spell list picked at the top of the first spells step (cl-4, cl-12, cl-13; mockup december/63, 63-A1 to A6), on
// the invented fixture pack scripts/fixtures/m5b-creation.fixture.json with two invented lists and a class that offers
// both. Every name is invented.
//   With a choice of lists the step holds the pick alone, the foot says "Pick a spell list first" and Next says so.
//   A list picked shows its spells; a change puts back one named spell, then two counted, each with Undo.
//   Next keeps the list on the character's creation record; the review's Change reopens the step with it picked.
//   A caster whose first spells come at a later level sees the step with the pick alone (cl-13).
//   The GM's approval card reads "Spell list: <list>" in its first section; Approve keeps it, Send back leaves it (cl-18).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean };

const LISTS = [
  { id: 'marsh-rites', name: 'Marsh rites', blurb: 'Old prayers of the fen: mending, warding, calm water.', levels: [{ level: 1, spells: ['mend-net', 'heron', 'fog-hand'] }] },
  { id: 'lamp-lore', name: 'Lamp lore', blurb: 'Lights, signs and the reading of smoke.', levels: [{ level: 1, spells: ['glimmer-spark', 'smoke-reading'] }] },
];
const SPELLS = [
  { id: 'mend-net', name: 'Mend the Net', blurb: 'Knots and tears close up as you watch.' },
  { id: 'heron', name: 'Heron’s Patience', blurb: 'Stand unseen while you do not move.' },
  { id: 'fog-hand', name: 'Fog Hand', blurb: 'A hand of fog that carries one small thing.' },
  { id: 'glimmer-spark', name: 'Glimmer spark', blurb: 'A small light that follows your hand.' },
  { id: 'smoke-reading', name: 'Smoke Reading', blurb: 'Learn which way a fire’s maker went.' },
];
/** A class like the fixture's Reed Witch, casting from a choice of the two lists. */
const caller = (name: string, casting: Record<string, unknown>) => ({ ...pack.classes![1]!, id: name.toLowerCase().replace(/ /g, '-'), name, spellcasting: { type: 'book', listId: ['marsh-rites', 'lamp-lore'], ...casting } });

/** The fixture's setting on a campaign, with the two lists, their spells, a Fen Caller (picks 2) and a Late Caller (first spells from level 2). */
function fenWorld(): { gm: string; me: string; campaign: string } {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  // Bog folk may be either caller.
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, classMaxLevels: { ...(r.classMaxLevels as object), 'fen-caller': 8, 'late-caller': 8 } } : r);
  for (const c of [...pack.classes!, caller('Fen Caller', { firstSpells: { choose: 2 } }), caller('Late Caller', { fromLevel: 2, firstSpells: { given: [] } })]) entry('class', c);
  for (const s of [...pack.spells!, ...SPELLS]) entry('spell', s);
  for (const l of [...pack.spellLists!, ...LISTS]) entry('spellList', l);
  for (const t of pack.tables!) entry('table', t);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['background', 'languages', 'hp', 'alignment'].includes(f.key));
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-10-18T12:00:00Z' }),
  );
  world.signInAs(me);
  return { gm, me, campaign };
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const pick = (user: User, name: string) => user.click(screen.getByRole('checkbox', { name: `Pick ${name}` }));
const picked = (name: string) => screen.getByRole('checkbox', { name: `Pick ${name}` }).getAttribute('aria-checked') === 'true';
const hint = () => screen.getByRole('status', { name: 'Step status' }).textContent ?? '';
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const listGroup = () => within(screen.getByRole('group', { name: /^Your spell list/ }));
const toasts = async (text: string) => expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
const tam = () => world.tables.actors.find((a) => a.name === 'Tam')!;

/** Scores, Kindred, the class, Adjust scores and Who they are (named Tam), to First spells. */
async function toSpells(user: User, klass: string) {
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await next(user);
  // The pick moves on to Class (ct-1); a Next there would only say "Pick a class first." from the button.
  await pick(user, 'Bog folk');
  await pick(user, klass);
  await next(user);
  if (heading() === 'Adjust scores') await next(user);
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Tam');
  await next(user);
  await screen.findByRole('heading', { name: 'First spells' });
}

describe('the spell list at the top of the first spells step (cl-4)', () => {
  it('holds the pick alone until a list is picked; the foot and Next say "Pick a spell list first"', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toSpells(user, 'Fen Caller');
    // Each list's row: its name, its blurb, its count; "Pick 1" over them, and nothing picked.
    expect(screen.getByRole('group', { name: /^Your spell list/ }).textContent).toContain('Pick 1');
    expect(listGroup().getByText('Old prayers of the fen: mending, warding, calm water.')).toBeTruthy();
    expect(listGroup().getByText('3 spells at level 1')).toBeTruthy();
    expect(listGroup().getByText('2 spells at level 1')).toBeTruthy();
    // #1133 R4-56: no "The spells follow once a list is picked." line; the foot's hint says it.
    expect(screen.queryByText('The spells follow once a list is picked.')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Pick Mend the Net' })).toBeNull();
    expect(hint()).toBe('Pick a spell list first');
    // Next stays a button and says why (never disabled).
    await next(user);
    expect(await tipSays('Pick a spell list first, or Decide later')).toBeTruthy();
    expect(heading()).toBe('First spells');
    // Next's pop-up (92-8) takes the next tap: closed first. A list's ⓘ opens its entry, with Pick at its foot.
    await closeTip(user);
    await user.click(listGroup().getByRole('button', { name: /Lamp lore/ }));
    await user.click(await screen.findByRole('button', { name: 'Pick Lamp lore' }));
    expect(picked('Lamp lore')).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Pick Glimmer spark' })).toBeTruthy();
  });

  it('a change of list puts back one named spell, then two counted, each with Undo restoring the old list and spells (cl-12)', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toSpells(user, 'Fen Caller');
    await pick(user, 'Marsh rites');
    expect(screen.getByRole('group', { name: /^Your spell list/ }).textContent).toContain('1 of 1 picked');
    expect(screen.queryByText('The spells follow once a list is picked.')).toBeNull();
    expect(hint()).toBe('2 spells to go');
    await pick(user, 'Mend the Net');

    await pick(user, 'Lamp lore');
    await toasts('Lamp lore picked. Mend the Net put back.');
    expect(picked('Lamp lore')).toBe(true);
    expect(screen.queryByRole('checkbox', { name: 'Pick Mend the Net' })).toBeNull();
    await user.click(screen.getAllByRole('button', { name: 'Undo' }).at(-1)!);
    expect(picked('Marsh rites')).toBe(true);
    expect(picked('Mend the Net')).toBe(true);

    await pick(user, 'Fog Hand');
    await pick(user, 'Lamp lore');
    await toasts('Lamp lore picked. 2 spells from Marsh rites put back.');
    await user.click(screen.getAllByRole('button', { name: 'Undo' }).at(-1)!);
    expect(picked('Mend the Net') && picked('Fog Hand')).toBe(true);
  });

  it('Next keeps the list with the creation picks; the review’s Change reopens the step with it picked', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toSpells(user, 'Fen Caller');
    await pick(user, 'Lamp lore');
    await pick(user, 'Glimmer spark');
    await pick(user, 'Smoke Reading');
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    expect(tam().spell_book).toEqual(['glimmer-spark', 'smoke-reading']);
    expect((tam().creation as { spellList?: string }).spellList).toBe('lamp-lore');
    // Through the existing creation command (hard rule 3): no new kind of event.
    expect(world.tables.events.some((e) => e.type === 'character.edit' && JSON.stringify(e.payload ?? e).includes('lamp-lore'))).toBe(true);

    await user.clear(screen.getByRole('textbox', { name: 'Starting coin' }));
    await user.type(screen.getByRole('textbox', { name: 'Starting coin' }), '10');
    while (!screen.queryByRole('button', { name: 'Send to the GM' })) {
      await next(user);
      await screen.findByRole('heading', { level: 1 });
    }
    await user.click(screen.getByRole('button', { name: 'Change First spells' }));
    await screen.findByRole('heading', { name: 'First spells' });
    expect(picked('Lamp lore')).toBe(true);
    expect(picked('Smoke Reading')).toBe(true);
  });

  it('a caster whose first spells come at a later level sees the step with the pick alone (cl-13)', async () => {
    fenWorld();
    const user = userEvent.setup();
    await toSpells(user, 'Late Caller');
    expect(hint()).toBe('Pick a spell list first');
    await pick(user, 'Marsh rites');
    expect(screen.queryByRole('checkbox', { name: 'Pick Mend the Net' })).toBeNull();
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    expect((tam().creation as { spellList?: string }).spellList).toBe('marsh-rites');
  });
});

describe("the GM's approval card names the picked spell list (cl-18, a5-6)", () => {
  /** A character of this class waiting for the GM, with this creation record; the GM's Players tab open on its card. */
  async function gmCard(classRef: string, creation: Record<string, unknown>) {
    const ids = fenWorld();
    const id = world.addCharacter(ids.campaign, 'Tam', { ownerId: ids.me, approval: 'pending' });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { level: 1, hp_current: 4, hp_max: 4, notes: '', race_ref: 'bog-folk', fields: {}, classes: [{ classRef, level: 1, xp: 0 }], creation });
    world.signInAs(ids.gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await screen.findByRole('group', { name: 'New character waiting: Tam' });
    return user;
  }
  /** The card's first section, "Who they are". */
  const firstSection = () => {
    const card = screen.getByRole('region', { name: 'Tam, as made' });
    const sections = card.querySelectorAll('.review__section');
    return sections[0] as HTMLElement;
  };

  // Purpose (cl-18): the GM reads the list the player picked as a line in the card's first section, with no control of
  // its own; the GM's Approve confirms it, and the approved character keeps the list.
  it('reads "Spell list: <list>" in the first section, with no control; Approve keeps the list', async () => {
    const user = await gmCard('fen-caller', { spellList: 'lamp-lore' });
    await waitFor(() => expect(within(firstSection()).getByText('Spell list: Lamp lore')).toBeTruthy());
    expect(within(firstSection()).getByText('Who they are')).toBeTruthy();
    expect(within(firstSection()).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Spell list: Lamp lore').closest('button')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(tam().approval).toBe('approved'));
    expect((tam().creation as { spellList?: string }).spellList).toBe('lamp-lore');
  });

  // Purpose (cl-18, a5-6): a class with one list leaves the GM nothing to confirm, so the card has no such line.
  it('a class with one list shows no spell list line', async () => {
    await gmCard('reed-witch', {});
    await screen.findByText('Who they are');
    expect(screen.queryByText(/^Spell list:/)).toBeNull();
  });

  // Purpose (cl-18): the GM's Send back leaves the pick on the record and the character unapproved, so the list is not
  // yet fixed (the list is fixed only at approval).
  it('Send back leaves the pick on the record, not fixed', async () => {
    const user = await gmCard('fen-caller', { spellList: 'marsh-rites' });
    await screen.findByText('Spell list: Marsh rites');
    await user.click(screen.getByRole('button', { name: 'Send back' }));
    const sends = screen.getAllByRole('button', { name: 'Send back' });
    await user.click(sends.at(-1)!);
    await waitFor(() => expect(tam().approval).toBe('rejected'));
    expect((tam().creation as { spellList?: string }).spellList).toBe('marsh-rites');
  });
});
