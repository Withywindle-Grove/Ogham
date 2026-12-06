// @vitest-environment jsdom
// The "Picked: <list name>" chip group on the sheet's Traits (ticket #691, PP8c; frames 64-A1, 64-A4 and 64-A5 of
// december/64, approved 2026-12-05). Seam 2: the full sheet rendered over a setting with a trait list.
// Purposes, in plain words:
//   1. A Details value with one pick shows, in Traits, the quiet label "Picked: <list name>" over one chip that opens
//      that entry, with its Counts line.
//   2. A Details value with two picks shows one chip per pick, and the second chip opens the second entry with its own
//      Counts line (before this ticket only the first entry could be opened).
//   3. A long list name is the group's label in full; the chip adds no word to the entry's name.
//   4. A character who picked nothing from a list has no Picked group.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const LONG_LIST = 'Hedge gifts of the Long Halls beneath the Drowned Causeway';
const giftList = (name: string) => ({
  id: 'hedge-gifts',
  name,
  rolls: 2,
  entries: [
    { id: 'owl-eye', name: 'Owl eye', blurb: 'You see by the faintest glow under the hills.', acBonus: { value: 1, when: 'in the dark' } },
    { id: 'moss-cloak', name: 'Moss cloak', blurb: 'Moss hides you among the reeds.', acBonus: 1 },
    { id: 'reed-whistle', name: 'Reed whistle', blurb: 'You call birds to you.' },
  ],
});

let world: FakeWorld;
const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean; from?: string };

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

/** A level 3 Bog folk Lantern Warden whose Hedge gift field holds `gift` (one id, or several joined by "; "). */
function fenWorld(gift: string, listName = 'Hedge gifts') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r);
  for (const c of pack.classes!) entry('class', c);
  for (const h of pack.hooks!) entry('hook', h);
  for (const t of pack.fieldTemplates!) entry('fieldTemplate', t);
  entry('traitList', giftList(listName));
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const fields = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => f.key !== 'hp' && !f.from);
  fields.forEach((f, order) => {
    const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, from_list: null, created_at: '2026-10-18T12:00:00Z' });
  });
  world.tables.field_definitions.push({ id: 'field-gift', campaign_id: campaign, applies_to: 'pc', key: 'gift', label: 'Hedge gift', type: 'list', choices: [], field_group: 'Details', sort_order: fields.length, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'hedge-gifts', created_at: '2026-10-18T12:00:00Z' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 3, hp_current: 6, hp_max: 6, race_ref: 'bog-folk', fields: { MUS: 10, NIM: 10, gift }, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }] });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
}

async function openTraits(gift: string, listName?: string) {
  fenWorld(gift, listName);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openFullSheetFromMenu(user);
  return { user, traits: within(await screen.findByRole('region', { name: 'Traits' })) };
}

describe('the Picked chip group on Traits (#691)', () => {
  // Purpose 1.
  it('shows one pick as one chip under "Picked: <list name>", opening its entry with its Counts line', async () => {
    const { user, traits } = await openTraits('moss-cloak');
    const group = within(traits.getByRole('group', { name: 'Picked: Hedge gifts' }));
    expect(group.getByText('Picked: Hedge gifts')).toBeTruthy();
    const chips = group.getAllByRole('button');
    expect(chips.map((c) => c.getAttribute('aria-label'))).toEqual(['Moss cloak: open its entry']);
    await user.click(chips[0]!);
    const entry = within(await screen.findByRole('dialog', { name: 'Moss cloak' }));
    expect(entry.getByText('+1 to armour class.')).toBeTruthy();
  });

  // Purpose 2.
  it('shows a chip per pick, and the second opens its own entry and Counts line', async () => {
    const { user, traits } = await openTraits('owl-eye; moss-cloak');
    const group = within(traits.getByRole('group', { name: 'Picked: Hedge gifts' }));
    expect(group.getAllByRole('button').map((c) => c.textContent)).toEqual(['Owl eye', 'Moss cloak']);
    await user.click(group.getByRole('button', { name: 'Moss cloak: open its entry' }));
    expect(within(await screen.findByRole('dialog', { name: 'Moss cloak' })).getByText('+1 to armour class.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    await user.click(group.getByRole('button', { name: 'Owl eye: open its entry' }));
    expect(within(await screen.findByRole('dialog', { name: 'Owl eye' })).getByText('+1 to armour class, in the dark only (shown on your Armour class tile).')).toBeTruthy();
  });

  // Purpose 3.
  it('names a long list in full, and the chip says the entry’s name alone', async () => {
    const { traits } = await openTraits('reed-whistle', LONG_LIST);
    const group = within(traits.getByRole('group', { name: `Picked: ${LONG_LIST}` }));
    expect(group.getByText(`Picked: ${LONG_LIST}`)).toBeTruthy();
    expect(group.getByRole('button', { name: 'Reed whistle: open its entry' }).textContent).toBe('Reed whistle');
  });

  // Purpose 4.
  it('draws no Picked group when nothing was picked', async () => {
    const { traits } = await openTraits('');
    expect(traits.queryByRole('group', { name: /^Picked:/ })).toBeNull();
  });
});
