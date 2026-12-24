// @vitest-environment jsdom
// A pick that needs a second choice asks for it under the pick (07 `entries[].choose`, 11 G-207; #2107; Francis,
// 2026-12-24, "Build it"): a box for each take, on creation's step, on the To finish card and on the level-up preview.
// Next waits for it; Decide later keeps the picks and the list stays to finish. The review and the sheet say "Bane (bog
// lurkers)". Invented content only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LevelUpPreview } from './LevelUpPreview.tsx';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;

const LAMP_TRICKS = {
  id: 'lamp-tricks',
  name: 'Lamp tricks',
  atLevels: [1, 4],
  forClasses: ['lantern-warden'],
  entries: [
    { id: 'long-wick', name: 'Long wick', blurb: 'The lamp burns on.' },
    { id: 'bane', name: 'Bane', blurb: 'Your lamp burns one kind of foe.', items: [{ name: 'Pale oil', qty: 1 }], choose: { label: 'Kind of foe', free: true } },
    { id: 'blade', name: 'Favoured blade', blurb: 'One kind of weapon catches the lamplight.', choose: { label: 'Weapon type', from: 'weaponTypes' } },
  ],
};
const WARDEN = { progression: Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, saves: {} })) };

/** A campaign that starts at `level`, whose Lantern Warden picks from Lamp tricks at levels 1 and 4. */
function lampWorld(level: number) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'fixed', startLevelFixed: level } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  entry('class', 'lantern-warden', 'Lantern Warden', WARDEN);
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] });
  entry('traitList', 'lamp-tricks', 'Lamp tricks', LAMP_TRICKS);
  entry('item', 'eel-spear', 'Eel spear', { category: 'weapon', weapon: { damage: '1d6' } });
  entry('item', 'reed-knife', 'Reed knife', { category: 'weapon', weapon: { damage: '1d4' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const field = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' };
  world.tables.field_definitions.push({ ...field, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  world.tables.field_definitions.push({ ...field, id: 'field-tricks', key: 'tricks', label: 'Tricks', type: 'list', field_group: 'Identity', sort_order: 1, from_list: 'lamp-tricks' });
  world.signInAs(me);
  return { me, campaign };
}

const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
const tricks = () => (reed().fields as { tricks?: string }).tricks;
/** Reed's lines, by id: one taken out and given again has a new one. */
const lines = () => world.tables.inventory_lines.map((l) => l.id);
const toFinish = () => (reed().creation as { toFinish?: string[] }).toFinish ?? [];
const press = (user: User, name: string | RegExp) => user.click(screen.getByRole('button', { name }));
const pickBane = (user: User) => user.click(screen.getByRole('checkbox', { name: /^Pick Bane/ }));
const box = (name: string) => screen.getByRole('textbox', { name });
const review = () => screen.findAllByRole('button', { name: 'Send to the GM' });
const step = () => screen.findByRole('heading', { name: 'Lamp tricks', level: 1 });

/** Creation up to Lamp tricks, for Reed, a Lantern Warden made at `level`. */
async function toTricks(level: number): Promise<User> {
  lampWorld(level);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await press(user, 'Next');
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await press(user, 'Next');
  await user.type(await screen.findByLabelText('Name'), 'Reed');
  await press(user, 'Next');
  await step();
  return user;
}

describe('the choice under a pick, at creation', () => {
  // Purpose: two takes ask twice; Next says what is missing, and refuses the same foe twice; both are saved, and the
  // review names them.
  it('asks once for each take, and Next waits for both', async () => {
    const user = await toTricks(5);
    expect(screen.queryByRole('textbox', { name: /kind of foe/i })).toBeNull();
    await pickBane(user);
    await user.type(box('Kind of foe'), 'Bog lurkers');
    await pickBane(user);
    expect(screen.getByRole('group', { name: /^Bane: kind of foe/ })).toBeTruthy();
    expect((box('First kind of foe') as HTMLInputElement).value).toBe('Bog lurkers');
    await press(user, 'Next');
    expect(await tipSays('Type the kind of foe for Bane.')).toBeTruthy();
    await closeTip(user);
    await user.type(box('Second kind of foe'), 'bog lurkers');
    await press(user, 'Next');
    expect(await tipSays('You have bog lurkers already.')).toBeTruthy();
    await closeTip(user);
    await user.clear(box('Second kind of foe'));
    await user.type(box('Second kind of foe'), 'Marsh wights');
    await press(user, 'Next');
    await review();
    expect(tricks()).toBe('bane (Bog lurkers); bane (Marsh wights)');
    expect(screen.getByText('Bane (Bog lurkers)')).toBeTruthy();
    expect(screen.getByText('Bane (Marsh wights)')).toBeTruthy();
  });

  // Purpose: Back and forward again keep what was typed.
  it('keeps the choice when the step is opened again from the review', async () => {
    const user = await toTricks(1);
    await pickBane(user);
    await user.type(box('Kind of foe'), 'Bog lurkers');
    await press(user, 'Next');
    await review();
    expect(screen.getByText('Bane (Bog lurkers)')).toBeTruthy();
    await press(user, 'Change Lamp tricks');
    await step();
    expect((box('Kind of foe') as HTMLInputElement).value).toBe('Bog lurkers');
  });

  // Purpose: the player who does not know the foe yet goes on: the one pick is kept, the list stays to finish, and the
  // To finish card asks for the foe alone; answered, the line goes and the sheet names it. The oil Bane gives came with
  // the pick, and typing the foe does not give it again.
  it('Decide later keeps the pick, and To finish asks for the choice', async () => {
    const user = await toTricks(1);
    await pickBane(user);
    await press(user, 'Decide later');
    await review();
    expect([tricks(), toFinish()]).toEqual(['bane', ['lamp-tricks']]);
    const oil = lines();
    expect(oil).toHaveLength(1);
    await press(user, 'Save and leave');
    Object.assign(reed(), { approval: 'approved', creation: { ...(reed().creation as object), draft: false } });
    cleanup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
    await openFullSheetFromMenu(user);
    await user.click(within(await screen.findByRole('region', { name: 'To finish' })).getByRole('button', { name: /Lamp tricks/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Lamp tricks' }));
    await user.type(dialog.getByRole('textbox', { name: 'Kind of foe' }), 'Bog lurkers');
    await user.click(dialog.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('bane (Bog lurkers)'));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'To finish' })).toBeNull());
    expect((await screen.findAllByText('Bane (Bog lurkers)')).length).toBeGreaterThan(0);
    expect(lines()).toEqual(oil);
  });

  // Purpose: the same at creation: a foe changed from the review leaves the oil where it is.
  it('gives the gear once when the choice alone changes', async () => {
    const user = await toTricks(1);
    await pickBane(user);
    await user.type(box('Kind of foe'), 'Bog lurkers');
    await press(user, 'Next');
    await review();
    const oil = lines();
    expect(oil).toHaveLength(1);
    await press(user, 'Change Lamp tricks');
    await step();
    await user.type(box('Kind of foe'), ' and eels');
    await press(user, 'Next');
    await review();
    expect(tricks()).toBe('bane (Bog lurkers and eels)');
    expect(lines()).toEqual(oil);
  });

  // Purpose: a choice from the pack's weapons opens rows, not a box: Next waits for one, a tap on another changes it, and
  // the review and the reopened step keep it.
  it('asks a weapon type in rows', async () => {
    const user = await toTricks(1);
    await user.click(screen.getByRole('checkbox', { name: /^Pick Favoured blade/ }));
    const rows = within(screen.getByRole('group', { name: /^Favoured blade: weapon type/ }));
    expect(rows.queryByRole('textbox')).toBeNull();
    await press(user, 'Next');
    expect(await tipSays('Pick the weapon type for Favoured blade.')).toBeTruthy();
    await closeTip(user);
    await user.click(rows.getByRole('checkbox', { name: 'Pick Reed knife' }));
    await user.click(rows.getByRole('checkbox', { name: 'Pick Eel spear' }));
    expect(rows.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
    await press(user, 'Next');
    await review();
    expect(tricks()).toBe('blade (Eel spear)');
    expect(screen.getByText('Favoured blade (Eel spear)')).toBeTruthy();
    await press(user, 'Change Lamp tricks');
    await step();
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
  });

  // Purpose: a semicolon would split the pick in two, so even Decide later refuses it, and says why.
  it('refuses a semicolon', async () => {
    const user = await toTricks(1);
    await pickBane(user);
    await user.type(box('Kind of foe'), 'eels; toads');
    await press(user, 'Decide later');
    expect(await tipSays("Kind of foe can't hold a semicolon. Use a comma instead.")).toBeTruthy();
    expect(tricks()).toBeUndefined();
  });
});

describe('the choice under a pick, at level-up', () => {
  const FIELD: FieldDefinition = { id: 'f', campaignId: 'c', key: 'tricks', label: 'Tricks', type: 'list', choices: [], group: 'Traits', order: 1, showOnCard: false, hidden: false, fill: null, required: false, from: 'lamp-tricks' };
  const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });
  const setting = {
    all: [entry('class', { id: 'lantern-warden', name: 'Lantern Warden', ...WARDEN }), entry('traitList', LAMP_TRICKS), entry('item', { id: 'eel-spear', name: 'Eel spear', category: 'weapon', weapon: { damage: '1d6' } }), entry('item', { id: 'reed-knife', name: 'Reed knife', category: 'weapon', weapon: { damage: '1d4' } })],
    rulesSets: [{ id: 'fen-rules' }],
    packs: [{ packId: 'fen', shortName: 'Fen Almanac', name: 'Fen Almanac' }],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  } as unknown as CampaignSetting;

  // Purpose: a weapon type is asked in rows at level-up too; the row an earlier level took says so at the tap, Done waits
  // for a row, and the choice shows on the preview.
  it('asks a weapon type in rows, and not one already taken', async () => {
    const gmId = world.addPerson('gm@example.test');
    const playerId = world.addPerson('player@example.test');
    const camp = world.addCampaign('The Reed Marches', gmId);
    const actor = world.addCharacter(camp, 'Reed', { ownerId: playerId });
    world.addMember(camp, playerId, 'player', actor);
    world.signInAs(playerId);
    const user = userEvent.setup();
    const taking = { db: world.db as unknown as Db, user: { id: playerId, roles: { [camp]: 'player' as const } }, who: { id: actor, campaignId: camp, ownerUserId: playerId }, needsMet: true, fieldDefs: [FIELD] };
    render(
      <ToastHost>
        <LevelUpPreview setting={setting} character={{ name: 'Reed', level: 3, hpMax: 22, fields: { tricks: 'blade (Eel spear)' }, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [] }} levels={[4]} taking={taking} onClose={() => {}} />
      </ToastHost>,
    );
    await user.click(await screen.findByRole('button', { name: 'Lamp tricks, choose' }));
    const picker = within(screen.getByRole('dialog', { name: 'Lamp tricks' }));
    await user.click(picker.getByRole('checkbox', { name: /Favoured blade/ }));
    await user.click(picker.getByRole('button', { name: 'Done' }));
    expect(await tipSays('Pick the weapon type for Favoured blade.')).toBeTruthy();
    await closeTip(user);
    await user.click(picker.getByRole('checkbox', { name: 'Pick Eel spear' }));
    expect(await tipSays('You have Eel spear already.')).toBeTruthy();
    await closeTip(user);
    await user.click(picker.getByRole('checkbox', { name: 'Pick Reed knife' }));
    await user.click(picker.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('button', { name: 'Lamp tricks: Favoured blade (Reed knife), change' })).toBeTruthy();
  });

  // Purpose: level 4's Bane asks its own foe, refuses the one level 1 took, and joins it on the sheet and in the
  // toast; a level undone opens again with the foe typed.
  it('asks for the new take, and not for a foe already taken', async () => {
    const gmId = world.addPerson('gm@example.test');
    const playerId = world.addPerson('player@example.test');
    const camp = world.addCampaign('The Reed Marches', gmId);
    const actor = world.addCharacter(camp, 'Reed', { ownerId: playerId });
    world.addMember(camp, playerId, 'player', actor);
    const fields = { tricks: 'bane (Bog lurkers)' };
    Object.assign(reed(), { level: 3, classes: [{ ref: 'lantern-warden', level: 3, xp: 6000 }], hp_max: 22, hp_current: 22, fields });
    world.tables.trainings.push({ id: 'tr-1', campaign_id: camp, actor_id: actor, level: 4, mentor_id: 'm1', mentor_name: 'Dame Orrin', weeks: 3, cost: { heron: 600 }, started_clock: null, state: 'allowed', request_id: null, undone: false, version: 1 });
    world.signInAs(playerId);
    const user = userEvent.setup();
    const taking = { db: world.db as unknown as Db, user: { id: playerId, roles: { [camp]: 'player' as const } }, who: { id: actor, campaignId: camp, ownerUserId: playerId }, needsMet: true, fieldDefs: [FIELD] };
    const preview = () =>
      render(
        <ToastHost>
          <LevelUpPreview setting={setting} character={{ name: 'Reed', level: 3, hpMax: 22, fields, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [] }} levels={[4]} taking={taking} onClose={() => {}} />
        </ToastHost>,
      );
    preview();
    const sheet = within(await screen.findByRole('dialog', { name: 'Reed reaches level 4' }));
    const raise = sheet.queryByRole('button', { name: 'Raise Hit points rolled' });
    if (raise) await user.click(raise);
    await user.click(sheet.getByRole('button', { name: 'Lamp tricks, choose' }));
    const picker = within(screen.getByRole('dialog', { name: 'Lamp tricks' }));
    await user.click(picker.getByRole('checkbox', { name: /Bane/ }));
    await user.click(picker.getByRole('button', { name: 'Done' }));
    expect(await tipSays('Type the kind of foe for Bane.')).toBeTruthy();
    await closeTip(user);
    await user.type(picker.getByRole('textbox', { name: 'Kind of foe' }), 'Bog lurkers');
    await user.click(picker.getByRole('button', { name: 'Done' }));
    expect(await tipSays('You have Bog lurkers already.')).toBeTruthy();
    await closeTip(user);
    await user.clear(picker.getByRole('textbox', { name: 'Kind of foe' }));
    await user.type(picker.getByRole('textbox', { name: 'Kind of foe' }), 'Marsh wights');
    await user.click(picker.getByRole('button', { name: 'Done' }));
    expect(sheet.getByRole('button', { name: 'Lamp tricks: Bane (Marsh wights), change' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(tricks()).toBe('bane (Bog lurkers); bane (Marsh wights)'));
    expect(await screen.findByText(/Bane \(Marsh wights\)\.$/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(reed().level).toBe(3));
    expect(tricks()).toBe('bane (Bog lurkers)');
    cleanup();
    preview();
    expect(await screen.findByRole('button', { name: 'Lamp tricks: Bane (Marsh wights), change' })).toBeTruthy();
  });
});
