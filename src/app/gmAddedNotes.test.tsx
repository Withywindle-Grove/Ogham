// @vitest-environment jsdom
// The GM's note on what a player added, on the Scene (PLT10, #1843; 99-G3, 99-H1), against the stand-in database. Invented
// names only. In plain words:
//   * a player's add on another device brings one tile, a later add joins it, and a player's own Undo takes it out;
//   * ✕ puts it away, and a new add then opens a new one; ✕ on another of the GM's devices closes it here too;
//   * Undo takes back what is left and says so; the player's open screen gets one toast, another player's none;
//   * a refused tap brings the tile back and says why;
//   * a line that adds nothing reads nothing again.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadPlayers, type Player } from '../core/gmCampaign.ts';
import { undoLatest } from '../core/undo.ts';
import { putAddedAway, takeBackAdded } from '../modules/inventory/addedNotes.ts';
import { addItem, type CarrierRef } from '../modules/inventory/inventory.ts';
import { addCoin, spendCoin, type PurseRef } from '../modules/inventory/purse.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { AddedNames } from './addedWords.ts';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmAddedNotes } from './GmAddedNotes.tsx';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const SETTING: AddedNames['setting'] = { all: [], rulesSets: [{ currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] }] };
let world: FakeWorld;
let campaign = '';
const ids = { gm: '', sam: '', kit: '' };
const heroes = { sam: '', kit: '' };
let players: Player[] = [];

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  ids.gm = world.addPerson('priya@lantern.example', 'Priya');
  ids.sam = world.addPerson('sam@lantern.example', 'Sam');
  ids.kit = world.addPerson('kit@lantern.example', 'Kit');
  campaign = world.addCampaign('The Ash Barrows', ids.gm);
  heroes.sam = world.addCharacter(campaign, 'Brannoch', { ownerId: ids.sam, approval: 'approved' });
  heroes.kit = world.addCharacter(campaign, 'Ash', { ownerId: ids.kit, approval: 'approved' });
  world.addMember(campaign, ids.sam, 'player', heroes.sam);
  world.addMember(campaign, ids.kit, 'player', heroes.kit);
  // The setting's Reed arrow, which stacks.
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: ids.gm, campaign_id: null, name: 'Reed rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-12-20T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'Reed rules', option_choices: {}, overrides: {}, priority: 0 });
  world.tables.library_entries.push({ id: 'entry-arrow', pack_id: 'pack-reed', kind: 'item', pack_entry_id: 'reed-arrow', name: 'Reed arrow', data: { id: 'reed-arrow', name: 'Reed arrow', category: 'gear', stack: 20 } });
  world.signInAs(ids.gm);
  players =(await loadPlayers(world.db, campaign))!;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Who = keyof typeof ids;
const person = (who: Who) => ({ id: ids[who], roles: { [campaign]: who === 'gm' ? 'gm' : 'player' } }) as CurrentUser;
const on = (who: 'sam' | 'kit'): CarrierRef => ({ campaignId: campaign, actorId: heroes[who], locationId: null, ownerUserId: ids[who], archived: false });
const purse = (who: 'sam' | 'kit') => ({ ...on(who), approval: 'approved' }) as PurseRef;

/** What someone does on a device of their own, while `back` stays signed in here. */
async function elsewhere<T>(who: Who, back: Who, act_: () => Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  let value: T | undefined;
  await act(async () => {
    world.signInAs(ids[who]);
    const done = await act_();
    world.signInAs(ids[back]);
    if (!done.ok) throw new Error(done.message);
    value = done.value;
  });
  return value as T;
}
const coin = (heron: number, back: Who = 'gm', who: 'sam' | 'kit' = 'sam') => elsewhere(who, back, () => runCommand(registry, world.db, person(who), addCoin, { to: purse(who), coins: { heron } }));
const thing = (name: string, back: Who = 'gm', who: 'sam' | 'kit' = 'sam') =>
  elsewhere(who, back, () => runCommand(registry, world.db, person(who), addItem, { carrier: on(who), item: { libraryEntryId: name === 'Reed arrow' ? 'entry-arrow' : null, name,category: 'gear', weightCoin: 5, slots: null, stack: name === 'Reed arrow' ? 20 : 1 }, qty: 1, howGot: 'found', containerLineId: null }));
const spend = (heron: number) => elsewhere('sam', 'gm', () => runCommand(registry, world.db, person('sam'), spendCoin, { from: purse('sam'), coins: { heron } }));
const note = () => ({ campaignId: campaign, playerUserId: ids.sam, through: Math.max(...world.tables.events.map((e) => Number(e.seq))) });

function openGm() {
  world.signInAs(ids.gm);
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={person('gm')} campaignId={campaign}>
        <GmNoticesProvider>
          <GmNoticeTiles />
          <GmAddedNotes db={world.db} user={person('gm')} campaignId={campaign} active players={players} setting={SETTING} />
        </GmNoticesProvider>
      </CampaignLog>
    </ToastHost>,
  );
}
const tiles = () => screen.queryAllByRole('group').map((g) => g.getAttribute('aria-label'));
const tile = (words: string) => screen.findByRole('group', { name: words });

