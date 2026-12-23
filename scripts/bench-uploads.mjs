// The Pack bench's record of the pictures an import sends (ticket #2015; docs/testing.md, The Pack bench). The app says
// only that a picture is missing, whatever the cause, so the bench listens to the browser: each picture sent to the
// `pack-files` bucket, the status and the words Storage answered with, and how long it took. A picture the pack names
// that was never sent is named too, for its cause is in the file or the browser, not the upload. It never reads what the
// request carried (its headers hold the sign-in), and cuts anything shaped like a key out of the answer.

const UPLOAD = /\/storage\/v1\/object\/pack-files\/[^/?]+\/([^/?]+)/;
/** The answer's headers worth having: how long to wait, and the numbers that find the request in Supabase's logs. */
const TELLING = ['retry-after', 'sb-request-id', 'cf-ray'];
const LONGEST = 300;

/** An answer's words on one line, with anything shaped like a key or a sign-in cut out, and no longer than needed. */
export function safeWords(text) {
  const line = String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/eyJ[\w-]+(\.[\w-]*)*/g, '[cut]')
    .replace(/sb_(publishable|secret)_[\w-]+/g, '[cut]')
    .replace(/((?:token|apikey|signature)=)[^\s"'&]+/gi, '$1[cut]')
    .trim();
  return line.length > LONGEST ? `${line.slice(0, LONGEST)}…` : line;
}

/** The answer's words, or that they couldn't be read: a body that never ends isn't waited for longer than `ms`. */
async function readWords(response, ms = 5000) {
  let timer;
  const late = new Promise((done) => {
    timer = setTimeout(() => done(''), ms);
  });
  const words = await Promise.race([response.text().catch(() => ''), late]);
  clearTimeout(timer);
  return safeWords(words) || 'an empty answer, or one that could not be read';
}

/** Listens to a browser context (or a page) from now on; `lines` says what became of each picture. */
export function watchUploads(context, now = Date.now) {
  const sent = [];
  const reading = [];
  const of = (request) => sent.find((one) => one.request === request);

  context.on('request', (request) => {
    const id = UPLOAD.exec(request.url())?.[1];
    if (id && ['POST', 'PUT'].includes(request.method())) sent.push({ request, id, at: now(), nth: sent.length + 1 });
  });
  context.on('response', (response) => {
    const one = of(response.request());
    if (!one) return;
    one.status = response.status();
    one.took = now() - one.at;
    if (one.status < 400) return;
    const headers = response.headers();
    one.headers = TELLING.filter((name) => headers[name]).map((name) => `${name} ${safeWords(headers[name])}`);
    reading.push(readWords(response).then((words) => (one.words = words)));
  });
  context.on('requestfailed', (request) => {
    const one = of(request);
    if (!one) return;
    one.took ??= now() - one.at;
    one.lost = safeWords(request.failure()?.errorText) || 'the browser gives no reason';
  });

  const went = (one) => one.status !== undefined && one.status < 400 && !one.lost;
  const became = (one) => {
    const parts = [];
    if (one.status !== undefined) parts.push(`status ${one.status}`);
    if (one.words) parts.push(one.words);
    if (one.lost) parts.push(`${one.status === undefined ? 'no answer' : 'then lost'}: ${one.lost}`);
    if (parts.length === 0) return `no answer yet when the bench looked, ${now() - one.at} ms after it was sent`;
    return [...parts, ...(one.headers ?? []), `after ${one.took} ms`].join('; ');
  };

  return {
    /**
     * What became of the pictures, a line each for those that failed. `named` is what the pack names (`readBenchFile`):
     * each picture's id, whether it is a map's, and whether the bundle holds it.
     */
    async lines(named) {
      await Promise.all(reading);
      const kept = new Set(sent.filter(went).map((one) => one.id));
      const tried = new Set(sent.map((one) => one.id));
      const maps = named.filter((picture) => picture.map).length;
      const wentIn = named.filter((picture) => kept.has(picture.id)).length;
      // One the app had to send again is in, but the bench is a fair test only when it says so (#2015).
      const again = named.filter((picture) => kept.has(picture.id) && sent.some((one) => one.id === picture.id && !went(one))).length;
      const out = [`pictures: the pack names ${named.length} (${maps} of maps, ${named.length - maps} of creatures and people); ${wentIn} went in${again > 0 ? ` (${again} only on another try)` : ''}, with ${sent.length} sent`];
      for (const one of sent.filter((each) => !went(each))) {
        out.push(`failed: ${one.id}, number ${one.nth} sent${kept.has(one.id) ? ' (it went in on another try)' : ''}: ${became(one)}`);
      }
      for (const picture of named.filter((each) => !tried.has(each.id))) {
        out.push(`never sent: ${picture.id}: ${picture.inBundle ? "it is in the .zip, so the browser couldn't open it, or the import stopped before it" : 'it is not in the .zip'}`);
      }
      return out;
    },
  };
}
