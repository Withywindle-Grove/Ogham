// @vitest-environment jsdom
// The Freeform page (#2403; page 106, frame 106-6a): what it saves and where its buttons go. Its groups:
// modules/characters/freeform.test.ts; its look: tests/layout/freeform.spec.ts. On the invented fixture pack.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { fenPrinted } from '../testing/printSheet/fenSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
let world: FakeWorld;
let campaign = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
  world.signInAs(sam);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** The campaign plays the fixture's setting: its rules, kindreds and classes. */
function withSetting() {
  const gm = String(world.tables.campaigns.find((c) => c.id === campaign)!.gm_user_id);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  for (const [list, kind] of [['rulesSets', 'rulesSet'], ['races', 'race'], ['classes', 'class']] as const)
    for (const data of pack[list]!) world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
}

/** To the Freeform page; past "Guided or Freeform?" with a setting. */
async function toFreeform(setting: boolean) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  if (setting) await user.click(await screen.findByRole('button', { name: /^Freeform/ }));
  await screen.findByLabelText('Name');
  return user;
}
const made = () => world.tables.actors.find((a) => a.name === 'Hollis');
const send = () => screen.getByRole('button', { name: 'Send to the GM' });

describe('the Freeform page', () => {
  // Purpose: the kindred and class picked from the pack's lists are saved with the character, and its sheet reads them.
  it('saves the kindred and the class, and the sheet reads them', async () => {
    withSetting();
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    await user.selectOptions(screen.getByLabelText('Kindred'), 'Bog folk');
    await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '6');
    await user.click(send());
    await screen.findByRole('heading', { name: 'Hollis is ready' });
    expect(made()).toMatchObject({ race_ref: 'bog-folk', classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }], creation: { freeform: true } });

    made()!.status = 'active';
    world.tables.members.find((m) => m.user_id === made()!.owner_user_id)!.active_actor_id = made()!.id;
    cleanup();
    forgetCampaignSetting();
    const again = userEvent.setup();
    render(<Root db={world.db} />);
    await again.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openFullSheetFromMenu(again);
    expect((await screen.findAllByText(/Bog folk/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Lantern Warden/).length).toBeGreaterThan(0);
  });

  // Purpose: the setting's printed sheet moves the boxes of the page and nothing else (#2485): the character is saved with
  // the same values as with no sheet, and only with one does the page say what is not on it.
  it('saves the same values with a printed sheet as without', async () => {
    withSetting();
    const fields = [['MUS', 'MUS', 'number', null], ['affiliation', 'Company', 'text', null], ['movement', 'Movement', 'text', 'movement'], ['motto', 'Motto', 'text', null]] as const;
    for (const [at, [key, label, type, fill]] of fields.entries())
      world.tables.field_definitions.push({ id: `field-${key}`, campaign_id: campaign, applies_to: 'pc', key, label, type, choices: [], field_group: at < 1 ? 'Scores' : 'Who', sort_order: at, show_on_card: false, hidden: false, fill, required: false, created_at: '2026-10-19T12:00:00Z' });
    const save = async () => {
      const user = await toFreeform(true);
      const heading = screen.queryByRole('heading', { name: 'Not on the sheet' });
      const labels = screen.getAllByRole('textbox').map((box) => (box as HTMLInputElement).labels?.[0]?.textContent ?? '');
      await user.type(screen.getByLabelText('Name'), 'Hollis');
      await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
      for (const [label, value] of [['Muscle', '15'], ['Company', 'The Lamplighters'], ['Movement', '30 ft'], ['Motto', 'Mind the lamp']] as const) await user.type(screen.getByRole('textbox', { name: label }), value);
      const hp = screen.queryByLabelText('Hit points');
      if (hp) await user.type(hp, '6');
      await user.click(send());
      await screen.findByRole('heading', { name: 'Hollis is ready' });
      const { fields: saved, level, hp_max, race_ref, classes, backstory, creation } = made()!;
      world.tables.actors.splice(world.tables.actors.indexOf(made()!), 1);
      cleanup();
      forgetCampaignSetting();
      window.history.replaceState(null, '', '/?new=player');
      return { heading, labels, saved: { saved, level, hp_max, race_ref, classes, backstory, creation } };
    };
    const without = await save();
    world.tables.library_entries.push({ id: 'entry-layout', pack_id: 'pack-fen', kind: 'fieldTemplate', pack_entry_id: 'fen-sheet-printed', name: 'Fen sheet', data: { id: 'fen-sheet-printed', name: 'Fen sheet', appliesTo: 'pc', fields: [], printed: fenPrinted } });
    const withSheet = await save();
    expect(withSheet.saved).toEqual(without.saved);
    expect(without.saved.saved).toMatchObject({ MUS: 15, affiliation: 'The Lamplighters', movement: '30 ft', motto: 'Mind the lamp' });
    expect(without.heading).toBeNull();
    expect(withSheet.heading).toBeTruthy();
    expect(withSheet.labels.indexOf('Company')).toBeLessThan(withSheet.labels.indexOf('Muscle'));
    expect(without.labels.indexOf('Company')).toBeGreaterThan(without.labels.indexOf('Muscle'));
  });

  // Purpose: above level 1 the class's minimum experience for the level is saved with it, as Guided does (cs-13).
  it('saves the experience of the starting level', async () => {
    withSetting();
    const table = { id: 'warden-xp', name: 'Warden', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 700 }] };
    world.tables.library_entries.push({ id: 'entry-xp', pack_id: 'pack-fen', kind: 'xpTable', pack_entry_id: table.id, name: table.name, data: table });
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
    await user.click(screen.getByRole('button', { name: /^(Raise|Higher|More).*level/i }));
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '9');
    await user.click(send());
    await waitFor(() => expect(made()).toBeTruthy());
    expect(made()!.classes).toEqual([{ classRef: 'lantern-warden', level: 2, xp: 700 }]);
  });

  // Purpose: no character starts above its class's highest level (#2635): the class and the kindred picked, in any order,
  // lower a level already raised; More then says where it stops; and the saved level and experience are of that level.
  it('stops the level at the highest of the class and the kindred', async () => {
    withSetting();
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    const stepper = () => within(screen.getByRole('group', { name: 'starting level' }));
    for (let i = 0; i < 12; i++) await user.click(stepper().getByRole('button', { name: 'More starting level' }));
    expect(stepper().getByText('13')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
    expect(stepper().getByText('12')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Kindred'), 'Bog folk');
    expect(stepper().getByText('8')).toBeTruthy();
    await user.click(stepper().getByRole('button', { name: 'More starting level' }));
    expect(await screen.findByText('Level 8 is the highest for a Bog folk Lantern Warden.')).toBeTruthy();
    expect(stepper().getByText('8')).toBeTruthy();
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '9');
    await user.click(send());
    await waitFor(() => expect(made()).toMatchObject({ level: 8, classes: [{ classRef: 'lantern-warden', level: 8 }] }));
  });

  // Purpose: a Freeform character with a class that the GM sent back opens with the numbers its player typed, not the
  // rules' figures, and Send keeps them.
  it('keeps a typed number when the GM sent the character back', async () => {
    withSetting();
    world.tables.library_entries.push({ id: 'entry-by-level', pack_id: 'pack-fen', kind: 'hook', pack_entry_id: 'by-level', name: 'By level', data: { id: 'by-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['attack'] } });
    world.tables.field_definitions.push({ id: 'field-attack', campaign_id: campaign, applies_to: 'pc', key: 'attack', label: 'Attack', type: 'number', choices: [], field_group: 'Combat', sort_order: 0, show_on_card: false, hidden: false, fill: 'attack', required: false, created_at: '2026-10-19T12:00:00Z' });
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
    const typed = screen.getByRole('textbox', { name: 'Attack' });
    await user.clear(typed);
    await user.type(typed, '7');
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '6');
    await user.click(send());
    await screen.findByRole('heading', { name: 'Hollis is ready' });
    const attack = () => Number((made()!.fields as { attack?: unknown }).attack);
    expect(attack()).toBe(7);

    Object.assign(made()!, { approval: 'rejected', review_note: 'Tell me more.', review_sections: [] });
    cleanup();
    forgetCampaignSetting();
    const again = userEvent.setup();
    render(<Root db={world.db} />);
    await again.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await again.click(await screen.findByRole('button', { name: 'Open Hollis' }));
    await again.click((await screen.findAllByRole('button', { name: 'Send to the GM' })).at(-1)!);
    const anyway = screen.queryByRole('button', { name: 'Send anyway' });
    if (anyway) await again.click(anyway);
    await waitFor(() => expect(made()!.approval).toBe('pending'));
    expect(attack()).toBe(7);
  });

  // Purpose: a score of the sheet layout ("MUS") is asked by its full name, on the page and in a refusal; a name the GM
  // gave it stays as it is.
  it('names a score in full, and keeps a name of the GM’s own', async () => {
    withSetting();
    for (const [at, [key, label]] of ([['mus', 'MUS'], ['nim', 'Quick hands']] as const).entries())
      world.tables.field_definitions.push({ id: `field-${key}`, campaign_id: campaign, applies_to: 'pc', key, label, type: 'number', choices: [], field_group: 'Scores', sort_order: at, show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-19T12:00:00Z' });
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    expect(screen.getByRole('textbox', { name: 'Quick hands' })).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Muscle' }), 'lots');
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '6');
    await user.click(send());
    expect(await screen.findByText('Muscle must be a whole number (it can be negative).')).toBeTruthy();
  });

  // Purpose: no requirement is checked, so both lists hold every entry in play, and either can be left alone.
  it('offers every kindred and class, and asks for neither', async () => {
    withSetting();
    const user = await toFreeform(true);
    const names = (label: string) => within(screen.getByLabelText(label)).getAllByRole('option').map((o) => o.textContent);
    const inPlay = (list: string) => ['Choose…', ...pack[list]!.filter((entry) => !entry.option).map((entry) => String(entry.name))].sort();
    expect(names('Kindred').sort()).toEqual(inPlay('races'));
    expect(names('Class').sort()).toEqual(inPlay('classes'));
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    const hp = screen.queryByLabelText('Hit points');
    if (hp) await user.type(hp, '6');
    await user.click(send());
    await waitFor(() => expect(made()).toBeTruthy());
    expect([made()!.race_ref ?? null, made()!.classes]).toEqual([null, []]);
  });

  // Purpose: with no pack there is no Kindred or Class to pick, and Enter in the name sends as the button does.
  it('with no pack, asks no kindred or class, and Enter sends', async () => {
    const user = await toFreeform(false);
    expect(screen.queryByLabelText('Kindred')).toBeNull();
    expect(screen.queryByLabelText('Class')).toBeNull();
    await user.type(screen.getByLabelText('Name'), 'Hollis{Enter}');
    await waitFor(() => expect(made()).toBeTruthy());
    expect(world.tables.actors).toHaveLength(1);
  });

  // Purpose: Back goes to "Guided or Freeform?" with a setting, and out of creation where that step does not exist.
  it.each([true, false])('Back leaves to the right place (setting: %s)', async (setting) => {
    if (setting) withSetting();
    const user = await toFreeform(setting);
    const foot = screen.getAllByRole('button', { name: /^Back/ }).at(-1)!;
    await user.click(foot);
    await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
    expect(screen.queryAllByRole('button', { name: /^Guided/ })).toHaveLength(setting ? 1 : 0);
  });

  // Purpose (#2658): a field the layout asks of one class only does not stop a character with no class or another class;
  // it still stops one of that class.
  it.each(['', 'Reed Witch'])('asks a field of one class only from that class, not from "%s"', async (other) => {
    withSetting();
    world.tables.library_entries.push({ id: 'entry-layout', pack_id: 'pack-fen', kind: 'fieldTemplate', pack_entry_id: 'fen-sheet', name: 'Fen sheet', data: { id: 'fen-sheet', name: 'Fen sheet', appliesTo: 'pc', fields: [{ key: 'oath', label: 'Lantern oath', type: 'text', required: true, forClasses: 'lantern-warden' }] } });
    world.tables.field_definitions.push({ id: 'field-oath', campaign_id: campaign, applies_to: 'pc', key: 'oath', label: 'Lantern oath', type: 'text', choices: [], field_group: 'Story', sort_order: 0, show_on_card: false, hidden: false, fill: null, required: true, created_at: '2026-10-18T12:00:00Z' });
    const user = await toFreeform(true);
    await user.type(screen.getByLabelText('Name'), 'Hollis');
    await user.selectOptions(screen.getByLabelText('Class'), 'Lantern Warden');
    await user.click(send());
    expect((await screen.findAllByText(/Lantern oath/)).length).toBeGreaterThan(1);
    expect(made()).toBeUndefined();
    await user.click(screen.getByRole('heading', { level: 1 }));
    await user.selectOptions(screen.getByLabelText('Class'), [...screen.getByLabelText('Class').querySelectorAll('option')].find((o) => o.textContent === other) ?? screen.getByLabelText('Class').querySelector('option')!);
    await user.click(send());
    await screen.findByRole('heading', { name: 'Hollis is ready' });
    expect(made()).toBeTruthy();
  });

  // Purpose: what went from the page by the drawing stays gone: the campaign's line, and "(optional)" after the
  // portrait. (The Log's button goes by CSS, as on every step: tests/layout/freeform.spec.ts.)
  it('no longer shows the lines that went', async () => {
    await toFreeform(false);
    expect(screen.queryByText(/New character in/)).toBeNull();
    expect(screen.getByLabelText('Add a portrait')).toBeTruthy();
  });
});
