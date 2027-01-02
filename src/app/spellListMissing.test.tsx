// @vitest-environment jsdom
// An approved character whose class got a choice of spell lists after it was made, with none picked (#2575; drawing
// approved by Francis 2026-12-30): the Magic tab's row, its pop-up, and a level's choice of spells that waits for
// the list. Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): Sedge, a Fen
// caller of Lamp lore or Marsh rites, of the Bog folk, who have a bog knack each. Purposes stand over each test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openTab } from '../testing/playerTabs.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LevelUpPreview, type LevelUpCharacter } from './LevelUpPreview.tsx';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const LISTS = [
  { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 1, spells: ['dim-lamp', 'fog-bell'] }] },
  { id: 'marsh-rites', name: 'Marsh rites', levels: [{ level: 1, spells: ['mend-net', 'calm-water'] }] },
];
const SPELLS = [
  { id: 'dim-lamp', name: 'Dim lamp', notes: 'The lamp answers.' },
  { id: 'fog-bell', name: 'Fog bell', notes: 'A bell of fog.' },
  { id: 'mend-net', name: 'Mend the net', notes: 'Knots close.' },
  { id: 'calm-water', name: 'Calm water', notes: 'The water lies flat.' },
];
const caller = (listId: unknown) => ({
  id: 'fen-caller',
  name: 'Fen caller',
  hitDie: 'd6',
  spellcasting: { listId, type: 'book', firstSpells: { choose: 1 }, learnByLevel: [{ level: 2, count: 1 }] },
  progression: [
    { level: 1, hitDice: '1d6', spellSlots: [1] },
    { level: 2, hitDice: '2d6', spellSlots: [1] },
  ],
});

interface Table {
  as?: 'player' | 'gm';
  listId?: unknown;
  book?: string[];
  creation?: Record<string, unknown>;
  approval?: string;
  /** Of the Bog folk, whose power is still to pick too. */
  kindred?: boolean;
}

/** Sedge's Magic tab, as the player or the GM reads it. */
async function magicTab({ as = 'player', listId = ['lamp-lore', 'marsh-rites'], book = [], creation = {}, approval = 'approved', kindred = false }: Table = {}): Promise<User> {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  const entry = (kind: string, data: { id: string; name?: string }) =>
    world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-fen', kind, pack_entry_id: data.id, name: data.name ?? data.id, data });
  entry('rulesSet', { id: 'fen-rules', name: 'Fen rules', abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] } as never);
  entry('class', caller(listId));
  entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'spellSlots'] } as never);
  for (const l of LISTS) entry('spellList', l);
  for (const s of SPELLS) entry('spell', s);
  entry('race', { id: 'bog-folk', name: 'Bog folk', ...(kindred ? { firstSpells: { rollTable: 'bog-roll' } } : {}) } as never);
  entry('table', { id: 'bog-roll', name: 'Random bog knack', gmOnly: false, die: 'd2', columns: ['d2', 'Bog knack'], rows: [{ min: 1, max: 1, result: 'Friend of frogs', spells: ['frog-friend'] }, { min: 2, max: 2, result: 'Warm stones', spells: ['warm-stones'] }] } as never);
  entry('spellList', { id: 'bog-knacks', name: 'Bog knacks', levels: [{ level: 1, spells: ['frog-friend', 'warm-stones'] }], levelNames: { '1': { one: 'bog knack', many: 'bog knacks' } } } as never);
  entry('spell', { id: 'frog-friend', name: 'Friend of frogs' });
  entry('spell', { id: 'warm-stones', name: 'Warm stones' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
  Object.assign(sedge(), { level: 1, hp_current: 6, hp_max: 6, race_ref: 'bog-folk', fields: { STR: 10 }, classes: [{ classRef: 'fen-caller', level: 1, xp: 0 }], creation, spell_book: book, approval });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: false, pins: [] });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Sedge’s magic' }));
  } else await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const sedge = () => world.tables.actors.find((a) => a.name === 'Sedge')!;
const listOf = () => (sedge().creation as { spellList?: string }).spellList;
const spells = () => within(screen.getByRole('region', { name: 'Spells' }));
const pickList = (user: User) => user.click(spells().getByRole('button', { name: 'Pick a spell list' }));
const popUp = async () => within(await screen.findByRole('dialog', { name: 'Spell list' }));

