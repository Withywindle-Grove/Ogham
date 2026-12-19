// @vitest-environment jsdom
// The GM's side of a status from a secret condition (KG-5, #971; rulings P-4 to P-6; frames 83-1, 83-3, 83-4),
// clicked through against the stand-in database. Invented condition: "Fen lure", which players see as "Restless".
//   + Status says what players will read under a secret condition. The GM's sheet shows the truth, then "What players
//   see": one row and eye per secret part, none for a readable part. A tap shows the part to the table, with no toast
//   (the eye shows it) and the log's Undo; a tap on an open eye hides it again. A tap while saving
//   says "Still saving…" in the pop-up from the eye; a refused tap says why and leaves the eye. Put on again, it starts hidden. A condition with
//   no secret part: the GM's sheet as today. The GM's readers show the truth; the GM's view as the player does not.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { tipSays } from '../testing/buttonTip.ts';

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
const FEN_LURE = {
  id: 'fen-lure',
  name: 'Fen lure',
  appearsAs: 'Restless',
  notes: 'Must follow the marsh lights at night.',
  tone: 'harm',
  gmOnly: ['name', 'notes', 'duration'],
};

function table(fenLure: Record<string, unknown> = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name, data: { id, name, ...data } });
  entry('fen-lure', 'Fen lure', { ...FEN_LURE, ...fenLure });
  entry('marsh-chill', 'Marsh chill', { notes: 'Shivers until warmed.', appearsAs: 'Cold', gmOnly: ['notes'] });
  entry('weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, campaign, wren, users };
}
type Table = ReturnType<typeof table>;

function marching(t: Table, who: 'gm' | 'sam') {
  world.signInAs(t[who]);
  forgetCampaignSetting();
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <MarchingOrder db={world.db} user={t.users[who]} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? 'gm' : 'player', line: null }} />
      </CampaignLog>
    </ToastHost>,
  );
}

/** The GM puts a condition on Wren, as + Status does, for 3 turns. */
async function putOn(t: Table, id = 'fen-lure') {
  const { runCommand } = await import('../core/commands.ts');
  const { createAppRegistry } = await import('./commandRegistry.ts');
  const { addStatus, readCondition } = await import('../modules/expedition/statusPlay.ts');
  world.signInAs(t.gm);
  const entry = world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
  const condition = readCondition(id, entry.data as Record<string, unknown>)!;
  const result = await runCommand(createAppRegistry(), world.db, t.users.gm, addStatus, {
    target: { campaignId: t.campaign, characters: [{ id: t.wren, campaignId: t.campaign, ownerUserId: t.sam }], secret: false },
    status: { name: condition.name, condition, timer: { seconds: 3 * TURN, unit: 'turn' }, secret: false },
  });
  expect(result).toMatchObject({ ok: true });
}

const on = (t: Table) => world.tables.character_statuses.filter((s) => s.actor_id === t.wren && s.ended_at === null && !s.undone);
const truthOf = (id: unknown) => world.tables.status_hidden_parts.find((h) => h.id === id)!;

/** The GM opens Wren's card from the marching order, then the status's sheet. */
async function gmSheet(user: ReturnType<typeof userEvent.setup>, rowName: RegExp, title: string) {
  await user.click(await screen.findByRole('button', { name: /^Wren, .*Details$/ }));
  const card = await screen.findByRole('dialog', { name: 'Wren' });
  await user.click(await within(card).findByRole('button', { name: rowName }));
  return screen.findByRole('dialog', { name: title });
}

describe("+ Status: a secret condition says what players will see (83-1)", () => {
  // Purpose: the GM knows before putting it on what the player will read: "Players see “Restless”." under a secret
  // name, "Players see its name." when only other parts are secret, and nothing under a condition with none (P-4).
  it('a secret condition’s row adds the closed eye and what players see', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(within(card).getByRole('button', { name: 'Add a status to Wren' }));
    const add = await screen.findByRole('dialog', { name: 'Add a status to Wren' });
    const rowOf = (name: string) => within(add).getByRole('button', { name: `Add ${name}` }).closest('li') as HTMLElement;
    expect(within(rowOf('Fen lure')).getByText('Must follow the marsh lights at night.')).toBeTruthy();
    const line = within(rowOf('Fen lure')).getByText('Players see “Restless”.');
    expect(line.querySelector('svg')).toBeTruthy();
    expect(within(rowOf('Marsh chill')).getByText('Players see its name.')).toBeTruthy();
    expect(rowOf('Weary').textContent).not.toMatch(/Players see/);
  });
});

