// @vitest-environment jsdom
// A trait's Counts line on the full sheet (pp-14, ticket #627; frames 64-A3 and 64-A6 of december/64, approved
// 2026-12-05). Seam 2: the entries read over the setting, and the full sheet rendered over them.
// Purposes, in plain words:
//   1. A picked trait's entry shows its Counts line after what it does and before From: armour class, experience and
//      retainers' loyalty, one sentence each (64-A3's figures).
//   2. A picked trait that counts nothing shows no Counts line; one whose words are its Rules line has it right after.
//   3. A kindred's trait with temporary hit points by level names the row for the character's level (64-A6).
//   4. The chip and the row keep their words as built: the Counts line adds no word to them.
//   5. Creation's entry (no level given) has no Counts line: the line is the sheet's.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { traitsOf } from '../modules/characters/bonuses.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { countsContext, fieldEntries, traitEntry, type EntryContext, type ListedEntry } from '../modules/characters/listEntries.ts';
import { chipLabel, traitGroups } from '../modules/characters/traitChips.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const hedgeGifts = {
  id: 'hedge-gifts',
  name: 'Hedge gifts',
  entries: [
    { id: 'owl-eye', name: 'Owl eye', blurb: 'You see by the faintest glow under the hills.', acBonus: { value: 1, when: 'in the dark' }, xpBonus: 10, retainerLoyaltyBonus: 1 },
    { id: 'reed-whistle', name: 'Reed whistle', blurb: 'You call birds to you.' },
    { id: 'moss-cloak', name: 'Moss cloak', notes: 'Moss hides you among the reeds.', acBonus: 1 },
  ],
};
const MOSS = { name: 'Moss hide', note: 'Moss grows thick on your skin after a rest.', grantsTempHp: { byLevel: [{ level: 1, dice: '1d4' }, { level: 3, dice: '2d4' }], duration: 'until rest' } };

const COUNTS = '+1 to armour class, in the dark only (shown on your Armour class tile). +10% to experience (in your Experience bonus). +1 to your retainers’ loyalty.';

describe('the Counts line in the entries (pp-14)', () => {
  const all: ListedEntry[] = [{ kind: 'traitList', packEntryId: 'hedge-gifts', name: 'Hedge gifts', data: hedgeGifts }];
  const giftField = { id: 'field-gift', campaignId: 'c', key: 'gift', label: 'Hedge gift', type: 'list', choices: [], group: 'Details', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'hedge-gifts' } as FieldDefinition;
  const ctx = (level?: number): EntryContext => ({ all, rulesSets: [], packName: () => '', scores: {}, label: (k) => k, raceRef: null, classRef: null, ...(level !== undefined ? { level } : {}) });

  // Purposes 1, 2 and 5.
  it('puts the line before From on the sheet, none for a trait that counts nothing, none in creation', () => {
    const [owl] = fieldEntries(ctx(3), giftField, 'owl-eye', [giftField]);
    expect(owl!.headings.slice(0, 2)).toEqual([{ label: 'Counts', text: COUNTS }, { label: 'From', text: 'Hedge gifts' }]);
    const [reed] = fieldEntries(ctx(3), giftField, 'reed-whistle', [giftField]);
    expect(reed!.headings.map((h) => h.label)).not.toContain('Counts');
    // Words in its notes (a Rules line after From): the Counts line comes after what it does.
    const [cloak] = fieldEntries(ctx(3), giftField, 'moss-cloak', [giftField]);
    expect(cloak!.headings).toEqual([{ label: 'From', text: 'Hedge gifts' }, { label: 'Rules', text: 'Moss hides you among the reeds.' }, { label: 'Counts', text: '+1 to armour class.' }]);
    const [inCreation] = fieldEntries(ctx(), giftField, 'owl-eye', [giftField]);
    expect(inCreation!.headings.map((h) => h.label)).not.toContain('Counts');
  });

  // Purposes 3 and 4: a kindred's trait names its temporary hit points for the level; its chip's words are unchanged.
  it('names a kindred trait’s temporary hit points for the level, and leaves its chip as built', () => {
    const race = { id: 'bog-folk', name: 'Bog folk', abilities: [MOSS] };
    const [moss] = traitsOf(race, null);
    expect(traitEntry(moss!, '', countsContext([], 3)).headings[0]).toEqual({ label: 'Counts', text: 'Temporary hit points at your level (3): 2d4, until you rest.' });
    const groups = traitGroups([moss!], { level: 3, race, klass: null, raceTitle: 'Kindred', classTitle: 'Class' });
    expect(chipLabel(groups[0]!.chips[0]!)).toBe('Moss hide');
  });

  // A class's trait never carries temporary hit points (a class ability's are M7's, the spec's scope checks).
  it('reads no temporary hit points on a class trait', () => {
    const [rally] = traitsOf(null, { id: 'warden', name: 'Warden', abilities: [MOSS] });
    expect(traitEntry(rally!, '', countsContext([], 3)).headings.map((h) => h.label)).not.toContain('Counts');
  });
});

