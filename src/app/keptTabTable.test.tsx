// @vitest-environment jsdom
// A table test of what SB-5 promises (#1185; docs/specs/speed-batch.md, SB-5: "What a person sees is the same as
// today"): a tab kept drawn and shown again draws what a fresh mount of it draws. The speed batch retro (12 Dec 2026,
// finding 1): five review rounds on PR 906 each found one more case where a kept tab was not the same; each fix tested
// its own case only (src/ui/tabHide.test.tsx, src/app/keptTabMemory.test.tsx). This table tests them all one way.
// Invented names only (hard rule 2).
//
// What it checks, in plain words, for each row: the player opens a tab, maybe opens something on it, goes to another
// tab, one thing changes there, and comes back. What the tab then shows (its words, its open pop-ups, its toasts) must
// match what a fresh draw of the tab on the same final data shows. The Player tab's rows:
//   1. A store slice moves while hidden: the GM changes the character's hit points.
//   2. A sheet change is answered while hidden: the GM approves a Max HP change.
//   3. A pop-up open before the hide: the hit points' entry (it closes as the tab hides, as on main).
//   4. A fold opened before the hide: Details (kept open on the device, so a fresh draw opens it too).
//   5. A tablet turned from upright to landscape while on another tab: the notices box and the right column must
//      still show (the edge Francis took to sitting C on PR 906; fixed by #1187: the hidden tab draws again on a turn).
//   6. The same turn while the Player tab shows, and 7. a turn from landscape to upright while hidden: the controls
//      for row 5.
//   9. A control the tab draws outside itself still answers while the tab is hidden: the Menu bar's Notices, tapped
//      from Pack, opens the notices on the Player tab and keeps its count there (#1243; PR 1182's review, finding 1).
//  10. The same Notices is still in the bar, and still answers, after the Party stash opens and closes.
//
// A fresh draw is the app opened again, cold (no campaign store kept), on the same data and window, on the same tab.
// Where a kept tab may rightly differ from that (main's own tab change did too), the row says what differs and why,
// and checks that instead. A row that fails today checks that it fails the known way, so it goes red on any other.
//
// Slow by design (about 2 s a row): each row opens the whole app twice on the fake database, as a person would.
//
// To add a row: name it, say what it opens before the hide (`before`), what changes while hidden (`hidden`) and the
// words that show the change landed (`shows`). The Scene, Pack and Magic tabs follow in later tickets: each is one
// more `keptTabTable(<tab>, <tab to go away to>, <rows>)` call at the end.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { clearCampaignStores, TICK_SETTLE } from '../core/campaignStore.ts';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { currentTab, openTab } from '../testing/playerTabs.ts';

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
    /** The tablet turned: every query whose answer changes tells its listeners, and the window says it resized. */
    turn: (to: number) => {
      const before = new Map([...listeners.keys()].map((q) => [q, matches(q)]));
      now = to;
      for (const [query, set] of listeners) if (before.get(query) !== matches(query)) for (const listener of set) listener();
      window.dispatchEvent(new Event('resize'));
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
/** Long enough for the store's ticks to settle and read (TICK_SETTLE), twice over. */
const settle = () => act(async () => new Promise((done) => setTimeout(done, TICK_SETTLE * 2)));
const actor = () => world.tables.actors.find((a) => a.id === brannoch)!;

/** The words a person sees under `root`, in reading order: none from a hidden part, none from a toast. */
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

type Seen = { words: string[]; popUps: string[][]; toasts: string[] };

/** What the screen shows: its words, its open pop-ups' words (drawn outside it, on the page), and its toasts. */
function seen(): Seen {
  const player = document.querySelector('section.player');
  if (!player) throw new Error('No Player screen');
  return {
    words: seenWords(player),
    popUps: [...document.querySelectorAll('[role="dialog"]')].map(seenWords),
    toasts: [...document.querySelectorAll('.toast-host > *')].map((toast) => toast.textContent?.trim() ?? '').filter(Boolean),
  };
}

/** Sam opens the campaign and waits for it to settle; `tab` shows. */
async function open(tab: RegExp): Promise<User> {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  // An upright tablet has the Menu bar (#1168): the tabs are the drawer's Sections rows.
  if (!tab.test(await currentTab(user))) {
    await openTab(user, tab);
    await settle();
  }
  return user;
}

/** The GM's waiting change of Max HP, asked by Sam; returns the answer toast's words. */
function askMaxHp() {
  const row = actor();
  const hpMax = Number(row.hp_max);
  world.tables.sheet_changes.push({
    id: 'change-hp', campaign_id: String(row.campaign_id), actor_id: brannoch, requester_id: sam, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
    status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
  });
  return `Your GM approved Max HP ${hpMax + 4}.`;
}

/** The Menu bar's Notices: the screen's own button, drawn outside the Player tab (mpd-3, mpd-8). */
const barNotices = () => {
  const bar = document.querySelector<HTMLElement>('.top-row--menu-bar');
  return bar ? within(bar).queryByRole('button', { name: /^Notices/ }) : null;
};

/** The waiting Max HP change's line in the notices, as `askMaxHp` asks it. */
const waitingMaxHp = () => `Waiting for your GM: Max HP ${Number(actor().hp_max)} → ${Number(actor().hp_max) + 4}`;

/** Taps the bar's Notices, checks the waiting change shows, and closes the notices again. */
async function tapNotices(user: User) {
  await user.click(barNotices()!);
  const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }, { timeout: 2000 }));
  expect(sheet.getByText(waitingMaxHp())).toBeTruthy();
  await user.click(sheet.getByRole('button', { name: 'Close' }));
}