describe('the Magic tab’s row for a missing spell list (#2575)', () => {
  // Purpose: the GM reads what is missing and which lists there are, and one tap on a list in the pop-up sets it; the
  // row then goes, and the spells in the book stay.
  it('the GM picks one of the class’s lists', async () => {
    const user = await magicTab({ as: 'gm', book: ['dim-lamp'] });
    expect(spells().getByText('No spell list yet')).toBeTruthy();
    expect(spells().getByText('Lamp lore or Marsh rites')).toBeTruthy();
    expect(spells().queryByText('Nothing ready')).toBeNull();
    await pickList(user);
    const lists = await popUp();
    expect(lists.getByText('Lamp lore')).toBeTruthy();
    await user.click(lists.getByRole('checkbox', { name: 'Pick Marsh rites' }));
    await waitFor(() => expect(listOf()).toBe('marsh-rites'));
    await waitFor(() => expect(screen.queryByText('No spell list yet')).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'Spell list' })).toBeNull();
    expect(sedge().spell_book).toEqual(['dim-lamp']);
  });

  // Purpose: the toast's Undo takes the list off again and brings the row back, and so does the log's.
  it.each(['toast', 'log'])('Undo from the %s takes the list off', async (door) => {
    const user = await magicTab({ as: 'gm' });
    await pickList(user);
    await user.click((await popUp()).getByRole('checkbox', { name: 'Pick Lamp lore' }));
    await screen.findByText('Lamp lore picked');
    expect(listOf()).toBe('lamp-lore');
    const { campaign_id: campaign, actor_user_id: priya } = world.tables.events.find((e) => e.type === 'character.setSpellList') as { campaign_id: string; actor_user_id: string };
    if (door === 'toast') await user.click(screen.getByRole('button', { name: 'Undo' }));
    else expect((await undoNewestFromLog(world, { id: priya, roles: { [campaign]: 'gm' } }, campaign, 'character.setSpellList')).ok).toBe(true);
    await waitFor(() => expect(listOf()).toBeUndefined());
    if (door === 'toast') expect(await screen.findByText('No spell list yet')).toBeTruthy();
  });

  // Purpose: a player reads the same row and picks the list in the same pop-up (Francis, 1 Jan 2027: "The player picks");
  // the toast's Undo takes it off again.
  it('a player picks one too, and Undo takes it off', async () => {
    const user = await magicTab({ book: ['dim-lamp'] });
    await pickList(user);
    await user.click((await popUp()).getByRole('checkbox', { name: 'Pick Marsh rites' }));
    await screen.findByText('Marsh rites picked');
    expect(listOf()).toBe('marsh-rites');
    expect(sedge().spell_book).toEqual(['dim-lamp']);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(listOf()).toBeUndefined());
    expect(await screen.findByText('No spell list yet')).toBeTruthy();
  });

  // Purpose: the database owes a character made by hand nothing, so its player is sent to the GM from both rows, and no
  // pop-up opens whose pick would be refused.
  it('sends the player of a character made by hand to the GM', async () => {
    const user = await magicTab({ creation: { freeform: true }, kindred: true });
    for (const name of ['Pick a spell list', 'Pick bog knack']) {
      await user.click(spells().getByRole('button', { name }));
      expect(await tipSays('Ask your GM')).toBeTruthy();
      expect(screen.queryByRole('dialog', { name: /^(Spell list|Bog knack)$/ })).toBeNull();
      await user.keyboard('{Escape}');
    }
    expect(listOf()).toBeUndefined();
  });

  // Purpose: no row where nothing is owed: a class with one list, a character with its list, and one not yet approved
  // (creation's First spells asks there).
  it.each<[string, Table]>([
    ['a class with one list', { as: 'gm', listId: 'lamp-lore' }],
    ['a list picked', { as: 'gm', creation: { spellList: 'lamp-lore' } }],
    ['a character that waits for approval', { approval: 'pending' }],
  ])('has no row for %s', async (_, table) => {
    await magicTab(table);
    expect(screen.queryByText('No spell list yet')).toBeNull();
    expect(spells().getByText('Nothing ready')).toBeTruthy();
  });

  // Purpose: a kindred's power still to pick and a missing list are two rows, each with its own Pick.
  it('stands under a kindred’s power still to pick', async () => {
    await magicTab({ as: 'gm', kindred: true });
    expect(spells().getAllByText(/^No .* yet$/).map((t) => t.textContent)).toEqual(['No bog knack yet', 'No spell list yet']);
    expect(spells().getAllByRole('button', { name: /^Pick/ }).map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Pick bog knack', 'Pick a spell list']);
    // One main button on the screen.
    expect(spells().getAllByRole('button', { name: /^Pick/ }).map((b) => b.className)).toEqual(['button-primary', 'button-secondary']);
  });
});

