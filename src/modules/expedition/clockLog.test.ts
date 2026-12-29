// The expedition module's clock and party log lines (LW6, #1521): the tests moved from src/core/events.test.ts with
// their cases (lights, the clock, the town switches, expeditions and downtime, the marching order, party groups,
// statuses and rest), checking the same things through the module's registration. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map([['company-reed', 'The Reed Cutters']]),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map([['link-river', 'River Rules']]),
  items: new Map([['line-lantern', 'Hooded lantern'], ['line-sack', 'Sack']]),
  places: new Map([['place-stash', 'Party stash']]),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'actors',
    targetId: 'actor-wren',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

describe('lights in the log (M5 step 7)', () => {
  const withLights: LogNames = { ...names, lights: new Map([['light-wren', { who: 'Wren', name: 'Rushlight' }], ['light-ash', { who: 'Ash', name: 'Reed lamp' }]]) };
  const sayL = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withLights, registry);
  const lit = { targetTable: 'character_lights', targetId: 'light-wren' };

  it('lighting, putting out, Keep lit and Refill name the light with its character', () => {
    expect(sayL(event('light.light', { ...lit, actorUserId: 'user-sam', before: { lit_at: null }, after: { lit_at: 0 } }))).toBe("You lit Wren’s rushlight.");
    expect(sayL(event('light.douse', { ...lit, before: { lit_at: 0 }, after: { lit_at: null, left_seconds: 600 } }))).toBe("Priya put out Wren’s rushlight.");
    expect(sayL(event('light.keepLit', { ...lit, before: { keep_lit: false }, after: { keep_lit: true } }))).toBe("Priya switched Keep lit on for Wren’s rushlight.");
    expect(sayL(event('light.refill', { targetTable: 'character_lights', targetId: 'light-ash', before: { lit_at: null }, after: { lit_at: 2400 } }))).toBe("Priya refilled Ash’s reed lamp.");
  });

  it("a burnout in the Simple log (the routine Next turn that caused it isn't shown) says what burnt out", () => {
    const requestId = 'request-burn';
    const used = event('light.burnOut', { targetTable: 'inventory_lines', targetId: 'line-rush', requestId, before: { qty: 2 }, after: { qty: 1 } });
    const out = event('light.burnOut', { ...lit, requestId, before: { lit_at: 0, out_at: null }, after: { lit_at: null, out_at: 3600 } });
    expect(sayL(used, out)).toBe("Wren’s rushlight burnt out.");
    const relit = event('light.burnOut', { targetTable: 'character_lights', targetId: 'light-ash', requestId, before: { lit_at: 0 }, after: { lit_at: 2400 } });
    expect(sayL(used, out, relit)).toBe("Wren’s rushlight burnt out. Keep lit lit another: Ash’s reed lamp.");
  });

  it('a time move that burnt lights out joins them to its own line: "Ran out with the clock: …" (05, Set time…)', () => {
    const requestId = 'request-set';
    const clock = event('time.set', { targetTable: 'campaign_clocks', targetId: 'clock-1', requestId, before: { seconds: 0 }, after: { seconds: 4200 } });
    const out = event('light.burnOut', { ...lit, requestId, before: { lit_at: 0, out_at: null }, after: { lit_at: null, out_at: 3600 } });
    expect(sayL(clock, out)).toBe("Priya set the clock on 1 hour 10 minutes (a correction). Ran out with the clock: Wren’s rushlight.");
    const turn = event('time.advance', { targetTable: 'campaign_clocks', targetId: 'clock-1', requestId: 'request-turn', before: { seconds: 3000 }, after: { seconds: 3600 } });
    const outToo = event('light.burnOut', { ...lit, requestId: 'request-turn', before: { lit_at: 0, out_at: null }, after: { lit_at: null, out_at: 3600 } });
    expect(sayL(turn, outToo)).toBe("Priya moved the clock on 10 minutes. Ran out with the clock: Wren’s rushlight.");
    expect(sayL(event('time.advance', { targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 0 }, after: { seconds: 600 } }))).toBe('Priya moved the clock on 10 minutes.');
  });

  // B13 (ruled 2026-11-01): the start time and the clock it moved make one line; a player who sees only the clock's
  // part still reads what it was.
  it('setting the start time says the time and that the clock moved with it', () => {
    const requestId = 'request-start';
    const setting = event('time.start', { targetTable: 'campaigns', targetId: 'campaign-1', requestId, before: { settings: {} }, after: { settings: { startTime: { hour: 7, minute: 30 } } } });
    const clock = event('time.start', { targetTable: 'campaign_clocks', targetId: 'clock-1', requestId, before: { seconds: 0 }, after: { seconds: 27000 } });
    expect(sayL(setting, clock)).toBe("Priya set the first day's start time to 07:30, and the clock with it.");
    expect(sayL(setting)).toBe("Priya set the first day's start time to 07:30.");
    expect(sayL(clock)).toBe("Priya set the first day's start time, and the clock with it.");
  });
});

