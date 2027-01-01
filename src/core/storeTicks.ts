// The campaign store's ears (perf P2, #725; moved from campaignStore.ts by DC2, #886, to keep each file to one module):
// the campaign's ticks, and the device coming back. A row of public.campaign_ticks carries no values (pa-1): it says
// something of the campaign changed (the campaign's row, with its tick number) or the person's own membership or role
// did (their own row, `user_id` set: any tick).
import { listenAcrossReturns } from './comingBack.ts';
import { readsChanged } from './readFetch.ts';
import type { Db } from './supabase.ts';

/** Listens on the campaign's ticks (both its own row and the person's, which share its campaign id); `joined`: it hears them now. */
function watchTicks(db: Db, campaignId: string, ticked: (upTo: number, committedAt?: string) => void, joined: () => void): () => void {
  const channel = db
    .channel(`ticks-${campaignId}-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_ticks', filter: `campaign_id=eq.${campaignId}` }, (payload?: { new?: Record<string, unknown>; commit_timestamp?: string }) => {
      // Reads sent from now on join no read already out (readFetch.ts).
      readsChanged();
      const row = payload?.new;
      const personal = typeof row?.user_id === 'string';
      const tick = typeof row?.tick === 'number' ? row.tick : Number.NaN;
      ticked(personal || !Number.isFinite(tick) ? Infinity : tick, payload?.commit_timestamp);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') joined();
    });
  return () => {
    void db.removeChannel(channel);
  };
}

/**
 * Hears the campaign's ticks (`ticked`, up to a tick, Infinity: any; and when its change was committed), and the device coming back (`back`), when a paused
 * connection heard nothing meanwhile: the ticks are listened to afresh just after, once per return (comingBack.ts).
 * `hears`: the ticks are heard from now on, at the start and after each return; a change just before it was not heard.
 * Gives back the function that stops both.
 */
export function listenToCampaign(db: Db, campaignId: string, ticked: (upTo: number, committedAt?: string) => void, back: () => void, hears?: () => void): () => void {
  const listen = (joined: () => void) =>
    watchTicks(db, campaignId, ticked, () => {
      joined();
      hears?.();
    });
  return listenAcrossReturns(listen, back);
}

/** How long the first of a burst of ticks waits for the others before the screens read (ms): from that first tick, never pushed back. */
export const TICK_SETTLE = 150;

/** Ticks heard and settling (moved from campaignStore.ts for cs-10, #2318): `read` runs once for a burst, up to its highest tick. */
export class Settle {
  /** The highest tick wanted (Infinity: any), and the timer that reads for it; null: none settles. */
  private settling: { upTo: number; timer: ReturnType<typeof setTimeout> } | null = null;
  private readonly read: (upTo: number) => void;
  constructor(read: (upTo: number) => void) {
    this.read = read;
  }

  heard(upTo: number): void {
    if (this.settling) {
      this.settling.upTo = Math.max(this.settling.upTo, upTo);
      return;
    }
    const settling = {
      upTo,
      timer: setTimeout(() => {
        this.settling = null;
        this.read(settling.upTo);
      }, TICK_SETTLE),
    };
    this.settling = settling;
  }

  stop(): void {
    if (this.settling) clearTimeout(this.settling.timer);
    this.settling = null;
  }
}
