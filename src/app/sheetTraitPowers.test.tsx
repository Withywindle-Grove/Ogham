// @vitest-environment jsdom
// A trait-list entry's powers on the sheet (07 `traitLists[].entries[].abilities`, G-213; creation retest 4 T9,
// 2026-11-09), on the invented fixture pack scripts/fixtures/m5b-creation.fixture.json and an invented overlay ("Reed
// overlay") holding a spell. Purposes:
//   Once an entry is picked, its powers join the full sheet's Abilities rows; a power with uses says them in words and
//   gets the Player screen's Use row and dots; one without uses has no dots and no Use row.
//   A power's spell resolves into another attached pack's spells, and its row opens the power's text and the spell.
//   A power with uses named like the class's own (Steady flame) stays with the class: it shows once.
//   The full sheet's rows show a power's or a trait's uses as plain embers after the name, a ring for each one spent,
//   with no "1 of 2 left" or "1 use a day" in the figure; a screen reader still hears the words (lsc-6 round 3; 91-F1,
//   91-F2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';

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

/** Wren, a Lantern Warden whose heron sign (a trait list, "grey-heron") gives three powers. */
function heronWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'Reed overlay', version: '0.1', kind: 'homebrew', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Reed overlay' } });
  const entry = (packId: string, kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${packId}-${kind}-${String(data.id)}`, pack_id: packId, kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('pack-fen', 'rulesSet', r);
  for (const o of pack.options ?? []) entry('pack-fen', 'option', o);
  for (const r of pack.races!) entry('pack-fen', 'race', r);
  for (const c of pack.classes!) entry('pack-fen', 'class', c);
  for (const i of pack.items!) entry('pack-fen', 'item', i);
  for (const h of pack.hooks!) entry('pack-fen', 'hook', h);
  entry('pack-fen', 'xpTable', { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] });
  entry('pack-fen', 'traitList', {
    id: 'heron-signs',
    name: 'Heron signs',
    entries: [
      {
        id: 'grey-heron',
        name: 'Grey heron',
        abilities: [
          { name: 'Still water', note: 'Stand unseen in the reeds for a turn.', uses: { count: 2, per: 'day' }, spellId: 'reed-lamp' },
          { name: "Heron's patience", note: 'Wait without tiring.' },
          { name: 'Steady flame', note: 'A second steady flame.', uses: { count: 1, per: 'day' } },
        ],
      },
      { id: 'night-heron', name: 'Night heron' },
    ],
  });
  entry('pack-reed', 'spell', { id: 'reed-lamp', name: 'Reed lamp', level: 1 });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'Reed overlay', option_choices: {}, overrides: {}, priority: 2 });
  const layout = (pack.fieldTemplates![0]!.fields as { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; from?: string }[]).filter((f) => f.key !== 'omen' && f.key !== 'hp' && !f.from);
  const field = (f: { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; from?: string }, order: number) =>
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
  return { me, wren, campaign };
}

async function openPlayer(as: string) {
  world.signInAs(as);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

describe('a trait-list entry’s powers (T9, G-213)', () => {
  it('join the sheet’s Abilities rows, the spell from another pack, a class power named alike shown once', async () => {
    const { me } = heronWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    expect(within(abilities).getByText('Still water')).toBeTruthy();
    // Its uses are two plain embers after its name (lsc-6 round 3; 91-F2), heard in words in the row's name.
    expect(within(abilities).queryByText('2 uses a day')).toBeNull();
    const stillWater = within(abilities).getByRole('button', { name: 'Still water, 2 uses a day' });
    expect(stillWater.querySelectorAll('.sheet-uses-name .embers--plain .embers__ember')).toHaveLength(2);
    expect(within(abilities).getByText("Heron's patience")).toBeTruthy();
    expect(within(abilities).getAllByText('Steady flame')).toHaveLength(1);
    await user.click(within(abilities).getByRole('button', { name: /^Still water/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Still water' }));
    expect(sheet.getByText('Stand unseen in the reeds for a turn.')).toBeTruthy();
    expect(sheet.getByText('Reed lamp')).toBeTruthy();
  });

  // #706 (CEF3; spec creation-entry-format, "Powers as the Advantages are"): the Powers list is the pick step's only; on
  // the full sheet each power is still its own Abilities row, the same rows as before, and the sign's own entry there
  // has no Powers list and no "In short".
  it('the Powers list leaves the sheet as it was: each power its own Abilities row, none in the sign’s entry', async () => {
    const { me } = heronWorld();
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    const rowNames = within(abilities)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent);
    for (const power of ['Still water', "Heron's patience"]) expect(rowNames.filter((n) => n!.startsWith(power))).toHaveLength(1);
    expect(rowNames.filter((n) => n!.startsWith('Steady flame'))).toHaveLength(1);
    // The sign opens from its Details value and from its chip in Traits (#691); neither entry lists Powers.
    const opens = screen.getAllByRole('button', { name: 'Grey heron: open its entry' });
    expect(opens).toHaveLength(2);
    for (const at of [0, 1]) {
      await user.click(screen.getAllByRole('button', { name: 'Grey heron: open its entry' })[at]!);
      const sign = await screen.findByRole('dialog', { name: 'Grey heron' });
      expect(within(sign).queryByText('Powers')).toBeNull();
      expect(within(sign).queryByText('In short')).toBeNull();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Grey heron' })).toBeNull());
    }
  });

  it('a power with uses gets the Player screen’s Use row; one without uses gets none', async () => {
    // Today's list, which goes with #1850: on the new page a power with uses has its row and Use once it is pinned (ptb-22,
    // ptb-23; abilityOption.test.tsx and playerPageLeft.test.tsx).
    window.history.replaceState(null, '', '/');
    const { me } = heronWorld();
    await openPlayer(me);
    const traits = screen.getByRole('heading', { name: 'Abilities and traits' }).closest('section') as HTMLElement;
    expect(within(traits).getByRole('button', { name: 'Use Still water' })).toBeTruthy();
    expect(within(traits).queryByRole('button', { name: "Use Heron's patience" })).toBeNull();
    expect(within(traits).getAllByRole('button', { name: 'Use Steady flame' })).toHaveLength(1);
  });
});

describe('the uses as embers on the full sheet’s rows (lsc-6 round 3; 91-F1, 91-F2)', () => {
  /** A row's marks after its name, in order: "ember" for a use left, "ring" for one spent. */
  const marks = (row: HTMLElement) =>
    [...row.querySelectorAll('.sheet-uses-name .embers--plain > span')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

  it('draws a power’s and a class trait’s uses as embers after the name, a ring for each spent, the words heard only', async () => {
    const { me, wren, campaign } = heronWorld();
    world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [], uses_spent: { 'Still water': 1 } } as never);
    const user = await openPlayer(me);
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    // Still water, 2 a day, 1 spent: an ember and a ring; the figure says nothing; "1 of 2 left" is heard.
    const still = within(abilities).getByRole('button', { name: 'Still water, 1 of 2 left' });
    expect(marks(still)).toEqual(['ember', 'ring']);
    expect(still.textContent).not.toContain('left');
    // Steady flame, the class's, 1 a day, none spent: one ember; "1 use a day" is heard, not shown.
    const flame = within(abilities).getByRole('button', { name: /^Steady flame, 1 use a day/ });
    expect(marks(flame)).toEqual(['ember']);
    expect(flame.textContent).not.toContain('use a day');
    // A power with no uses has no embers.
    expect(marks(within(abilities).getByRole('button', { name: /^Heron's patience/ }))).toEqual([]);
  });
});