describe('the town switches in the log (M5b step 6.0; sw-1 … sw-4)', () => {
  const town = { targetTable: 'campaigns', targetId: 'campaign-1' };
  const sayL = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

  it("says the GM's flips, the morning's reset, and Start downtime's", () => {
    expect(say(event('town.outDay', { ...town, before: { out_day: false }, after: { out_day: true } }))).toBe('Priya switched Out and about today on.');
    expect(say(event('town.activeNight', { ...town, before: { active_night: true }, after: { active_night: false } }))).toBe('Priya switched Active tonight off.');
    // Purpose (sm-1): when turning one half on also turned the other off, the line says both; when the other was already off, it stays as before.
    expect(say(event('town.outDay', { ...town, before: { out_day: false, active_night: true }, after: { out_day: true, active_night: false } }))).toBe('Priya switched Out and about today on, and Active tonight off.');
    expect(say(event('town.activeNight', { ...town, before: { out_day: true, active_night: false }, after: { out_day: false, active_night: true } }))).toBe('Priya switched Active tonight on, and Out and about today off.');
    expect(say(event('town.outDay', { ...town, before: { out_day: false, active_night: false }, after: { out_day: true, active_night: false } }))).toBe('Priya switched Out and about today on.');
    expect(say(event('town.reset', { ...town, before: { out_day: true, active_night: false }, after: { out_day: false } }))).toBe('Out and about ended, morning.');
    expect(say(event('town.reset', { ...town, before: { out_day: true, active_night: true }, after: { out_day: false, active_night: false } }))).toBe('Out and about and Active tonight ended, morning.');
    // M5b step 6a (dt-2): the reset rides Start downtime, its own line; End expedition says only how long it took.
    const requestId = 'request-downtime';
    const ended = event('expedition.end', { targetTable: 'expeditions', targetId: 'expedition-1', requestId: 'request-end', before: { ended_at: null }, after: { ended_at: 600, summary: { seconds: 600 } } });
    expect(sayL(ended)).toBe('Priya ended the expedition after 10 minutes.');
    const rest = event('downtime.start', { targetTable: 'character_play', targetId: 'play-1', requestId, before: { uses_spent: { Mend: 1 } }, after: { uses_spent: {} } });
    const downtime = event('downtime.start', { ...town, requestId, before: { mode: 'adventure', active_night: true }, after: { mode: 'downtime', active_night: false } });
    expect(sayL(rest, downtime)).toBe('Priya started downtime with a full rest (1 character got abilities back). Active tonight ended, downtime.');
    expect(sayL(event('downtime.start', { ...town, requestId, before: { mode: 'adventure' }, after: { mode: 'downtime' } }))).toBe('Priya started downtime with a full rest.');
  });

  // Purpose (#2251; hidden means hidden): an End at a place says the place to a reader who may read it, and to any other
  // reader the line of today's End; a Yes to In a safe place? folds in after the place.
  it('says where the expedition ended to a reader who may read the place, and nothing of it to another', () => {
    const at = { requestId: 'request-end-at' };
    const lines = [
      event('expedition.endAt', { ...at, targetTable: 'group_places', targetId: 'visit-2', before: null, after: { place_id: 'place-ferry' } }),
      event('expedition.endAt', { ...at, targetTable: 'expeditions', targetId: 'expedition-1', before: { ended_at: null }, after: { ended_at: 172800, summary: { seconds: 172800 } } }),
    ];
    const saying = (more: Partial<typeof names>) => describeEntry(groupEntries(lines)[0]!, { ...names, ...more }, registry);
    const placeNames = new Map([['place-ferry', 'Thornwick Ferry']]);
    expect(saying({ placeNames })).toBe('Priya ended the expedition at Thornwick Ferry after 2 days.');
    expect(saying({ placeNames, safeEnds: new Set(['expedition-1']) })).toBe('Priya ended the expedition at Thornwick Ferry in a safe place after 2 days.');
    expect(saying({ placeNames: new Map() })).toBe('Priya ended the expedition after 2 days.');
    // A player's device gets no line of a visit that is not shown to them.
    expect(describeEntry(groupEntries(lines.slice(1))[0]!, names, registry)).toBe('Priya ended the expedition after 2 days.');
  });

  // Purpose: a Yes to In a safe place? reads as one End line, folded in as it's read; No or no answer leaves it as it was (m8b-0 delivery 5).
  it("folds a Yes into End expedition's line, and says the answer's own Verbose line", () => {
    const ended = event('expedition.end', { targetTable: 'expeditions', targetId: 'expedition-1', requestId: 'request-end', before: { ended_at: null }, after: { ended_at: 600, summary: { seconds: 600 } } });
    const saying = (safeEnds: Set<string>) => describeEntry(groupEntries([ended])[0]!, { ...names, safeEnds }, registry);
    expect(saying(new Set(['expedition-1']))).toBe('Priya ended the expedition in a safe place after 10 minutes.');
    expect(saying(new Set(['expedition-2']))).toBe('Priya ended the expedition after 10 minutes.');
    expect(sayL(ended)).toBe('Priya ended the expedition after 10 minutes.');
    const answered = (now: boolean | null) => event('expedition.safePlace', { targetTable: 'expeditions', targetId: 'expedition-1', before: { ended_safe: null }, after: { ended_safe: now } });
    expect(sayL(answered(true))).toBe('Priya said the party ended in a safe place.');
    expect(sayL(answered(false))).toBe('Priya said the party ended somewhere not safe.');
  });

  // Purpose: Next part of day and End downtime each say what happened in the Simple log (M5b step 6a).
  it('says Next part of day and End downtime', () => {
    const clock = { targetTable: 'campaign_clocks', targetId: 'clock-1' };
    expect(say(event('time.partOfDay', { ...clock, before: { seconds: 21600 }, after: { seconds: 50400 } }))).toBe('Priya moved on to the next part of the day (8 hours).');
    expect(say(event('downtime.end', { ...town, before: { mode: 'downtime' }, after: { mode: 'adventure' } }))).toBe('Priya ended downtime.');
  });

  // Purpose: Use safe paths in Leave the dungeon is one Simple line that says what the GM did (sq-2).
  it('says Use safe paths', () => {
    expect(say(event('expedition.safePaths', { targetTable: 'expeditions', targetId: 'expedition-1', before: { safe_paths: false }, after: { safe_paths: true } }))).toBe('Priya led the party out by safe paths.');
  });
});

