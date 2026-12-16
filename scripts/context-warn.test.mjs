// Tests for the long-conversation warning (scripts/context-warn.mjs): how the history a session carries is read from
// the end of its record, and when the warning is given. Reading the real file and stdin is not tested here.
import { describe, expect, it } from 'vitest';
import { LIMIT, carriedBy, messageFor } from './context-warn.mjs';

const reply = (usage, more = {}) => JSON.stringify({ type: 'assistant', message: { id: 'msg-1', usage }, ...more });

describe('reading the history a session carries', () => {
  it('adds new input, what was read from the cache and what was written to it, from the last reply', () => {
    const lines = [
      reply({ input_tokens: 1, cache_read_input_tokens: 10, cache_creation_input_tokens: 100, output_tokens: 9999 }),
      reply({ input_tokens: 5, cache_read_input_tokens: 120_000, cache_creation_input_tokens: 2_000, output_tokens: 50 }),
    ];
    expect(carriedBy(lines)).toBe(122_005);
  });

  it('skips a worker’s reply inside the record and takes the session’s own', () => {
    const lines = [
      reply({ cache_read_input_tokens: 180_000 }),
      reply({ cache_read_input_tokens: 20_000 }, { isSidechain: true }),
    ];
    expect(carriedBy(lines)).toBe(180_000);
  });

  it('skips a line cut in half, a user message and a reply without counts', () => {
    const lines = [
      '"usage":{"input_tokens":5}}}',
      reply({ cache_read_input_tokens: 60_000 }),
      JSON.stringify({ type: 'user', message: { content: 'the "usage" page says 40%' } }),
      JSON.stringify({ type: 'assistant', message: { id: 'msg-2' } }),
      '',
    ];
    expect(carriedBy(lines)).toBe(60_000);
  });

  it('finds nothing in a record with no reply yet', () => {
    expect(carriedBy([])).toBeNull();
    expect(carriedBy(['not json', ''])).toBeNull();
  });
});

describe('giving the warning', () => {
  it('says nothing under the limit or when nothing could be read', () => {
    expect(messageFor(LIMIT - 1)).toBe('');
    expect(messageFor(0)).toBe('');
    expect(messageFor(null)).toBe('');
  });

  it('warns from 150,000 tokens on, and says how long the conversation is', () => {
    // Purpose: a long session is told to hand over at the limit Francis chose on 16 Dec (tu-1), and not before it.
    expect(LIMIT).toBe(150_000);
    expect(messageFor(149_999)).toBe('');
    expect(messageFor(LIMIT)).toMatch(/about 150,000 tokens of history; the limit is 150,000/);
    const message = messageFor(412_300);
    expect(message).toMatch(/about 412,000 tokens/);
    expect(message).toMatch(/handover/);
    expect(message).toMatch(/fresh session/);
  });

  it('tells a worker started from a brief to finish its task and not stop', () => {
    // Purpose: a builder or reviewer is never cut off mid-task by the warning.
    const message = messageFor(LIMIT);
    expect(message).toMatch(/worker started from a brief .* carries on and finishes its task/);
    expect(message).toMatch(/does not stop, hand over or start a fresh session because of this line/);
  });

  it('tells the driver and a loop, sitting or review thread to hand over at the next stop, even mid-stage', () => {
    // Purpose: a long-lived project thread past the limit hands over at once (tu-2), so no reply re-reads 300,000 tokens.
    expect(messageFor(LIMIT)).toMatch(
      /runs a loop, a design sitting or a review thread over many steps, and the driver, bring the handover up to date at the next stop, even mid-stage, and ask for a fresh session/,
    );
  });
});
