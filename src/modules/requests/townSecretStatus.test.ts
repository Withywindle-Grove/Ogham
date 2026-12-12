// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)": `townRequests.ts`, a
// status's name in a town request): the morning card's overnight lines name a status from a secret condition by the
// name players see, read from the status row as the database keeps it for them (#968). Invented: "Fen lure", which
// players see as "Restless".
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadStatusChanges, overnightLines } from './townRequests.ts';

describe("a secret status on the morning card (KG-4)", () => {
  // Purpose: a status put on overnight from a secret condition is named as players see it, never by its truth.
  it('names it as players see it', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.character_statuses.push({
      id: 'status-fen', campaign_id: campaign, actor_id: wren, name: 'Restless', condition_id: null, icon: null, tone: 'harm', stacks: 1, stacking: false,
      levels: null, level: null, source: 'condition', note: null, started_at: 100, ends_at: null, total_seconds: null, unit: null, secret: true,
      ended_at: null, undone: false, version: 1, created_at: '2026-12-11T18:30:00Z',
    });
    world.tables.status_hidden_parts.push({ id: 'status-fen', campaign_id: campaign, condition_id: 'fen-lure', name: 'Fen lure', note: null, levels: null, players_name: 'Restless', parts: ['name'], shown: [] });
    world.signInAs(sam);
    const changes = await loadStatusChanges(world.db, campaign, wren, 0, 200);
    expect(overnightLines(null, changes ?? [])).toEqual(['Started: Restless']);
  });
});