describe('the marching order in the log (M5 step 8)', () => {
  const order = { targetTable: 'marching_orders', targetId: 'marching-1' };
  const [wren, ash] = ['actor-wren', 'actor-ash'];

  it('every move says what it did, with the characters named', () => {
    expect(say(event('marching.set', { ...order, before: { rows: [[wren], [ash]] }, after: { rows: [[ash], [wren]] } }))).toBe('Priya moved Ash to the front.');
  });

  // Purpose (SB12): an entry from the time of rows of one to three reads as the one file: a move is named, and stepping
  // beside someone, which moves nobody in a file, is "changed the marching order".
  it('reads old rows of up to three as one file', () => {
    expect(say(event('marching.set', { ...order, before: { rows: [[wren, 'actor-moss'], [ash]] }, after: { rows: [[ash], [wren, 'actor-moss']] } }))).toBe('Priya moved Ash to the front.');
    expect(say(event('marching.set', { ...order, before: { rows: [[wren], [ash]] }, after: { rows: [[wren, ash]] } }))).toBe('Priya changed the marching order.');
  });

  it('a saved order used or saved, and the lock', () => {
    expect(say(event('marching.usePreset', { ...order, before: { rows: [[wren], [ash]], last_preset: null }, after: { rows: [[ash], [wren]], last_preset: 'Tunnel' } }))).toBe(
      'Priya put the party in the saved order “Tunnel”.',
    );
    expect(say(event('marching.savePreset', { ...order, before: { presets: [] }, after: { presets: [{ name: 'Ford', rows: [[wren]] }] } }))).toBe('Priya saved the marching order as “Ford”.');
    expect(say(event('marching.lock', { ...order, before: { locked: false }, after: { locked: true } }))).toBe('Priya locked the marching order.');
    expect(say(event('marching.lock', { ...order, before: { locked: true }, after: { locked: false } }))).toBe('Priya unlocked the marching order.');
    expect(say(event('marching.deletePreset', { ...order, before: { presets: [{ name: 'Ford', rows: [[wren]] }] }, after: { presets: [] } }))).toBe('Priya deleted the saved order “Ford”.');
  });
});

