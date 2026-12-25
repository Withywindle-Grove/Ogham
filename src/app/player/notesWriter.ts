// The writing of a player's Notes (scene-build SB14 "Notes", scn-3; #1692): what is typed is kept here and saved on a
// pause, not on each key, because each save writes a log line with the whole page and every device reads again. It lives
// past the sheet that shows it (`useSticky`), so a page typed and closed is still saved, and a save that got no answer
// keeps its words. One save at a time: the next one names the version the last one answered.
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadPlayerNotes, writePlayerNotes, type PlayerNotes } from '../../modules/expedition/playerNotes.ts';
import type { Unsaved } from '../pageWriter.ts';
import { registry } from '../services.ts';

/** The pause in typing after which the page is saved. */
export const NOTES_PAUSE_MS = 2000;

/** The most a page holds, as the database takes it. */
export const NOTES_FULL = 20000;

/**
 * `loading` and `unread`: nothing to type on yet, or the read failed. `ready`: as it was read. `waiting`: typed, not
 * saved yet. `saved`. `failed`: the save got no answer. `changed`: written on another device since, so the player
 * chooses which page stays.
 */
export type NotesStatus = 'loading' | 'unread' | 'ready' | 'waiting' | 'saved' | 'failed' | 'changed';

export interface NotesNow {
  status: NotesStatus;
  body: string;
}

export interface NotesWriter {
  now: () => NotesNow;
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
  /** The page changed on another device: this one replaces it, or it is taken in this one's place. */
  keepMine: () => void;
  takeOther: () => void;
}

export function notesWriter(db: Db, user: CurrentUser, campaignId: string): NotesWriter {
  let now: NotesNow = { status: 'loading', body: '' };
  let kept: PlayerNotes = { body: '', version: null };
  let other: PlayerNotes | null = null;
  let sending = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // The newest read: an older one that answers late is dropped.
  let reading = 0;
  // Set while no sheet shows the page.
  let tell: Unsaved | null = null;
  const listeners = new Set<() => void>();
  const put = (next: Partial<NotesNow>) => {
    now = { ...now, ...next };
    for (const l of listeners) l();
  };
  const notSaved = (why: 'failed' | 'changed') => {
    put({ status: why });
    tell?.(why);
  };
  const unsaved = () => now.status === 'waiting' || now.status === 'failed' || now.status === 'changed';

  async function read() {
    const mine = ++reading;
    put({ status: 'loading' });
    const found = await loadPlayerNotes(db, campaignId, user.id);
    if (mine !== reading) return;
    if (!found) return put({ status: 'unread' });
    kept = found;
    put({ status: 'ready', body: found.body });
  }

  async function save() {
    if (timer) clearTimeout(timer);
    timer = null;
    // The save under way sends what was typed since as it ends.
    if (sending || (now.status !== 'waiting' && now.status !== 'failed')) return;
    if (now.body === kept.body) return put({ status: 'saved' });
    sending = true;
    const sent = now.body;
    const result = await runCommand(registry, db, user, writePlayerNotes, { campaignId, body: sent, version: kept.version });
    sending = false;
    if (result.ok) {
      kept = { body: sent, version: result.value.version };
      if (now.body === sent) return put({ status: 'saved' });
      put({ status: 'waiting' });
      // Typed on while it was sent: the pause under way saves it, else it goes now.
      if (!timer) void save();
      return;
    }
    if (result.reason !== 'stale') return notSaved('failed');
    other = await loadPlayerNotes(db, campaignId, user.id);
    notSaved(other ? 'changed' : 'failed');
  }

  return {
    now: () => now,
    subscribe: (changed) => {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
    open: () => {
      tell = null;
      if (sending || unsaved()) void save();
      else void read();
    },
    type: (body) => {
      // While the two pages differ the choice comes first; what is typed goes on in this one.
      put({ status: now.status === 'changed' ? 'changed' : 'waiting', body });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void save(), NOTES_PAUSE_MS);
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
