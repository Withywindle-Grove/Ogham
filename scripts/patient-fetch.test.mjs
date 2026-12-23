// A script that seeds a campaign writes faster than one person may (#1606): it waits and sends the refused write again.
// Purposes, one sentence each:
//   - A data request refused with 429 is sent again after a wait, and its answer is the one that went through.
//   - Another refusal, or a 429 from sign-in, comes back at once.
//   - It gives up in the end, with the refusal.
import { describe, expect, it } from 'vitest';
import { patientFetch } from './patient-fetch.mjs';

const DATA = 'http://127.0.0.1:54321/rest/v1/notes';

/** A server that answers with these statuses in order (the last one again and again), and what was asked of it. */
function server(...statuses) {
  const asked = [];
  const waits = [];
  const send = async (input, init) => {
    asked.push([input, init]);
    return new Response(null, { status: statuses[Math.min(asked.length, statuses.length) - 1] });
  };
  return { asked, waits, fetch: patientFetch(send, async (ms) => waits.push(ms)) };
}

describe('patientFetch', () => {
  it('#1606:sends a data request refused with 429 again, after a wait, until it goes through', async () => {
    const s = server(429, 429, 201);
    const init = { method: 'POST', body: '{}' };
    expect((await s.fetch(DATA, init)).status).toBe(201);
    expect(s.asked).toEqual([[DATA, init], [DATA, init], [DATA, init]]);
    expect(s.waits).toHaveLength(2);
  });

  it('#1606:gives another refusal, or a 429 from sign-in, back at once', async () => {
    const refused = server(403);
    expect((await refused.fetch(DATA)).status).toBe(403);
    const signIn = server(429);
    expect((await signIn.fetch('http://127.0.0.1:54321/auth/v1/token')).status).toBe(429);
    expect([refused.asked, signIn.asked].map((a) => a.length)).toEqual([1, 1]);
  });

  it('#1606:gives up with the refusal after two minutes of waits', async () => {
    const s = server(429);
    expect((await s.fetch(DATA)).status).toBe(429);
    expect(s.waits.reduce((a, b) => a + b, 0)).toBe(120_000);
  });
});
