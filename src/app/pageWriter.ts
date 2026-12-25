// The writing of one page that saves as it is typed (the GM's Notes on a place, #1677; the same shape as the player's
// Notes, #1692): what is typed is kept here and saved on a pause, not on each key, because each save writes a log line
// and every device reads again. It lives past the sheet that shows it (`useSticky`), so a page typed and closed is still
// saved, and a save that got no answer keeps its words. One save at a time: the next one names the version the last one
// answered.

/** The pause in typing after which the page is saved. */
export const PAGE_PAUSE_MS = 2000;

/**
 * `loading` and `unread`: nothing to type on yet, or the read failed. `ready`: as it was read. `waiting`: typed, not
 * saved yet. `saved`. `failed`: the save was not taken. `changed`: written somewhere else since, so the writer chooses
 * which page stays.
 */
export type PageStatus = 'loading' | 'unread' | 'ready' | 'waiting' | 'saved' | 'failed' | 'changed';

export interface PageNow {
  status: PageStatus;
  body: string;
}

export interface StoredPage {
  body: string;
  version: number;
}

export interface PageStore {
  /** The page as stored now; null when it can't be read. */
  load: () => Promise<StoredPage | null>;
  /** Saves over `from`: the new version, 'stale' when the page changed since, null when it was not taken. */
  save: (body: string, from: StoredPage) => Promise<number | 'stale' | null>;
}

/** Says that a page was not saved, after its sheet has closed. */
export type Unsaved = (why: 'failed' | 'changed') => void;

export interface PageWriter {
  now: () => PageNow;
  subscribe: (changed: () => void) => () => void;
  /** The sheet opens: the page is read again, unless words typed here wait to be saved; those are sent. */
  open: () => void;
  type: (body: string) => void;
  /** Save now: the app goes to the background, or Try again. */
  flush: () => void;
  /**
   * The sheet closes: save now, and `tell` if a save fails from here on, since no sheet says it: 'failed', or 'changed'
   * when the page was written somewhere else since; at once when that was known already. Until the sheet opens again.
   */
  leave: (tell: Unsaved) => void;
  /** The page changed somewhere else: this one replaces it, or it is taken in this one's place. */
  keepMine: () => void;
  takeOther: () => void;
}

export function pageWriter(store: PageStore): PageWriter {
  let now: PageNow = { status: 'loading', body: '' };
  let kept: StoredPage | null = null;
  let other: StoredPage | null = null;
  let sending = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // The newest read: an older one that answers late is dropped.
  let reading = 0;
  // Set while no sheet shows the page.
  let tell: Unsaved | null = null;
  const listeners = new Set<() => void>();
  const put = (next: Partial<PageNow>) => {
    now = { ...now, ...next };
    for (const l of listeners) l();
  };
  const unsaved = (why: 'failed' | 'changed') => {
    put({ status: why });
    tell?.(why);
  };

  async function read() {
    const mine = ++reading;
    put({ status: 'loading' });
    const found = await store.load();
    if (mine !== reading) return;
    if (!found) return put({ status: 'unread' });
    kept = found;
    put({ status: 'ready', body: found.body });
  }

  async function save() {
    if (timer) clearTimeout(timer);
    timer = null;
    // The save under way sends what was typed since as it ends.
    if (sending || !kept || (now.status !== 'waiting' && now.status !== 'failed')) return;
    if (now.body === kept.body) return put({ status: 'saved' });
    sending = true;
    const sent = now.body;
    const answer = await store.save(sent, kept);
    sending = false;
    if (typeof answer === 'number') {
      kept = { body: sent, version: answer };
      if (now.body === sent) return put({ status: 'saved' });
      put({ status: 'waiting' });
      // Typed on while it was sent: the pause under way saves it, else it goes now.
      if (!timer) void save();
      return;
    }
    if (answer === null) return unsaved('failed');
    other = await store.load();
    unsaved(other ? 'changed' : 'failed');
  }

  return {
    now: () => now,
    subscribe: (changed) => {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
    open: () => {
      tell = null;
      if (sending || now.status === 'waiting' || now.status === 'failed' || now.status === 'changed') void save();
      else void read();
    },
    type: (body) => {
      // While the two pages differ the choice comes first; what is typed goes on in this one.
      put({ status: now.status === 'changed' ? 'changed' : 'waiting', body });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void save(), PAGE_PAUSE_MS);
    },
    flush: () => void save(),
    leave: (says) => {
      tell = says;
      // Not answered which page stays: nothing is saved until it is, so the sheet that closes says it now.
      if (now.status === 'changed') return says('changed');
      void save();
    },
    keepMine: () => {
      if (!other) return;
      kept = other;
      other = null;
      put({ status: 'waiting' });
      void save();
    },
    takeOther: () => {
      if (!other) return;
      kept = other;
      other = null;
      put({ status: 'saved', body: kept.body });
    },
  };
}