/** The GM's call, then Sam is signed in again; the call must succeed. */
async function asGm(run: () => PromiseLike<{ error: unknown }>) {
  world.signInAs(gm);
  await act(async () => {
    const { error } = await run();
    expect(error).toBeNull();
  });
  world.signInAs(sam);
}

/** The tablet turned to `width`. */
const turnTo = (width: number) =>
  act(async () => {
    screenWindow.turn(width);
  });

type Row = {
  /** What happens, in plain words. */
  name: string;
  /** Set up before the app opens. */
  setUp?: () => void;
  /** Done on the tab before it hides. */
  before?: (user: User) => Promise<void>;
  /** Done while the other tab shows and this one is hidden. */
  hidden: (user: User) => Promise<void>;
  /** Words the tab must show on return, so the row is seen to have changed something. */
  shows?: string[];
  /** Where a kept tab rightly differs from a fresh draw: why, and the toast the return shows that a fresh draw does not. */
  toastOnReturn?: { why: string; words: () => string };
  /** A row that fails today: the follow-up issue, and the known way it fails (true when kept and fresh differ so). */
  fails?: { issue: string; knownWay: (kept: Seen, fresh: Seen) => boolean };
};

let answerWords = '';

/** Each row, for `tab` kept drawn while `away` shows. */
function keptTabTable(tab: RegExp, away: RegExp, rows: Row[]) {
  describe(`the ${tab.source.replace(/\\b/g, '').replace(/[^A-Za-z ]/g, '')} tab, kept drawn, shown again draws what a fresh draw draws`, () => {
    for (const row of rows) {
      (row.fails ? it.fails : it)(row.fails ? `${row.name} (fails today, ${row.fails.issue})` : row.name, async () => {
        row.setUp?.();
        const user = await open(tab);
        await row.before?.(user);
        await openTab(user, away);
        await settle();
        await row.hidden(user);
        await settle();
        await openTab(user, tab);
        // Back on the tab, wait for the change to land, so a slow machine is not read too soon.
        if (!row.fails) {
          await waitFor(() => {
            for (const word of row.shows ?? []) expect(seen().words).toContain(word);
            if (row.toastOnReturn) expect(seen().toasts).toContain(row.toastOnReturn.words());
          });
        }
        await settle();
        const kept = seen();
        cleanup();

        // The fresh draw, cold: no store kept from the run above.
        clearCampaignStores(world.db, null);
        forgetCampaignSetting();
        await open(tab);
        const fresh = seen();

        // A row that fails today must fail the known way; any other way, it returns and `it.fails` goes red.
        if (row.fails && !row.fails.knownWay(kept, fresh)) return;
        for (const word of row.shows ?? []) expect(kept.words).toContain(word);
        expect(kept.words).toEqual(fresh.words);
        expect(kept.popUps).toEqual(fresh.popUps);
        if (row.toastOnReturn) {
          // Told once, never twice.
          expect(kept.toasts.filter((toast) => toast === row.toastOnReturn?.words())).toHaveLength(1);
          expect(fresh.toasts).not.toContain(row.toastOnReturn.words());
        } else expect(kept.toasts).toEqual(fresh.toasts);
      });
    }
  });
}

