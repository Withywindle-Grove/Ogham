// The GM's encounter taps in the request counter's run (ST4, #1204; scripts/perf-encounter.mjs). No browser: a
// stand-in page whose buttons and marks the test sets. Purposes, in plain words:
//   1. With the card's buttons there, the run times "Show players" and the take-back, as two taps on the GM's Scene.
//   2. A card whose "Reveal" never shows leaves both steps not timed, each saying why, and stops nothing else.
//   3. A take-back that cannot be driven leaves only that step not timed.
//   4. Each of ST4's 20 commands is timed by a step of the gate or listed as not timed, with why; the list is written out
//      here in full, so it cannot grow unseen.
//   5. With the Timers sheet there, the run times "Start timer" as a tap on the GM's Scene (#1687), and goes on once the
//      database has answered the tap's request.
//   5b. A request the database never answers leaves the step not timed, saying why.
//   6. A Timers sheet that cannot be opened leaves the step not timed, saying why, and stops nothing else (#1687).
//   7. A step left untimed keeps a picture and the page's text for CI to upload; a page that fails does not stop the run.
//   8. The hit the run puts in holds its row's words, though the database empties a new record's row (#1270); one that
//      does not hold them stops the run, saying so.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { TIMED_STEPS } from './perf-count.mjs';
import { ENCOUNTER_ROW, encounterWaiting, saveUntimed, timeEncounterTaps, timeGmTimer, UNTIMED_TAPS } from './perf-encounter.mjs';
import { SHOWN_LIMIT_MS } from './perf-shown.mjs';

/** A stand-in locator: a click that works or fails, a mark that shows or not. */
function locator({ clicks = true, shows = true } = {}) {
  const self = {
    click: async () => {
      if (!clicks) throw new Error('Timeout 10000ms exceeded.\nwaiting for button');
    },
    filter: () => self,
    first: () => self,
    waitFor: async () => {
      if (!shows) throw new Error('not shown');
    },
    isVisible: async () => shows,
  };
  return self;
}

/** The page and its encounter card, with the named buttons broken as the test says. */
function stage(broken = []) {
  const ok = locator();
  const named = (name) => (broken.includes(name) ? locator({ clicks: false, shows: false }) : ok);
  // The panel's eye by its state: "the closed eye" shows the words, "the open eye" takes them back.
  const card = { getByRole: (_role, { checked }) => named(checked ? 'the open eye' : 'the closed eye') };
  const page = {
    evaluate: async () => undefined,
    getByRole: () => ({ getByRole: (_role, { name }) => named(name) }),
    getByText: () => ok,
  };
  const quiet = async () => undefined;
  return { page, card, quiet };
}