describe('party groups in the log (M5 step 8, DG14)', () => {
  const member = (id: string, before: number, after: number, requestId: string) =>
    event('party.chooseGroup', { targetTable: 'party_group_members', targetId: id, requestId, before: { group_number: before }, after: { group_number: after } });

  it('a character to a group names them and the group; a hireling going along adds nothing', () => {
    expect(say(member('actor-wren', 1, 2, 'r-split'))).toBe('Priya put Wren in Group 2.');
    expect(say(member('actor-wren', 1, 2, 'r-both'), member('actor-ash', 1, 2, 'r-both'))).toBe('Priya put Wren in Group 2.');
  });

  it('the move that leaves one group says the party is together again', () => {
    // Wren joined Ash’s group 2, the only one left, so the database put everyone back in the party.
    expect(say(member('actor-wren', 1, 2, 'r-last'), member('actor-wren', 2, 1, 'r-last'), member('actor-ash', 2, 1, 'r-last'))).toBe(
      'Priya put Wren with the others: the party is together again.',
    );
  });

  it('Join up names both groups', () => {
    const join = (id: string, before: number, after: number, requestId: string) =>
      event('party.joinUp', { targetTable: 'party_group_members', targetId: id, requestId, before: { group_number: before }, after: { group_number: after } });
    expect(say(join('actor-wren', 3, 2, 'r-join'))).toBe('Priya joined up Group 3 with Group 2.');
    expect(say(join('actor-wren', 3, 2, 'r-all'), join('actor-wren', 2, 1, 'r-all'))).toBe('Priya joined up the groups: the party is together again.');
  });
});

