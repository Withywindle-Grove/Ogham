// The campaign store's ears (perf P2, #725; moved from campaignStore.ts by DC2, #886, to keep each file to one module):
// the campaign's ticks, and the device coming back. A row of public.campaign_ticks carries no values (pa-1): it says
// something of the campaign changed (the campaign's row, with its tick number) or the person's own membership or role
// did (their own row, `user_id` set: any tick).
import { readsChanged } from './readFetch.ts';
import type { Db } from './supabase.ts';

/** Listens on the campaign's ticks (both its own row and the person's, which share its campaign id). */
function watchTicks(db: Db, campaignId: string, ticked: (upTo: number) => void): () => void {
  const channel = db
    .channel(`ticks-${campaignId}-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_ticks', filter: `campaign_id=eq.${campaignId}` }, (payload?: { new?: Record<string, unknown> }) => {
      // Reads sent from now on join no read already out (readFetch.ts).
      readsChanged();
      const row = payload?.new;
      const personal = typeof row?.user_id === 'string';
      const tick = typeof row?.tick === 'number' ? row.tick : Number.NaN;
      ticked(personal || !Number.isFinite(tick) ? Infinity : tick);
    })
    .subscribe();
  return () => {
    void db.removeChannel(channel);
  };
}

/**
 * Hears the campaign's ticks (`ticked`, up to a tick; Infinity: any), and the device coming back (visible, focused,
 * online: `back`), when a paused connection heard nothing meanwhile: the ticks are listened to afresh first. Gives back
 * the function that stops both.
 */
export function listenToCampaign(db: Db, campaignId: string, ticked: (upTo: number) => void, back: () => void): () => void {
  let stopNow = watchTicks(db, campaignId, ticked);
  const woke = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    stopNow();
    stopNow = watchTicks(db, campaignId, ticked);
    back();
  };
  window.addEventListener('focus', woke);
  window.addEventListener('online', woke);
  document.addEventListener('visibilitychange', woke);
  return () => {
    stopNow();
    window.removeEventListener('focus', woke);
    window.removeEventListener('online', woke);
    document.removeEventListener('visibilitychange', woke);
  };
}
