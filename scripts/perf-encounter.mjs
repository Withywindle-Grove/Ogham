// The GM's encounter taps in the request counter's run (ST4, #1204; docs/specs/speed-table.md, ST4; spd-3): a hit's
// card put on the GM's Scene, "Show players" and the take-back timed on it, and the ST4 commands the run does not time,
// each with why. Used by scripts/perf-run.mjs; the budgets and the gate are scripts/perf-count.mjs's.
import { measure, SHOWN_LIMIT_MS, timeTap } from './perf-shown.mjs';

/** A request's data, or the run stops with what it could not do. */
const must = (result, what) => {
  if (result.error) throw new Error(`Couldn't ${what}: ${result.error.message}`);
  return result.data;
};

/**
 * The GM's encounter and check taps of ST4 (#1204) the run does not time, each with why. The run's campaign has no
 * pack, so it has no check to record and no table to roll; the taps shown at once are proved by the app's tests on the
 * stand-in database (src/app/encounterTapsAtOnce.test.tsx). The list only shrinks.
 */
export const UNTIMED_TAPS = {
  'encounter.start': 'shown at once; its mark is the card going, which the run cannot time as a mark that shows',
  'encounter.dismiss': 'shown at once; nothing on the GM’s Scene sends it today',
  'encounter.watch': 'shown at once; needs a night hit in camp, which the run does not make',
  'check.setRoll': 'shown at once on the hit’s card; needs a pack table, which the run’s campaign has none of',
  'check.reveal': 'shown at once on the hit’s card; needs a secret hit just rolled, which needs a pack check',
  'check.record': 'not shown at once: the GM’s Scene keeps the result in its own state (SceneTime.tsx, #1203’s in this round)',
  'check.again': 'not shown at once: as check.record',
  'check.now': 'not shown at once: as check.record',
  'check.dismiss': 'already shown at once: the card line leaves on the tap, in the GM’s Scene’s own state',
  'encounter.queue': 'not shown at once: it follows a hit’s answer, and its card’s id is the database’s',
  'encounter.meet': 'not shown at once: on the place page, its card’s id is the database’s',
  'encounter.surprise': 'moves on at the tap (#1238); the run of sheets needs a pack’s encounter steps, which the run’s campaign has none of (src/app/encounterRunAtTap.test.tsx)',
  'encounter.distance': 'moves on at the tap (#1238); as encounter.surprise',
  'encounter.initiative': 'moves on at the tap (#1238); as encounter.surprise',
  'encounter.reaction': 'moves on at the tap (#1238); as encounter.surprise',
  'reminder.add': 'not shown at once: the GM’s reminders are SceneTime.tsx’s own state, not on his slice',
  'reminder.edit': 'not shown at once: as reminder.add',
  'place.showItemTruth': 'not on the GM’s Scene: the hoard sheet of his place page, not on any slice',
};

/** The row's words on the encounter card the run puts on the GM's Scene (ST4, #1204): invented, hard rule 2. */
export const ENCOUNTER_ROW = 'Reed eels rise from the shallows';

/**
 * The GM's encounter taps, timed (ST4, #1204; spd-3): "Show players" until the card's pressed "Revealed" shows, then a
 * tap on "Revealed" until "Reveal…" shows again. Each mark is one only the tap's result draws. `card` is the GM's
 * encounter card on his Scene (already shown); `quiet` waits for the devices to settle. A step the run cannot drive
 * (a mark or a button not found) is said as not timed, with why, so the run's other counts still stand.
 */
export async function timeEncounterTaps(page, card, quiet) {
  const step = (id, words) => ({ step: id, words, kind: 'tap', device: 'gm', screen: 'gm-scene' });
  const untimed = (id, words, error) => ({ ...measure(step(id, `${words} (not timed: ${String(error?.message ?? error).split('\n')[0]})`), 0, null), untimed: true });
  const shown = [];
  try {
    await card.getByRole('button', { name: 'Reveal…' }).click({ timeout: SHOWN_LIMIT_MS });
    const show = page.getByRole('dialog', { name: /Reveal to players/ }).getByRole('button', { name: 'Show players' });
    shown.push(...(await timeTap(page, () => show.click({ timeout: SHOWN_LIMIT_MS }), [{ mark: card.getByRole('button', { name: 'Revealed: take it back' }), step: step('reveal', 'Show players') }])));
    await page.getByText('Shown to the players.').first().waitFor({ timeout: 30_000 });
    await quiet('Show players');
  } catch (error) {
    shown.push(untimed('reveal', 'Show players', error));
    shown.push(untimed('take-back', 'Take a reveal back', 'Show players was not timed'));
    return shown;
  }
  try {
    const revealed = card.getByRole('button', { name: 'Revealed: take it back' });
    shown.push(...(await timeTap(page, () => revealed.click({ timeout: SHOWN_LIMIT_MS }), [{ mark: card.getByRole('button', { name: 'Reveal…' }), step: step('take-back', 'Take a reveal back') }])));
    await page.getByText('Taken back from the players.').first().waitFor({ timeout: 30_000 });
    await quiet('a reveal taken back');
  } catch (error) {
    shown.push(untimed('take-back', 'Take a reveal back', error));
  }
  return shown;
}

/**
 * A hit's encounter card waiting on the expedition under way (ST4, #1204), put in with the secret key as a hit and its
 * queue would leave it: the GM's encounter taps are timed on it. Not counted: the run's counted phases are over.
 */
export async function encounterWaiting(world) {
  const { admin, campaignId } = world;
  const gm = world.people[0].id;
  const trip = must(await admin.from('expeditions').select('id').eq('campaign_id', campaignId).is('ended_at', null).limit(1).single(), 'find the expedition');
  const hit = must(
    await admin
      .from('check_results')
      .insert({ campaign_id: campaignId, expedition_id: trip.id, check_key: 'perf:encounter', name: 'Encounter check', source: 'mode', outcome: 'hit', row_text: ENCOUNTER_ROW, created_by: gm })
      .select()
      .single(),
    'record a hit',
  );
  must(await admin.from('waiting_encounters').insert({ campaign_id: campaignId, expedition_id: trip.id, check_result_id: hit.id, created_by: gm }), 'queue its encounter card');
}

/**
 * Puts the hit's card on the GM's Scene (his Next turn brings the read that shows it), then times his taps on it. A
 * card that never shows leaves both steps not timed, said why; the run's counted phases are over by then.
 */
export async function timeGmEncounter(gm, world, quiet) {
  await encounterWaiting(world);
  await gm.getByRole('button', { name: 'Next turn' }).click();
  const card = gm.locator('.waiting-encounter').filter({ hasText: ENCOUNTER_ROW });
  const missing = await card.first().waitFor({ timeout: 30_000 }).then(() => null, (error) => error);
  if (missing) return ['reveal', 'take-back'].map((step) => ({ ...measure({ step, words: `${step === 'reveal' ? 'Show players' : 'Take a reveal back'} (not timed: the encounter card did not show)`, kind: 'tap', device: 'gm', screen: 'gm-scene' }, 0, null), untimed: true }));
  await quiet('the encounter card showing');
  return timeEncounterTaps(gm, card.first(), quiet);
}
