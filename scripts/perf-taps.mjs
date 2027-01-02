// One timed tap of each group the device copy shows at once (#916; docs/specs/device-copy.md, story 45), for the request
// counter (scripts/perf-run.mjs, gated by scripts/perf-count.mjs) and the timing kit (scripts/perf-feel.mjs):
//   DC1 the Undo of a spend · DC7 coin given · DC6 a thing's count · DC5 a charge used · DC8 a status removed.
// DC4, the GM's Next turn, is a step of both runs already. Each step is timed from its own tap to its value on screen.
// The coin needs rules that name one, so the steps bring a small invented pack (hard rule 2), removed at their end.
import { measure, SHOWN_LIMIT_MS, timeTap } from './perf-shown.mjs';
import { openTab } from '../tests/layout/playerTabs.ts';

/** The invented coin, things and status the steps tap. */
export const COIN = 'reeds';
export const COUNTED = 'Bog salts';
export const CHARGED = 'Ember rod';
export const STATUS = 'Reed cough';
const COINS = 12;
const COUNT = 3;
const CHARGES = 4;

/** The steps in the order they run, as scripts/perf-count.mjs names them (`TIMED_STEPS`). */
export const GROUP_TAPS = {
  undo: { step: 'undo-spend', words: 'Undo of a spend', kind: 'tap', device: 'pack-1', screen: 'pack-tab' },
  coin: { step: 'give-coin', words: 'Give coin', kind: 'tap', device: 'pack-1', screen: 'pack-tab' },
  count: { step: 'item-count', words: 'One more of a thing', kind: 'tap', device: 'pack-1', screen: 'pack-tab' },
  charge: { step: 'use-charge', words: 'Use a charge', kind: 'tap', device: 'pack-1', screen: 'pack-tab' },
  status: { step: 'remove-status', words: 'Remove a status', kind: 'tap', device: 'player-1', screen: 'player-tab' },
};

const must = (result, what) => {
  if (result.error) throw new Error(`Couldn't ${what}: ${result.error.message}`);
  return result.data;
};

/** With the secret key: the pack that names the coin, the coin, the two things, and the status. Returns the pack's id. */
async function seed({ admin, campaignId, people }, ids) {
  const gm = people[0].id;
  const actorOf = async (player) =>
    must(await admin.from('actors').select('id').eq('campaign_id', campaignId).eq('owner_user_id', people[player + 1].id).single(), 'find a character').id;
  const packer = await actorOf(ids['pack-1']);
  const pack = must(await admin.from('packs').insert({ name: 'The Reed Market', kind: 'setting', format_version: 4, owner_user_id: gm, created_by: gm }).select('id').single(), 'make the coin’s pack').id;
  try {
    must(await admin.from('library_entries').insert({ pack_id: pack, kind: 'rulesSet', pack_entry_id: 'reed-market', name: 'Reed market', data: { currency: [{ key: 'reed', label: COIN, valueInBase: 1 }] } }), 'write the coin');
    must(await admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack, pack_name: 'The Reed Market', priority: 9, created_by: gm }), 'attach the coin’s pack');
    const purse = must(await admin.from('purses').update({ coins: { reed: COINS } }).eq('actor_id', packer).select('id'), 'fill the purse');
    if (purse.length !== 1) throw new Error(`The giver has ${purse.length} purses, not one.`);
    const thing = { campaign_id: campaignId, actor_id: packer, how_got: 'found' };
    must(await admin.from('inventory_lines').insert({ ...thing, name: COUNTED, qty: COUNT }), 'give the counted thing');
    must(await admin.from('inventory_lines').insert({ ...thing, name: CHARGED, qty: 1, item_data: { charges: { initial: CHARGES } }, charges_left: CHARGES }), 'give the charged thing');
    must(await admin.from('character_statuses').insert({ campaign_id: campaignId, actor_id: await actorOf(ids['player-1']), name: STATUS }), 'give the status');
    return pack;
  } catch (error) {
    await admin.from('packs').delete().eq('id', pack);
    throw error;
  }
}

const purse = (page, count) => page.locator('.pack-top').getByRole('button', { name: new RegExp(`^Purse: ${count} ${COIN}`) });

/** Opens the Purse and types `amount`. */
async function typeCoin(page, amount) {
  await purse(page, '\\d+').click();
  const sheet = page.getByRole('dialog', { name: 'Purse' });
  await sheet.getByRole('textbox', { name: `How many ${COIN}` }).fill(String(amount));
  return sheet;
}

/** Opens a thing of the Pack: its pop-up. */
async function openThing(page, name) {
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  const thing = page.getByRole('dialog', { name });
  await thing.waitFor();
  return thing;
}

