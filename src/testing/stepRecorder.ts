// Records what one step of the Scene does, in order, at the edges that stay when its rules move (#1637, SA1 of
// docs/specs/scene-advance.md): the database's reads, the commands sent and their answers, and what the GM sees (the
// band's heading, the items waiting on his card, a refusal's pop-up, the toast). It names no function of a screen or a
// module, so the same record holds wherever the rules live.
//
// Its lines: "read <table or function>", "send <command>", "saved <command>" or "refused <command>" (the answer, as the
// app gets it), "band <heading>", "waiting <the doors' counts>", "tip <a refusal's words>", "toast <words>[Undo]". What
// one draw changes on several edges is written in the order band, waiting, tip, toast.
import { act } from '@testing-library/react';
import { EVENT_HEADER } from '../core/eventTags.ts';
import type { FakeWorld } from './fakeDb.ts';

type Method = (...args: unknown[]) => unknown;
type Query = Record<string, unknown> & { headers?: Headers; then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise<unknown> };

/** One read or command held back, or made to fail, by its name in the record ("travel_groups", "time.advance"). */
interface Gate {
  name: string;
  open: Promise<void>;
  fails: boolean;
}

export interface StepRecorder {
  /** Everything since the record began, oldest first; a test empties it (`length = 0`) to start again. */
  lines: string[];
  /** Holds back the answer of each read or command of this name asked from now on, until the function it gives back is called. */
  hold: (name: string) => () => void;
  /** The next read of this name throws, as a dropped connection does; the reads after it answer again. */
  breakNext: (name: string) => void;
  /** The lines that are not reads: what was sent, answered and shown. */
  shown: () => string[];
  /** The names read before this line of the record (all of them with no line), each once, in order. */
  readsBefore: (line?: string) => string[];
  /** The names read after this line of the record, each once, in order. */
  readsAfter: (line: string) => string[];
  /** Waits until nothing new has been written for a moment: the step, and the Scene's reads after it, have ended. */
  quiet: () => Promise<void>;
}

/**
 * How long nothing must happen to count as the end (ms): over the log's own wait before it reads again (400), and over
 * the 600 after which the ways on are read ahead (`TRAVEL_QUIET`, travelAhead.ts): under it, that read fell into the next step's record
 * on a slow machine.
 */
const QUIET = 700;

/** A write made on a table (not through a database function): a command's own, by its header. */
const WRITES = ['insert', 'update', 'upsert', 'delete'];

/** The command's name in a request's header (src/core/eventTags.ts). */
const commandIn = (header: string): string => (JSON.parse(atob(header)) as { type: string }).type;

/** Whether the stand-in itself makes this request (its own reads are no request of the app's): by the nearest frame. */
function madeByStandIn(): boolean {
  const frames = (new Error().stack ?? '').split('\n').slice(1);
  const nearest = frames.find((f) => !f.includes('stepRecorder.ts'));
  return !!nearest && /testing\/fakeDb(\.ts|\/)/.test(nearest);
}

const words = (element: Element | null | undefined) => (element?.textContent ?? '').trim();

const EDGES = ['band', 'waiting', 'tip', 'toast'] as const;

/** What the GM sees now, for each edge. */
function screenNow(): Record<(typeof EDGES)[number], string> {
  const band = document.querySelector('section[aria-label="Time"]');
  const doors = [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? '').filter((l) => /^(Urgent|Notices), \d+ waiting$/.test(l));
  const toast = document.querySelector('.toast');
  const detail = words(toast?.querySelector('.toast__detail'));
  const undo = [...(toast?.querySelectorAll('button') ?? [])].some((b) => words(b) === 'Undo');
  return {
    band: words(band?.querySelector('h1, h2, h3')),
    waiting: doors.join(', '),
    tip: words(document.querySelector('.button-tip__title')),
    toast: toast ? `${words(toast.querySelector('.toast__text'))}${detail ? ` / ${detail}` : ''}${undo ? ' [Undo]' : ''}` : '',
  };
}

const heldToasts = new WeakSet<Element>();