describe("the GM's status sheet: what players see, one eye per secret part (83-3, 83-4)", () => {
  // Purpose: the GM's sheet shows the truth as today (the true name, the effect, the time left), then one row and
  // closed eye per secret part; a part the pack does not mark secret has no row (P-5).
  it('one row and eye per secret part, none for a readable part', async () => {
    const t = table({ gmOnly: ['name', 'notes'] });
    await putOn(t);
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    expect(within(sheet).getAllByText('Must follow the marsh lights at night.').length).toBeGreaterThan(0);
    const group = within(sheet).getByRole('group', { name: 'What players see' });
    const eyes = within(group).getAllByRole('switch');
    expect(eyes.map((e) => e.getAttribute('aria-label'))).toEqual(['Shown to players: Name', 'Shown to players: What it does']);
    expect(eyes.every((e) => e.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(within(group).getByText('Fen lure, players see “Restless”')).toBeTruthy();
    expect(within(group).queryByText('How long it lasts')).toBeNull();
    expect(within(sheet).queryByRole('button', { name: /Reveal/ })).toBeNull();
  });

  // Purpose: a secret length's row gives the time left, and the head gives the time alone (frame 83-3); each level
  // whose name is secret is a row of its own, under the level's name.
  it('the length and the levels: rows of their own', async () => {
    const t = table({ gmOnly: ['name', 'duration', 'levels'], levels: [{ id: 'uneasy', name: 'Uneasy' }, { id: 'drawn', name: 'Drawn to the water' }] });
    await putOn(t);
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Uneasy, 3 turns left/, 'Uneasy');
    const group = within(sheet).getByRole('group', { name: 'What players see' });
    expect(within(group).getAllByRole('switch').map((e) => e.getAttribute('aria-label'))).toEqual([
      'Shown to players: Name',
      'Shown to players: How long it lasts',
      'Shown to players: Uneasy',
      'Shown to players: Drawn to the water',
    ]);
    expect(within(group).getByText('3 turns left')).toBeTruthy();
    expect(within(group).getByText('Level 2 of 2')).toBeTruthy();
    expect(sheet.querySelector('.status-sheet__count')?.textContent).toBe('3 of 3 turns left');
  });

  // Purpose: one tap shows the name to the whole table at once, with no toast (the eye shows it) and the log's Undo; a
  // tap on the open eye hides it again, also with no toast and the log's Undo (P-6; frame 83-4).
  it('show and hide, each with no toast and the log’s Undo', async () => {
    const t = table();
    await putOn(t);
    const id = on(t)[0]!.id;
    marching(t, 'gm');
    const user = userEvent.setup();
    let sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }));
    await waitFor(() => expect(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByText('Shown to the party: Restless is Fen lure.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(on(t)[0]).toMatchObject({ name: 'Fen lure', condition_id: null });
    expect(within(sheet).getByText('Fen lure', { selector: '.list-row__sub' })).toBeTruthy();
    expect(await undoNewestFromLog(world, t.users.gm, t.campaign, 'status.show')).toMatchObject({ ok: true });
    await waitFor(() => expect(on(t)[0]).toMatchObject({ name: 'Restless' }));
    expect(truthOf(id).shown).toEqual([]);
    await waitFor(() => expect(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }).getAttribute('aria-checked')).toBe('false'));

    // Shown again, then hidden with a tap on the open eye.
    await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: What it does' }));
    sheet = await screen.findByRole('dialog', { name: 'Fen lure' });
    await waitFor(() => expect(within(sheet).getByRole('switch', { name: 'Shown to players: What it does' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByText('Shown to the party: what Restless does.')).toBeNull();
    expect(on(t)[0]!.note).toBe('Must follow the marsh lights at night.');
    await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: What it does' }));
    await waitFor(() => expect(on(t)[0]!.note).toBeNull());
    expect(screen.queryByText('Hidden from the party: what Restless does.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(await undoNewestFromLog(world, t.users.gm, t.campaign, 'status.hide')).toMatchObject({ ok: true });
    await waitFor(() => expect(on(t)[0]!.note).toBe('Must follow the marsh lights at night.'));
    expect(truthOf(id).shown).toEqual(['notes']);
  });

  // Purpose: the log's Undo of a show tapped on the eye and of a show made by the command alone leave the same state
  // (the status and the GM's truth); the toast's door is gone.
  it("the log's Undo of an eye's show and of the command's show leave the same state", async () => {
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { showStatusPart, toCharacterStatus } = await import('../modules/expedition/statusPlay.ts');
    const { undoEvent } = await import('../core/undo.ts');
    const states: unknown[] = [];
    for (const door of ['eye', 'log'] as const) {
      cleanup();
      world = createFakeDb();
      forgetCampaignSetting();
      const t = table();
      await putOn(t);
      const row = on(t)[0]!;
      if (door === 'eye') {
        marching(t, 'gm');
        const user = userEvent.setup();
        const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
        await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }));
        await waitFor(() => expect(on(t)[0]!.name).toBe('Fen lure'));
        expect(await undoNewestFromLog(world, t.users.gm, t.campaign, 'status.show')).toMatchObject({ ok: true });
        await waitFor(() => expect(on(t)[0]!.name).toBe('Restless'));
      } else {
        const character = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam, name: 'Wren' };
        expect(await runCommand(createAppRegistry(), world.db, t.users.gm, showStatusPart, { character: character as never, status: toCharacterStatus(row), part: 'name' })).toMatchObject({ ok: true });
        const event = world.tables.events.find((e) => e.type === 'status.show' && e.target_table === 'status_hidden_parts')!;
        expect(await undoEvent(createAppRegistry(), world.db, t.users.gm, t.campaign, String(event.id), null)).toMatchObject({ ok: true });
      }
      // Each row as it stands, less what any write changes (its version, when it was made).
      const kept = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([key]) => key !== 'version' && key !== 'created_at'));
      states.push({ status: kept(on(t)[0]!), truth: kept(truthOf(row.id)) });
    }
    expect(states[0]).toEqual(states[1]);
    expect(states[0]).toMatchObject({ status: { name: 'Restless', condition_id: null }, truth: { shown: [] } });
  });

  // Purpose: a second tap while the first is still saving says so in the pop-up from the eye, and shows the part once
  // (P-6, "Still saving…"), with no toast for the show.
  it('a tap while saving says Still saving… from the eye, and shows once with no toast', async () => {
    const t = table();
    await putOn(t);
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    const eye = within(sheet).getByRole('switch', { name: 'Shown to players: Name' });
    fireEvent.click(eye);
    fireEvent.click(within(sheet).getByRole('switch', { name: 'Shown to players: What it does' }));
    expect(await tipSays('Still saving…')).toBeTruthy();
    await waitFor(() => expect(truthOf(on(t)[0]!.id).shown).toEqual(['name']));
    expect(screen.queryByText('Shown to the party: Restless is Fen lure.')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'status.show' && e.target_table === 'status_hidden_parts')).toHaveLength(1);
    expect(truthOf(on(t)[0]!.id).shown).toEqual(['name']);
  });

  // Purpose: a tap the database refuses (the status ended meanwhile) says why, and the eye stays closed.
  it('a refused tap says why and leaves the eye closed', async () => {
    const t = table();
    await putOn(t);
    const row = on(t)[0]!;
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    row.ended_at = 0;
    await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }));
    expect(await screen.findByText('That status has already ended.')).toBeTruthy();
    expect(truthOf(row.id).shown).toEqual([]);
    expect(row.name).toBe('Restless');
  });

  // Purpose: the same condition put on again after it ended starts with its secret parts hidden (story 18).
  it('put on again, it starts hidden', async () => {
    const t = table();
    await putOn(t);
    const first = on(t)[0]!;
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    await user.click(within(sheet).getByRole('switch', { name: 'Shown to players: Name' }));
    await waitFor(() => expect(truthOf(first.id).shown).toEqual(['name']));
    await user.click(within(sheet).getByRole('button', { name: 'End it now' }));
    await waitFor(() => expect(on(t)).toEqual([]));
    await putOn(t);
    const again = on(t)[0]!;
    expect(again.id).not.toBe(first.id);
    expect(again).toMatchObject({ name: 'Restless', condition_id: null });
    expect(truthOf(again.id).shown).toEqual([]);
  });

  // Purpose: a condition with no secret part gives the GM's sheet exactly as today: no "What players see" (story 21).
  it('a condition with no secret part: the sheet as today', async () => {
    const t = table({ gmOnly: undefined });
    await putOn(t);
    marching(t, 'gm');
    const user = userEvent.setup();
    const sheet = await gmSheet(user, /^Fen lure, 3 turns left/, 'Fen lure');
    expect(within(sheet).queryByText('What players see')).toBeNull();
    expect(within(sheet).queryByRole('switch')).toBeNull();
    expect(sheet.querySelector('.status-sheet__count')?.textContent).toBe('3 of 3 turns left');
  });
});

describe("the GM's readers show the truth; the GM's view as the player does not", () => {
  // Purpose: the GM's marching order names a secret status by its truth (its marks and its spoken label), while the
  // player's names it as players see it (kpg-6; #970's report: the GM's device read the players' row).
  it("the marching order: the GM's words and ring, the player's", async () => {
    const t = table();
    await putOn(t);
    marching(t, 'gm');
    expect(await screen.findByRole('button', { name: 'Wren, Fen lure. Details' })).toBeTruthy();
    cleanup();
    marching(t, 'sam');
    expect(await screen.findByRole('button', { name: 'Wren, Restless. Details' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Fen lure/);
  });
});
