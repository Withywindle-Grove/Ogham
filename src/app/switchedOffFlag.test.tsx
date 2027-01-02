// @vitest-environment jsdom
// The GM's flag on a character using a switched-off piece (docs/specs/supplement-switches.md, "The GM's flag", C4,
// ticket #329; mockup december/56, frame 56-4, approved 2026-11-30; sp-5, sp-15), through the whole app on the fake
// database. Invented packs and names only: "The Reed Zine" on "Fen Rules"; Wren (Ola's) and Pell (the GM's) are
// Ash-kin, Brannoch Heron-folk. The GM switched Ash-kin off through `rules.setOptions`, so the log holds the line.
// What it checks:
//   * on the GM's Players page, Wren's and Pell's rows carry "Uses Ash-kin, off in this campaign", Brannoch's none;
//   * the line opens the pop-up: "Ash-kin is off in this campaign", "Switched off on <its day>, in New kindreds. Wren
//     keeps it on their sheet.", "Pell uses it too.", one button "Turn Ash-kin back on", which turns it on at once with
//     the toast "Allowed Ash-kin." and Undo; the lines go, and Undo brings them back;
//   * the same line tops the GM's view of Wren's sheet, and opens the same pop-up;
//   * it tops the full sheet View sheet opens for a character sent back or waiting (#450; frame 60-8), one row a piece;
//   * it stands on the Players page's card of a character waiting for approval, one row a piece (#537; frame 62-6);
//   * when the read throws, the toast says nothing changed and the button works again (cs-22);
//   * when the save and the reads fail together, the line, the pop-up and the message stay; after a save that worked the
//     lines go, though the characters can't be read again; a piece never allowed is turned on too;
//   * on a retired campaign the button stays and says why, changing nothing;
//   * Ola, Wren's player, sees no such line on her screen (pt-13 stands).
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog } from '../core/events.ts';
import { setPackOptions } from '../modules/library/campaignPacks.ts';
import { dayMonth } from '../modules/library/switchedOffFlags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { loadUsesWorld } from '../modules/library/pieceUsers.ts';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';
import { useSwitchedOffFlags } from './SwitchedOffFlag.tsx';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const LINE = 'Uses Ash-kin, off in this campaign';

let world: FakeWorld;
let gm: string;
let ola: string;
let campaignId: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  ola = world.addPerson('ola@lantern.example', 'Ola');
});

afterEach(() => cleanup());

