// The waiting list of the log-Undo check (scripts/log-undo-coverage.mjs; retro of the magic loop, #670, change 1),
// in one place for its two runs: supabase/tests/m3-health.test.ts against public.logged_commands, and
// scripts/log-undo-waiting.test.mjs in `npm run check`, against the app's registry, with no database (retro of the
// player-pack loop, #651, finding 2: a stale entry was found only by the database tests, on #670 and #651).

// The logged commands no database test undoes from the log yet (found 6 Dec). A new logged command needs its
// log-Undo test; an entry whose test now exists is stale, and both checks fail on it: take it off the list.
const WAITING = 'no log-Undo test yet (found 6 Dec)';
export const NO_LOG_UNDO_TEST_YET = {
  'arrival.notNow': 'the log offers no Undo on it (#2252): its line has no `before`; townArrival.scenario.ts checks that',
  'calendar.seasonNotNow': WAITING,
  'camp.apply': WAITING,
  'campaign.clearSigil': WAITING,
  'campaign.create': WAITING,
  'campaign.update': WAITING,
  'character.arrange': WAITING,
  'character.assignCompany': WAITING,
  'character.chooseSpells': WAITING,
  'character.clearPortrait': WAITING,
  'character.movePin': WAITING,
  'character.prepare': WAITING,
  'character.restore': WAITING,
  'character.sameAsYesterday': WAITING,
  'character.setAc': WAITING,
  'character.setForm': WAITING,
  'character.setPortrait': WAITING,
  'company.answer': WAITING,
  'company.ask': WAITING,
  'company.cancel': WAITING,
  'company.create': WAITING,
  'company.delete': WAITING,
  'company.rename': WAITING,
  'field.delete': WAITING,
  'field.reorder': WAITING,
  'field.update': WAITING,
  'inventory.atHand': WAITING,
  'inventory.equipAnyway': WAITING,
  'inventory.pin': WAITING,
  'inventory.revealCharges': WAITING,
  'inventory.revealSpent': WAITING,
  'invite.create': WAITING,
  'invite.revoke': WAITING,
  'rest.taken': WAITING,
  'rules.setOptions': WAITING,
  'time.downtime': WAITING,
};

// Lines the database writes itself, with no command on any device: the tier line (M5 step 4), a light burning out as
// the clock moves (M5 step 7), a status timer ending and a rest taken with the clock's move (M5 step 9), and in a night's
// end (#1804) everyone's rest and what one character got, what a rule's hit did to people (#1911), a night of a room in a town
// (#2271), a day of living there (#2275), a night or a full day of a character's rest there
// (#2273), a character who leaves a town with a room, a share or a rest (#2272), and the starting coin at a
// character's approval (#2628).
export const WRITTEN_BY_THE_DATABASE = ['load.tier', 'light.burnOut', 'status.timerEnd', 'rest.taken', 'rest.applied', 'night.rested', 'night.slept', 'character.harmed', 'lodging.night', 'lifestyle.day', 'town.restNight', 'town.leave', 'character.startingCoin'];
