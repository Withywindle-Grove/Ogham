// The requests module's log lines (LW11, #1526; spec log-words-rest, "LW6 to LW11"): one check for each sentence of
// the request, lodging and Ask for… cases that no test read before the move, written as each read at the ticket's
// base (core's describeEntry), so the move is proved word for word. Read through the module's registration, as the
// app reads them. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerRequests } from './index.ts';

const registry = createRegistry();
registerRequests(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map([['actor-wren', 'Wren']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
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
    targetTable: 'requests',
    targetId: `request-row-${seq}`,
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-11-03T18:30:00Z',
    ...extra,
  };
}
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);
/** Several events of one action (one request id). */
const together = (...events: LogEvent[]) => events.map((e) => ({ ...e, requestId: 'request-one' }));

describe('a lodging picked', () => {
  // Purpose: a lodging with no cost in words reads without the cost.
  it('with no cost, names the lodging and the character alone', () => {
    expect(say(event('town.stay', { after: { text: 'Staying at the Heron Inn', actor_id: 'actor-wren', cost_text: '' } }))).toBe(
      'Priya chose to stay at the Heron Inn for Wren.',
    );
  });

  // Purpose: a lodging row with no words reads "chose a lodging".
  it('with no words, reads “chose a lodging”', () => {
    expect(say(event('town.stay', { after: { actor_id: 'actor-wren' } }))).toBe('Priya chose a lodging for Wren.');
  });
});

describe('Ask for…', () => {
  // Purpose: an ask the day's stock does not decide reads as sent to the GM.
  it('not answered from the stock, reads as sent to the GM', () => {
    expect(say(event('town.askFor', { after: { text: 'a coil of rope', actor_id: 'actor-wren', status: 'waiting' } }))).toBe(
      'Priya asked for Wren: “a coil of rope”, sent to the GM.',
    );
  });

  // Purpose: an ask the day's stock answers "Not here" says so, from today's stock.
  it('answered Not here from the stock, says so', () => {
    expect(say(event('town.askFor', { after: { text: 'a lantern', actor_id: 'actor-wren', status: 'answered', answer: { kind: 'buy', result: 'notHere' } } }))).toBe(
      "Priya asked for Wren: “a lantern”, Not here (today's stock).",
    );
  });
});

describe('a reply to a priced answer', () => {
  // Purpose: a sale accepted names the offer's price and the thing sold.
  it('an offer accepted, with its price', () => {
    expect(say(event('request.reply', { before: { reply: null }, after: { reply: 'accept', kind: 'sell', text: 'Otter pelt', answer: { kind: 'offer', price: '2 herons' } } }))).toBe(
      'Priya accepted the offer for 2 herons: “Otter pelt”.',
    );
  });

  // Purpose: a sale declined names no price.
  it('an offer declined', () => {
    expect(say(event('request.reply', { before: { reply: null }, after: { reply: 'decline', kind: 'sell', text: 'Otter pelt', answer: { kind: 'offer', price: '2 herons' } } }))).toBe(
      'Priya declined the offer: “Otter pelt”.',
    );
  });

  // Purpose: a purchase left reads "left it".
  it('a purchase left', () => {
    expect(say(event('request.reply', { before: { reply: null }, after: { reply: 'decline', kind: 'buy', text: 'A lantern', answer: { kind: 'buy', price: '5 herons' } } }))).toBe(
      'Priya left it: “A lantern”.',
    );
  });
});

describe("the GM's answer to a request", () => {
  // Purpose: an escape roll's way out reads "out safely" or "lost below", by the character's name.
  it('an escape answered: out safely, or lost below', () => {
    expect(say(event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', answer: { kind: 'escape', out: true } } }))).toBe(
      'Priya sent Wren the way out: out safely.',
    );
    expect(say(event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', answer: { kind: 'escape', out: false } } }))).toBe(
      'Priya sent Wren the way out: lost below.',
    );
  });

  // Purpose: an answer with no character on it names the party.
  it('an escape answered with no character names the party', () => {
    expect(say(event('request.answer', { before: { status: 'open' }, after: { answer: { kind: 'escape', out: true } } }))).toBe(
      'Priya sent the party the way out: out safely.',
    );
  });

  // Purpose: a buying answer reads In stock or Priced with its price, or Not here with none.
  it('a buying answer: In stock, Priced, Not here', () => {
    const buy = (answer: Record<string, unknown>) =>
      say(event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', text: 'A lantern', answer: { kind: 'buy', ...answer } } }));
    expect(buy({ result: 'inStock', price: '5 herons' })).toBe('Priya answered Wren “A lantern”: In stock, 5 herons.');
    expect(buy({ result: 'priced', price: '3 herons' })).toBe('Priya answered Wren “A lantern”: Priced, 3 herons.');
    expect(buy({ result: 'notHere' })).toBe('Priya answered Wren “A lantern”: Not here.');
  });

  // Purpose: an offer for a thing to sell names the price and the thing.
  it('an offer to buy what a character sells', () => {
    expect(say(event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', text: 'Otter pelt', answer: { kind: 'offer', price: '2 herons' } } }))).toBe(
      'Priya offered Wren 2 herons for “Otter pelt”.',
    );
  });

  // Purpose: a No keeps the GM's note; one turn and one point read in the singular.
  it('a No with a note, and a Yes of one turn and one point', () => {
    expect(say(event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', kind: 'describe', answer: { kind: 'yesNo', yes: false, note: ' Too dark ' } } }))).toBe(
      'Priya answered Wren: No, Too dark.',
    );
    const [req, row] = together(
      event('request.answer', { before: { status: 'open' }, after: { actor_id: 'actor-wren', kind: 'secretActivity', text: 'Scout ahead', answer: { kind: 'yesNo', yes: true, turns: 1 } } }),
      event('request.answer', { targetTable: 'travel_groups', targetId: 'group-1', before: { group_number: 1, spent: 2 }, after: { group_number: 1, spent: 3 } }),
    );
    expect(say(req!, row!)).toBe('Priya answered Wren Scout ahead: Yes, 1 turn, 1 point.');
  });
});

describe('escape rolls asked for', () => {
  // Purpose: one escape roll asked for reads in the singular.
  it('one roll reads “an escape roll”', () => {
    expect(say(event('request.ask', { after: { actor_id: 'actor-wren', kind: 'escape' } }))).toBe('Priya asked for an escape roll.');
  });
});