// The full sheet: a level 3 Bog folk Lantern Warden who picked Owl eye; his kindred has Moss hide.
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

function fenWorld(gift: string) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, abilities: [...(Array.isArray(r.abilities) ? r.abilities : []), MOSS] } : r);
  for (const c of pack.classes!) entry('class', c);
  for (const h of pack.hooks!) entry('hook', h);
  for (const t of pack.fieldTemplates!) entry('fieldTemplate', t);
  entry('traitList', hedgeGifts);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const fields = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => f.key !== 'hp' && !f.from);
  fields.forEach((f, order) => {
    const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, from_list: null, created_at: '2026-10-18T12:00:00Z' });
  });
  world.tables.field_definitions.push({ id: 'field-gift', campaign_id: campaign, applies_to: 'pc', key: 'gift', label: 'Hedge gift', type: 'list', choices: [], field_group: 'Details', sort_order: fields.length, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'hedge-gifts', created_at: '2026-10-18T12:00:00Z' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 3, hp_current: 6, hp_max: 6, race_ref: 'bog-folk', fields: { MUS: 10, NIM: 10, gift }, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }] });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
}

describe('the full sheet (pp-14)', () => {
  // Purposes 1 and 3, rendered: the picked trait's entry and the kindred trait's entry each carry their Counts line.
  it('shows the Counts line in a picked trait’s entry and a kindred trait’s', async () => {
    fenWorld('owl-eye');
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openFullSheetFromMenu(user);
    // The Details value and its chip in Traits' Picked group (#691) open the same entry.
    await user.click((await screen.findAllByRole('button', { name: 'Owl eye: open its entry' }))[0]!);
    const owl = within(await screen.findByRole('dialog', { name: 'Owl eye' }));
    expect(owl.getByText('Counts')).toBeTruthy();
    expect(owl.getByText(COUNTS)).toBeTruthy();
    await user.click(owl.getByRole('button', { name: 'Close' }));
    const traits = within(await screen.findByRole('region', { name: 'Traits' }));
    await user.click(traits.getByRole('button', { name: /^Moss hide/ }));
    const moss = within(await screen.findByRole('dialog', { name: 'Moss hide' }));
    expect(moss.getByText('Temporary hit points at your level (3): 2d4, until you rest.')).toBeTruthy();
  });

  // Purpose 2, rendered.
  it('shows no Counts line for a picked trait that counts nothing', async () => {
    fenWorld('reed-whistle');
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openFullSheetFromMenu(user);
    await user.click((await screen.findAllByRole('button', { name: 'Reed whistle: open its entry' }))[0]!);
    const reed = within(await screen.findByRole('dialog', { name: 'Reed whistle' }));
    expect(reed.getByText('Hedge gifts')).toBeTruthy();
    expect(reed.queryByText('Counts')).toBeNull();
  });
});