describe('a step left untimed keeps its picture and text (retro of speed at the table, finding 4)', () => {
  // Purpose 7: a step the run could not time leaves a picture and the page's text in the folder CI uploads, so a cloud
  // thread reads why; a page that cannot be photographed does not stop the run.
  it('writes the page text and asks for a picture, and never throws', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'untimed-'));
    try {
      const shots = [];
      const page = {
        url: () => 'http://localhost/gm',
        locator: () => ({ innerText: async () => 'Waiting for you\nReed eels' }),
        screenshot: async ({ path }) => void shots.push(path),
      };
      await saveUntimed(page, 'encounter-card', join(dir, 'out'));
      expect(readFileSync(join(dir, 'out', 'untimed-encounter-card.txt'), 'utf8')).toContain('Waiting for you');
      expect(shots).toEqual([join(dir, 'out', 'untimed-encounter-card.png')]);
      await expect(saveUntimed({ url: () => { throw new Error('gone'); } }, 'x', dir)).resolves.toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * A stand-in for the secret key's writes, with the one rule of the database this needs: a new check's row is emptied
 * (private.check_result_rules). `keeps` false: a later change of it is lost too.
 */
function stageAdmin(tables, { keeps = true } = {}) {
  const from = (table) => {
    let row = table === 'expeditions' ? { id: 'trip' } : null;
    const query = {
      insert: (values) => {
        row = { id: `${table}-1`, ...values, ...(table === 'check_results' ? { row_text: null } : {}) };
        (tables[table] ??= []).push(row);
        return query;
      },
      update: (patch) => {
        row = tables[table][0];
        if (keeps) Object.assign(row, patch);
        return query;
      },
      then: (done, fail) => Promise.resolve({ data: row, error: null }).then(done, fail),
    };
    for (const step of ['select', 'eq', 'is', 'limit', 'single']) query[step] = () => query;
    return query;
  };
  return { from };
}

describe('the hit the run puts on the GM’s Scene (#1270)', () => {
  const world = (admin) => ({ admin, campaignId: 'muster', people: [{ id: 'priya' }] });

  // Purpose 8.
  it('holds its row’s words, by which the run finds its card, and waits on the expedition', async () => {
    const tables = {};
    await encounterWaiting(world(stageAdmin(tables)));
    expect(tables.check_results).toMatchObject([{ outcome: 'hit', row_text: ENCOUNTER_ROW }]);
    expect(tables.waiting_encounters).toMatchObject([{ check_result_id: 'check_results-1', expedition_id: 'trip' }]);
  });

  // Purpose 8.
  it('stops, saying so, when the words are not kept', async () => {
    await expect(encounterWaiting(world(stageAdmin({}, { keeps: false })))).rejects.toThrow(/the card would not be found/);
  });
});

describe('the GM’s encounter taps in the run (ST4, #1204)', () => {
  // Purpose 1.
  it('times Show players and the take-back as taps on the GM’s Scene', async () => {
    const { page, card, quiet } = stage();
    const shown = await timeEncounterTaps(page, card, quiet);
    expect(shown.map(({ step, kind, device, screen, untimed }) => ({ step, kind, device, screen, untimed }))).toEqual([
      { step: 'reveal', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
      { step: 'take-back', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
    ]);
    for (const m of shown) expect(typeof m.ms).toBe('number');
  });

  // Purpose 2.
  it('says both steps are not timed when the closed eye cannot be tapped', async () => {
    const { page, card, quiet } = stage(['the closed eye']);
    const shown = await timeEncounterTaps(page, card, quiet);
    expect(shown.map(({ step, ms, untimed }) => ({ step, ms, untimed }))).toEqual([
      { step: 'reveal', ms: null, untimed: true },
      { step: 'take-back', ms: null, untimed: true },
    ]);
    expect(shown[0].words).toBe('Show players (not timed: Timeout 10000ms exceeded.)');
  });

  // Purpose 3.
  it('says only the take-back is not timed when the open eye cannot be tapped', async () => {
    const { page, card, quiet } = stage(['the open eye']);
    // The clock is the test's: a mark that never shows is looked for until SHOWN_LIMIT_MS.
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const run = timeEncounterTaps(page, card, quiet);
    await vi.advanceTimersByTimeAsync(SHOWN_LIMIT_MS + 1_000);
    const shown = await run;
    // The open eye is the reveal's mark too: never shown, the reveal is measured as not shown (ms null), not "untimed".
    expect(shown.map(({ step, untimed }) => ({ step, untimed: untimed ?? false }))).toEqual([
      { step: 'reveal', untimed: false },
      { step: 'take-back', untimed: true },
    ]);
    expect(shown[0].ms).toBeNull();
  });
});

describe('ST4’s commands in the speed gate (#1204)', () => {
  // Purpose 4.
  it('times Show players and the take-back, and lists each other command with why it is not timed', () => {
    const timed = { 'check.showWords': 'reveal.tap.gm-scene', 'check.takeBackWords': 'take-back.tap.gm-scene' };
    for (const step of Object.values(timed)) expect(TIMED_STEPS).toContain(step);
    expect(Object.keys(UNTIMED_TAPS).sort()).toEqual(
      [
        'check.again', 'check.dismiss', 'check.now', 'check.record', 'check.reveal', 'check.setRoll', 'encounter.dismiss', 'encounter.distance', 'encounter.initiative',
        'encounter.meet', 'encounter.queue', 'encounter.reaction', 'encounter.start', 'encounter.surprise', 'encounter.watch', 'place.showItemTruth', 'reminder.add', 'reminder.edit',
      ].sort(),
    );
    expect(Object.keys(timed).length + Object.keys(UNTIMED_TAPS).length).toBe(20);
    for (const why of Object.values(UNTIMED_TAPS)) expect(why.length).toBeGreaterThan(10);
  });
});

/** A stand-in page for the Timers sheet: each locator a `locator()`, the named buttons broken as the test says. */
function timerStage(broken = []) {
  const area = { getByRole: (_role, { name }) => named(name) };
  // A dialog is found as a locator, and its buttons are found in it.
  const named = (name) => (broken.includes(name) ? locator({ clicks: false, shows: false }) : { ...locator(), ...area });
  const page = {
    ...area,
    evaluate: async () => undefined,
    locator: () => area,
    // The database's answer to Start timer's request; "start_timer" in `broken` is one that never comes.
    waitForResponse: async (matches) => {
      const response = { url: () => 'http://db.example/rest/v1/rpc/start_timer' };
      if (broken.includes('start_timer') || !matches(response)) throw new Error('Timeout 30000ms exceeded.');
      return response;
    },
  };
  return { page, quiet: async () => undefined };
}

describe('a timer started in the run (#1687)', () => {
  // Purpose 5.
  it('times Start timer as a tap on the GM’s Scene, and goes on at the database’s answer', async () => {
    const { page, quiet } = timerStage();
    const shown = await timeGmTimer(page, quiet);
    expect(shown.map(({ step, kind, device, screen, untimed }) => ({ step, kind, device, screen, untimed }))).toEqual([
      { step: 'timer', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
    ]);
    expect(typeof shown[0].ms).toBe('number');
  });

  // Purpose 5b.
  it('says the step is not timed, with why, when the database never answers Start timer', async () => {
    const { page, quiet } = timerStage(['start_timer']);
    const shown = await timeGmTimer(page, quiet);
    expect(shown).toEqual([{ step: 'timer', words: 'Start timer (not timed: Timeout 30000ms exceeded.)', kind: 'tap', device: 'gm', screen: 'gm-scene', ms: null, untimed: true }]);
  });

  // Purpose 6.
  it('says the step is not timed, with why, when the Timers sheet cannot be opened', async () => {
    const { page, quiet } = timerStage(['Timers']);
    const shown = await timeGmTimer(page, quiet);
    expect(shown).toEqual([{ step: 'timer', words: 'Start timer (not timed: Timeout 10000ms exceeded.)', kind: 'tap', device: 'gm', screen: 'gm-scene', ms: null, untimed: true }]);
  });
});
