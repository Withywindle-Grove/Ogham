// @vitest-environment jsdom
// A table test of what SB-5 promises (#1185; docs/specs/speed-batch.md, SB-5: "What a person sees is the same as
// today"): a tab kept drawn and shown again draws what a fresh mount of it draws. The speed batch retro (12 Dec 2026,
// finding 1): five review rounds on PR 906 each found one more case where a kept tab was not the same; each fix tested
// its own case only (src/ui/tabHide.test.tsx, src/app/keptTabMemory.test.tsx). This table tests them all one way.
// Invented names only (hard rule 2).
//
// What it checks, in plain words, for each row: the player opens the Player tab, maybe opens something on it, goes to
// the Pack, one thing changes there, and comes back to the Player tab. What the Player tab then shows (its words, its
// toasts) must match what a fresh draw of the Player tab on the same final data shows.
//   1. A store slice moves while hidden: the GM changes the character's hit points.
//   2. A sheet change is answered while hidden: the GM approves a Max HP change.
//   3. A pop-up open before the hide: the hit points' entry (it closes as the tab hides).
//   4. A fold opened before the hide: Details (kept open on the device, so a fresh draw opens it too).
//   5. A tablet turned from upright to landscape while on another tab: the notices box must still show. Fails today:
//      the notices box and the whole right column are lost (the edge Francis took to sitting C on PR 906; #1187).
//   6. The same turn while the Player tab shows, and 7. a turn from landscape to upright while hidden: both pass, so
//      row 5's failure is the kept tab's, not the test's.
//
// A fresh draw is the app opened again on the same data and window, Player tab first. Where a kept tab may rightly
// differ from that (main's own tab change did too), the row says what differs and why, and checks that instead.
//
// To add a row: name it, say what it opens before the hide (`before`) and what changes while hidden (`hidden`). The
// Scene, Pack and Magic tabs follow in later tickets with their own `tab` (#1185).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** An iPad's width upright and turned (docs/06, Layouts: wide from 1024 px). */
const UPRIGHT = 820;
const LANDSCAPE = 1180;

/** A window `width` pixels wide whose media queries tell their listeners when `turn` changes the width. */
function windowOf(width: number) {
  let now = width;
  const listeners = new Map<string, Set<() => void>>();
  const matches = (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    return Boolean(min || max) && (!min || now >= Number(min[1])) && (!max || now <= Number(max[1]));
  };
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => now });
  window.matchMedia = ((query: string) => {
    const set = listeners.get(query) ?? new Set<() => void>();
    listeners.set(query, set);
    return {
      get matches() {
        return matches(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_kind: string, listener: () => void) => set.add(listener),
      removeEventListener: (_kind: string, listener: () => void) => set.delete(listener),
      addListener: (listener: () => void) => set.add(listener),
      removeListener: (listener: () => void) => set.delete(listener),
      dispatchEvent: () => false,
    };
  }) as unknown as typeof window.matchMedia;
  return {
    /** The tablet turned: every query whose answer changes tells its listeners, as a browser does. */
    turn: (to: number) => {
      const before = new Map([...listeners.keys()].map((q) => [q, matches(q)]));
      now = to;
      for (const [query, set] of listeners) if (before.get(query) !== matches(query)) for (const listener of set) listener();
    },
  };
}

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
let screenWindow: ReturnType<typeof windowOf>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]> });
  screenWindow = windowOf(UPRIGHT);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

type User = ReturnType<typeof userEvent.setup>;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 300)));
const tabButton = (name: RegExp) => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name });
const actor = () => world.tables.actors.find((a) => a.id === brannoch)!;

/** The words a person sees on the screen, in reading order: none from a hidden part, none from a toast. */
function seenWords(root: Element): string[] {
  const words: string[] = [];
  const walk = (node: Node) => {
    if (node instanceof Element && (node.hasAttribute('hidden') || node.classList.contains('toast-host'))) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) words.push(text);
      return;
    }
    // A field's typed value is seen too.
    if (node instanceof HTMLInputElement && node.type !== 'hidden') words.push(`[${node.value}]`);
    node.childNodes.forEach(walk);
  };
  walk(root);
  return words;
}

/** The toasts' words now showing. */
const toasts = () => [...document.querySelectorAll('.toast-host > *')].map((toast) => toast.textContent?.trim() ?? '').filter(Boolean);

/** What the Player screen shows: its words, and its toasts. */
function seen() {
  const player = document.querySelector('section.player');
  if (!player) throw new Error('No Player screen');
  return { words: seenWords(player), toasts: toasts() };
}

/** Sam opens the campaign on the Player tab and waits for it to settle. */
async function open(): Promise<User> {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}

