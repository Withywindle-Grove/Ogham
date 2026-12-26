// @vitest-environment jsdom
// The roll on an ability's row and in its pop-up (ticket #253, piece C of docs/specs/player-feedback.md; plf-8, plf-9,
// pfb-2, pfb-3; page 53, frames 53-1 and 53-2, approved 2026-11-29), on the invented fixture pack
// scripts/fixtures/m5b-creation.fixture.json with invented abilities added. Invented names only (hard rule 2).
// Purposes, each a plain sentence:
//   R1. On the full sheet an ability with a roll shows the skill row's figure where "at level N" sits: Water sense
//       "2-in-6" with the d6's glyph, Bog footing "5+ on d6" heard "5 or more on d6", a picked trait-list entry's power
//       its own; Marsh sight (no roll) keeps its row as built.
//   R2. An ability not gained yet reads "at level 3" and no figure; its pop-up still carries the Roll line after its
//       words (sitting C, F3).
//   R3. An ability with uses and a roll shows the roll alone on the full sheet's row; its uses are still heard (pfb-3).
//   R4. Each pop-up of an ability with a roll carries one labelled line, "Roll", between its words and "From": the
//       figure, then "Roll d6: 2 or lower succeeds." (or "d100 … 35 or lower", "5 or higher"); none for Marsh sight;
//       no "Roll" words outside a Roll row; nothing in it rolls a die.
//   R5. On the Player tab a pinned row with a roll shows the figure before its chevron, heard after the name.
//   R6. A pinned block's figure sits at the end of its second line, the uses now embers beside the name (lsc-6);
//       unpinned, the plain row with Use has it in the same place (pfb-2); the block's own pop-up carries the Roll line
//       after the ability's words.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { rollWordsOutsideRollRows } from '../testing/rollRowGuard.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

const KINDRED_ABILITIES = [
  { name: 'Water sense', note: 'Marsh-born hear water moving behind a wall when they stop and listen.', roll: { die: 'd6', target: 2 } },
  { name: 'Marsh sight', note: 'Sees through the marsh mist.' },
  { name: 'Bog footing', note: 'Keeps their feet on wet ground.', roll: { die: 'd6', target: 5, rollMode: 'equal-or-over' } },
];
const CLASS_ABILITIES = [
  { name: 'Lantern oath', note: 'A Lantern Warden reads old weir-marks.', uses: { count: 3, per: 'day' }, roll: { die: '%', target: 35 } },
  { name: 'Ward of light', note: 'Wards a lit lamp.', fromLevel: 3, roll: { die: 'd6', target: 3 } },
];

/** Wren, a Bog folk Lantern Warden with the invented abilities above and a heron sign whose power has a roll. */
function rollWorld(pins: string[] = []) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const o of pack.options ?? []) entry('option', o);
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, abilities: KINDRED_ABILITIES } : r);
  for (const c of pack.classes!) entry('class', c.id === 'lantern-warden' ? { ...c, abilities: CLASS_ABILITIES } : c);
  for (const i of pack.items!) entry('item', i);
  for (const h of pack.hooks!) entry('hook', h);
  entry('xpTable', { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] });
  entry('traitList', {
    id: 'heron-signs',
    name: 'Heron signs',
    entries: [{ id: 'grey-heron', name: 'Grey heron', abilities: [{ name: 'Reed whisper', note: 'Hears the reeds speak.', roll: { die: 'd6', target: 1 } }] }],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  type Field = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; from?: string };
  const layout = (pack.fieldTemplates![0]!.fields as Field[]).filter((f) => f.key !== 'omen' && f.key !== 'hp' && !f.from);
  const field = (f: Field, order: number) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type === 'list' && !f.choices?.length && !f.from ? 'text' : f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, from_list: f.from ?? null, created_at: '2026-10-18T12:00:00Z' });
  layout.forEach(field);
  field({ key: 'sign', label: 'Heron sign', type: 'list', group: 'Identity', from: 'heron-signs' }, layout.length);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: me, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 9,
    race_ref: 'bog-folk',
    fields: { MUS: 13, NIM: 12, GRT: 11, WIT: 14, LORE: 9, CHARM: 10, sign: 'grey-heron' },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 120 }],
  });
  world.addMember(campaign, me, 'player', wren);
  if (pins.length > 0) {
    const play = world.tables.character_play.find((p) => p.actor_id === wren);
    if (play) play.pins = pins.map((key) => ({ kind: 'trait', key }));
    else world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, pins: pins.map((key) => ({ kind: 'trait', key })), prepared: [], uses_spent: { 'Lantern oath': 1 } } as never);
  }
  return { me };
}