describe("the GM's note on what a player added", () => {
  // Purpose (AC 1): one tile a player, and a new add joins it; an add its player undid leaves it.
  it('comes with an add, one a player, and new adds join it', async () => {
    openGm();
    await coin(30);
    await tile('Brannoch added 30 herons.');
    await thing('Rope');
    await tile('Brannoch added 30 herons and a rope.');
    await thing('Net', 'gm', 'kit');
    await tile('Ash added a net.');
    expect(tiles()).toEqual(['Brannoch added 30 herons and a rope.', 'Ash added a net.']);
    // A second arrow joins the first on its row; only such an add can be undone.
    await thing('Reed arrow');
    await thing('Reed arrow');
    await tile('Brannoch added 30 herons, a rope and reed arrow ×2.');
    // Any row: Sam's newest add of an item.
    await elsewhere('sam', 'gm', async () => {
      const undone = await undoLatest(registry, world.db, person('sam'), campaign, 'inventory.add', null);
      return undone.kind === 'undone' ? undone.result : { ok: false, message: undone.kind };
    });
    await tile('Brannoch added 30 herons, a rope and a reed arrow.');
  });

  // Purpose (AC 2): ✕ holds, on this device and on the GM's other one, and what comes after it is a note of its own.
  it('goes with ✕, and a new add opens a new one', async () => {
    await coin(30);
    openGm();
    const first = await tile('Brannoch added 30 herons.');
    fireEvent.click(within(first).getByRole('button', { name: /^Close: / }));
    await waitFor(() => expect(tiles()).toEqual([]));
    await thing('Rope');
    await tile('Brannoch added a rope.');
    await elsewhere('gm', 'gm', () => runCommand(registry, world.db, person('gm'), putAddedAway, note()));
    await waitFor(() => expect(tiles()).toEqual([]), { timeout: 3000 });
  });

  // Purpose (AC 3): one tap takes back what is left, the tile goes, and the toast says what was spent.
  it('takes back what is left and says so', async () => {
    await coin(30);
    await spend(10);
    openGm();
    const its = await tile('Brannoch added 30 herons.');
    fireEvent.click(within(its).getByRole('button', { name: 'Undo: Brannoch added 30 herons.' }));
    expect(await screen.findByText('20 of 30 herons came back. Brannoch spent 10.')).toBeTruthy();
    expect(tiles()).toEqual([]);
    expect(world.tables.purses.find((p) => p.actor_id === heroes.sam)!.coins).toEqual({});
  });

  // Purpose: a refused Undo loses nothing: the tile is back, and the GM reads why.
  it('is back when its tap is refused', async () => {
    await coin(30);
    openGm();
    const its = await tile('Brannoch added 30 herons.');
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db as unknown as { rpc: typeof rpc }, 'rpc').mockImplementation((name, args) => {
      if (name !== 'take_back_added') return rpc(name, args);
      const answer = Promise.resolve({ data: null, error: { message: 'The tide is in.', code: 'P0001' } });
      return Object.assign(answer, { setHeader: () => answer });
    });
    fireEvent.click(within(its).getByRole('button', { name: /^Undo: / }));
    expect(await screen.findByText('The tide is in.')).toBeTruthy();
    await tile('Brannoch added 30 herons.');
  });

  // Purpose (the speed budget): the note's read is asked for again by an add alone, never by a line about anything else.
  it('reads nothing again for a line that adds nothing', async () => {
    await coin(30);
    openGm();
    await tile('Brannoch added 30 herons.');
    const rpc = vi.spyOn(world.db, 'rpc');
    await spend(10);
    await act(() => new Promise((done) => setTimeout(done, 600)));
    expect(rpc.mock.calls.filter(([name]) => name === 'added_notes')).toEqual([]);
  });
});

describe("the player's toast at the GM's Undo", () => {
  const takeBack = (back: Who) => elsewhere('gm', back, () => runCommand(registry, world.db, person('gm'), takeBackAdded, note()));
  const SAID = 'Your GM took back 30 heron and Rope from Brannoch.';
  async function openPlayer(who: 'sam' | 'kit') {
    world.signInAs(ids[who]);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('region', { name: 'Vitals' });
  }

  // Purpose (AC 3; hard rule 5): the player whose things went is told once, with no Undo and no word of a note.
  it('tells the player who added it, once', async () => {
    await coin(30, 'sam');
    await thing('Rope', 'sam');
    await openPlayer('sam');
    await takeBack('sam');
    const toast = (await screen.findByText(SAID, {}, { timeout: 3000 })).closest<HTMLElement>('.toast')!;
    expect(within(toast).queryByRole('button')).toBeNull();
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(tiles().filter((words) => words?.includes(' added '))).toEqual([]);
  });

  // Purpose: another player reads the item's line in the log, but it is not theirs to be told of.
  it('says nothing to another player', async () => {
    await thing('Rope', 'kit');
    await openPlayer('kit');
    await takeBack('kit');
    await act(() => new Promise((done) => setTimeout(done, 900)));
    expect(document.querySelector('.toast')).toBeNull();
  });
});
