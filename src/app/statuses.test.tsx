// @vitest-environment jsdom
// Statuses and rest (M5 step 9), clicked through against the stand-in database. Invented characters and conditions.
//   + Status from the character overview: a typed name, or a condition found with the search bar; it shows in the
//   overview and beside the name in the marching order, and Undo takes it off. A condition that stacks shows "×2".
//   A condition with levels steps up and down in its sheet; down from its first level ends it.
//   A secret timer (the GM's): the GM sees the time left; a player sees it active, never how long, and their device
//   never gets it. + Status is the GM's (C1): a player has none, even on their own character, but removes their own
//   statuses. A player can't change someone else's statuses (no Remove, no + Status).
//   Rest is the shared rest flow since the M5 gate (B5): src/app/restFlow.test.tsx.
//   SB25 (gms-3): one list with a time row (a number with Turns, Hours, Days, Until rest, Until removed; Until removed
//   first); the whole row puts a status on; the brief effect under every name; a family row opens the pack's kinds.
//   Custom (name, What it does, the time row, Stacks) is kept in the campaign's homebrew and offered next time; a custom
//   name the setting has is refused.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { undoNewestFromLog } from '../testing/logUndo.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => cleanup());

const TURN = 600;

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  // Invented setting rules: a creeping mode that wants a turn of rest in every three, or Weary (it stacks), and a
  // condition with levels.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [],
          checks: [],
          movement: {},
          rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three, or grow weary.' },
        },
      ],
    },
  });
  entry('condition', 'weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  entry('condition', 'dazed', 'Dazed', { levels: [{ id: 'dazed', name: 'Dazed' }, { id: 'reeling', name: 'Reeling' }, { id: 'out-cold', name: 'Out cold' }] });
  // B6: two kinds in one family (07 conditions[].family).
  entry('condition', 'fen-bite', 'Fen bite', { family: 'Bog rot', notes: 'Itches until dawn.' });
  entry('condition', 'reed-cut', 'Reed cut', { family: 'Bog rot', notes: 'Bleeds a little at every step.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    jo: { id: jo, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, jo, campaign, wren, ash, users };
}

const open = (t: ReturnType<typeof table>, who: 'gm' | 'sam' | 'jo') => ({ id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null });

function marching(t: ReturnType<typeof table>, who: 'gm' | 'sam' | 'jo') {
  world.signInAs(t[who]);
  forgetCampaignSetting();
  // In the campaign's live log, as on Scene: a change made in the overview shows in the marching order too.
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <MarchingOrder db={world.db} user={t.users[who]} campaign={open(t, who)} />
      </CampaignLog>
    </ToastHost>,
  );
}

const toastUndo = async (text: string) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });
const statusesOn = (actor: string) => world.tables.character_statuses.filter((s) => s.actor_id === actor && s.ended_at === null && !s.undone);