/**
 * Each step up to its timed tap: gives back the button to tap and the mark only the tap's result draws (with `gone`, the
 * mark that leaves), and `after`, what closes what the step leaves open. They run in this order: the coin given is
 * counted from the purse the Undo filled again.
 */
export const READY = {
  // Its toast stands for a few seconds only, so the Undo comes as soon as the spend shows, as a person's would.
  async undo(page) {
    const sheet = await typeCoin(page, 1);
    await sheet.getByRole('button', { name: 'Spend' }).click();
    await purse(page, COINS - 1).waitFor();
    return { button: page.locator('.toast').getByRole('button', { name: 'Undo' }), mark: purse(page, COINS) };
  },
  async coin(page) {
    await (await typeCoin(page, 5)).getByRole('button', { name: 'Give' }).click();
    const sheet = page.getByRole('dialog', { name: `Give 5 ${COIN}` });
    await sheet.getByRole('radio').first().click();
    return { button: sheet.getByRole('button', { name: 'Give', exact: true }), mark: purse(page, COINS - 5) };
  },
  async count(page) {
    const thing = await openThing(page, COUNTED);
    return { button: thing.getByRole('button', { name: `More ${COUNTED}` }), mark: thing.locator('.stepper__value').getByText(String(COUNT + 1), { exact: true }), after: () => thing.getByRole('button', { name: 'Close' }).click() };
  },
  async charge(page) {
    const thing = await openThing(page, CHARGED);
    return { button: thing.getByRole('button', { name: `Use a charge of ${CHARGED}` }), mark: page.getByText(`${CHARGES - 1} of ${CHARGES} charges`) };
  },
  // The ring by its place, not its role: what lies behind an open pop-up has none.
  async status(page) {
    const ring = page.locator(`.char-statuses--head [aria-label^="${STATUS}"]`);
    await ring.click();
    return { button: page.getByRole('dialog', { name: STATUS }).getByRole('button', { name: 'Remove' }), mark: ring, gone: true };
  },
};

/** A step's measure when the run could not time it, with why. */
const notTimed = (step, error) => ({ ...measure({ ...step, words: `${step.words} (not timed: ${String(error?.message ?? error).split('\n')[0]})` }, 0, null), untimed: true });

/** One step: got ready, tapped and timed, then quiet; said as not timed, with why, when it cannot be driven. */
async function timeOne(key, page, quiet, noted) {
  const step = GROUP_TAPS[key];
  try {
    page.setDefaultTimeout(SHOWN_LIMIT_MS);
    const { button, mark, gone = false, after = async () => {} } = await READY[key](page);
    await button.waitFor();
    const at = Date.now();
    const [shown] = await timeTap(page, () => button.click(), [{ mark, gone, step }]);
    await quiet(step.words, step.device);
    await noted(shown, at);
    await after();
    return shown;
  } catch (error) {
    return notTimed(step, error);
  } finally {
    page.setDefaultTimeout(30_000);
  }
}

/** Loads the campaign again on a device, on the tab `name`: it then holds the pack, the coin, the things and the status. */
async function openAgain(page, campaign, name) {
  await page.goto(new URL('/', page.url()).href);
  await page.getByRole('button', { name: campaign }).first().click({ timeout: 30_000 });
  await openTab(page, name);
}

/**
 * The taps of each group, timed, and the pack removed after them. `noted(measure, at)` hears each timed step once its
 * device is quiet, with the time just before its tap; `untimed(page, step)` each one that could not be driven.
 */
export async function timeGroupTaps(devices, quiet, world, campaign, { noted = async () => {}, untimed = async () => {} } = {}) {
  const find = (id) => devices.find((d) => d.id === id);
  let pack;
  try {
    pack = await seed(world, Object.fromEntries(devices.map((d) => [d.id, d.player])));
  } catch (error) {
    return Object.values(GROUP_TAPS).map((step) => notTimed(step, error));
  }
  try {
    await openAgain(find('pack-1').page, campaign, 'Pack');
    await openAgain(find('player-1').page, campaign, 'Player');
    await quiet('the things of the group taps');
    const shown = [];
    for (const key of Object.keys(GROUP_TAPS)) {
      const { page } = find(GROUP_TAPS[key].device);
      const measured = await timeOne(key, page, quiet, noted);
      shown.push(measured);
      if (!measured.untimed) continue;
      await untimed(page, GROUP_TAPS[key].step);
      // What the step left open would stand in the next one's way.
      await openAgain(page, campaign, GROUP_TAPS[key].screen === 'pack-tab' ? 'Pack' : 'Player');
      await quiet(`${GROUP_TAPS[key].words} given up`);
    }
    return shown;
  } finally {
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', pack), 'take the coin’s pack off');
    must(await world.admin.from('packs').delete().eq('id', pack), 'remove the coin’s pack');
    await quiet('the group taps');
  }
}