describe('a level’s spells while the list is missing (#2575)', () => {
  const entry = (kind: string, data: { id: string; name?: string }) => ({ kind, packId: 'fen', packEntryId: data.id, name: data.name ?? data.id, data });
  const setting = {
    all: [
      entry('class', caller(['lamp-lore', 'marsh-rites'])),
      entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'spellSlots'] } as never),
      ...LISTS.map((l) => entry('spellList', l)),
      ...SPELLS.map((s) => entry('spell', s)),
    ],
    rulesSets: [{ id: 'fen-rules' }],
    packs: [{ packId: 'fen', shortName: 'Fen Rules', name: 'Fen Rules' }],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  } as unknown as CampaignSetting;

  /** Level 2 of a character with no list, open as the player or the GM; a list picked reads the character again. */
  async function levelTwo(as: 'player' | 'gm') {
    const gm = world.addPerson('gm@example.test');
    const me = world.addPerson('player@example.test');
    const campaign = world.addCampaign('The Reed Marches', gm);
    const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
    world.addMember(campaign, me, 'player', actor);
    Object.assign(sedge(), { level: 1, classes: [{ classRef: 'fen-caller', level: 1, xp: 0 }], creation: {} });
    // The database reads the class and its lists from the pack for itself when the player picks.
    world.tables.packs.push({ id: 'fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
    for (const e of setting.all) world.tables.library_entries.push({ id: `entry-${e.packEntryId}`, pack_id: 'fen', kind: e.kind, pack_entry_id: e.packEntryId, name: e.name, data: e.data });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.signInAs(as === 'gm' ? gm : me);
    const user = { id: as === 'gm' ? gm : me, roles: { [campaign]: as } };
    const who: LevelUpCharacter = { name: 'Sedge', level: 1, hpMax: 6, fields: {}, creation: {}, classRef: 'fen-caller', raceRef: null, spellBook: [] };
    const tree = (character: LevelUpCharacter) => (
      <ToastHost>
        <LevelUpPreview setting={setting} character={character} levels={[2]} onClose={() => undefined} taking={{ db: world.db as unknown as Db, user, who: { id: actor, campaignId: campaign, ownerUserId: me }, needsMet: true, listBy: { db: world.db as unknown as Db, user, character: { id: actor, campaignId: campaign, ownerType: 'user', ownerUserId: me, approval: 'approved', archived: false, name: 'Sedge', creation: {} }, onSet: () => rerender(tree({ ...who, creation: sedge().creation })) } }} />
      </ToastHost>
    );
    const { rerender } = render(tree(who));
    return within(await screen.findByRole('dialog', { name: 'Sedge reaches level 2' }));
  }

  // Purpose: the choice of spells stays on the page and says what it waits for, and Confirm waits as for any choice not made.
  it('a player reads that the list is missing, and Confirm waits', async () => {
    const user = userEvent.setup();
    const sheet = await levelTwo('player');
    expect(sheet.getByText('No spell list yet.')).toBeTruthy();
    expect(sheet.getByText('0 of 1 made')).toBeTruthy();
    expect(sheet.getByText('Still to do: your roll and 1 choice')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Confirm level 2' }));
    expect(await tipSays('Not ready yet')).toBeTruthy();
    expect(sedge().level).toBe(1);
  });

  // Purpose: the GM and the player each pick the list from the page itself, and the same choice then offers that list's
  // spells, and no other's.
  it.each(['gm', 'player'] as const)('the %s picks the list there, and then its spells are offered', async (as) => {
    const user = userEvent.setup();
    const sheet = await levelTwo(as);
    expect(sheet.getByText('No spell list yet.')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: /spell.*, choose$/i }));
    await user.click((await popUp()).getByRole('checkbox', { name: 'Pick Marsh rites' }));
    await waitFor(() => expect(sheet.queryByText('No spell list yet.')).toBeNull());
    expect(listOf()).toBe('marsh-rites');
    await user.click(sheet.getByRole('button', { name: /spell.*, choose$/i }));
    expect(await screen.findByText('Calm water')).toBeTruthy();
    expect(screen.queryByText('Fog bell')).toBeNull();
  });
});
