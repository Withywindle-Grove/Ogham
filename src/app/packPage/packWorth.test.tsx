// @vitest-environment jsdom
// What a thing is worth, and that it is magic, in the one pop-up of a thing (#2224; B2 of 2026-12-10, pp-3; pt-25 and
// MG-4 ⚑ 2, frame 85-F1b, approved 2026-12-10), on the app's own page with the stand-in database. Its layout is
// tests/layout/packWorth.spec.ts's. Invented names only (hard rule 2). `heard` is every answer the device was sent, so
// the tests see what reaches it and not only what is drawn (hard rule 5).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { FactId } from '../../modules/inventory/hiddenFacts.ts';
import { tellItem, untellItem } from '../../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, LONG_VIAL, UNKNOWN_RING } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { registry } from '../services.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FACE = UNKNOWN_RING.appearsAs;
const TRUTH = UNKNOWN_RING.name;
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
let world: FakeWorld;
let gm = '';
let sam = '';
let character = '';
let heard: string[] = [];

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, 'worth');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** The same database, with each answer it gives written into `heard`. */
function listening<T extends object>(from: T): T {
  return new Proxy(from, {
    get(target, key) {
      const part: unknown = Reflect.get(target, key, target);
      if (typeof part !== 'function') return part;
      if (key === 'then') {
        return (done: (answer: unknown) => unknown, failed: (error: unknown) => unknown) =>
          (part as PromiseLike<unknown>['then']).call(target as unknown as PromiseLike<unknown>, (answer: unknown) => {
            heard.push(JSON.stringify(answer) ?? '');
            return done(answer);
          }, failed);
      }
      return (...args: unknown[]) => {
        const next: unknown = (part as (...all: unknown[]) => unknown).apply(target, args);
        return next && typeof next === 'object' && 'then' in next ? listening(next) : next;
      };
    },
  });
}

const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === `line-pack-${id}`)!;
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
/** The pop-up's labelled lines about worth, as read. */
const worth = (dialog: HTMLElement) => [...dialog.querySelectorAll('.item-popup__line')].map(words).filter((line) => /^(Value|Cost)/.test(line));
const spark = (dialog: HTMLElement) => dialog.querySelectorAll('.dialog__title .spark').length;
const magic = (dialog: HTMLElement) => words(dialog).match(/magic/gi)?.length ?? 0;

/** The GM shows or hides a fact of the ring, on another device. */
async function gmDoes(command: typeof tellItem | typeof untellItem, fact: FactId) {
  world.signInAs(gm);
  const campaignId = String(lineOf('still-pool').campaign_id);
  const line = { id: 'line-pack-still-pool', carrier: { campaignId, actorId: character, locationId: null, ownerUserId: sam, archived: false }, version: Number(lineOf('still-pool').version) };
  const done = await runCommand(registry, world.db, { id: gm, roles: { [campaignId]: 'gm' } }, command, { line, fact });
  expect(done).toMatchObject({ ok: true });
}

/** `gm`: the GM's own way in, from Whose pack; `view`: the GM's view as the player. */
async function open(as: 'player' | 'gm' | 'view' = 'player', flags = '?new=pack') {
  cleanup();
  forgetCampaignSetting();
  heard = [];
  window.history.replaceState(null, '', `/${flags}`);
  world.signInAs(as === 'player' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={listening(world.db as object) as Db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: P1_CHARACTER }));
  } else if (as === 'view') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  if (as !== 'gm' && flags.includes('pack')) await openTab(user, 'Pack');
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
/** A thing's row on the tab that shows: a tab once opened stays drawn, hidden, with the same thing pinned on it. */
const rowOf = (name: string) =>
  waitFor(() => {
    const row = [...document.querySelectorAll<HTMLElement>('.thing-row__open, .player-page .hand-row__open')].find((r) => !r.closest('[hidden]') && r.textContent?.includes(name));
    if (!row) throw new Error(`no row ${name}`);
    return row;
  });
async function openThing(user: User, name: string) {
  await user.click(await rowOf(name));
  return screen.findByRole('dialog', { name });
}

describe('what a thing is worth (B2)', () => {
  // Purpose: the value a player typed is read as "Value", a thing's price as "Cost", each once; with none set, no line.
  it('says the value or the cost, and nothing where there is none', async () => {
    const user = await open();
    const read = async (name: string) => {
      const said = worth(await openThing(user, name));
      await user.keyboard('{Escape}');
      return said;
    };
    expect(await read('Bone whistle')).toEqual(['Value 2 Gold']);
    expect(await read('Wand of reeds')).toEqual(['Cost 40 Gold']);
    expect(await read('Coil of rope')).toEqual([]);
  });

  // Purpose: the same line in the Party Stash.
  it('says it in the Party Stash', async () => {
    Object.assign(lineOf('whistle'), { actor_id: null, location_id: `location-stash-${String(lineOf('whistle').campaign_id)}` });
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Party Stash' }));
    expect(worth(await openThing(user, 'Bone whistle'))).toEqual(['Value 2 Gold']);
  });
});