function addPack(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: { kind: string; data: Record<string, unknown> }[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: meta, updated_at: '2026-12-02T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
}

const stored = () => world.tables.campaign_packs.find((l) => l.id === 'link-zine')!.option_choices as Record<string, string>;

/**
 * Fen Rules and the zine, Ash-kin and Heron-folk allowed, then (unless `off` is false) Ash-kin switched off by the GM
 * (a logged change).
 */
async function campaignWithAshKinOff(off = true) {
  addPack('pack-fen', 'Fen Rules', 'setting', { id: 'fen-rules', shortName: 'Fen Rules' }, [{ kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk' } }]);
  addPack(
    'pack-zine',
    'The Reed Zine',
    'homebrew',
    {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'fen-rules',
      $parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }],
      $groups: [
        { id: 'characters', name: 'Characters' },
        { id: 'new-kindreds', name: 'New kindreds', parentId: 'characters', mode: 'pickMany', of: 'races' },
      ],
    },
    ['Ash-kin', 'Heron-folk', 'Moss-kin'].map((name) => ({ kind: 'race', data: { id: name.toLowerCase(), name, part: 'reed-1', group: 'new-kindreds' } })),
  );
  campaignId = world.addCampaign('The Ash Barrows', gm);
  world.tables.campaign_packs.push(
    { id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
    { id: 'link-zine', campaign_id: campaignId, pack_id: 'pack-zine', pack_name: 'The Reed Zine', option_choices: { '$pick:ash-kin': 'on', '$pick:heron-folk': 'on' }, priority: 2 },
  );
  world.addMember(campaignId, ola, 'player');
  const wren = world.addCharacter(campaignId, 'Wren', { ownerId: ola });
  const pell = world.addCharacter(campaignId, 'Pell');
  const brannoch = world.addCharacter(campaignId, 'Brannoch');
  for (const [id, race, at] of [
    [wren, 'ash-kin', '2026-12-01T10:00:00Z'],
    [pell, 'ash-kin', '2026-12-01T11:00:00Z'],
    [brannoch, 'heron-folk', '2026-12-01T12:00:00Z'],
  ] as const)
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { race_ref: race, created_at: at });
  world.signInAs(gm);
  if (!off) return { offOn: '' };
  const asGm: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const saved = await runCommand(registry, world.db, asGm, setPackOptions, { campaignId, campaignPackId: 'link-zine', optionChoices: { ...stored(), '$pick:ash-kin': 'off' } });
  if (!saved.ok) throw new Error(saved.message);
  const log = (await loadCommandLog(world.db, campaignId, 'rules.setOptions'))!;
  return { offOn: dayMonth(log.at(-1)!.createdAt) };
}

/** The GM's Players page. */
async function openPlayers() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await screen.findByRole('button', { name: 'View Brannoch’s sheet' });
  return user;
}

const rowOf = (name: string) => screen.getByRole('button', { name: `View ${name}’s sheet` }).closest('li') as HTMLElement;

describe("the GM's flag on the Players page (56-4)", () => {
  // Purpose: Wren's and Pell's rows carry the Warning line, its own button; Brannoch, who is Heron-folk, has none.
  it('flags each character using the switched-off kindred', async () => {
    await campaignWithAshKinOff();
    await openPlayers();
    expect(await within(rowOf('Wren')).findByRole('button', { name: LINE })).toBeTruthy();
    expect(within(rowOf('Pell')).getByRole('button', { name: LINE })).toBeTruthy();
    expect(within(rowOf('Brannoch')).queryByRole('button', { name: LINE })).toBeNull();
  });

  // Purpose: the line opens the pop-up, whose words read the date and the list from the logged switch-off; its one
  // button turns Ash-kin back on at once, "Allowed Ash-kin." with Undo, and the lines go; Undo switches it off again
  // and the lines come back.
  it('opens the pop-up, whose one button turns the piece back on, then Undo', async () => {
    const { offOn } = await campaignWithAshKinOff();
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    const pop = within(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' }));
    expect(pop.getByText(`Switched off on ${offOn}, in New kindreds. Wren keeps it on their sheet.`)).toBeTruthy();
    expect(pop.getByText('Pell uses it too.')).toBeTruthy();
    expect(pop.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Turn Ash-kin back on']);
    await user.click(pop.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    expect(await screen.findByText('Allowed Ash-kin.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Ash-kin is off in this campaign' })).toBeNull();
    await waitFor(() => expect(screen.queryAllByRole('button', { name: LINE })).toHaveLength(0));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('off'));
    await waitFor(() => expect(screen.queryAllByRole('button', { name: LINE })).toHaveLength(2));
  });

  // Purpose: in one visit, switching Ash-kin off on the Rules tab, then opening Players, shows the flag on Wren's and
  // Pell's rows at once.
  it('shows on Players right after a switch-off on the Rules tab', async () => {
    await campaignWithAshKinOff(false);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const zine = within(await within(await screen.findByRole('region', { name: 'Rules for this campaign' })).findByRole('region', { name: 'The Reed Zine' }));
    await user.click(zine.getByRole('button', { name: /^Optional rules, / }));
    await user.click(zine.getByRole('button', { name: 'New kindreds: 2 of 3 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'New kindreds' }));
    await user.click(sheet.getByRole('switch', { name: 'Ash-kin' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('off'));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await openTab(user, /^Players/);
    await screen.findByRole('button', { name: 'View Brannoch’s sheet' });
    expect(await within(rowOf('Wren')).findByRole('button', { name: LINE })).toBeTruthy();
    expect(within(rowOf('Pell')).getByRole('button', { name: LINE })).toBeTruthy();
  });

  // Purpose: the same line tops the GM's view of Wren's sheet, and opens the same pop-up.
  it("tops the GM's view of the character's sheet", async () => {
    await campaignWithAshKinOff();
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: 'View Wren’s sheet' }));
    await user.click(await screen.findByRole('button', { name: LINE }));
    expect(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' })).toBeTruthy();
  });

  // Purpose: when reading the campaign's rules throws (the connection drops mid-read), the pop-up from the button says
  // nothing changed, the button still on screen (page 92 part 2, 92-8), and the button works again once it closes: a
  // second tap turns Ash-kin back on (cs-22).
  it('says so from the button when the read throws, and the button works again', async () => {
    await campaignWithAshKinOff();
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    forgetCampaignSetting();
    const from = world.db.from.bind(world.db);
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (table === 'campaigns') throw new Error('The connection dropped');
      return from(table as never);
    }) as unknown as typeof world.db.from);
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    expect((await screen.findByText("Couldn't read this campaign's rules, so nothing changed. Try again.")).closest('.button-tip')).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    spy.mockRestore();
    expect(stored()['$pick:ash-kin']).toBe('off');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
  });

  /** From now on these tables answer nothing: the connection dropped (the database library gives an error, not a throw). */
  function dropConnection(...tables: string[]) {
    const from = world.db.from.bind(world.db);
    const answer: unknown = new Proxy(() => undefined, {
      get: (_, key) => (key === 'then' ? (done: (result: unknown) => void) => done({ data: null, error: { message: 'Load failed', code: '', details: '', hint: '' } }) : () => answer),
    });
    return vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (tables.includes(table) ? answer : from(table as never))) as unknown as typeof world.db.from);
  }

  /** Until the flag's reads sent before this have ended: the same reads, sent after them, have answered. */
  const flagsReadEnded = () => act(async () => void (await Promise.all([loadUsesWorld(world.db, campaignId), loadCommandLog(world.db, campaignId, 'rules.setOptions')])));

  // Purpose: when a save fails and the flag's own reads fail after it (what the characters hold, their play rows), the
  // line, the pop-up and the message that says why stay; they never go as if the piece were back on.
  it('keeps the line and says why when the save and then the reads fail', async () => {
    await campaignWithAshKinOff();
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    const spy = dropConnection('campaign_packs', 'character_play', 'inventory_lines');
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    expect((await screen.findByText(/Load failed/)).closest('.button-tip')).toBeTruthy();
    const readsBefore = spy.mock.calls.filter(([table]) => (table as string) === 'inventory_lines').length;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(spy.mock.calls.filter(([table]) => (table as string) === 'inventory_lines').length).toBeGreaterThan(readsBefore));
    await flagsReadEnded();
    expect(screen.getByText(/Load failed/).closest('.button-tip')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' })).toBeTruthy();
    spy.mockRestore();
    expect(stored()['$pick:ash-kin']).toBe('off');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
  });

  // Purpose: the save worked but the characters can't be read again: the lines go all the same, as the piece is on.
  it('takes the lines away after a save though the characters cannot be read again', async () => {
    await campaignWithAshKinOff();
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    const spy = dropConnection('character_play', 'inventory_lines');
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    await waitFor(() => expect(screen.queryAllByRole('button', { name: LINE })).toHaveLength(0));
    // The rows themselves are still there: the lines went, not the list.
    expect(rowOf('Wren')).toBeTruthy();
    expect(rowOf('Brannoch')).toBeTruthy();
    spy.mockRestore();
  });

  // Purpose: each read the flag needs, failing alone after a good one, changes nothing it says: the characters' things,
  // the campaign's rules (a failed read gives no setting), and the log, whose date the open pop-up shows.
  it.each(['inventory_lines', 'rules', 'events'])('keeps the last good flags when a later read of %s fails', async (failing) => {
    await campaignWithAshKinOff();
    const setting = await loadCampaignSetting(world.db, gm, campaignId);
    const { result, rerender } = renderHook(({ now, version }) => useSwitchedOffFlags(world.db, campaignId, now, version), { initialProps: { now: setting, version: 0 } });
    await waitFor(() => expect(result.current?.pieces.map((p) => p.name)).toEqual(['Ash-kin']));
    const good = result.current!;
    expect(good.events).toHaveLength(1);
    const spy = dropConnection(failing);
    rerender({ now: failing === 'rules' ? null : setting, version: 1 });
    await flagsReadEnded();
    expect(result.current?.pieces).toEqual(good.pieces);
    expect(result.current?.events).toEqual(good.events);
    spy.mockRestore();
  });

  // Purpose: a kindred never allowed, so with nothing stored for it, is turned on by the same button; its pop-up gives no date.
  it('turns on a piece the campaign never allowed', async () => {
    await campaignWithAshKinOff(false);
    world.tables.campaign_packs.find((l) => l.id === 'link-zine')!.option_choices = { '$pick:heron-folk': 'on' };
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    expect(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' }).textContent).not.toContain('Switched off');
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    await waitFor(() => expect(screen.queryAllByRole('button', { name: LINE })).toHaveLength(0));
  });

  // Purpose: on a retired campaign the button stays tappable and says why, in the pop-up from the button; nothing changes.
  it('says why from the button on a retired campaign, changing nothing', async () => {
    await campaignWithAshKinOff();
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { retired_at: '2026-12-02T13:00:00Z' });
    const user = await openPlayers();
    await user.click(await within(rowOf('Wren')).findByRole('button', { name: LINE }));
    await user.click(screen.getByRole('button', { name: 'Turn Ash-kin back on' }));
    expect((await screen.findByText(/This campaign is retired: nothing in it can change/)).closest('.button-tip')).toBeTruthy();
    expect(stored()['$pick:ash-kin']).toBe('off');
  });
});