/**
 * Holds each new toast as focus on it does, so none goes by itself after its 3 seconds: a slow machine would then write
 * "toast none" where a fast one doesn't. A tap elsewhere, its Undo and the next toast still take it down.
 */
function holdToast(): void {
  const toast = document.querySelector('.toast');
  if (!toast || heldToasts.has(toast)) return;
  heldToasts.add(toast);
  toast.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
}

/** The page's one watcher: a new record ends the last one's. */
let watching: MutationObserver | null = null;

/** Starts the record on this world and the page as it stands: only what changes from now on is written. */
export function recordStep(world: FakeWorld): StepRecorder {
  const lines: string[] = [];
  const gates = new Set<Gate>();
  const db = world.db as unknown as { from: (table: string) => Query; rpc: (name: string, args?: unknown) => Query };
  const real = { from: db.from, rpc: db.rpc };

  /** Writes the request as it is sent and, for a command, its answer; `commandOf` gives its command (null: a read). */
  const watched = (query: Query, name: string, commandOf: () => string | null): Query => {
    const then = query.then.bind(query);
    query.then = (done, fail) => {
      const command = commandOf();
      lines.push(command ? `send ${command}` : `read ${name}`);
      const gate = [...gates].find((g) => g.name === (command ?? name));
      if (gate?.fails) gates.delete(gate);
      const answer = async () => {
        if (gate?.fails) throw new Error('Failed to fetch');
        const given = (await new Promise<unknown>((resolve, reject) => void then(resolve, reject))) as { error?: unknown };
        await gate?.open;
        if (command) lines.push(`${given.error ? 'refused' : 'saved'} ${command}`);
        return given;
      };
      return answer().then(done, fail);
    };
    return query;
  };

  db.from = (table) => {
    const query = real.from.call(world.db, table);
    if (madeByStandIn()) return query;
    let writes = false;
    for (const name of WRITES) {
      const write = query[name] as Method;
      query[name] = (...args: unknown[]) => {
        writes = true;
        return write.apply(query, args);
      };
    }
    return watched(query, table, () => {
      const header = query.headers?.get(EVENT_HEADER);
      return writes && header ? commandIn(header) : null;
    });
  };
  db.rpc = (name, args) => {
    const call = real.rpc.call(world.db, name, args);
    if (madeByStandIn()) return call;
    let command: string | null = null;
    const setHeader = call.setHeader as Method;
    call.setHeader = (header: string, value: string) => {
      command = commandIn(value);
      return setHeader.call(call, header, value);
    };
    return watched(call, name, () => command);
  };

  let last = screenNow();
  watching?.disconnect();
  watching = new MutationObserver(() => {
    const now = screenNow();
    holdToast();
    for (const edge of EDGES) {
      if (now[edge] !== last[edge]) lines.push(`${edge} ${now[edge] || 'none'}`);
    }
    last = now;
  });
  watching.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });

  const gate = (name: string, fails: boolean) => {
    let open = () => {};
    const made: Gate = { name, fails, open: new Promise<void>((resolve) => (open = resolve)) };
    gates.add(made);
    return () => {
      gates.delete(made);
      open();
    };
  };
  const at = (line: string) => {
    const found = lines.indexOf(line);
    if (found < 0) throw new Error(`The record has no line "${line}"`);
    return found;
  };
  const readsIn = (part: string[]) => [...new Set(part.filter((l) => l.startsWith('read ')).map((l) => l.slice('read '.length)))];

  return {
    lines,
    hold: (name) => gate(name, false),
    breakNext: (name) => void gate(name, true),
    shown: () => lines.filter((l) => !l.startsWith('read ')),
    readsBefore: (line) => readsIn(line === undefined ? lines : lines.slice(0, at(line))),
    readsAfter: (line) => readsIn(lines.slice(at(line) + 1)),
    quiet: () =>
      act(async () => {
        for (let seen = -1; seen !== lines.length; ) {
          seen = lines.length;
          await new Promise((done) => setTimeout(done, QUIET));
        }
      }),
  };
}
