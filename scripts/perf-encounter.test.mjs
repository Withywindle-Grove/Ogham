// The GM's encounter taps in the request counter's run (ST4, #1204; scripts/perf-encounter.mjs). No browser: a
// stand-in page whose buttons and marks the test sets. Purposes, in plain words:
//   1. With the card's buttons there, the run times "Show players" and the take-back, as two taps on the GM's Scene.
//   2. A card whose "Reveal" never shows leaves both steps not timed, each saying why, and stops nothing else.
//   3. A take-back that cannot be driven leaves only that step not timed.
//   4. Each of ST4's 20 commands is timed by a step of the gate or listed as not timed, with why; the list is written out
//      here in full, so it cannot grow unseen.
//   5. With the Reminders sheet there, the run times "Make the reminder" as a tap on the GM's Scene (#1237), and goes on
//      once the database has answered the tap's request, with no toast to wait for (#1342 dropped it).
//   5b. A request the database never answers leaves the step not timed, saying why.
//   6. A Reminders sheet that cannot be opened leaves the step not timed, saying why, and stops nothing else (#1237).
//   7. A step left untimed keeps a picture and the page's text for CI to upload; a page that fails does not stop the run.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIMED_STEPS } from './perf-count.mjs';
import { saveUntimed, timeEncounterTaps, timeGmReminder, UNTIMED_TAPS } from './perf-encounter.mjs';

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
    const shown = await timeEncounterTaps(page, card, quiet);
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
  it('times Show players, the take-back and a new reminder, and lists each other command with why it is not timed', () => {
    const timed = { 'check.showWords': 'reveal.tap.gm-scene', 'check.takeBackWords': 'take-back.tap.gm-scene', 'reminder.add': 'reminder.tap.gm-scene' };
    for (const step of Object.values(timed)) expect(TIMED_STEPS).toContain(step);
    expect(Object.keys(UNTIMED_TAPS).sort()).toEqual(
      [
        'check.again', 'check.dismiss', 'check.now', 'check.record', 'check.reveal', 'check.setRoll', 'encounter.dismiss', 'encounter.distance', 'encounter.initiative',
        'encounter.meet', 'encounter.queue', 'encounter.reaction', 'encounter.start', 'encounter.surprise', 'encounter.watch', 'place.showItemTruth', 'reminder.edit',
      ].sort(),
    );
    expect(Object.keys(timed).length + Object.keys(UNTIMED_TAPS).length).toBe(20);
    for (const why of Object.values(UNTIMED_TAPS)) expect(why.length).toBeGreaterThan(10);
  });
});

/** A stand-in page for the Reminders sheet: each locator a `locator()`, the named buttons broken as the test says. */
function reminderStage(broken = []) {
  const area = { getByRole: (_role, { name }) => named(name), getByLabel: (name) => named(name) };
  // A dialog is found as a locator, and its buttons and boxes are found in it.
  const named = (name) => (broken.includes(String(name)) ? locator({ clicks: false, shows: false }) : { ...locator(), ...area, fill: async () => undefined });
  const page = {
    ...area,
    evaluate: async () => undefined,
    locator: () => area,
    // No toast says the reminder is made (#1342): a page that would wait for one never goes on.
    getByText: () => locator({ clicks: false, shows: false }),
    // The database's answer to Make's request; "add_reminder" in `broken` is one that never comes.
    waitForResponse: async (matches) => {
      const response = { url: () => 'http://db.example/rest/v1/rpc/add_reminder' };
      if (broken.includes('add_reminder') || !matches(response)) throw new Error('Timeout 30000ms exceeded.');
      return response;
    },
    keyboard: { press: async () => undefined },
  };
  return { page, quiet: async () => undefined };
}

describe('a new reminder in the run (ST4, #1237)', () => {
  // Purpose 5.
  it('times Make the reminder as a tap on the GM’s Scene, and goes on at the database’s answer, with no toast', async () => {
    const { page, quiet } = reminderStage();
    const shown = await timeGmReminder(page, quiet);
    expect(shown.map(({ step, kind, device, screen, untimed }) => ({ step, kind, device, screen, untimed }))).toEqual([
      { step: 'reminder', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
    ]);
    expect(typeof shown[0].ms).toBe('number');
  });

  // Purpose 5b.
  it('says the step is not timed, with why, when the database never answers Make', async () => {
    const { page, quiet } = reminderStage(['add_reminder']);
    const shown = await timeGmReminder(page, quiet);
    expect(shown).toEqual([{ step: 'reminder', words: 'Make a reminder (not timed: Timeout 30000ms exceeded.)', kind: 'tap', device: 'gm', screen: 'gm-scene', ms: null, untimed: true }]);
  });

  // Purpose 6.
  it('says the step is not timed, with why, when the Reminders sheet cannot be opened', async () => {
    const { page, quiet } = reminderStage(['Reminders']);
    const shown = await timeGmReminder(page, quiet);
    expect(shown).toEqual([{ step: 'reminder', words: 'Make a reminder (not timed: Timeout 10000ms exceeded.)', kind: 'tap', device: 'gm', screen: 'gm-scene', ms: null, untimed: true }]);
  });
});
