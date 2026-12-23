// Tests for the Pack bench's record of the pictures an import sends (scripts/bench-uploads.mjs; ticket #2015). Invented
// ids and answers only; the browser is a stand-in that says what Playwright's would. A real browser's requests are tried
// in tests/layout/bench.spec.ts.
import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { safeWords, watchUploads } from './bench-uploads.mjs';

const AT = 'https://inventedtestref.supabase.co/storage/v1/object/pack-files/11111111-2222-3333-4444-555555555555';
const map = (id, inBundle = true) => ({ id, map: true, inBundle });
const art = (id, inBundle = true) => ({ id, map: false, inBundle });

/** A browser that sends pictures one after another, each taking 250 ms. */
function browser() {
  const context = new EventEmitter();
  let clock = 0;
  const uploads = watchUploads(context, () => clock);
  const send = (id, method = 'POST', url = `${AT}/${id}`) => {
    const request = {
      url: () => url,
      method: () => method,
      failure: () => ({ errorText: request.why }),
      headers: () => {
        throw new Error('the request was asked for its headers');
      },
    };
    context.emit('request', request);
    clock += 250;
    return request;
  };
  const answer = (request, status, words = '', headers = {}) =>
    context.emit('response', { request: () => request, status: () => status, headers: () => headers, text: async () => words });
  const lose = (request, why) => {
    request.why = why;
    context.emit('requestfailed', request);
  };
  return { uploads, send, answer, lose };
}

describe("the record of an import's pictures", () => {
  // Purpose: when every picture went in, one line says so, and maps are told from creatures and people.
  it('counts the pictures that went in', async () => {
    const { uploads, send, answer } = browser();
    answer(send('map-reeds'), 200);
    answer(send('art-heron'), 200);
    expect(await uploads.lines([map('map-reeds'), art('art-heron')])).toEqual(['pictures: the pack names 2 (1 of maps, 1 of creatures and people); 2 went in, with 2 sent']);
  });

  // Purpose: a refused picture is named with its status, Storage's own words, the wait it asks for and the time it took.
  it('says the status and the answer of a failed upload', async () => {
    const { uploads, send, answer } = browser();
    answer(send('map-reeds'), 200);
    answer(send('map-jetty'), 429, '{"statusCode":"429",\n "message":"too many requests"}', { 'retry-after': '2', 'sb-request-id': 'r-1', 'set-cookie': 'private' });
    const lines = await uploads.lines([map('map-reeds'), map('map-jetty')]);
    expect(lines[1]).toBe('failed: map-jetty, number 2 sent: status 429; {"statusCode":"429", "message":"too many requests"}; retry-after 2; sb-request-id r-1; after 250 ms');
    expect(lines).toHaveLength(2);
  });

  // Purpose: a creature's picture that fails is named too: the app counts it nowhere a person can see.
  it("names a creature's failed picture", async () => {
    const { uploads, send, answer } = browser();
    answer(send('art-heron'), 500, 'Internal Server Error');
    expect((await uploads.lines([art('art-heron')])).at(-1)).toMatch(/^failed: art-heron, .*status 500; Internal Server Error/);
  });

  // Purpose: a picture that got no answer is told apart from a refused one, with the browser's reason.
  it('says when no answer came', async () => {
    const { uploads, send, lose } = browser();
    lose(send('map-reeds'), 'The network connection was lost.');
    expect((await uploads.lines([map('map-reeds')])).at(-1)).toBe('failed: map-reeds, number 1 sent: no answer: The network connection was lost.; after 250 ms');
  });

  // Purpose: an answer the browser then drops (one with no cross-site header) keeps its status, and is no success.
  it('keeps the status of an answer that was then lost', async () => {
    const { uploads, send, answer, lose } = browser();
    const request = send('map-reeds');
    answer(request, 200);
    lose(request, 'blocked');
    const lines = await uploads.lines([map('map-reeds')]);
    expect(lines[0]).toContain('0 went in, with 1 sent');
    expect(lines[1]).toContain('status 200; then lost: blocked');
  });

  // Purpose: a picture still on its way when the bench looks is said to be so, not left out.
  it('names a picture still on its way', async () => {
    const { uploads, send } = browser();
    send('map-reeds');
    expect((await uploads.lines([map('map-reeds')])).at(-1)).toContain('no answer yet when the bench looked, 250 ms after it was sent');
  });

  // Purpose: a picture never sent is named with why it can't have been the upload: not in the .zip, or not opened.
  it('names a picture that was never sent', async () => {
    const { uploads } = browser();
    const lines = await uploads.lines([map('map-reeds'), art('art-heron', false)]);
    expect(lines[1]).toMatch(/^never sent: map-reeds: it is in the \.zip/);
    expect(lines[2]).toBe('never sent: art-heron: it is not in the .zip');
  });

  // Purpose: a picture that failed and then went in on another try counts as in, the first line says it needed one, and
  // its first failure is still told.
  it('tells a failure that a second try put right', async () => {
    const { uploads, send, answer } = browser();
    answer(send('map-reeds'), 503, 'SlowDown');
    answer(send('map-reeds'), 200);
    const lines = await uploads.lines([map('map-reeds')]);
    expect(lines[0]).toContain('1 went in (1 only on another try), with 2 sent');
    expect(lines[1]).toMatch(/^failed: map-reeds, number 1 sent \(it went in on another try\): status 503/);
  });

  // Purpose: other traffic (a read of a picture, the list of them, another bucket) is not counted as a picture sent.
  it('leaves other requests out', async () => {
    const { uploads, send, answer } = browser();
    answer(send('map-reeds', 'GET'), 400);
    answer(send('x', 'POST', 'https://inventedtestref.supabase.co/storage/v1/object/list/pack-files'), 400);
    answer(send('x', 'POST', 'https://inventedtestref.supabase.co/storage/v1/object/campaign-files/a/b'), 400);
    expect((await uploads.lines([]))[0]).toContain('with 0 sent');
  });
});

describe('the words of an answer', () => {
  // Purpose: anything shaped like a sign-in or a key is cut out before it can be printed.
  it('cuts keys and sign-ins out', () => {
    const words = safeWords('bad eyJhbGciOi.eyJzdWIi.c2ln at /x?token=abc123&y=1 with sb_secret_invented and sb_publishable_invented');
    expect(words).toBe('bad [cut] at /x?token=[cut]&y=1 with [cut] and [cut]');
  });

  // Purpose: a long answer (a gateway's whole page) is cut to one short line.
  it('keeps to one short line', () => {
    expect(safeWords('<html>\n'.repeat(200)).length).toBeLessThanOrEqual(301);
    expect(safeWords('a\n  b')).toBe('a b');
  });
});