describe('the full sheet of a character with no Player tab yet (#450; frame 60-8)', () => {
  /**
   * The GM's View sheet on Ola's Pim, of this kindred, sent back, with Ash-kin off. 'pending': Ola sends Pim again once
   * the Players page has read, so the same tap opens a waiting character (one read as waiting has no row, M3a).
   */
  async function openPim(approval: 'rejected' | 'pending', race = 'ash-kin', classes: Record<string, unknown>[] = []) {
    const pim = world.addCharacter(campaignId, 'Pim', { ownerId: ola, approval: 'rejected' });
    Object.assign(world.tables.actors.find((a) => a.id === pim)!, { race_ref: race, classes, created_at: '2026-12-01T13:00:00Z' });
    const user = await openPlayers();
    // The row's line first: the flags have been read before the sheet opens.
    await within(rowOf('Wren')).findByRole('button', { name: LINE });
    world.tables.actors.find((a) => a.id === pim)!.approval = approval;
    await user.click(within(rowOf('Pim')).getByRole('button', { name: 'View Pim’s sheet' }));
    expect(await screen.findByText('Full sheet')).toBeTruthy();
    await screen.findByRole('heading', { name: 'Pim' });
    return user;
  }

  // Purpose: the line shows on a sent-back character's full sheet, and on a waiting one's, above the name.
  it.each(['rejected', 'pending'] as const)('shows the line on the full sheet (%s)', async (approval) => {
    await campaignWithAshKinOff();
    await openPim(approval);
    const line = screen.getByRole('button', { name: LINE });
    expect(line.compareDocumentPosition(screen.getByRole('heading', { name: 'Pim' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: two switched-off pieces on one character are two rows, one line each (sitting C, item 25).
  it('shows one row for each piece', async () => {
    await campaignWithAshKinOff();
    const meta = world.tables.packs.find((p) => p.id === 'pack-zine')!.extra_meta as { $groups: Record<string, unknown>[] };
    meta.$groups.push({ id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' });
    world.tables.library_entries.push({ id: 'pack-zine-reed-witch', pack_id: 'pack-zine', kind: 'class', pack_entry_id: 'reed-witch', name: 'Reed-witch', data: { id: 'reed-witch', name: 'Reed-witch', part: 'reed-1', group: 'new-classes' } });
    forgetCampaignSetting();
    await openPim('pending', 'ash-kin', [{ classRef: 'reed-witch', level: 1, xp: 0 }]);
    const lines = screen.getAllByRole('button', { name: /off in this campaign$/ }).map((b) => b.textContent);
    expect(lines).toHaveLength(2);
    expect(lines.join()).toContain('Uses Ash-kin, off in this campaign');
    expect(lines.join()).toContain('Uses Reed-witch, off in this campaign');
  });

  // Purpose: the line opens the same pop-up, whose button turns the piece back on; the line goes and the sheet stays.
  it('turns the piece back on from its pop-up', async () => {
    await campaignWithAshKinOff();
    const user = await openPim('rejected');
    await user.click(screen.getByRole('button', { name: LINE }));
    const pop = within(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' }));
    await user.click(pop.getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    await waitFor(() => expect(screen.queryByRole('button', { name: LINE })).toBeNull());
    expect(screen.getByText('Full sheet')).toBeTruthy();
  });

  // Purpose: a character using no switched-off piece has no line on the full sheet, though others in the campaign do.
  it('shows no line when nothing the character uses is off', async () => {
    await campaignWithAshKinOff();
    await openPim('rejected', 'heron-folk');
    expect(screen.queryByText(/off in this campaign/)).toBeNull();
  });

  // Purpose: Ola's own full sheet of Wren, who is Ash-kin, has no such line (pt-13 stands).
  it('never shows on the player’s own full sheet', async () => {
    await campaignWithAshKinOff();
    const wren = world.tables.actors.find((c) => c.name === 'Wren')!.id;
    world.tables.members.find((m) => m.user_id === ola && m.campaign_id === campaignId)!.active_actor_id = wren;
    // A change waiting for the GM: the sheet reads it last, after the character and the campaign's rules.
    world.tables.sheet_changes.push({
      id: 'change-wren-wits', campaign_id: campaignId, actor_id: wren, requester_id: ola, field: 'WIT', label: 'Wits', from_value: 10, to_value: 11,
      status: 'waiting', reason: null, answered_at: null, created_at: '2026-12-02T13:00:00Z', version: 1, undone: false,
    } as never);
    world.signInAs(ola);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openFullSheetFromMenu(user);
    expect(await screen.findByText('Full sheet')).toBeTruthy();
    expect(await screen.findByText(/Waiting for your GM:/)).toBeTruthy();
    expect(screen.queryByText(/off in this campaign/)).toBeNull();
  });
});

describe('the approval card of a waiting character (#537; frame 62-6)', () => {
  const OFF = /off in this campaign$/;

  /** Ola's Pim, of this kindred and these classes, waiting for approval on the GM's Players page. */
  async function openWaiting(race: string, classes: Record<string, unknown>[] = []) {
    const pim = world.addCharacter(campaignId, 'Pim', { ownerId: ola, approval: 'pending' });
    Object.assign(world.tables.actors.find((a) => a.id === pim)!, { race_ref: race, classes, created_at: '2026-12-01T13:00:00Z' });
    const user = await openPlayers();
    // Wren's own line first: the flags have been read.
    await within(rowOf('Wren')).findByRole('button', { name: LINE });
    return { user, pim, card: () => within(screen.getByRole('group', { name: 'New character waiting: Pim' })) };
  }

  // Purpose: one row for each switched-off piece, under whose the character is and above the review.
  it('carries one row for each piece, above the review', async () => {
    await campaignWithAshKinOff();
    const meta = world.tables.packs.find((p) => p.id === 'pack-zine')!.extra_meta as { $groups: Record<string, unknown>[] };
    meta.$groups.push({ id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' });
    world.tables.library_entries.push({ id: 'pack-zine-reed-witch', pack_id: 'pack-zine', kind: 'class', pack_entry_id: 'reed-witch', name: 'Reed-witch', data: { id: 'reed-witch', name: 'Reed-witch', part: 'reed-1', group: 'new-classes' } });
    forgetCampaignSetting();
    const { card } = await openWaiting('ash-kin', [{ classRef: 'reed-witch', level: 1, xp: 0 }]);
    const rows = card().getAllByRole('button', { name: OFF });
    expect(rows).toHaveLength(2);
    const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(after(card().getByText(/^From Ola/), rows[0]!)).toBe(true);
    expect(after(rows[1]!, card().getByRole('region', { name: 'Pim, as made' }))).toBe(true);
  });

  // Purpose: a character with nothing switched off has no row.
  it('has no row when nothing it uses is off', async () => {
    await campaignWithAshKinOff();
    const { card } = await openWaiting('heron-folk');
    expect(card().queryByRole('button', { name: OFF })).toBeNull();
  });

  // Purpose: the row opens the same pop-up, whose button turns the piece back on; the row goes and the card stays.
  it('opens the pop-up, which turns the piece back on', async () => {
    await campaignWithAshKinOff();
    const { user, card } = await openWaiting('ash-kin');
    await user.click(card().getByRole('button', { name: LINE }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ash-kin is off in this campaign' })).getByRole('button', { name: 'Turn Ash-kin back on' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    await waitFor(() => expect(card().queryByRole('button', { name: LINE })).toBeNull());
  });

  // Purpose: Approve is not blocked by a row, and its toast says nothing of it.
  it('approves with a row showing', async () => {
    await campaignWithAshKinOff();
    const { user, pim, card } = await openWaiting('ash-kin');
    expect(card().getByRole('button', { name: LINE })).toBeTruthy();
    await user.click(card().getByRole('button', { name: /^Approve/ }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === pim)!.approval).toBe('approved'));
    expect((await screen.findByText(/^Pim approved at level/)).textContent).not.toMatch(/off in this campaign/);
  });
});

describe("the player's screen (pt-13 stands)", () => {
  // Purpose: Ola, Wren's player, sees no Warning line about Ash-kin on her screen.
  it('shows the player nothing new', async () => {
    await campaignWithAshKinOff();
    world.signInAs(ola);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findAllByText('Wren');
    // Long enough for the GM's reads to have shown it, had they run here.
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.queryByText(/off in this campaign/)).toBeNull();
  });
});
