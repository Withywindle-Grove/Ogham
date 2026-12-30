// The `fetch` of a script that writes as a signed-in person faster than the database's write limit allows (120 a minute;
// 20261225070000_db_1606_write_limit.sql). A write refused with 429 did nothing, so the same request is sent again after
// a wait, until the minute has room.

const WAIT_MS = 5_000;
/** Two minutes of waits: a minute always has room again by then. */
const TRIES = 25;

/** @param {typeof fetch} send @param {(ms: number) => Promise<unknown>} wait @returns {typeof fetch} */
export function patientFetch(send = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms))) {
  return async (input, init) => {
    for (let attempt = 1; ; attempt += 1) {
      const answer = await send(input, init);
      const isData = String(input instanceof Request ? input.url : input).includes('/rest/v1/');
      if (answer.status !== 429 || !isData || attempt >= TRIES) return answer;
      await wait(WAIT_MS);
    }
  };
}
