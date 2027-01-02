// The GM's encounter taps in the request counter's run (ST4, #1204; docs/specs/speed-table.md, ST4; spd-3): a hit's
// card put on the GM's Scene, "Show players" and the take-back timed on it, a timer started from the Timers sheet
// (#1687), and the ST4 commands the run does not time, each with why. Used by scripts/perf-run.mjs; the budgets and the gate are scripts/perf-count.mjs's.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { measure, openStep, SHOWN_LIMIT_MS, timeTap } from './perf-shown.mjs';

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
  'check.record': 'shown at once (#1237): its line leaves the card at the tap; needs a check due on the card, which needs a pack check or a GM check reminder due at a later turn, which the run’s counted phases do not make (src/app/hitMissRemindersAtOnce.test.tsx)',
  'check.again': 'shown at once (#1237); as check.record, and needs a check run twice in a period',
  'check.now': 'shown at once (#1237); as check.record, and needs a pack’s wandering check',
  'check.dismiss': 'already shown at once: the card line leaves on the tap, in the GM’s Scene’s own state',
  'encounter.queue': 'not shown at once: it follows a hit’s answer, and its card’s id is the database’s',
  'encounter.meet': 'not shown at once: on the place page, its card’s id is the database’s',
  'encounter.surprise': 'moves on at the tap (#1238); the run of sheets needs a pack’s encounter steps, which the run’s campaign has none of (src/app/encounterRunAtTap.test.tsx)',
  'encounter.distance': 'moves on at the tap (#1238); as encounter.surprise',
  'encounter.initiative': 'moves on at the tap (#1238); as encounter.surprise',
  'encounter.reaction': 'moves on at the tap (#1238); as encounter.surprise',
  'reminder.add': 'shown at once on the GM’s slice (#1237); its sheet has no way in from the GM’s Scene since #1670 (the Timers sheet stands there, and Start timer is timed in its place)',
  'reminder.edit': 'shown at once on the GM’s slice (#1237); as reminder.add',
  'place.showItemTruth': 'not on the GM’s Scene: the hoard sheet of his place page, not on any slice',
};

/** The row's words on the encounter card the run puts on the GM's Scene (ST4, #1204): invented, hard rule 2. */
export const ENCOUNTER_ROW = 'Reed eels rise from the shallows';

/**
 * The GM's encounter taps, timed (ST4, #1204; spd-3): "Show players" until the panel's eye is open, then a
 * tap on the open eye until it is closed again. Each mark is one only the tap's result draws. `card` is the GM's
 * encounter card on his Scene (already shown); `quiet` waits for the devices to settle. A step the run cannot drive
 * (a mark or a button not found) is said as not timed, with why, so the run's other counts still stand.
 */
export async function timeEncounterTaps(page, card, quiet) {
  const step = (id, words) => ({ step: id, words, kind: 'tap', device: 'gm', screen: 'gm-scene' });
  const untimed = (id, words, error) => ({ ...measure(step(id, `${words} (not timed: ${String(error?.message ?? error).split('\n')[0]})`), 0, null), untimed: true });
  // The panel's eye (#1679), by its state: closed it shows the words, open it takes them back.
  const eye = (checked) => card.getByRole('switch', { name: 'An encounter shown to the players', checked });
  const shown = [];
  try {
    await eye(false).click({ timeout: SHOWN_LIMIT_MS });
    const show = page.getByRole('dialog', { name: /Reveal to players/ }).getByRole('button', { name: 'Show players' });
    shown.push(...(await timeTap(page, () => show.click({ timeout: SHOWN_LIMIT_MS }), [{ mark: eye(true), step: step('reveal', 'Show players') }])));
    await page.getByText('Shown to the players.').first().waitFor({ timeout: 30_000 });
    await quiet('Show players');
  } catch (error) {
    shown.push(untimed('reveal', 'Show players', error));
    shown.push(untimed('take-back', 'Take a reveal back', 'Show players was not timed'));
    return shown;
  }
  try {
    const revealed = eye(true);
    shown.push(...(await timeTap(page, () => revealed.click({ timeout: SHOWN_LIMIT_MS }), [{ mark: eye(false), step: step('take-back', 'Take a reveal back') }])));
    await page.getByText('Taken back from the players.').first().waitFor({ timeout: 30_000 });
    await quiet('a reveal taken back');
  } catch (error) {
    shown.push(untimed('take-back', 'Take a reveal back', error));
  }
  return shown;
}

/**
 * The Timers sheet's "Start timer", timed (#1687; in the place of ST4's new reminder, whose sheet has no way in since
 * #1670): until the timer's tile shows on the Scene, which only the tap's result draws. A step the run cannot drive is
 * said as not timed, with why, so the run's other counts stand.
 */