describe('statuses on characters', () => {
  it("a custom status (B6): a name, What it does and Stacks; kept in the homebrew and offered next time; its effect shows under its name; no toast, and the log's Undo takes it off", async () => {
    // Purpose: adding a custom status makes no toast (it shows in the list); the log's Undo takes it off again.
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(await within(card).findByText('No statuses')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    let add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    // C2: with no time chosen, it reads "Until removed"; the search never takes focus (A4).
    expect(within(add).getByRole('button', { name: 'Until removed' }).getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).not.toBe(within(add).getByRole('searchbox'));
    // gms-3: no title and no Cancel; the search, Custom and ✕ are the head.
    expect(within(add).queryByRole('heading')).toBeNull();
    expect(within(add).queryByRole('button', { name: 'Cancel' })).toBeNull();
    await user.type(within(add).getByRole('searchbox'), 'Muddy boots');
    expect(within(add).getByText('No status called “Muddy boots”. Tap Custom to make it.')).toBeTruthy();
    await user.click(within(add).getByRole('button', { name: 'Custom' }));
    // SB25: the words of the search are the name already.
    expect((within(add).getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Muddy boots');
    await user.type(within(add).getByRole('textbox', { name: 'What it does' }), 'Squelches with every step.');
    await user.click(within(add).getByRole('switch', { name: 'Stacks' }));
    await user.click(within(add).getByRole('button', { name: 'Add Muddy boots' }));
    await waitFor(() => expect(statusesOn(t.wren)).toHaveLength(1));
    expect(screen.queryByText('Added Muddy boots to Wren')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(statusesOn(t.wren).map((s) => [s.name, s.source, s.condition_id, s.stacking, s.note])).toEqual([['Muddy boots', 'condition', 'muddy-boots', true, 'Squelches with every step.']]);
    // Kept in the campaign's homebrew as a condition.
    const kept = world.tables.library_entries.find((e) => e.kind === 'condition' && e.pack_entry_id === 'muddy-boots');
    expect(kept?.data).toMatchObject({ name: 'Muddy boots', notes: 'Squelches with every step.', stacks: true });
    // The log's Undo (page 92 part 2) takes it off.
    expect(await undoNewestFromLog(world, t.users.gm, t.campaign, 'status.add')).toMatchObject({ ok: true });
    await waitFor(() => expect(statusesOn(t.wren)).toEqual([]));
    // Offered next time, with its effect, like a pack condition; added again from the list.
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    await user.type(within(add).getByRole('searchbox'), 'muddy');
    await user.click(await within(add).findByRole('button', { name: 'Add Muddy boots' }));
    await waitFor(() => expect(statusesOn(t.wren).map((s) => s.name)).toEqual(['Muddy boots']));
    expect(await within(card).findByText('Squelches with every step.')).toBeTruthy();
    expect(within(card).getByText('Lasts until removed.')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('button', { name: 'Wren, Muddy boots. Details' })).toBeTruthy();
  });

  it("a custom status can't take a name the setting has: it says to add it from the list", async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    await user.click(within(add).getByRole('button', { name: 'Custom' }));
    await user.click(within(add).getByRole('button', { name: 'Add' }));
    expect(within(add).getByRole('alert').textContent).toBe('Give the status a name.');
    await user.type(within(add).getByRole('textbox', { name: 'Name' }), 'weary');
    await user.click(within(add).getByRole('button', { name: 'Add weary' }));
    expect(within(add).getByRole('alert').textContent).toBe('Weary is in the list already: add it from there.');
    expect(statusesOn(t.wren)).toEqual([]);
  });

  it('a family row opens the pack\'s kinds, each with its effect, a tap adds; the time chosen first carries over; the card shows the kind\'s name, with no toast', async () => {
    // Purpose: adding a kind from a family makes no toast; the card lists it by name with its effect.
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    // The kinds aren't rows of their own on the first screen: one family row stands for them.
    expect(within(add).queryByRole('button', { name: 'Add Reed cut' })).toBeNull();
    await user.click(within(within(add).getByRole('group', { name: 'How long' })).getByRole('button', { name: 'Turns' }));
    await user.click(within(add).getByRole('button', { name: 'Bog rot, 2 kinds' }));
    const kinds = within(add).getByRole('list', { name: 'Kinds of Bog rot' });
    expect(within(kinds).getAllByRole('listitem')).toHaveLength(2);
    expect(within(kinds).getByText('Bleeds a little at every step.')).toBeTruthy();
    await user.click(within(kinds).getByRole('button', { name: 'Add Reed cut' }));
    await waitFor(() => expect(statusesOn(t.wren)).toHaveLength(1));
    expect(screen.queryByText('Added Reed cut to Wren')).toBeNull();
    expect(statusesOn(t.wren).map((s) => [s.name, s.condition_id, s.total_seconds, s.unit])).toEqual([['Reed cut', 'reed-cut', TURN, 'turn']]);
    expect(await within(card).findByText('Bleeds a little at every step.')).toBeTruthy();
  });

  it('Until rest: the status is kept until they rest, and says so', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ash. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Ash' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Ash' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Ash' });
    await user.click(within(add).getByRole('button', { name: 'Until rest' }));
    await user.click(within(add).getByRole('button', { name: 'Add Weary' }));
    expect(await within(card).findByText('Ends when they rest.')).toBeTruthy();
    expect(statusesOn(t.ash).map((s) => [s.until_rest, s.ends_at])).toEqual([[true, null]]);
  });

  it('a condition found with the search bar; one that stacks shows ×2 the second time; the GM’s End it now ends it, with Undo', async () => {
    // Purpose: adding shows in place with no toast (×2 on the second); End it now is a removal, so its toast keeps Undo.
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    for (const time of [1, 2]) {
      await user.click(await screen.findByRole('button', { name: time === 1 ? 'Wren. Details' : /^Wren, Weary/ }));
      const card = await screen.findByRole('dialog', { name: 'Wren' });
      await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
      const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
      await user.type(within(add).getByRole('searchbox'), 'wea');
      // B6: the brief effect under the name in the list.
      expect(within(add).getByText('Weary')).toBeTruthy();
      expect(within(add).getByText('Slow and sore.')).toBeTruthy();
      await user.click(within(add).getByRole('button', { name: 'Add Weary' }));
      await waitFor(() => expect(statusesOn(t.wren).map((s) => s.stacks)).toEqual([time]));
      expect(screen.queryByText(time === 1 ? 'Added Weary to Wren' : 'Weary ×2 on Wren')).toBeNull();
      await user.click(within(card).getByRole('button', { name: 'Close' }));
    }
    expect(statusesOn(t.wren).map((s) => s.stacks)).toEqual([2]);
    await user.click(await screen.findByRole('button', { name: 'Wren, Weary ×2. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: /^Weary, 2 stacks/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Weary' });
    // The title is the status's word; whose it is reads on the sheet's first line (Design on #553).
    expect(sheet.querySelector('.status-sheet__line')?.textContent).toBe('Wren');
    expect(within(sheet).getByText('2 stacks')).toBeTruthy();
    expect(within(sheet).getByText("From the setting's conditions")).toBeTruthy();
    // The ring's sheet (plan m5b-creation-retest-3 F): who set it and its newest log line, from its own history;
    // no chevron here (the marching order has no log to open). The GM's line about the time is not shown to the GM.
    expect(await within(sheet).findByText('Set by')).toBeTruthy();
    expect(within(sheet).getByText('You')).toBeTruthy();
    expect(within(sheet).getByText('Log')).toBeTruthy();
    // Source, Set by and Log are field labels, marked as the List row's label variant, so the book's type keeps them at
    // 16 px (the lead's ruling, pq-1 sizes, 2026-11-14).
    for (const word of ['Source', 'Set by', 'Log']) expect(within(sheet).getByText(word).closest('.list-row')?.classList.contains('list-row--label')).toBe(true);
    expect(within(sheet).queryByText('Only the GM changes the time left.')).toBeNull();
    // The GM's End it now ends it at once, with Undo in the toast (no confirm).
    expect(within(sheet).queryByRole('button', { name: 'Remove' })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'End it now' }));
    expect(statusesOn(t.wren)).toEqual([]);
    await user.click(await toastUndo('Ended Weary on Wren'));
    await waitFor(() => expect(statusesOn(t.wren).map((s) => s.stacks)).toEqual([2]));
  });

  // Purpose (#711): the log's Undo of Wren's new status takes Weary off Wren, not a status added to Ash after it.
  it('the log’s Undo on Wren’s new status leaves a later status added to Ash', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    await user.type(within(add).getByRole('searchbox'), 'wea');
    await user.click(within(add).getByRole('button', { name: 'Add Weary' }));
    await waitFor(() => expect(statusesOn(t.wren)).toHaveLength(1));
    expect(screen.queryByText('Added Weary to Wren')).toBeNull();
    // Meanwhile the GM adds a typed status to Ash (another row, the same kind of change), after Wren's.
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { addStatus } = await import('../modules/expedition/statusPlay.ts');
    const ash = { id: t.ash, campaignId: t.campaign, ownerUserId: t.jo };
    expect(await runCommand(createAppRegistry(), world.db, t.users.gm, addStatus, { target: { campaignId: t.campaign, characters: [ash], secret: false }, status: { name: 'Mud in the eyes', condition: null, timer: null, secret: false } })).toMatchObject({ ok: true });
    // The newest status.add by the GM is Ash's; Wren's line is the one to undo, so undo it by its own event.
    const wrenEvent = world.tables.events.find((e) => e.type === 'status.add')!;
    const { runCommand: run } = await import('../core/commands.ts');
    const { createAppRegistry: registry } = await import('./commandRegistry.ts');
    const { undoChange } = await import('../core/undo.ts');
    expect(await run(registry(), world.db, t.users.gm, undoChange, { campaignId: t.campaign, eventId: String(wrenEvent.id), authorUserId: t.gm })).toMatchObject({ ok: true });
    await waitFor(() => expect(statusesOn(t.wren)).toEqual([]));
    expect(statusesOn(t.ash)).toHaveLength(1);
  });

  it('levels step up and down in the sheet with no toast; down from the first ends it, and that toast stays', async () => {
    // Purpose: a step to another level makes no toast (the sheet shows the level); the last step down ends it, with its toast.
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ash. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Ash' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Ash' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Ash' });
    expect(within(add).getByText('Dazed → Reeling → Out cold')).toBeTruthy();
    await user.click(within(add).getByRole('button', { name: 'Add Dazed' }));
    await user.click(await within(card).findByRole('button', { name: /^Dazed/ }));
    let sheet = await screen.findByRole('dialog', { name: 'Dazed' });
    expect(within(sheet).getByText('Dazed, level 1 of 3')).toBeTruthy();
    // #1133 C-24 (Francis, 2026-12-19): Step up carries the plus, Step down the minus and Remove the cross.
    const drawn = (name: 'plus' | 'minus') => render(<Icon name={name} size={20} />).container.querySelector('svg')!.innerHTML;
    expect(within(sheet).getByRole('button', { name: 'Step up' }).firstElementChild!.innerHTML).toBe(drawn('plus'));
    expect(within(sheet).getByRole('button', { name: 'Step down (ends it)' }).firstElementChild!.innerHTML).toBe(drawn('minus'));
    expect(within(sheet).getByRole('button', { name: /^(Remove|End it now)$/ }).firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.cancel.d);
    await user.click(within(sheet).getByRole('button', { name: 'Step up' }));
    sheet = await screen.findByRole('dialog', { name: 'Reeling' });
    expect(screen.queryByText('Ash is Reeling now')).toBeNull();
    expect(within(sheet).getByText('Reeling (now)')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Step down' }));
    sheet = await screen.findByRole('dialog', { name: 'Dazed' });
    await user.click(within(sheet).getByRole('button', { name: 'Step down (ends it)' }));
    expect(await screen.findByText('Dazed ended on Ash')).toBeTruthy();
    expect(statusesOn(t.ash)).toEqual([]);
  });

  it("a secret timer: the GM sees the time left; a player sees it active, and their device never gets it", async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    let card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    await user.click(within(add).getByRole('button', { name: 'Custom' }));
    await user.type(within(add).getByRole('textbox', { name: 'Name' }), 'Fen-sight');
    // SB25: with no number there is no time to hide, so no eye.
    expect(within(add).queryByRole('switch', { name: 'Players see the time left' })).toBeNull();
    await user.click(within(add).getByRole('button', { name: 'Turns' }));
    for (let n = 0; n < 2; n += 1) await user.click(within(add).getByRole('button', { name: 'More turns' }));
    await user.click(within(add).getByRole('switch', { name: 'Players see the time left' }));
    await user.click(within(add).getByRole('button', { name: 'Add Fen-sight' }));
    expect(await within(card).findByText('3 turns left, hidden from players')).toBeTruthy();
    const made = world.tables.character_statuses[0]!;
    expect(made).toMatchObject({ secret: true, ends_at: null, total_seconds: null });
    expect(world.tables.status_secrets).toEqual([expect.objectContaining({ id: made.id, ends_at: 3 * TURN })]);
    cleanup();

    // Sam (Wren's player): the ring in the summary (#1692), active, with no time, and its sheet says whose the time is;
    // nothing secret reaches the device.
    marching(t, 'sam');
    await user.click(await screen.findByRole('button', { name: 'Wren, Fen-sight. Details' }));
    card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(card).findByRole('button', { name: 'Fen-sight, active. Details' }));
    expect(await within(await screen.findByRole('dialog', { name: 'Fen-sight' })).findByText("Time left is the GM's")).toBeTruthy();
    expect((await world.db.from('status_secrets').select('*').eq('campaign_id', t.campaign)).data).toEqual([]);
  });

  it("a player has no + Status, even on their own character (C1); Remove stays theirs", async () => {
    const t = table();
    world.signInAs(t.gm);
    await world.db.rpc('add_status', { campaign: t.campaign, actors: [t.wren], status_name: 'Soaked' });
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Soaked. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(within(card).queryByRole('button', { name: 'Add a status to Wren' })).toBeNull();
    await user.click(within(card).getByRole('button', { name: /^Soaked/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Soaked' });
    expect(within(sheet).getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  it("a player can't change someone else's statuses: no Remove, no + Status", async () => {
    const t = table();
    world.signInAs(t.gm);
    await world.db.rpc('add_status', { campaign: t.campaign, actors: [t.ash], status_name: 'Soaked' });
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ash, Soaked. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Ash' });
    expect(within(card).queryByRole('button', { name: 'Add a status to Ash' })).toBeNull();
    await user.click(within(card).getByRole('button', { name: /^Soaked/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Soaked' });
    expect(within(sheet).queryByRole('button', { name: 'Remove' })).toBeNull();
  });
});

// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)"; frames 83-2, 83-P1;
// rulings kpg-5, kpg-6, P-3): a status from a secret condition on a player's device. Invented: "Fen lure", which
// players see as "Restless".
describe("a secret condition's status, as players see it (KG-4)", () => {
  const FEN_LURE = {
    id: 'fen-lure',
    name: 'Fen lure',
    appearsAs: 'Restless',
    notes: 'Must follow the marsh lights at night.',
    tone: 'harm',
    duration: { value: 3, unit: 'turn' },
    levels: [{ id: 'uneasy', name: 'Uneasy' }, { id: 'drawn', name: 'Drawn to the water' }],
    gmOnly: ['name', 'notes', 'duration', 'levels'],
  };

  /** The GM puts "Fen lure" on Wren, as + Status does, for 3 turns. */
  async function putOnFenLure(t: ReturnType<typeof table>, over: Record<string, unknown> = {}) {
    const data = { ...FEN_LURE, ...over };
    world.tables.library_entries.push({ id: 'entry-fen-lure', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'fen-lure', name: 'Fen lure', data });
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { addStatus, readCondition } = await import('../modules/expedition/statusPlay.ts');
    world.signInAs(t.gm);
    const wren = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
    const condition = readCondition('fen-lure', data)!;
    expect(
      await runCommand(createAppRegistry(), world.db, t.users.gm, addStatus, {
        target: { campaignId: t.campaign, characters: [wren], secret: false },
        status: { name: condition.name, condition, timer: { seconds: 3 * TURN, unit: 'turn' }, secret: false },
      }),
    ).toMatchObject({ ok: true });
  }

  // Purpose: the stand-in keeps the database's split (#968): the row holds only what players read, the truth is the GM's.
  it('the status row holds only the readable parts; the truth is in the GM-only table', async () => {
    const t = table();
    await putOnFenLure(t);
    expect(statusesOn(t.wren)).toEqual([expect.objectContaining({ name: 'Restless', condition_id: null, note: null, tone: 'harm', secret: true, ends_at: null, levels: [{}, {}], level: 0 })]);
    world.signInAs(t.sam);
    expect((await world.db.from('status_hidden_parts').select('*').eq('campaign_id', t.campaign)).data).toEqual([]);
    expect((await world.db.from('library_entries').select('*').eq('pack_entry_id', 'fen-lure')).data).toEqual([]);
    world.signInAs(t.gm);
    expect((await world.db.from('status_hidden_parts').select('*').eq('campaign_id', t.campaign)).data).toEqual([expect.objectContaining({ name: 'Fen lure', condition_id: 'fen-lure', players_name: 'Restless' })]);
  });

  // Purpose: the player's card and sheet show the name players see, no effect line and no time words, and nothing
  // says something is hidden (83-2, P-3); the true name is nowhere on the screen.
  it("the player's sheet: the name players see, no effect line, no time words", async () => {
    const t = table();
    await putOnFenLure(t);
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Restless. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    const row = await within(card).findByRole('button', { name: 'Restless, active. Details' });
    expect(row.textContent).not.toMatch(/left|hidden|GM|lasts|ends/i);
    await user.click(row);
    const sheet = await screen.findByRole('dialog', { name: 'Restless' });
    expect(within(sheet).getByText('Wren')).toBeTruthy();
    expect(within(sheet).queryByText(/marsh lights/)).toBeNull();
    expect(within(sheet).queryByText(/turns? left|time hidden|Only the GM|Ends when|Ends in|Ends after|Lasts/i)).toBeNull();
    // The levels' count stays; their names are kept.
    expect(within(sheet).getByText('Restless, level 1 of 2')).toBeTruthy();
    expect(within(sheet).queryByRole('list', { name: 'Levels, in order' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Fen lure|Uneasy|Drawn to the water|marsh lights/);
  });

  // Purpose: the player's sheet of a secret condition's status reads as frame 83-2 draws it (Francis, sitting C,
  // 2026-12-12): Source "The GM", then the Log line, and no "Set by" row; nothing says "From the setting's conditions".
  it("the player's sheet: Source reads \"The GM\", then the log line, with no Set by", async () => {
    const t = table();
    await putOnFenLure(t);
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Restless. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(card).findByRole('button', { name: 'Restless, active. Details' }));
    const sheet = await screen.findByRole('dialog', { name: 'Restless' });
    expect(await within(sheet).findByText('Log')).toBeTruthy();
    const about = within(sheet).getByRole('group', { name: 'About this status' });
    const labels = [...about.querySelectorAll('.list-row--label .list-row__title')].map((n) => n.textContent);
    expect(labels).toEqual(['Source', 'Log']);
    expect(within(sheet).getByText('The GM')).toBeTruthy();
    expect(within(sheet).queryByText('Set by')).toBeNull();
    expect(within(sheet).queryByText("From the setting's conditions")).toBeNull();
  });

  // Purpose: a secret condition's status is the GM's alone to end (kpgc-2, #1273; frame 83-2 draws no Remove): its
  // player's sheet offers neither Remove nor the step down that would end it; from a higher level it steps down as
  // before. Once every part is shown, Remove is back.
  it("the player's sheet has no way to end it while a part is hidden", async () => {
    const t = table();
    await putOnFenLure(t, { gmOnly: ['name'] });
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Uneasy. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(card).findByRole('button', { name: 'Uneasy, 3 turns left. Details' }));
    const sheet = await screen.findByRole('dialog', { name: 'Uneasy' });
    expect(within(sheet).queryByRole('button', { name: /Remove|End it now|Step down/ })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Step up' }));
    const higher = await screen.findByRole('dialog', { name: 'Drawn to the water' });
    expect(within(higher).getByRole('button', { name: 'Step down' })).toBeTruthy();
    expect(within(higher).queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  // Purpose: with nothing hidden any more, the status ends as any other: its player has Remove again.
  it('once every part is shown, its player has Remove again', async () => {
    const t = table();
    await putOnFenLure(t, { gmOnly: ['name'], levels: undefined });
    const status = world.tables.character_statuses.find((s) => s.actor_id === t.wren)!;
    expect((await world.db.rpc('show_status_part', { status: String(status.id), part: 'name' })).error).toBeNull();
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Wren, Fen lure.*Details$/ }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(card).findByRole('button', { name: /^Fen lure.*Details$/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Fen lure' });
    expect(within(sheet).getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  // Purpose: the GM's own sheet of the same status keeps today's rows (Source from the setting's conditions, Set by,
  // Log) and End it now; only the player's sheet changes.
  it("the GM's sheet of a secret condition's status keeps Source, Set by and Log", async () => {
    const t = table();
    await putOnFenLure(t);
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Wren, .*Details$/ }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    // The GM reads the truth: its first level's name, as any status with levels.
    await user.click(await within(card).findByRole('button', { name: /^Uneasy, 3 turns left/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Uneasy' });
    expect(await within(sheet).findByText('Set by')).toBeTruthy();
    expect(within(sheet).getByText("From the setting's conditions")).toBeTruthy();
    expect(within(sheet).queryByText('The GM')).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'End it now' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Step down (ends it)' })).toBeTruthy();
  });

  // Purpose: the ring keeps the condition's own look (kpg-5): its tone's colour, and with no symbol the first letter
  // of the name players see; with a symbol, that symbol.
  it("the ring: the condition's colour, and the letter of the name players see", async () => {
    const t = table();
    await putOnFenLure(t);
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Restless. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(card).findByRole('button', { name: 'Restless, active. Details' }));
    const sheet = await screen.findByRole('dialog', { name: 'Restless' });
    const mark = sheet.querySelector('.status-ring__mark')!;
    expect(mark.getAttribute('data-tone')).toBe('harm');
    expect(mark.querySelector('.status-ring__letter')?.textContent).toBe('R');
  });

  // Purpose: every player who sees the wearer's statuses sees the same readable parts (kpg-6): Jo in the marching order.
  it('another player sees the same', async () => {
    const t = table();
    await putOnFenLure(t);
    marching(t, 'jo');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Restless. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(await within(card).findByRole('button', { name: 'Restless, active. Details' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Fen lure|marsh lights/);
  });

  // Purpose: a part the pack does not keep secret shows to players as any status's (the effect and the length here).
  it('a part not secret shows as before', async () => {
    const t = table();
    await putOnFenLure(t, { gmOnly: ['name'], levels: undefined });
    marching(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, Restless. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    // The ring in the summary says the length; its sheet, the length and the effect (#1692).
    await user.click(await within(card).findByRole('button', { name: 'Restless, 3 turns left. Details' }));
    const sheet = await screen.findByRole('dialog', { name: 'Restless' });
    expect(sheet.textContent).toMatch(/3 of \d+ turns left/);
    expect(within(sheet).getByText(/Must follow the marsh lights at night\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Fen lure/);
  });

  // Purpose: a condition with no secret part is put on and shown exactly as before (its own name and condition).
  it('a condition with no secret part shows exactly as before', async () => {
    const t = table();
    await putOnFenLure(t, { gmOnly: undefined });
    expect(statusesOn(t.wren)).toEqual([expect.objectContaining({ name: 'Fen lure', condition_id: 'fen-lure', secret: false })]);
    expect(statusesOn(t.wren)[0]).not.toHaveProperty('tone');
    expect(world.tables.status_hidden_parts).toEqual([]);
    marching(t, 'sam');
    // Its first level's name, as any status with levels.
    expect(await screen.findByRole('button', { name: 'Wren, Uneasy. Details' })).toBeTruthy();
  });
});

// Rest (DG5) became the shared rest flow at the M5 gate (B5): src/app/restFlow.test.tsx.