describe('statuses and rest in the log (M5 step 9)', () => {
  const withStatuses: LogNames = {
    ...names,
    statuses: new Map([
      ['status-wren', { who: 'Wren', name: 'Weary' }],
      ['status-ash', { who: 'Ash', name: 'Reeling' }],
    ]),
    rests: new Map([
      ['rest-wren', 'Wren'],
      ['rest-ash', 'Ash'],
    ]),
  };
  const sayS = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withStatuses, registry);
  const on = (id: string) => ({ targetTable: 'character_statuses', targetId: id });

  it('putting on, stacking, removing and stepping name the status with its character', () => {
    expect(sayS(event('status.add', { ...on('status-new'), before: null, after: { name: 'Muddy boots', actor_id: 'actor-wren' } }))).toBe('Priya put Muddy boots on Wren.');
    expect(sayS(event('status.add', { ...on('status-wren'), before: { stacks: 1 }, after: { stacks: 2 } }))).toBe('Priya put Weary on Wren on again (×2).');
    expect(sayS(event('status.remove', { ...on('status-wren'), before: { ended_at: null }, after: { ended_at: 600, end_reason: 'removed' } }))).toBe('Priya removed Weary from Wren.');
    expect(sayS(event('status.step', { ...on('status-ash'), before: { level: 0 }, after: { level: 1 } }))).toBe('Priya changed the level of Reeling on Ash.');
  });

  // Purpose (pp-17, #631): "Which ward ends?" ends one status and puts another on in one request; the log keeps one
  // line naming both.
  it('a capped effect put on in place of another is one line naming both', () => {
    const requestId = 'request-cap';
    expect(
      sayS(
        event('status.add', { ...on('status-new'), requestId, before: null, after: { name: 'Lamp ward', actor_id: 'actor-ash' } }),
        event('status.add', { ...on('status-wren'), requestId, before: { ended_at: null, ended_for: null }, after: { ended_at: 600, end_reason: 'removed', ended_for: 'status-new' } }),
      ),
    ).toBe('Priya put Lamp ward on Ash, ending Weary on Wren.');
  });

  it("the GM's time-left stepper names the status with its character, on the status or on its secret timer", () => {
    expect(sayS(event('status.setTime', { ...on('status-wren'), before: { ends_at: 1800 }, after: { ends_at: 2400 } }))).toBe('Priya changed the time left of Weary on Wren.');
    expect(sayS(event('status.setTime', { ...on('status-wren'), targetTable: 'status_secrets', before: { ends_at: 1800 }, after: { ends_at: 2400 } }))).toBe('Priya changed the time left of Weary on Wren.');
  });

  it('Push on, Rest this turn, and what a Next turn ended or rested', () => {
    const requestId = 'request-push';
    expect(
      sayS(
        event('rest.pushOn', { ...on('status-a'), requestId, before: null, after: { name: 'Weary', actor_id: 'actor-wren' } }),
        event('rest.pushOn', { ...on('status-b'), requestId, before: null, after: { name: 'Weary', actor_id: 'actor-ash' } }),
      ),
    ).toBe('Priya pushed on without rest: Weary on Wren, Weary on Ash.');
    expect(sayS(event('rest.choose', { targetTable: 'character_rests', targetId: 'rest-wren', actorUserId: 'user-sam', before: { chosen_at: null }, after: { chosen_at: 0 } }))).toBe('You chose rest for Wren.');
    const turn = 'request-turn';
    expect(
      sayS(
        event('time.advance', { targetTable: 'campaign_clocks', targetId: 'clock-1', requestId: turn, before: { seconds: 0 }, after: { seconds: 600 } }),
        event('rest.taken', { targetTable: 'character_rests', targetId: 'rest-wren', requestId: turn, before: { chosen_at: 0, rested_at: null }, after: { chosen_at: null, rested_at: 0 } }),
        event('status.timerEnd', { ...on('status-ash'), requestId: turn, before: { ended_at: null }, after: { ended_at: 600, end_reason: 'timer' } }),
      ),
    ).toBe('Priya moved the clock on 10 minutes. Ran out with the clock: Reeling on Ash. Rested: Wren.');
    // In the Simple log the routine turn isn't shown: the lines say what ended and who rested.
    expect(sayS(event('status.timerEnd', { ...on('status-ash'), before: { ended_at: null }, after: { ended_at: 600 } }))).toBe('Ended with the clock: Reeling on Ash.');
    expect(sayS(event('rest.taken', { targetTable: 'character_rests', targetId: 'rest-wren', before: { rested_at: null }, after: { rested_at: 0 } }))).toBe('Rested: Wren.');
  });

  // M5b g6 (B5): the applied rest is one line, the record: who rested, and who pushed on with the condition.
  it('a rest applied with Next turn is one line: rested, and pushed on with the stacked condition', () => {
    const turn = 'request-rest';
    const rest = (id: string, after: Record<string, unknown>, before: Record<string, unknown> = { chosen_at: 1200 }) =>
      event('rest.applied', { targetTable: 'character_rests', targetId: id, requestId: turn, before, after });
    expect(
      sayS(
        rest('rest-wren', { rested_at: 1200, chosen_at: null, period_from: 1200 }),
        rest('rest-ash', { pushed_on_at: 1200, period_from: 1200 }, { chosen_at: null }),
        event('rest.applied', { ...on('status-ash'), requestId: turn, before: { stacks: 1 }, after: { stacks: 2 } }),
      ),
    ).toBe('Rest, rested: Wren, pushed on: Ash (Reeling ×2)');
    // pp-32: the rest ending Wren's until-rest bonus hit points is an actors event in the same request; the line is the same.
    expect(
      sayS(
        rest('rest-wren', { rested_at: 1200, chosen_at: null, period_from: 1200 }),
        event('rest.applied', { targetTable: 'actors', targetId: 'actor-wren', requestId: turn, before: { bonus_hp: 3, bonus_hp_until_rest: true }, after: { bonus_hp: null, bonus_hp_until_rest: false } }),
        rest('rest-ash', { pushed_on_at: 1200, period_from: 1200 }, { chosen_at: null }),
        event('rest.applied', { ...on('status-ash'), requestId: turn, before: { stacks: 1 }, after: { stacks: 2 } }),
      ),
    ).toBe('Rest, rested: Wren, pushed on: Ash (Reeling ×2)');
    // SB11 (#1684): the row keeps only the character the GM's call was made on, so the line names no caller.
    expect(sayS(rest('rest-wren', { rested_at: 1200, chosen_at: null }, { chosen_at: 900, called_by: 'actor-wren' }), rest('rest-ash', { rested_at: 1200, chosen_at: null }))).toBe('Rest, rested: everyone');
  });

  // SC-g6-3 (ruled B, 2026-11-03; mockup b5, panel 4): the line names when the next rest falls due, as the strip counts.
  it('the applied rest names the next due turn; a line from before (no next_due) reads as it did', () => {
    const turn = 'request-rest';
    const due = { at: 3600, unit: 'turn', number: 7 };
    const rest = (id: string, after: Record<string, unknown>) => event('rest.applied', { targetTable: 'character_rests', targetId: id, requestId: turn, before: { chosen_at: 1200 }, after });
    expect(sayS(rest('rest-wren', { rested_at: 1200, chosen_at: null, next_due: due }), rest('rest-ash', { rested_at: 1200, chosen_at: null, next_due: due }))).toBe(
      'Rest, rested: everyone, next rest due turn 7',
    );
    expect(sayS(rest('rest-wren', { rested_at: 1200, chosen_at: null, next_due: null }))).toBe('Rest, rested: everyone');
    expect(sayS(rest('rest-wren', { rested_at: 1200, chosen_at: null }))).toBe('Rest, rested: everyone');
  });
});
