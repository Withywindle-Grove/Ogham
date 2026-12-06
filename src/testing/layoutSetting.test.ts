// The layout page's attached setting packs (layoutSetting.ts) as the app stores them: a library row's id is the
// database's own, never the pack's `meta.id`. Invented packs only (no game content).
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';
import { addSetting } from './layoutSetting.ts';

const world = createFakeDb();
const gm = world.addPerson('priya@lantern.example', 'Priya');
const campaign = world.addCampaign('The Fen Test', gm);
addSetting(world, { gm, campaign, carrier: 'actor-none', state: 'joined' });

describe('the layout setting fixture', () => {
  // Purpose: a test that mixes up a library row's id with its pack's meta.id fails here, as it would in a real
  // campaign (retro of the creation loop, finding 1: equal ids hid a cross-pack key bug).
  it("gives each library row an id different from its pack's meta.id", () => {
    const packs = world.tables.packs.map((p) => ({ id: String(p.id), metaId: String((p.extra_meta as { id?: unknown }).id) }));
    expect(packs.length).toBeGreaterThanOrEqual(4);
    for (const pack of packs) expect(pack.id).not.toBe(pack.metaId);
  });

  // Purpose: the entries and links still point at their pack's row, so the fixture's pages read as before.
  it("points every entry and link at a library row, and every `requires` at a pack's meta.id", () => {
    const rows = new Set(world.tables.packs.map((p) => p.id));
    const metaIds = new Set(world.tables.packs.map((p) => (p.extra_meta as { id?: unknown }).id));
    for (const e of world.tables.library_entries) expect(rows.has(e.pack_id)).toBe(true);
    for (const l of world.tables.campaign_packs) expect(rows.has(l.pack_id)).toBe(true);
    for (const p of world.tables.packs) {
      for (const r of ((p.extra_meta as { requires?: { packId: string }[] }).requires ?? [])) expect(metaIds.has(r.packId)).toBe(true);
    }
  });
});
