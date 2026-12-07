// @vitest-environment jsdom
// How often the log loads when it opens (perf P3e, #739; docs/specs/performance-store.md, What counts; pa-5, pa-6).
// Seam 2: the Scene's "Recently" lines rendered over the stand-in database, every name invented (hard rule 2).
// Purposes, in plain words:
//   1. The Scene's "Recently" lines, opened as a player's device opens them (a production build, no StrictMode), read
//      the log's names once: one request, public.log_names.
//   2. Under React's StrictMode, which only a development server runs, the same opening mounts the log twice and reads
//      its names twice: the request counter's double load (#739) came from serving the app that way, not from the app.
import { StrictMode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

/** A campaign with a GM and one player, and the player's database counting each rpc by name. */
function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
  const rpcs: string[] = [];
  const db = new Proxy(world.db, {
    get(target, key, receiver) {
      if (key === 'rpc') return (name: string, args: unknown) => (rpcs.push(name), target.rpc(name as never, args as never));
      return Reflect.get(target, key, receiver);
    },
  });
  const user: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
  return { db, user, campaign, rpcs };
}

const namesReads = (rpcs: string[]) => rpcs.filter((name) => name === 'log_names').length;

describe('the log opens with one read of its names', () => {
  // Purpose 1.
  it('reads the names once when the Scene’s recent lines open', async () => {
    const t = table();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />);
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(1));
    await screen.findByText('Nothing logged yet.');
    await new Promise((done) => setTimeout(done, 50));
    expect(namesReads(t.rpcs)).toBe(1);
  });

  // Purpose 2.
  it('reads them twice under StrictMode, as only a development server runs it', async () => {
    const t = table();
    render(
      <StrictMode>
        <LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />
      </StrictMode>,
    );
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(2));
  });
});
