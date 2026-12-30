// A campaign that has set out before: one expedition, ended. Without one the GM's Scene is a new campaign's first card
// (#2381), so a test of the Scene between expeditions gives its campaign this.
import type { FakeWorld } from './fakeDb.ts';

export function addPastExpedition(world: FakeWorld, campaign: string, mode = 'day') {
  world.tables.expeditions.push({ id: `trip-past-${campaign}`, campaign_id: campaign, session_id: null, mode, started_at: 0, ended_at: 0, who_went: [], summary: null, started_by: null, undone: false, version: 1 });
}
