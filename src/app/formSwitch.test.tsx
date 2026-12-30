// @vitest-environment jsdom
// Class forms (eq-8, ruled 2026-11-04, docs/design/rulings/m5b-pack-review-area-3-2026-11-04.md; area 3 order 10):
// a class with forms shows a Form switch on the sheet's Combat block; switching is logged with Undo; gear the new
// form can't use comes off in the same change, carried, with the reason; Undo puts the form and the gear back.
// Clicked through against the stand-in database. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { openTab } from '../testing/playerTabs.ts';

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
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

/** A Phase kin (Dawn phase: anything; Dusk phase: knives only, no armour) wearing an iron coat and holding a knife. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { attack: { unarmouredAC: 10, style: 'ascending' } });
  entry('class', 'phase-kin', 'Phase kin', {
    hitDie: 'd6',
    armourAllowed: { types: 'any', shields: true },
    weaponsAllowed: { mode: 'any' },
    forms: [
      { id: 'dawn-phase', name: 'Dawn phase', weaponsAllowed: { mode: 'any' }, armourAllowed: { types: 'any', shields: true }, note: 'Any weapon or armour.' },
      { id: 'dusk-phase', name: 'Dusk phase', weaponsAllowed: { mode: 'list', ids: ['eel-knife'] }, armourAllowed: { types: [], shields: false }, note: 'Knives only; no armour or shield.' },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 6, hp_max: 6, classes: [{ classRef: 'phase-kin', level: 1, xp: 0 }] });
  world.addMember(campaign, sam, 'player', wren);
  const line = (id: string, name: string, category: string, item_data: Record<string, unknown>, sourceEntryId: string | null = null) =>
    world.tables.inventory_lines.push({
      id, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name, category, weight_coin: null, slots: null,
      stack: 1, qty: 1, container_line_id: null, equipped: true, how_got: 'found', cost: '', notes: '', item_data,
      source_pack_id: sourceEntryId ? 'pack-fen' : null, source_entry_id: sourceEntryId, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false,
      approval: 'approved', per_units: 1, base_armour_id: null, version: 1, created_at: '2026-10-23T10:00:00Z',
    });
  line('line-coat', 'Iron coat', 'armour', { slot: 'armour', armourType: 'heavy', armour: { base: 16 } });
  line('line-knife', 'Eel knife', 'weapon', { slot: 'hand', hands: 1, weaponTags: ['Melee'] }, 'eel-knife');
  const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
  const play = () => world.tables.character_play.find((p) => p.actor_id === wren) ?? null;
  return { gm, sam, campaign, wren, lineOf, play };
}

async function openSheet(who: string) {
  world.signInAs(who);
  forgetCampaignSetting();
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openFullSheetFromMenu(user);
  return user;
}

const toastUndo = async (text: RegExp) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });

describe('the class form switch (eq-8)', () => {
  // Purpose (the plan's test): switching form takes off gear the new form can't use, in the same logged change; the
  // toast says what came off and why; the knife the form allows stays in hand; one Undo puts the form and the gear back.
  it('switching form takes off gear the new form can’t use; Undo puts it all back', async () => {
    const t = table();
    const user = await openSheet(t.sam);
    const form = within(await screen.findByRole('group', { name: 'Form' }));
    expect(form.getByRole('button', { name: 'Dawn phase ✓' }).getAttribute('aria-pressed')).toBe('true');
    expect(form.getByText('Any weapon or armour.')).toBeTruthy();
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    await waitFor(() => expect(t.play()?.form_id).toBe('dusk-phase'));
    expect(t.play()?.form_name).toBe('Dusk phase');
    expect(t.lineOf('line-coat').equipped).toBe(false);
    expect(t.lineOf('line-knife').equipped).toBe(true);
    const events = world.tables.events.filter((e) => e.type === 'character.setForm');
    expect(events).toHaveLength(2);
    expect(new Set(events.map((e) => e.request_id)).size).toBe(1);
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Form' })).getByRole('button', { name: 'Dusk phase ✓' }).getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByText('Knives only; no armour or shield.')).toBeTruthy();
    // The warning toast (page 92 part 2, 92-9): the switch in bold, what came off on its warning line.
    expect(screen.getByText(/Iron coat came off and is carried: Phase kin can't use Iron coat in Dusk phase\./).closest('.toast')).toBeTruthy();
    await user.click(await toastUndo(/^Wren is now in Dusk phase\.$/));
    await waitFor(() => expect(t.lineOf('line-coat').equipped).toBe(true));
    expect(t.play()?.form_id ?? null).toBeNull();
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Form' })).getByRole('button', { name: 'Dawn phase ✓' }).getAttribute('aria-pressed')).toBe('true'));
  });

  /** While `when()` holds, reads (`select`) or changes (`update`) of the pack's lines fail, changing nothing. */
  function failLines(step: 'select' | 'update', when: (values?: Record<string, unknown>) => boolean) {
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Record<string, (values?: Record<string, unknown>) => { failing: (error: { message: string }) => unknown }>;
      if (table !== 'inventory_lines') return query;
      const run = query[step]!.bind(query);
      query[step] = (values) => (when(values) ? (run(values).failing({ message: 'The connection dropped.' }) as ReturnType<typeof run>) : run(values));
      return query;
    }) as never);
  }

  // Purpose (#1990): what the character wears can't be read, so the switch refuses and says so, and the form stays;
  // read again, the same tap switches and takes the gear off.
  it('with the pack unread the form is not changed, and the chip says why', async () => {
    const t = table();
    const user = await openSheet(t.sam);
    const form = within(await screen.findByRole('group', { name: 'Form' }));
    let broken = true;
    failLines('select', () => broken);
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    const said = await screen.findByText("Couldn't read what Wren carries. Check your connection and try again.");
    expect(said.closest('.button-tip')).toBeTruthy();
    expect(t.play()).toBeNull();
    expect(t.lineOf('line-coat').equipped).toBe(true);
    broken = false;
    await user.keyboard('{Escape}');
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    await waitFor(() => expect(t.play()?.form_id).toBe('dusk-phase'));
    expect(t.lineOf('line-coat').equipped).toBe(false);
  });

  // Purpose (#1990): the gear comes off before the form changes: when the second piece doesn't come off, the form is as
  // it was, and the same tap again takes off what is left and switches.
  it('when one piece of gear doesn’t come off the form is not changed, and the next tap finishes', async () => {
    const t = table();
    // A second heavy piece, so that two come off.
    world.tables.inventory_lines.push({ ...t.lineOf('line-coat'), id: 'line-helm', name: 'Iron helm' });
    const user = await openSheet(t.sam);
    const form = within(await screen.findByRole('group', { name: 'Form' }));
    let sent = 0;
    let broken = true;
    failLines('update', () => broken && ++sent === 2);
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    expect(await screen.findByText('The connection dropped.')).toBeTruthy();
    expect(t.play()).toBeNull();
    expect([t.lineOf('line-coat').equipped, t.lineOf('line-helm').equipped].sort()).toEqual([false, true]);
    broken = false;
    await user.keyboard('{Escape}');
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    await waitFor(() => expect(t.play()?.form_id).toBe('dusk-phase'));
    expect([t.lineOf('line-coat').equipped, t.lineOf('line-helm').equipped]).toEqual([false, false]);
    expect(t.lineOf('line-knife').equipped).toBe(true);
  });

  // Purpose: the GM switches any character's form from the sheet (View sheet); tapping the current form says it's
  // already that one in the pop-up from that chip, and nothing is written; a form that takes nothing off shows in the
  // chips with no toast (page 92 part 2, 92-7, 92-8).
  it('the GM switches a form that takes nothing off with no toast; the current form says so from its chip', async () => {
    const t = table();
    Object.assign(t.lineOf('line-coat'), { equipped: false });
    world.signInAs(t.gm);
    forgetCampaignSetting();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: "View Wren’s sheet" }));
    const form = within(await screen.findByRole('group', { name: 'Form' }));
    await user.click(form.getByRole('button', { name: 'Dawn phase ✓' }));
    const already = await screen.findByText('Wren is already in Dawn phase.');
    expect(already.closest('.button-tip')).toBeTruthy();
    expect(already.closest('.toast')).toBeNull();
    expect(t.play()).toBeNull();
    // The pop-up closes at the next tap, which does nothing else; the tap after it switches.
    await user.keyboard('{Escape}');
    await user.click(form.getByRole('button', { name: 'Dusk phase' }));
    await waitFor(() => expect(t.play()?.form_id).toBe('dusk-phase'));
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Form' })).getByRole('button', { name: 'Dusk phase ✓' }).getAttribute('aria-pressed')).toBe('true'));
    expect(screen.queryByText(/Wren is now in Dusk phase/)).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'character.setForm')).toHaveLength(1);
  });
});
