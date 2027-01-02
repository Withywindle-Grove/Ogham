// @vitest-environment jsdom
// An open Log shows only the lines that its reader may read now (#2067; the database's rule: #2032). The log over the
// stand-in database, every name invented (hard rule 2). Purposes, in plain words:
//   1. The GM takes back a message while the player's Log is open: its line goes, though the player is sent no line of it.
//   2. A read again keeps what Show older brought.
//   3. A read again that fails leaves the lines on the page, and is sent again by itself, with no new change.
//   4. A change made after the first read, before the page hears changes, is read too.
//   5. While a read is out, any number of changes send one more read, after it.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { addNote } from '../core/notes.ts';
import { undoChange } from '../core/undo.ts';
import { sendMessages } from '../modules/messages/messages.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { LogView } from './LogView.tsx';

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
});

const registry = createAppRegistry();

/** A campaign with a GM and one player; `asGm` does something from the GM's device while the player's stays signed in. */
function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
  const gmUser: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  const asGm = (what: () => Promise<{ ok: boolean }>) =>
    act(async () => {
      world.signInAs(gm);
      expect((await what()).ok).toBe(true);
      world.signInAs(sam);
    });
  const note = (text: string) => asGm(() => runCommand(registry, world.db, gmUser, addNote, { campaignId: campaign, text }));
  const open = (db = world.db) => render(<LogView db={db} user={{ id: sam, roles: { [campaign]: 'player' } }} campaignId={campaign} />);
  return { world, gm, sam, campaign, wren, gmUser, asGm, note, open };
}

const lines = () => [...document.querySelectorAll('.log__entry')].map((line) => line.textContent ?? '');

describe('an open Log', () => {
  // Purpose 1.
  it('drops the line of a message taken back', async () => {
    const t = table();
    await t.note('The ferry is late');
    await t.asGm(() =>
      runCommand(registry, t.world.db, t.gmUser, sendMessages, {
        campaignId: t.campaign,
        to: [{ id: t.wren, ownerUserId: t.sam }],
        draft: { body: 'The lamp is a lie', disappears: false, attachment: null },
      }),
    );
    t.open();
    await waitFor(() => expect(lines()).toHaveLength(2));
    const sent = t.world.tables.events.find((e) => e.type === 'message.send')!;
    await t.asGm(() => runCommand(registry, t.world.db, t.gmUser, undoChange, { campaignId: t.campaign, eventId: String(sent.id), authorUserId: t.gm }));
    await waitFor(() => expect(lines()).toHaveLength(1));
    expect(lines()[0]).toContain('The ferry is late');
  });

  // Purpose 2.
  it('keeps the older lines that were asked for', async () => {
    const t = table();
    for (let i = 1; i <= 70; i++) {
      t.world.tables.events.push({
        ...{ id: `old-${i}`, seq: i, campaign_id: t.campaign, type: 'character.setHp', level: 'simple', actor_user_id: t.gm, target_table: 'actors', target_id: t.wren },
        ...{ before: { hp_current: i }, after: { hp_current: i + 1 }, fiat: false, reason: null, reverts_event_id: null, request_id: `r-${i}` },
        ...{ created_at: '2026-12-31T10:00:00Z', group_number: null, audience: 'all' },
      });
    }
    t.open();
    await waitFor(() => expect(lines()).toHaveLength(60));
    await userEvent.click(screen.getByRole('button', { name: 'Show older' }));
    await waitFor(() => expect(lines()).toHaveLength(70));
    await t.note('The ferry is late');
    await waitFor(() => expect(lines()).toHaveLength(71));
  });

  // Purpose 3.
  it('keeps its lines when a read again fails, and reads again by itself', async () => {
    const t = table();
    await t.note('The ferry is late');
    let broken = false;
    let failures = 0;
    const db = new Proxy(t.world.db, {
      get(target, key, receiver) {
        if (key === 'from' && broken)
          return (name: string) => {
            if (name !== 'events') return target.from(name as never);
            failures += 1;
            throw new Error('No connection');
          };
        return Reflect.get(target, key, receiver);
      },
    });
    t.open(db);
    await waitFor(() => expect(lines()).toHaveLength(1));
    broken = true;
    await t.note('A lantern on the far bank');
    await waitFor(() => expect(failures).toBeGreaterThan(0));
    expect(lines()).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    broken = false;
    await waitFor(() => expect(lines()).toHaveLength(2), { timeout: 4_000 });
  });

  /** The reads of the log's lines, each held until `free` lets them go; and the channels, not in until `join`. */
  function held(t: ReturnType<typeof table>) {
    const waiting: (() => void)[] = [];
    const joins: (() => void)[] = [];
    let reads = 0;
    let holding = false;
    const db = new Proxy(t.world.db, {
      get(target, key, receiver) {
        if (key === 'rpc') return target.rpc.bind(target);
        if (key === 'channel')
          return (...args: Parameters<typeof target.channel>) => {
            const channel = target.channel(...args);
            const subscribe = channel.subscribe.bind(channel);
            channel.subscribe = ((told?: (status: string) => void) => {
              joins.push(() => {
                subscribe();
                told?.('SUBSCRIBED');
              });
              return channel;
            }) as typeof channel.subscribe;
            return channel;
          };
        if (key !== 'from') return Reflect.get(target, key, receiver);
        return (name: string) => {
          const query = target.from(name as never) as unknown as { select: (columns: string) => object };
          if (name !== 'events') return query;
          return {
            select: (columns: string) => {
              if (columns.includes('reverts_event_id')) reads += 1;
              const wrap = (inner: object): object =>
                new Proxy(inner, {
                  get(q, k) {
                    const value = Reflect.get(q, k) as unknown;
                    if (k === 'then' && holding) return (ok: never, no: never) => new Promise<void>((free) => waiting.push(free)).then(() => (value as (a: never, b: never) => unknown).call(q, ok, no));
                    if (typeof value !== 'function') return value;
                    if (k === 'then') return value.bind(q) as unknown;
                    return (...args: unknown[]) => wrap((value as (...a: unknown[]) => object).apply(q, args));
                  },
                });
              return wrap(query.select(columns));
            },
          };
        };
      },
    });
    return {
      db,
      reads: () => reads,
      hold: () => (holding = true),
      free: () => act(async () => ((holding = false), waiting.splice(0).forEach((go) => go()))),
      join: () => act(async () => joins.splice(0).forEach((go) => go())),
    };
  }

  // Purpose 4.
  it('reads what changed before it heard changes', async () => {
    const t = table();
    await t.note('The ferry is late');
    const slow = held(t);
    t.open(slow.db);
    await waitFor(() => expect(lines()).toHaveLength(1));
    await t.note('A lantern on the far bank');
    await new Promise((done) => setTimeout(done, 400));
    expect(lines()).toHaveLength(1);
    await slow.join();
    await waitFor(() => expect(lines()).toHaveLength(2));
  });

  // Purpose 5.
  it('sends one more read for the changes heard while a read is out', async () => {
    const t = table();
    await t.note('The ferry is late');
    const slow = held(t);
    t.open(slow.db);
    await slow.join();
    await waitFor(() => expect(lines()).toHaveLength(1));
    await new Promise((done) => setTimeout(done, 400));
    const before = slow.reads();
    slow.hold();
    for (const text of ['A lantern', 'A bell', 'A rope']) {
      await t.note(text);
      await new Promise((done) => setTimeout(done, 250));
    }
    expect(slow.reads() - before).toBe(1);
    await slow.free();
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(slow.reads() - before).toBe(2);
  });
});
