// The log's record, the level-up loop's rows (spec log-words-trial, LW1): one row for each kind the level-up loop adds
// (party XP, the share-out, the GM's XP and levels), whose sentences its modules now give (`describe` on each command:
// partyXp.ts, levelUpData.ts), read through the app's registry. Each sentence is copied as describeEntry read it, never
// edited to pass. Invented names only (hard rule 2).
import { bySam, event, gmReads, playerReads, type LogRecordRow } from './logRecordParts.ts';
import type { LogEvent, LogNames } from '../core/events.ts';

const row = (label: string, names: LogNames, sentence: string, ...events: LogEvent[]): LogRecordRow => ({ label, names, sentence, events });

const fiat = { fiat: true, reason: 'For the bridge at Fenwick' };

export const LOG_RECORD: LogRecordRow[] = [
  // Party XP.
  row('xp.addToParty', gmReads, 'Sam added 1,200 XP to party XP (Bog lurker).',
    event('xp.addToParty', 'party_xp_lines', 'xp-line-1', null, { amount: 1200, what: 'Bog lurker' }, bySam)),
  row('xp.editPartyLine', playerReads, 'Priya changed a line of party XP to 300 XP (Silver at the mill).',
    event('xp.editPartyLine', 'party_xp_lines', 'xp-line-1', { amount: 200, what: 'Silver' }, { amount: 300, what: 'Silver at the mill' })),
  row('xp.removePartyLine', gmReads, 'You took a line out of party XP.',
    event('xp.removePartyLine', 'party_xp_lines', 'xp-line-1', { amount: 300, what: 'Silver at the mill' }, null)),

  // The share-out.
  row('xp.shareOut', playerReads, 'Priya shared out party XP (Wren +600, Moss +450 kept past the one-level limit).',
    event('xp.shareOut', 'xp_shares', 'share-wren', null, { actor_id: 'actor-wren', given: 600, parts: null }),
    event('xp.shareOut', 'xp_shares', 'share-moss', null, { actor_id: 'actor-moss', given: 450, parts: { capKept: 150 } })),

  // The GM's exception: XP and a level.
  row('xp.give', gmReads, 'You gave XP (Wren +250).',
    event('xp.give', 'actors', 'actor-wren', { classes: [{ xp: 1000 }] }, { classes: [{ xp: 1250 }] }, fiat)),
  row('level.give', playerReads, 'Priya gave Sedge level 3.',
    event('level.give', 'given_levels', 'given-1', null, { actor_id: 'actor-sedge', level: 3 }, fiat)),

  // A roll for a level taken before (#2569).
  row('level.rollEarlier', playerReads, 'Wren made the roll for level 2.',
    event('level.rollEarlier', 'earlier_rolls', 'earlier-1', null, { actor_id: 'actor-wren', kind: 'growth', level: 2 })),
];

/**
 * xp.give's other branch, XP into party XP (LU6, lu-29): a second row of one label, so it stays out of LOG_RECORD
 * (one row a label) and logRecordReads.test.ts reads it on its own.
 */
export const XP_GIVE_INTO_PARTY: LogRecordRow = row('xp.give', gmReads, 'You gave 250 XP into party XP.',
  event('xp.give', 'party_xp_lines', 'xp-line-2', null, { amount: 250, what: 'For the bridge at Fenwick' }, fiat));