keptTabTable(/^Player\b/, /^Pack\b/, [
  {
    name: 'a store slice moves: the GM changes the hit points',
    hidden: () => asGm(() => world.db.from('actors').update({ hp_current: 7 }).eq('id', brannoch)),
    shows: ['7'],
  },
  {
    name: 'a sheet change is answered',
    setUp: () => {
      answerWords = askMaxHp();
    },
    hidden: () => asGm(() => world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 })),
    shows: ['20'],
    // Main's Player tab, drawn again by a tab change, opened on the store's last answer and then read the new one, so
    // it said so; an app opened cold has no last answer and says nothing (src/app/keptTabMemory.test.tsx, purpose 3).
    toastOnReturn: { why: 'a tab change on main told the answer; a cold app does not', words: () => answerWords },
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
    hidden: () => turnTo(LANDSCAPE),
    // Failed before #1187: the hidden Player tab kept its upright slots, and letting them go on its return took the
    // notices box and the whole right column (Scores to Languages) with them. (A tablet has no notices box since the
    // Menu bar, mpd-3, #1168: the Armour class tile stands for the left column's slots.)
    shows: ['Armour class', 'Scores'],
  },
  {
    name: 'a sheet change is answered, then the tablet turns from upright to landscape',
    setUp: () => {
      answerWords = askMaxHp();
    },
    hidden: async () => {
      await asGm(() => world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 }));
      await turnTo(LANDSCAPE);
    },
    // The turn lets the hidden tab's draw go (#1187), and the answer is told once, as row 2 tells it: not twice, once
    // at the turn and again on the return (the speed batch review of #1187, finding 1).
    shows: ['20', 'Armour class', 'Scores'],
    toastOnReturn: { why: 'as row 2: a tab change on main told the answer, once; a cold app does not', words: () => answerWords },
  },
  {
    name: 'the tablet turns from upright to landscape while the Player tab shows',
    before: async () => {
      await turnTo(LANDSCAPE);
      await settle();
    },
    hidden: async () => undefined,
    shows: ['Armour class'],
  },
  {
    name: 'the tablet turns from landscape to upright',
    setUp: () => screenWindow.turn(LANDSCAPE),
    hidden: () => turnTo(UPRIGHT),
    shows: ['Armour class'],
  },
  // Rows 9 and 10 (#1243, the menu put-away retro, change 2): a control the tab draws outside itself. Before the fix
  // of PR 1182's review (finding 1), the Player tab drew the bar's Notices and portalled it into the bar; kept drawn
  // and hidden, that button froze, and a tap on it from Pack did nothing (hard rule 10). The rows above compare the
  // tab's own words only, so they could not see it. These two were src/app/barNoticesKept.test.tsx.
  {
    name: 'a control the tab draws outside itself still answers while the tab is hidden: the bar’s Notices, from Pack',
    setUp: () => {
      askMaxHp();
    },
    hidden: async (user) => {
      await screen.findByRole('button', { name: /^Party stash/ });
      // Its count stays on the Pack tab.
      await waitFor(() => expect(barNotices()?.getAttribute('aria-label')).toBe('Notices, 1 new'));
      await tapNotices(user);
      // The notices open on the Player tab, at once.
      expect(await currentTab(user)).toMatch(/^Player\b/);
    },
  },
  {
    name: 'the bar’s Notices is still there and still answers after the Party stash opens and closes',
    setUp: () => {
      askMaxHp();
    },
    hidden: async (user) => {
      await user.click(await screen.findByRole('button', { name: /^Party stash/ }));
      await screen.findByRole('region', { name: 'Party stash' });
      await user.click(screen.getByRole('button', { name: /’s pack$/ }));
      await screen.findByRole('button', { name: /^Party stash/ });
      await waitFor(() => expect(barNotices()).toBeTruthy(), { timeout: 2000 });
      await tapNotices(user);
    },
  },
]);
