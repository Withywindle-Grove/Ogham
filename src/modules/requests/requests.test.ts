// Requests (M5 step 12): the escape roll's prompt and total, pure. Invented rules only.
import { describe, expect, it } from 'vitest';
import type { RolledExit } from '../expedition/dungeonExit.ts';
import { moveOnPromptOf, readMoveOnPrompt } from './moveOnAsk.ts';
import { escapePromptOf, escapeTotal, mine, readEscapePrompt, readSecretActivityPrompt, REQUEST_KINDS, type Request } from './requests.ts';

const rule: RolledExit = {
  roll: { save: 'nerve' },
  modifiers: [{ id: 'map', name: 'Has a map', value: 2 }],
  depth: { per: 1, value: -1 },
  onFailTable: 'lost-below',
  safePaths: 'Follow the chalk marks back.',
  who: 'each',
};

describe('the escape roll prompt', () => {
  it("carries only what the player needs: never the pack's doom table or safe paths (hidden means hidden)", () => {
    const prompt = escapePromptOf(rule, 2);
    expect(prompt).toEqual({ roll: { save: 'nerve' }, modifiers: [{ id: 'map', name: 'Has a map', value: 2 }], depth: -2, levelsDown: 2 });
    expect(Object.keys(prompt)).not.toContain('onFailTable');
    expect(JSON.stringify(prompt)).not.toContain('lost-below');
    expect(JSON.stringify(prompt)).not.toContain('chalk');
  });

  it('reads back from the stored row, and the total counts the switches on and the depth', () => {
    const read = readEscapePrompt(escapePromptOf(rule, 1) as unknown as Record<string, unknown>)!;
    expect(escapeTotal(read, { roll: 14, on: ['map'] })).toEqual({ total: 15, parts: ['+2 (Has a map)', '−1 (1 level below the first)'] });
    expect(escapeTotal(read, { roll: 14, on: [] }).total).toBe(13);
  });
});

describe('reading a secret activity prompt', () => {
  // Purpose: a full prompt reads back as it was sent.
  it('reads a full prompt', () => {
    expect(readSecretActivityPrompt({ activityId: 'scout', group: 2, actorIds: ['reed', 'sam'], spend: 3 })).toEqual({ activityId: 'scout', group: 2, actorIds: ['reed', 'sam'], spend: 3 });
  });

  // Purpose: a prompt that doesn't say which activity it is for can't be a secret activity.
  it('a prompt without an activity id is null', () => {
    expect(readSecretActivityPrompt({ group: 1, spend: 2 })).toBeNull();
    expect(readSecretActivityPrompt({ activityId: '', spend: 2 })).toBeNull();
  });

  // Purpose: odd values are made safe: 'all' stays, a bad spend is 0, the group defaults to 1, non-text actor ids are dropped.
  it("keeps 'all', zeroes a bad spend, defaults the group and drops non-text actor ids", () => {
    expect(readSecretActivityPrompt({ activityId: 'scout', spend: 'all' })?.spend).toBe('all');
    expect(readSecretActivityPrompt({ activityId: 'scout', spend: -4 })?.spend).toBe(0);
    expect(readSecretActivityPrompt({ activityId: 'scout' })?.spend).toBe(0);
    expect(readSecretActivityPrompt({ activityId: 'scout' })?.group).toBe(1);
    expect(readSecretActivityPrompt({ activityId: 'scout', actorIds: ['reed', 7, null] })?.actorIds).toEqual(['reed']);
  });
});

// A request with no player shows as the party's only when it has no character either (as the database reads it,
// 20261125150000_account_deletion_orphaned_requests_stay_hidden.sql): the GM's question to a player whose account was
// deleted stays the GM's.
describe("a player's own requests and the party's", () => {
  const ask = (id: string, extra: Partial<Request>): Request => ({
    id, campaignId: 'c', expeditionId: null, group: null, requesterId: null, actorId: null, kind: 'escapeRoll', direction: 'gmAsks',
    text: '', costText: '', prompt: {}, entry: null, status: 'waiting', answerKind: 'yesNo', answer: null, answeredAt: null,
    reply: null, createdAt: '', version: 1, ...extra,
  });

  it("shows the party's request (no player, no character) to every player", () => {
    expect(mine([ask('party', {})], 'u-bryn').map((r) => r.id)).toEqual(['party']);
  });

  it("doesn't show another player a question whose player was deleted (no player, but a character)", () => {
    expect(mine([ask('orphan', { actorId: 'wren', kind: 'askGm' })], 'u-bryn')).toEqual([]);
  });
});

// The caller's ask (sl-1; scene-loop SC1, #909): a request kind of its own, whose prompt holds only what the player's
// ways list holds.
describe("the caller's ask to move on", () => {
  const tapped = { to: 'route-sunken-mill', place: '3. Unexplored', way: 'route-sunken-mill:boat', word: 'Rowing', time: '2 turns', by: 'boat' };

  // Purpose: moveOn is one of the closed list of request kinds, so a stored ask reads back as one.
  it('is in the closed list of request kinds', () => {
    expect(REQUEST_KINDS).toContain('moveOn');
  });

  // Purpose: the prompt carries the six fields the player read and nothing else, even when handed a wider object
  // (hidden means hidden: a lock, the pack's ids or the GM's notes never ride along).
  it('keeps only what the player read', () => {
    const wider = { ...tapped, lock: 'the strongroom door', gmNote: 'A trap waits.' };
    expect(moveOnPromptOf(wider)).toEqual(tapped);
    expect(JSON.stringify(moveOnPromptOf(wider))).not.toContain('strongroom');
  });

  // Purpose: a stored prompt reads back whole, and one without the far end or the way is no ask.
  it('reads back, and needs the far end and the way', () => {
    expect(readMoveOnPrompt({ ...tapped })).toEqual(tapped);
    expect(readMoveOnPrompt({ ...tapped, to: '' })).toBeNull();
    expect(readMoveOnPrompt({ place: '3. Unexplored' })).toBeNull();
    expect(readMoveOnPrompt({ ...tapped, time: 7 })?.time).toBe('');
  });

  // Purpose: once the GM moves the party the caller's ask disappears from the caller's requests (stories 11, 12),
  // whether the GM answered it Yes or No; while it waits it stays.
  it("leaves the caller's requests once answered, and stays while it waits", () => {
    const base: Request = {
      id: 'ask-1', campaignId: 'c', expeditionId: null, group: 1, requesterId: 'u-wenna', actorId: 'wenna', kind: 'moveOn', direction: 'playerAsks',
      text: '3. Unexplored', costText: '', prompt: tapped, entry: null, status: 'waiting', answerKind: 'yesNo', answer: null, answeredAt: null,
      reply: null, createdAt: '', version: 1,
    };
    const yes: Request = { ...base, id: 'ask-2', status: 'answered', answer: { kind: 'yesNo', yes: true, turns: 0, note: '' } };
    const no: Request = { ...base, id: 'ask-3', status: 'answered', answer: { kind: 'yesNo', yes: false, turns: 0, note: '' } };
    expect(mine([base, yes, no], 'u-wenna').map((r) => r.id)).toEqual(['ask-1']);
  });
});
