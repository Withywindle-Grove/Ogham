// @vitest-environment jsdom
// A trait's powers at the pick step (spec magic-loop, MG4, #664; mg-12; frames 68-E1 and 68-E2): the entry a pick row
// opens lists the powers it grants under Powers, after Rules, before the player picks it; since #706 (CEF3, finding 6
// of creation-entry-format sitting A; frame 70-A1) as the Advantages are, a sub-heading over bullets with bold lead-ins,
// and with no "In short" (cef-4). Rendered on the stand-in database through guided creation. Invented content only
// (hard rule 2).
//   Purpose: an entry with two powers lists both under the Powers sub-heading, in the pack's order, each its name in
//   bold closed by a full stop and its uses in words; "Casts <spell>" opens the spell's entry, and its way back returns
//   to the trait's entry; a power with no spell has no link; an entry with no powers has no Powers heading; the entry
//   has no "In short" line; the pick row's blurb is unchanged.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetFileLinks } from '../core/files.ts';
import { Root } from './App.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

function powersWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: {} }] });
  entry('spell', 'spark-of-the-fen', 'Spark of the Fen', { duration: 'Instant', range: 'Touch', notes: 'A cold blue spark leaps from the fingertip.' });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'bloodline', label: 'Bloodline', type: 'list', from: 'fen-bloodlines' }] });
  entry('traitList', 'fen-bloodlines', 'Bloodline', {
    die: 'd10',
    entries: [
      {
        id: 'frost-touched',
        name: 'Frost-touched',
        min: 7,
        max: 8,
        blurb: 'Pale skin, cold breath.',
        notes: 'Your breath can freeze. Once a day you breathe a cone of frost.',
        abilities: [
          { name: 'Frost breath', note: 'A cone of frost.', uses: { count: 1, per: 'day' } },
          { name: 'Glimmer of ice', note: 'One glimmer.', uses: { count: 1, per: 'day' }, spellId: 'spark-of-the-fen' },
        ],
      },
      { id: 'heron-kin', name: 'Heron-kin', min: 9, max: 10, blurb: 'Long legs, keen eyes.', notes: 'Wades where others sink.' },
      { id: 'reed-born', name: 'Reed-born', min: 1, max: 6, blurb: 'Born among the reeds.' },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.field_definitions.push({ id: 'field-STR', campaign_id: campaign, applies_to: 'pc', key: 'STR', label: 'Strength', type: 'number', choices: [], field_group: 'Abilities', sort_order: 0, show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' });
  world.tables.field_definitions.push({ id: 'field-bloodline', campaign_id: campaign, applies_to: 'pc', key: 'bloodline', label: 'Bloodline', type: 'list', choices: [], field_group: 'Identity', sort_order: 1, show_on_card: true, hidden: false, fill: null, required: false, from_list: 'fen-bloodlines', created_at: '2026-10-18T12:00:00Z' });
  world.signInAs(me);
}

type User = ReturnType<typeof userEvent.setup>;

async function toBloodline(user: User) {
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Wren');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Bloodline' });
}

/** The entry's labelled lines, in order, as the book format draws them. */
const labels = (dialog: HTMLElement) => [...dialog.querySelectorAll('.book-label')].map((l) => l.textContent);

/** The entry's sub-headings, in order (Advantages, Powers…). */
const subheads = (dialog: HTMLElement) => [...dialog.querySelectorAll('.book-subhead')].map((l) => l.textContent);

/** The Powers list's items, as read, and their bold lead-ins. */
const powerItems = (dialog: HTMLElement) => [...dialog.querySelectorAll('.book-list li')].map((l) => l.textContent);
const leadIns = (dialog: HTMLElement) => [...dialog.querySelectorAll('.book-list li > b')].map((b) => b.textContent);

describe("a trait's powers at the pick step (mg-12)", () => {
  // An entry with two powers lists both under the Powers sub-heading, in the pack's order, as the Advantages are: a
  // bold lead-in closed by a full stop, then its uses in words; the spell is a link, the other power none (frame 70-A1).
  it('lists each power under Powers as a bold lead-in, its uses in words and the spell it casts', async () => {
    powersWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    // The pick row is unchanged: its blurb, no powers.
    expect(screen.getByText('Pale skin, cold breath.')).toBeTruthy();
    expect(screen.queryByText(/Frost breath/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Frost-touched' });
    expect(labels(dialog)).toEqual(['Roll', 'Rules']);
    expect(subheads(dialog)).toEqual(['Powers']);
    expect(leadIns(dialog)).toEqual(['Frost breath.', 'Glimmer of ice.']);
    expect(powerItems(dialog)).toEqual(['Frost breath. 1 use a day.', 'Glimmer of ice. 1 use a day. Casts Spark of the Fen.']);
    const links = within(dialog).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Spark of the Fen']);
  });

  // "Casts <spell>" opens the spell's entry; its way back returns to the trait's entry, Pick still at its foot.
  it("Casts opens the spell's entry, and Back returns to the trait's", async () => {
    powersWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Frost-touched' })).getByRole('link', { name: 'Spark of the Fen' }));
    const spell = await screen.findByRole('dialog', { name: 'Spark of the Fen' });
    expect(within(spell).getByText('A cold blue spark leaps from the fingertip.')).toBeTruthy();
    await user.click(within(spell).getByRole('button', { name: 'Back to Frost-touched' }));
    const back = await screen.findByRole('dialog', { name: 'Frost-touched' });
    expect(within(back).getByRole('button', { name: 'Pick Frost-touched' })).toBeTruthy();
  });

  // #675 (magic loop review, finding 4): the spell entry opened from Powers reads the spell's text as the Magic tab
  // does, so notes written in blocks show with their lead-in, and the full rules show, not the one-line blurb.
  it("the spell's entry shows notes written in blocks, not just its blurb", async () => {
    powersWorld();
    const spark = world.tables.library_entries.find((e) => e.pack_entry_id === 'spark-of-the-fen')!;
    spark.data = { ...(spark.data as Record<string, unknown>), blurb: 'A blue spark.', notes: { blocks: [{ p: 'A cold blue spark leaps from the fingertip.' }, { lead: 'Wet', text: 'It fizzles in rain.' }] } };
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Frost-touched' })).getByRole('link', { name: 'Spark of the Fen' }));
    const spell = await screen.findByRole('dialog', { name: 'Spark of the Fen' });
    expect(within(spell).getByText('A cold blue spark leaps from the fingertip.')).toBeTruthy();
    expect(within(spell).getByText(/It fizzles in rain\./)).toBeTruthy();
    expect(within(spell).queryByText('A blue spark.')).toBeNull();
  });

  // Ruling C on ⚑ #623 (#706): the spell a power casts draws a table its notes name (`tableRef`), titled, from the
  // tables the player's setting holds; a GM-only table, which the player's setting never holds, draws nothing.
  it("the power's spell entry draws a table its notes name; a GM-only table draws nothing", async () => {
    powersWorld();
    const spark = world.tables.library_entries.find((e) => e.pack_entry_id === 'spark-of-the-fen')!;
    spark.data = { ...(spark.data as Record<string, unknown>), notes: { blocks: [{ p: 'A cold blue spark leaps from the fingertip.' }, { tableRef: 'spark-colours' }, { tableRef: 'gm-sparks' }] } };
    const table = (id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'table', pack_entry_id: id, name, data: { id, name, ...data } });
    table('spark-colours', 'Spark colours', { gmOnly: false, die: 'd4', rows: [{ min: 1, max: 4, result: 'Pale blue' }] });
    table('gm-sparks', 'Hidden sparks', { die: 'd4', rows: [{ min: 1, max: 4, result: 'A secret ember' }] });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Frost-touched' })).getByRole('link', { name: 'Spark of the Fen' }));
    const spell = within(await screen.findByRole('dialog', { name: 'Spark of the Fen' }));
    expect(spell.getByRole('table', { name: /Spark colours/ })).toBeTruthy();
    expect(spell.getByText('Pale blue')).toBeTruthy();
    expect(spell.queryByText(/Hidden sparks/)).toBeNull();
    expect(spell.queryByText('A secret ember')).toBeNull();
  });

  // Review finding 9 (68-E1): a power whose spell the setting lacks keeps its own words, with no link and no words of
  // the build's own after them.
  it('a power whose spell the setting lacks shows its words alone', async () => {
    powersWorld();
    const list = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-bloodlines')!;
    const data = list.data as Record<string, unknown>;
    const entries = (data.entries as Record<string, unknown>[]).map((e) => (e.id === 'frost-touched' ? { ...e, abilities: [{ name: 'Glimmer of ice', uses: { count: 1, per: 'day' }, spellId: 'gone-spell' }] } : e));
    list.data = { ...data, entries };
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Frost-touched' });
    expect(powerItems(dialog)).toEqual(['Glimmer of ice. 1 use a day.']);
    expect(within(dialog).queryByRole('link')).toBeNull();
  });

  // An entry that grants no power shows no Powers heading.
  it('an entry with no powers has no Powers heading', async () => {
    powersWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    await user.click(screen.getByRole('button', { name: /^9–10: Heron-kin/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Heron-kin' });
    expect(labels(dialog)).not.toContain('Powers');
    expect(subheads(dialog)).not.toContain('Powers');
  });

  // cef-4 (#706): the entry gives only what the row does not, so the blurb the row shows is not repeated as "In short".
  it('the entry has no "In short" line; the row keeps the blurb', async () => {
    powersWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    expect(screen.getByText('Pale skin, cold breath.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^7–8: Frost-touched/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Frost-touched' });
    expect(within(dialog).queryByText('In short')).toBeNull();
    expect(within(dialog).queryByText(/Pale skin, cold breath\./)).toBeNull();
  });

  // cef-4 meets cef-9 (#706; spec, Further Notes, "The cef-4 and cef-9 meeting"): on a list with no die, an entry whose
  // only content was its blurb, once "In short" goes, says nothing beyond its row, so its row has no ⓘ and its name
  // opens nothing; Pick picks. (On a rolled list its Roll line is still more, so the ⓘ stays.)
  it('an entry with only a blurb has no ⓘ on its row, and Pick still picks it', async () => {
    powersWorld();
    const list = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-bloodlines')!;
    const data = { ...(list.data as Record<string, unknown>) };
    delete data.die;
    list.data = data;
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toBloodline(user);
    expect(screen.getByText('Born among the reeds.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Reed-born/ })).toBeNull();
    // Its neighbour with rules keeps its ⓘ.
    expect(screen.getByRole('button', { name: /^Heron-kin/ })).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /Pick Reed-born/ }));
    expect(screen.getByRole('checkbox', { name: /Reed-born/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('dialog', { name: 'Reed-born' })).toBeNull();
  });
});