export async function timeGmTimer(page, quiet) {
  const step = { step: 'timer', words: 'Start timer', kind: 'tap', device: 'gm', screen: 'gm-scene' };
  const limit = { timeout: SHOWN_LIMIT_MS };
  try {
    await page.getByRole('button', { name: 'Time options' }).click(limit);
    await page.locator('.more-menu__panel').getByRole('button', { name: 'Timers', exact: true }).click(limit);
    const start = page.getByRole('dialog', { name: 'Timers' }).getByRole('button', { name: 'Start timer' });
    const tile = page.locator('.players-notices').getByRole('group', { name: 'Timer', exact: true });
    // The tile shows before the database answers: the run waits for the answer to the tap's request before it goes on.
    const answered = page.waitForResponse((response) => response.url().includes('/rpc/start_timer'), { timeout: 30_000 });
    // A tap that fails leaves this wait behind, with nobody to hear it end.
    answered.catch(() => undefined);
    const shown = await timeTap(page, () => start.click(limit), [{ mark: tile, step }]);
    await answered;
    await quiet('a timer started');
    return shown;
  } catch (error) {
    return [{ ...measure({ ...step, words: `${step.words} (not timed: ${String(error?.message ?? error).split('\n')[0]})` }, 0, null), untimed: true }];
  }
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
      .insert({ campaign_id: campaignId, expedition_id: trip.id, check_key: 'perf:encounter', name: 'Encounter check', source: 'mode', outcome: 'hit', created_by: gm })
      .select()
      .single(),
    'record a hit',
  );
  // The database empties a new record's row (private.check_result_rules): the row is picked after it, as in play. Sent
  // with the insert, its words were lost and the card read "No row picked yet.", so the run never found it (#1270).
  const picked = must(await admin.from('check_results').update({ row_text: ENCOUNTER_ROW }).eq('id', hit.id).select('row_text').single(), 'pick the hit’s row');
  if (picked.row_text !== ENCOUNTER_ROW) throw new Error(`The hit's row reads "${picked.row_text}", not "${ENCOUNTER_ROW}": the card would not be found.`);
  must(await admin.from('waiting_encounters').insert({ campaign_id: campaignId, expedition_id: trip.id, check_result_id: hit.id, created_by: gm }), 'queue its encounter card');
}

/**
 * Keeps a picture and the page's text of a step the run could not time, in `dir` (CI uploads the folder, so a cloud
 * thread reads why with no local database; retro of speed at the table, finding 4, #1270). Never throws.
 */
export async function saveUntimed(page, name, dir) {
  try {
    mkdirSync(dir, { recursive: true });
    const text = await page.locator('body').innerText({ timeout: 5_000 }).catch(() => '(its text could not be read)');
    writeFileSync(join(dir, `untimed-${name}.txt`), `${page.url()}\n\n${text}\n`);
    await page.screenshot({ path: join(dir, `untimed-${name}.png`), fullPage: true }).catch(() => undefined);
  } catch {
    // a picture that cannot be saved must not stop the run
  }
}

/**
 * Shows the run's encounter: its panel comes over the place's card by itself (#1679). On a Scene with no place page it
 * is in "Waiting for you" (S8a, S8b; st-1, wy-1): drawn whole only when it is the open item, else a row (a tap on its title opens it) or held in "N more" (tapped until the row shows), as the GM does.
 * Gives up after `limit` ms; the caller's wait for the card then says it did not show (review of PR 1208, finding 4).
 */
export async function openEncounter(page, limit = 30_000) {
  const panel = page.getByRole('region', { name: 'Waiting for you' });
  const card = page.locator('.encounter-panel').filter({ hasText: ENCOUNTER_ROW });
  const row = panel.getByRole('button', { name: new RegExp(`^Open: .*${ENCOUNTER_ROW}`) });
  const more = panel.getByRole('button', { name: /^\d+ more$/ });
  const until = Date.now() + limit;
  while (Date.now() < until) {
    if ((await card.count()) > 0) return;
    if ((await row.count()) > 0) return void (await row.first().click({ timeout: SHOWN_LIMIT_MS }));
    if ((await more.count()) > 0) await more.first().click({ timeout: SHOWN_LIMIT_MS });
    else await page.waitForTimeout(250);
  }
}

/**
 * Puts the hit's card on the GM's Scene (his Next turn brings the read that shows it; the run opens its row under
 * "Waiting for you"), then times his taps on it, then a timer started (#1687). A card that never shows leaves its two
 * steps not timed, said why, and fails the gate (scripts/perf-count.mjs, `timeGate`); the run's counted phases are over
 * by then.
 */
export async function timeGmEncounter(gm, world, quiet, dir) {
  await encounterWaiting(world);
  await (await openStep(gm)).click();
  const card = gm.locator('.encounter-panel').filter({ hasText: ENCOUNTER_ROW });
  await openEncounter(gm).catch(() => undefined);
  const missing = await card.first().waitFor({ timeout: 30_000 }).then(() => null, (error) => error);
  if (missing && dir) await saveUntimed(gm, 'encounter-card', dir);
  const taps = missing
    ? ['reveal', 'take-back'].map((step) => ({ ...measure({ step, words: `${step === 'reveal' ? 'Show players' : 'Take a reveal back'} (not timed: the encounter card did not show)`, kind: 'tap', device: 'gm', screen: 'gm-scene' }, 0, null), untimed: true }))
    : await quiet('the encounter card showing').then(() => timeEncounterTaps(gm, card.first(), quiet));
  return [...taps, ...(await timeGmTimer(gm, quiet))];
}