/** The GM's waiting change of Max HP, asked by Sam. */
function askMaxHp() {
  const row = actor();
  const hpMax = Number(row.hp_max);
  world.tables.sheet_changes.push({
    id: 'change-hp', campaign_id: String(row.campaign_id), actor_id: brannoch, requester_id: sam, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
    status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
  });
  return `Your GM approved Max HP ${hpMax + 4}.`;
}

/** The GM acts, then Sam is signed in again. */
async function asGm(run: () => Promise<unknown>) {
  world.signInAs(gm);
  await act(async () => {
    await run();
  });
  world.signInAs(sam);
}

type Row = {
  /** What happens, in plain words. */
  name: string;
  /** Set up before the app opens. */
  setUp?: () => void;
  /** Done on the Player tab before it hides. */
  before?: (user: User) => Promise<void>;
  /** Done while the Pack shows and the Player tab is hidden. */
  hidden: () => Promise<void>;
  /** Where a kept tab rightly differs from a fresh draw: why, and the toasts the return shows instead. */
  toastsOnReturn?: { why: string; toasts: (words: string[]) => boolean };
  /** Words the Player tab must show on return, so the row is seen to have changed something. */
  shows?: string[];
  /** A row that fails today: the follow-up issue, and the failure. */
  fails?: string;
};

let answerWords = '';

const PLAYER_ROWS: Row[] = [
  {
    name: 'a store slice moves: the GM changes the hit points',
    hidden: () =>
      asGm(async () => {
        await world.db.from('actors').update({ hp_current: 7 }).eq('id', brannoch);
      }),
    shows: ['7'],
  },
  {
    name: 'a sheet change is answered',
    setUp: () => {
      answerWords = askMaxHp();
    },
    hidden: () =>
      asGm(async () => {
        await world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 });
      }),
    // Main's Player tab, drawn again by a tab change, opened on the store's last answer and then read the new one, so
    // it said so; an app opened afresh has no last answer and says nothing (src/app/keptTabMemory.test.tsx, purpose 3).
    toastsOnReturn: {
      why: 'a tab change on main told the answer; a fresh app does not',
      toasts: (words) => words.includes(answerWords),
    },
  },
  {
    name: 'a pop-up open before the hide: the hit points entry',
    before: async (user) => {
      await user.click(screen.getByRole('button', { name: /^Hit points .* Type a value$/ }));
      // Open before the hide, so the row tests something.
      await screen.findByRole('dialog');
    },
    hidden: async () => undefined,
  },
  {
    name: 'a fold opened before the hide: Details (kept open on this device, so a fresh draw opens it too)',
    before: async (user) => {
      const fold = screen.getByRole('button', { name: 'Details' });
      await user.click(fold);
      await settle();
      expect(fold.getAttribute('aria-expanded')).toBe('true');
    },
    hidden: async () => undefined,
  },
  {
    name: 'the tablet turns from upright to landscape',
    hidden: async () => {
      await act(async () => {
        screenWindow.turn(LANDSCAPE);
      });
    },
    // Fails today (#1187): back on the Player tab, "No notices" and the whole right column (Scores to Languages) are
    // missing; the head, hit points, At hand and Details show. Remove `fails` when #1187 is fixed.
    fails: '#1187: the notices box and the right column are lost after the turn',
  },
  {
    name: 'the tablet turns from upright to landscape while the Player tab shows',
    before: async () => {
      await act(async () => {
        screenWindow.turn(LANDSCAPE);
      });
      await settle();
    },
    hidden: async () => undefined,
  },
  {
    name: 'the tablet turns from landscape to upright',
    setUp: () => screenWindow.turn(LANDSCAPE),
    hidden: async () => {
      await act(async () => {
        screenWindow.turn(UPRIGHT);
      });
    },
  },
];

describe('the Player tab, kept drawn, shown again draws what a fresh draw draws', () => {
  for (const row of PLAYER_ROWS) {
    (row.fails ? it.fails : it)(row.fails ? `${row.name} (fails today, ${row.fails})` : row.name, async () => {
      row.setUp?.();
      const user = await open();
      await row.before?.(user);
      await user.click(tabButton(/^Pack\b/));
      await settle();
      await row.hidden();
      await settle();
      await user.click(tabButton(/^Player\b/));
      await settle();
      await settle();
      const kept = seen();
      for (const word of row.shows ?? []) expect(kept.words).toContain(word);
      cleanup();

      forgetCampaignSetting();
      await open();
      const fresh = seen();

      expect(kept.words).toEqual(fresh.words);
      if (row.toastsOnReturn) expect(row.toastsOnReturn.toasts(kept.toasts)).toBe(true);
      else expect(kept.toasts).toEqual(fresh.toasts);
    });
  }
});