async function openPlayer(as: string) {
  world.signInAs(as);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

/** A row's figure: the value's words, and the die its glyph draws (null without one). */
const figureOf = (row: HTMLElement) => {
  const value = row.querySelector('.list-row__value');
  return value ? { words: value.textContent, die: value.querySelector('.die-glyph')?.getAttribute('data-die') ?? null } : null;
};

/** The pop-up's labelled lines in order (the entry's small-caps headings). */
const labels = (dialog: HTMLElement) => [...dialog.querySelectorAll('.entry-panel__row dt')].map((dt) => dt.textContent);

describe('the roll on an ability’s row, the full sheet (53-1; plf-8, pfb-3)', () => {
  // Purpose R1: the figure where "at level N" sits, heard after the name; no figure without a roll.
  it('shows the skill row’s figure on Water sense, Bog footing and a picked entry’s power; none on Marsh sight', async () => {
    const { me } = rollWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const traits = await screen.findByRole('region', { name: 'Traits' });
    expect(figureOf(within(traits).getByRole('button', { name: /^Water sense/ }))).toEqual({ words: '2-in-6', die: '6' });
    expect(within(traits).getByRole('button', { name: 'Water sense, 2-in-6' })).toBeTruthy();
    const footing = within(traits).getByRole('button', { name: 'Bog footing, 5 or more on d6' });
    expect(figureOf(footing)).toEqual({ words: '5+ on d6', die: '6' });
    expect(figureOf(within(traits).getByRole('button', { name: /^Marsh sight/ }))).toBeNull();
    const abilities = screen.getByRole('region', { name: 'Abilities' });
    expect(figureOf(within(abilities).getByRole('button', { name: /^Reed whisper/ }))).toEqual({ words: '1-in-6', die: '6' });
  });

  // Purpose R2: an ability not gained yet reads "at level 3" and no figure.
  it('reads "at level 3" and no figure for an ability not gained yet', async () => {
    const { me } = rollWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    expect(figureOf(within(abilities).getByRole('button', { name: /^Ward of light/ }))).toEqual({ words: 'at level 3', die: null });
  });

  // Purpose R2b (sitting C, F3): an ability not gained yet still shows its "Roll" line in its pop-up, after its words;
  // its row keeps "at level 3" and no figure.
  it('shows the Roll line in the pop-up of an ability not gained yet, after its words', async () => {
    const { me } = rollWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    const row = within(abilities).getByRole('button', { name: /^Ward of light/ });
    expect(figureOf(row)).toEqual({ words: 'at level 3', die: null });
    await user.click(row);
    const ward = await screen.findByRole('dialog', { name: 'Ward of light' });
    expect(labels(ward)[0]).toBe('Roll');
    const roll = ward.querySelector('.entry-panel__row dd')!;
    expect(roll.textContent).toContain('Roll d6: 3 or lower succeeds.');
    const words = within(ward).getByText(/^Wards a lit lamp/);
    expect(words.compareDocumentPosition(roll) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose R3: uses and a roll: the roll alone in the place; the uses still heard.
  it('shows Lantern oath’s roll alone, its uses still heard', async () => {
    const { me } = rollWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    const oath = within(abilities).getByRole('button', { name: 'Lantern oath, 35%, 3 uses a day' });
    expect(figureOf(oath)).toEqual({ words: '35%', die: '100' });
  });
});

describe('the Roll line in an ability’s pop-up (53-2; plf-9)', () => {
  // Purpose R4: "Roll" between the words and "From", the figure and the Skills list's words; no line without a roll.
  it('carries "Roll" between the words and "From", with the figure and how to read the die', async () => {
    const { me } = rollWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const traits = await screen.findByRole('region', { name: 'Traits' });
    await user.click(within(traits).getByRole('button', { name: /^Water sense/ }));
    const sense = await screen.findByRole('dialog', { name: 'Water sense' });
    expect(labels(sense)).toEqual(['Roll', 'From']);
    const roll = sense.querySelector('.entry-panel__row dd')!;
    expect(within(roll as HTMLElement).getByRole('img', { name: '2-in-6' })).toBeTruthy();
    expect(roll.textContent).toContain('Roll d6: 2 or lower succeeds.');
    const words = within(sense).getByText(/^Marsh-born hear water/);
    expect(words.compareDocumentPosition(roll) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rollWordsOutsideRollRows(sense)).toEqual([]);
    expect(within(sense).queryByRole('button', { name: /roll/i })).toBeNull();
    await user.click(within(sense).getByRole('button', { name: 'Close' }));

    await user.click(within(traits).getByRole('button', { name: /^Bog footing/ }));
    const footing = await screen.findByRole('dialog', { name: 'Bog footing' });
    expect(within(footing).getByRole('img', { name: '5 or more on d6' })).toBeTruthy();
    expect(footing.textContent).toContain('Roll d6: 5 or higher succeeds.');
    await user.click(within(footing).getByRole('button', { name: 'Close' }));

    await user.click(within(traits).getByRole('button', { name: /^Marsh sight/ }));
    const sight = await screen.findByRole('dialog', { name: 'Marsh sight' });
    expect(labels(sight)).toEqual(['From']);
    await user.click(within(sight).getByRole('button', { name: 'Close' }));

    const abilities = screen.getByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: /^Lantern oath/ }));
    const oath = await screen.findByRole('dialog', { name: 'Lantern oath' });
    expect(labels(oath)[0]).toBe('Roll');
    expect(oath.textContent).toContain('Roll d100: 35 or lower succeeds.');
    await user.click(within(oath).getByRole('button', { name: 'Close' }));

    await user.click(within(abilities).getByRole('button', { name: /^Reed whisper/ }));
    const whisper = await screen.findByRole('dialog', { name: 'Reed whisper' });
    expect(labels(whisper)[0]).toBe('Roll');
    expect(whisper.textContent).toContain('Roll d6: 1 or lower succeeds.');
    expect(rollWordsOutsideRollRows(whisper)).toEqual([]);
  });
});

describe('the roll on the Player tab’s pinned rows and blocks (53-1; plf-8, pfb-2)', () => {
  // Today's list, which goes with #1850: on the new page an ability's chance is a percent on its page in the book, with
  // the book's roll in the text (ptb-3; playerPageRight.test.tsx, "shows a later ability muted").
  beforeEach(() => window.history.replaceState(null, '', '/'));

  // Purpose R5: a pinned row with a roll shows the figure before its chevron, heard after the name.
  it('shows the figure on a pinned row, before the chevron', async () => {
    const { me } = rollWorld(['Water sense', 'Marsh sight', 'Bog footing']);
    await openPlayer(me);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const sense = await within(list).findByRole('button', { name: 'Water sense, 2-in-6, pinned' });
    expect(figureOf(sense)).toEqual({ words: '2-in-6', die: '6' });
    const value = sense.querySelector('.list-row__value')!;
    expect(value.nextElementSibling?.classList.contains('list-row__chevron')).toBe(true);
    expect(within(list).getByRole('button', { name: 'Bog footing, 5 or more on d6, pinned' })).toBeTruthy();
    expect(figureOf(within(list).getByRole('button', { name: 'Marsh sight, pinned' }))).toBeNull();
  });

  // Purpose R4 on the Player tab: a pinned row's pop-up (its entry, in the book's lines) carries "Roll" before "From".
  it('puts the Roll line before "From" in a pinned row’s pop-up on the Player tab', async () => {
    const { me } = rollWorld(['Water sense']);
    const user = await openPlayer(me);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: 'Water sense, 2-in-6, pinned' }));
    const sense = await screen.findByRole('dialog', { name: 'Water sense' });
    const lines = [...sense.querySelectorAll('.book-line > .book-label')].map((l) => l.textContent);
    expect(lines.slice(0, 2)).toEqual(['Roll', 'From']);
    expect(within(sense).getByRole('img', { name: '2-in-6' })).toBeTruthy();
    expect(within(sense).getByText('Roll d6: 2 or lower succeeds.')).toBeTruthy();
    expect(rollWordsOutsideRollRows(sense)).toEqual([]);
  });

  // Purpose R6: a block holds one line (lsc-6, 91-E1 option B): the name, its uses as embers, then the figure; no
  // second line; unpinned, the same; its pop-up's Roll line after the words.
  it('puts a block’s name, uses embers and figure on one line, as the unpinned row with Use, and puts the Roll line in its pop-up', async () => {
    const { me } = rollWorld(['Lantern oath']);
    const user = await openPlayer(me);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const block = (await within(list).findByRole('button', { name: 'Use Lantern oath' })).closest('.pinned-box--block') as HTMLElement;
    expect(block.querySelector('.list-row__sub')).toBeNull();
    const line = block.querySelector('.list-row__title > .uses-title')!;
    expect(line.querySelectorAll(':scope > .embers--plain .embers__ember')).toHaveLength(2);
    // The figure comes last on the line, after the embers.
    expect(line.lastElementChild?.classList.contains('list-row__value')).toBe(true);
    expect(line.lastElementChild?.textContent).toBe('35%');
    // Heard in the one order for an ability's row (pfb-3): the name, the roll, "pinned", then the uses.
    expect(within(block).getByRole('button', { name: 'Lantern oath, 35%, pinned, 2 of 3 left, back each day' })).toBeTruthy();
    await user.click(within(block).getByRole('button', { name: /^Lantern oath/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Lantern oath' });
    const words = within(sheet).getByText('A Lantern Warden reads old weir-marks.');
    const roll = within(sheet).getByText('Roll d100: 35 or lower succeeds.');
    expect(words.compareDocumentPosition(roll) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(sheet).getByRole('img', { name: '35%' })).toBeTruthy();
    expect(rollWordsOutsideRollRows(sheet)).toEqual([]);
  });

  // Purpose R6 (pfb-2): not pinned, the plain row with Use puts the figure on the name's line too (91-E1 option B).
  it('puts the unpinned row’s figure on its name’s line, after the embers (pfb-2)', async () => {
    const { me } = rollWorld();
    await openPlayer(me);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const row = (await within(list).findByRole('button', { name: 'Use Lantern oath' })).closest('.list-row') as HTMLElement;
    expect(row.closest('.pinned-box')).toBeNull();
    expect(row.querySelector('.list-row__sub')).toBeNull();
    const line = row.querySelector('.list-row__title > .uses-title')!;
    expect(line.querySelector(':scope > .embers--plain')).not.toBeNull();
    expect(line.lastElementChild?.textContent).toBe('35%');
  });
});
