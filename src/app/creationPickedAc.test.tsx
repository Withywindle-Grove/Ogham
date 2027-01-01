// @vitest-environment jsdom
// Creation's armour class counts the traits picked so far (pp-14; review of #651, the #626 fix line), on the invented
// fixture pack scripts/fixtures/m5b-creation.fixture.json with one background given an `acBonus`. Purpose, in plain
// words: a background picked at creation whose entry carries "+1 to armour class" raises the AC creation shows in its
// review's Derived values, as the sheet will once the character is made; one with no bonus leaves the AC as before.
// Every name and number is invented (hard rule 2).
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

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean };

/**
 * The fixture on a campaign, the Bog folk backgrounds on the layout's background field; Eel catcher gives +1 AC. With
 * `omens` the birth omens have a field of their own, after the background's, and Heron at dawn a better chance to hark.
 */
function fenWorld({ omens = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r);
  for (const c of pack.classes!) entry('class', c);
  for (const i of pack.items!) entry('item', i);
  for (const k of pack.startingKits!) entry('startingKit', k);
  for (const h of pack.hooks!) entry('hook', h);
  for (const t of pack.traitLists!) {
    const entries = (t.entries as Record<string, unknown>[]).map((e) => (e.id === 'eel-catcher' ? { ...e, acBonus: 1, skillTargets: { hark: 3 } } : omens && e.id === 'heron-at-dawn' ? { ...e, skillTargets: { hark: 4 } } : e));
    entry('traitList', { ...t, entries, ...(omens ? { option: undefined } : {}) });
  }
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['languages', 'hp', 'alignment', ...(omens ? [] : ['omen'])].includes(f.key));
  layout.forEach((f, order) => {
    const fromList = f.key === 'background' ? 'fen-backgrounds-bog-folk' : f.key === 'omen' ? 'fen-omens' : null;
    const type = f.type === 'list' && !f.choices?.length && !fromList ? 'text' : f.type;
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, from_list: fromList, created_at: '2026-10-18T12:00:00Z' });
  });
  world.signInAs(me);
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
/** The review's Armour row, as read: its figure and its parts. */
const armour = () => screen.getByRole('button', { name: /^Armour/ }).textContent;

/** The review's Hark row, the chance at the skill (rolled the number or higher). */
const hark = () => screen.getByRole('button', { name: /^Hark/ }).textContent;

/** Guided creation as a Bog folk Lantern Warden named Wren, up to Who they are with the name typed. */
async function toWho(user: User) {
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await next(user);
  // The pick moves on to Class (ct-1); a Next there would only say "Pick a class first." from the button.
  await user.click(screen.getByRole('checkbox', { name: 'Pick Bog folk' }));
  await user.click(screen.getByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await next(user);
  if (heading() === 'Adjust scores') await next(user);
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Wren Eelsby');
}

/** On from there to the review, picking `background` on its step. */
async function toReview(user: User, background: string) {
  await toWho(user);
  for (let step = 0; step < 6; step++) {
    // A step can take a moment to draw (the review reads the picks' gear).
    const title = (await screen.findByRole('heading', { level: 1 })).textContent;
    if (/Review/.test(document.body.textContent ?? '')) break;
    if (title === 'Bog folk backgrounds') await user.click(screen.getByRole('checkbox', { name: new RegExp(background) }));
    await next(user);
  }
  expect(document.body.textContent).toContain('Review');
}

describe('creation’s armour class with a picked trait (pp-14)', () => {
  // Reed cutter carries no bonus: the AC is as before. Eel catcher carries +1: the AC rises, its part named. It also has a
  // better chance to hark (#2662), and the chance creation shows is then the trait's.
  it('counts a picked background’s acBonus into the AC creation shows, and its better chance at a skill', async () => {
    fenWorld();
    let user = userEvent.setup();
    render(<Root db={world.db} />);
    await toReview(user, 'Reed cutter');
    expect(armour()).toBe('Armour10unarmoured, Nimbleness +0');
    expect(hark()).toBe('Hark64+ when wading');
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    sessionStorage.clear();
    fenWorld();
    user = userEvent.setup();
    render(<Root db={world.db} />);
    await toReview(user, 'Eel catcher');
    expect(armour()).toBe('Armour11unarmoured, Nimbleness +0, Eel catcher +1');
    expect(hark()).toBe('Hark3');
    // The field linked to the skill is saved with the trait's number, though the trait is picked after the class.
    await user.click(screen.getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(world.tables.actors.map((a) => String((a.fields as Record<string, unknown>).hark))).toEqual(['3']));

    // Sent back and sent again: the trait's number still counts, also where the saved one was the class's.
    const made = world.tables.actors[0]!;
    Object.assign(made, { approval: 'rejected', review_note: 'Tell me more.', review_sections: [], fields: { ...(made.fields as object), hark: 6 } });
    cleanup();
    forgetCampaignSetting();
    sessionStorage.clear();
    user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Wren Eelsby' }));
    await user.click((await screen.findAllByRole('button', { name: 'Send to the GM' })).at(-1)!);
    await waitFor(() => expect(world.tables.actors[0]!.approval).toBe('pending'));
    expect(String((world.tables.actors[0]!.fields as Record<string, unknown>).hark)).toBe('3');
  }, 20_000);

  // Purpose: Save and leave with picks on two trait lists still unsaved (#2653) keeps the better chance of each (#2662):
  // the second list saved starts from what the first one saved, not from what the screen filled before both.
  it('Save and leave with two lists unsaved keeps the better chance of the last one too', async () => {
    fenWorld({ omens: true });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toWho(user);
    const goTo = async (title: string, tap: string) => {
      for (let step = 0; step < 6 && heading() !== title; step++) {
        const here = heading();
        await user.click(screen.queryByRole('button', { name: tap }) ?? screen.getByRole('button', { name: 'Next' }));
        await waitFor(() => expect(heading()).not.toBe(here));
      }
      expect(heading()).toBe(title);
    };
    await goTo('Birth omens', 'Decide later');
    await user.click(screen.getByRole('checkbox', { name: /Heron at dawn/ }));
    await goTo('Bog folk backgrounds', 'Back');
    await user.click(screen.getByRole('checkbox', { name: /Eel catcher/ }));
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(within(screen.getByRole('dialog', { name: 'More' })).getByRole('button', { name: /^Save and leave/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Next' })).toBeNull());
    expect(world.tables.actors[0]!.fields).toMatchObject({ omen: 'heron-at-dawn', background: 'eel-catcher' });
    expect(String((world.tables.actors[0]!.fields as Record<string, unknown>).hark)).toBe('3');
  }, 20_000);
});