describe('a thing nobody knows (pp-3, pt-25, hard rule 5)', () => {
  // Purpose: its pop-up says no value and no magic in any form, and no answer the device was sent holds either.
  it('gives its player no value and no sign of magic, on the screen or on the device', async () => {
    const user = await open();
    const ring = await openThing(user, FACE);
    expect(words(ring)).toContain(UNKNOWN_RING.looks);
    expect([worth(ring), spark(ring), magic(ring)]).toEqual([[], 0, 0]);
    expect(words(ring)).not.toMatch(/value|cost|\?|4,?173/i);
    const sent = heard.join('\n');
    expect(sent).toContain(FACE);
    for (const secret of [TRUTH, '4173', UNKNOWN_RING.description]) expect(sent).not.toContain(secret);
    // Each copy of the ring that was sent, a line's or an entry's, carries the face's category alone.
    const copies = sent.match(/\{"id":"still-pool"[^{}]*\}/g) ?? [];
    expect(copies.length).toBeGreaterThan(0);
    for (const copy of copies) expect(copy).not.toMatch(/magic|value/i);
  });

  // Purpose: told that it is magic and no more, the spark and "Magic" come and the value still does not.
  it('shows the spark and "Magic" once told, and still no value', async () => {
    await gmDoes(tellItem, 'magic');
    const ring = await openThing(await open(), FACE);
    expect([worth(ring), spark(ring), magic(ring)]).toEqual([[], 1, 1]);
    expect(heard.join('\n')).not.toContain('4173');
    expect(heard.join('\n')).not.toContain(TRUTH);
  });

  // Purpose: with the true name told the value is read too; with the spark shut again, the spark and the word go.
  it('says the value once the name is told, and no magic once the spark is shut', async () => {
    await gmDoes(tellItem, 'name');
    let ring = await openThing(await open(), TRUTH);
    expect([worth(ring), spark(ring), magic(ring)]).toEqual([['Cost 4,173 Gold'], 1, 1]);
    expect(heard.join('\n')).toContain('4173');
    await gmDoes(untellItem, 'magic');
    ring = await openThing(await open(), TRUTH);
    expect([spark(ring), magic(ring)]).toEqual([0, 0]);
  });

  // Purpose: the GM reads the value among what players do not see, and the spark; the word "Magic" is the players' alone.
  it('keeps the value among the GM’s hidden lines', async () => {
    const ring = await openThing(await open('gm'), TRUTH);
    expect(words(within(ring).getByRole('group', { name: 'Hidden from players' }))).toMatch(/Value ?4,?173/);
    expect([worth(ring), spark(ring), ring.querySelector('.pack__traits')]).toEqual([[], 1, null]);
  });

  // Purpose: the GM's view as the player has the player's pop-up, with no value of its own and no spark.
  it('is the player’s pop-up in the GM’s view', async () => {
    const ring = await openThing(await open('view'), FACE);
    expect([worth(ring), spark(ring), ring.querySelector('.pack__traits')]).toEqual([[], 0, null]);
  });
});

describe('a thing its player knows is magic (85-F1b)', () => {
  // Purpose: one never hidden has the spark and the word too; the row in the list says no word.
  it('has the spark and "Magic" once in the pop-up, and no word on its row', async () => {
    const user = await open();
    for (const name of [LONG_VIAL, 'Ring of the quiet heron']) {
      expect(words(await rowOf(name))).not.toMatch(/magic/i);
      const dialog = await openThing(user, name);
      expect([spark(dialog), magic(dialog), words(dialog.querySelector('.pack__traits'))]).toEqual([1, 1, 'Magic.']);
      await user.keyboard('{Escape}');
    }
    const plain = await openThing(user, 'Eel knife');
    expect([spark(plain), magic(plain)]).toEqual([0, 0]);
  });

  // Purpose: the Player tab's pop-up is the same one: the spark and the word, and still no value (tfh-1).
  it('has them on the Player tab, with no value', async () => {
    Object.assign(lineOf('heron-ring'), { pinned: true });
    const ring = await openThing(await open('player', '?new=player'), 'Ring of the quiet heron');
    expect([worth(ring), spark(ring), magic(ring)]).toEqual([[], 1, 1]);
  });
});
