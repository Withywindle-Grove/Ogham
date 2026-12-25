// @vitest-environment jsdom
// The GM's patron pop-up at its limits and on a refused save (loop 9b, review of PR 1320, finding 5 and nit 3; spec
// magic-tab-memorise-and-pray, stories 42 to 55; page 84, frames 84-N2 and 84-N3; hard rule 10). Rendered on the
// stand-in database with the real commands, as the GM opens a player's Magic tab from Players. Invented names only
// (hard rule 2): the Fen Rules, Brother Aldo a Lantern Warden (2 spells a day at level 1, 1 at level 2) serving the
// Lantern Saint. Purposes, each a plain sentence:
//   1. A level's stepper on Reduced spellcasting answers at its limits with a pop-up that says why, and sends nothing:
//      + at the normal count, − at 0.
//   2. The −X to rolls stepper at −99 says why in its pop-up's body, not only its title.
//   3. When the database refuses one of three quick changes, the changes after it are saved on what the database holds,
//      and the pop-up shows what is stored.
//   4. The log's Undo of a single level step, and of a rolls step, each gives the standing before it back.
//   5. The pop-up's Done and Reduced spellcasting's Done are the same button, the tick at the left (nit 1).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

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
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Brother Aldo, displeased with `standing`; the GM, Priya, opens his patron's pop-up from Players, on `db`. */
async function aldoAsGm(standing: Record<string, unknown>, db: (world: FakeWorld) => Db = (w) => w.db) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', notes: 'A small green light.' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Touch', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer'] }, { level: 2, spells: ['heron-hush'] }] });
  entry('patron', 'the-patron', 'The Lantern Saint', { blurb: 'Keeper of the marsh lights.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    creation: { patron: { id: 'the-patron', name: 'The Lantern Saint' } },
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  world.tables.patron_standings.push({ actor_id: actor, campaign_id: campaign, favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null, ...standing });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={db(world)} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Open Brother Aldo’s magic' }));
  const today = await screen.findByRole('group', { name: 'Magic today' });
  await user.click(within(today).getByRole('button', { name: /^Patron/ }));
  await user.click(await within(await screen.findByRole('dialog', { name: 'The Lantern Saint' })).findByRole('button', { name: /^(Favoured|Disfavoured)$/ }));
  const popUp = await screen.findByRole('dialog', { name: /^(Favoured|Disfavoured)$/ });
  const gmUser = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { user, popUp, gm, campaign, gmUser };
}

const row = () => world.tables.patron_standings[0]!;
const standingEvents = () => world.tables.events.filter((e) => e.target_table === 'patron_standings').length;

describe('the GM’s patron pop-up at its limits (review of PR 1320, finding 5)', () => {
  it('1. a level’s stepper at its limits says why in a pop-up and sends nothing', async () => {
    const { user, popUp } = await aldoAsGm({ favoured: false, since: 0, spells_a_day: [{ level: 2, count: 0 }] });
    await user.click(within(popUp).getByRole('button', { name: 'Reduced spellcasting: Level 2 spells withheld' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Reduced spellcasting' }));
    const before = standingEvents();
    await user.click(within(sheet.getByRole('group', { name: 'Level 1 spells a day' })).getByRole('button', { name: 'More Level 1 spells a day' }));
    expect(await screen.findByText('Level 1 gives 2 a day normally.')).toBeTruthy();
    // The pop-up from the button takes the next tap to close (ButtonTip); Escape closes it here.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Level 1 gives 2 a day normally.')).toBeNull());
    await user.click(within(sheet.getByRole('group', { name: 'Level 2 spells a day' })).getByRole('button', { name: 'Less Level 2 spells a day' }));
    expect(await screen.findByText('Level 2 is withheld at 0.')).toBeTruthy();
    expect(standingEvents()).toBe(before);
    expect(row().spells_a_day).toEqual([{ level: 2, count: 0 }]);
  });

  it('2. −X to rolls at −99 says why in the pop-up’s body', async () => {
    const { user, popUp } = await aldoAsGm({ favoured: false, since: 0, rolls: 99 });
    await user.click(within(within(popUp).getByRole('group', { name: 'Penalty to rolls' })).getByRole('button', { name: 'More Penalty to rolls' }));
    const said = (await screen.findByText('The penalty is at most −99.')).closest<HTMLElement>('[role="status"]')!;
    expect(within(said).getByText('To make it lighter, tap −.')).toBeTruthy();
  });
});

describe('the log’s Undo of one step, and the two Done buttons (review of PR 1320)', () => {
  it('4. the log’s Undo of a single level step, and of a rolls step, each gives the standing before it back', async () => {
    const { user, popUp, gm, campaign, gmUser } = await aldoAsGm({ favoured: false, since: 0, rolls: 1 });
    const undoNewest = async () => {
      const line = [...world.tables.events].reverse().find((e) => e.target_table === 'patron_standings' && !e.reverts_event_id && !world.tables.events.some((u) => u.reverts_event_id === e.id))!;
      return runCommand(registry, world.db, gmUser, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm });
    };
    // A rolls step, undone by name.
    await user.click(within(within(popUp).getByRole('group', { name: 'Penalty to rolls' })).getByRole('button', { name: 'More Penalty to rolls' }));
    await waitFor(() => expect(row().rolls).toBe(2));
    expect((await undoNewest()).ok).toBe(true);
    expect(row().rolls).toBe(1);
    // A single level step, undone.
    await user.click(within(popUp).getByRole('button', { name: 'Reduced spellcasting' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Reduced spellcasting' }));
    await user.click(within(sheet.getByRole('group', { name: 'Level 1 spells a day' })).getByRole('button', { name: 'Less Level 1 spells a day' }));
    await waitFor(() => expect(row().spells_a_day).toEqual([{ level: 1, count: 1 }]));
    expect((await undoNewest()).ok).toBe(true);
    expect(row().spells_a_day).toEqual([]);
    expect(row().rolls).toBe(1);
  });

  it('5. the pop-up’s Done and Reduced spellcasting’s Done are the same button: the tick at the left', async () => {
    const { user, popUp } = await aldoAsGm({ favoured: false, since: 0 });
    const done = within(popUp).getByRole('button', { name: 'Done' });
    expect(done.className).toContain('stacked-button');
    expect(done.querySelector('svg.icon')).not.toBeNull();
    await user.click(within(popUp).getByRole('button', { name: 'Reduced spellcasting' }));
    const sheetDone = within(await screen.findByRole('dialog', { name: 'Reduced spellcasting' })).getByRole('button', { name: 'Done' });
    expect(sheetDone.className).toBe(done.className);
    expect(sheetDone.querySelector('svg.icon')!.innerHTML).toBe(done.querySelector('svg.icon')!.innerHTML);
  });
});

describe('a refused save among quick changes (review of PR 1320, nit 3)', () => {
  it('3. the changes after a refused one are saved on what the database holds, and the pop-up shows it', async () => {
    // The stand-in holds each standing save until `release`, then refuses the second of them.
    let calls = 0;
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const holding = (w: FakeWorld) =>
      new Proxy(w.db, {
        get(target, key, receiver) {
          if (key !== 'rpc') return Reflect.get(target, key, receiver);
          return (name: string, args: Record<string, unknown>) => {
            const real = target.rpc(name as never, args as never);
            if (name !== 'set_patron_standing') return real;
            const n = ++calls;
            const call = {
              setHeader: (k: string, v: string) => (real.setHeader(k, v), call),
              abortSignal: (s: AbortSignal) => (real.abortSignal(s), call),
              then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) =>
                gate.then((): unknown => (n === 2 ? { data: null, error: { message: 'The stand-in refused it.' } } : real)).then(done, fail),
            };
            return call;
          };
        },
      });
    const { user, popUp } = await aldoAsGm({ favoured: false, since: 0 }, holding);
    const card = within(popUp);
    await user.click(card.getByRole('button', { name: '−X to rolls' }));
    await user.click(within(card.getByRole('group', { name: 'Penalty to rolls' })).getByRole('button', { name: 'More Penalty to rolls' }));
    await user.type(card.getByLabelText('Why (optional)'), 'Left the shrine burning.');
    await user.click(card.getByLabelText('To atone (optional)'));
    release();
    await waitFor(() => expect(row().why).toBe('Left the shrine burning.'));
    expect(row().rolls).toBe(1);
    await waitFor(() => expect(within(card.getByRole('group', { name: 'Penalty to rolls' })).getByText('−1')).toBeTruthy());
  });
});
