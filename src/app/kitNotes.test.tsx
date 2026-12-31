// @vitest-environment jsdom
// A kit's notes and its added lines on the Gear step (cl-5, cl-14; spec creation-loop, ticket #610; page 63, frames
// 63-B1 and 63-B2), on the invented fixture pack scripts/fixtures/m5b-creation.fixture.json. Every name is invented.
// Purposes:
//   A kit with notes shows them in its ⓘ entry as a "Note" line right after About.
//   Once taken, the kit's card shows "Note: <notes>" under what it gave.
//   A kit without notes shows no Note line in either place.
//   A kit line marked `added: true` reads on screen exactly as the same line without the mark.
import { cleanup, render, screen, within } from '@testing-library/react';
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
});

afterEach(() => {
  cleanup();
});

type Entry = Record<string, unknown>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[] };

const NOTE = 'If your class can’t use a spear, take a bog sling in its place.';

/** The fixture, with the Warden's kit changed by `change`. */
function packWith(change: (kit: Entry) => void): Record<string, Entry[]> {
  const pack = JSON.parse(fixture) as Record<string, Entry[]>;
  change(pack.startingKits!.find((k) => k.id === 'warden-kit')!);
  return pack;
}

function fenWorld(pack: Record<string, Entry[]>) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Entry) => world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r);
  for (const c of pack.classes!) entry('class', c);
  for (const i of pack.items!) entry('item', i);
  for (const k of pack.startingKits!) entry('startingKit', k);
  for (const t of pack.tables!) entry('table', t);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['background', 'languages', 'hp', 'alignment'].includes(f.key));
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-10-18T12:00:00Z' }),
  );
  world.signInAs(me);
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
/** A row's Pick; a kit's name ends with its price ("Pick Warden's kit, 22 gp", 106-4a). */
const pick = (user: User, name: string) => user.click(screen.getByRole('checkbox', { name: (said) => said === `Pick ${name}` || said.startsWith(`Pick ${name}, `) }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
// The row, with its lines under the name (dec-10 A, cs-5).
const kitRow = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) }).closest('.pick-row') as HTMLElement;
const WARDEN = "Warden's kit";

async function toGear(user: User) {
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await next(user);
  // The pick moves on to Class (ct-1); a Next there would only say "Pick a class first." from the button.
  await pick(user, 'Bog folk');
  await pick(user, 'Lantern Warden');
  await next(user);
  if (heading() === 'Adjust scores') await next(user);
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Tam');
  await next(user);
  await screen.findByRole('heading', { name: 'Gear' });
  await user.clear(screen.getByRole('textbox', { name: 'Starting coin' }));
  await user.type(screen.getByRole('textbox', { name: 'Starting coin' }), '100');
}

/** The kit entry's labels, in order. */
async function entryLabels(user: User) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${WARDEN}`) }));
  const dialog = await screen.findByRole('dialog', { name: WARDEN });
  return { entry: within(dialog), labels: [...dialog.querySelectorAll('dt, .book-label')].map((dt) => dt.textContent) };
}

describe('a kit’s notes on the Gear step (cl-5, cl-14; 63-B)', () => {
  it('shows the notes in the kit’s entry as a Note line right after About', async () => {
    fenWorld(packWith((kit) => (kit.notes = NOTE)));
    const user = userEvent.setup();
    await toGear(user);
    const { entry, labels } = await entryLabels(user);
    expect(labels.slice(0, 2)).toEqual(['About', 'Note']);
    expect(entry.getByText(NOTE)).toBeTruthy();
  });

  it('shows "Note: <notes>" under a taken kit’s lines, and not before it is taken', async () => {
    fenWorld(packWith((kit) => (kit.notes = NOTE)));
    const user = userEvent.setup();
    await toGear(user);
    expect(kitRow(WARDEN).textContent).not.toContain('Note:');
    await pick(user, WARDEN);
    const note = kitRow(WARDEN).querySelector('.pick-row__note');
    expect(note?.textContent).toBe(`Note: ${NOTE}`);
    expect(note?.querySelector('strong')?.textContent).toBe('Note:');
  });

  it('a kit without notes shows no Note line in its entry or on its card', async () => {
    fenWorld(packWith(() => {}));
    const user = userEvent.setup();
    await toGear(user);
    await pick(user, WARDEN);
    expect(kitRow(WARDEN).textContent).not.toContain('Note');
    const { labels } = await entryLabels(user);
    expect(labels).not.toContain('Note');
  });
});

describe('a kit line marked added (cl-5)', () => {
  it('reads on screen exactly as the same line without the mark', async () => {
    fenWorld(packWith(() => {}));
    const user = userEvent.setup();
    await toGear(user);
    await pick(user, WARDEN);
    const plain = kitRow(WARDEN).textContent;
    cleanup();
    world = createFakeDb();
    forgetFileLinks();
    forgetCampaignSetting();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    fenWorld(packWith((kit) => ((kit.items as Entry[])[4]!.added = true)));
    await toGear(user);
    await pick(user, WARDEN);
    expect(kitRow(WARDEN).textContent).toBe(plain);
    expect(plain).toContain('rations');
  });
});
