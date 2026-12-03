// Sending a message with a picture (message.send) when the picture's upload fails, on the stand-in database with
// invented names (audit 2026-12-02, finding 7):
//   the send that failed is taken back, found by its own request id, never another message the GM sent meanwhile
//   (in another tab, between the send and its failed upload);
//   when the take-back itself fails, the GM is told the message went without its picture;
//   when the bucket refuses the picture's type, the GM is told to try another type, never to check the connection (#454).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { sendMessages } from './messages.ts';

const registry = createAppRegistry();

function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const gmUser: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  world.signInAs(gm);
  return { world, campaign, wren, sam, gmUser };
}

type Table = ReturnType<typeof table>;

const picture = { blob: new Blob(['not really a picture'], { type: 'image/png' }), name: 'Map of the barrow.png' };

/** The stand-in database, but every picture upload fails, after `meanwhile` has run (another tab's send). */
function failingUploads(t: Table, meanwhile: () => Promise<unknown>, options: { takeBackFails?: boolean; error?: { message: string; statusCode?: string } } = {}): Db {
  const db = t.world.db;
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === 'storage') {
        return {
          from: () => ({
            upload: async () => {
              await meanwhile();
              return { data: null, error: options.error ?? { message: 'Failed to fetch' } };
            },
          }),
        };
      }
      if (property === 'rpc' && options.takeBackFails) {
        return (name: string, args: unknown) => {
          if (name !== 'undo_request_said') return (target.rpc as (n: string, a: unknown) => unknown)(name, args);
          const failed = Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
          return { setHeader: () => failed, then: failed.then.bind(failed) };
        };
      }
      const found = Reflect.get(target, property, receiver) as unknown;
      return typeof found === 'function' ? (found as (...a: unknown[]) => unknown).bind(target) : found;
    },
  });
}

describe('a failed picture upload takes back this send only', () => {
  // Purpose: when the GM sends a picture and its upload fails, the take-back finds this send by its request id; a
  // message the GM sent from another tab in the meantime stays sent.
  it('takes back the send whose upload failed, not a newer message the GM sent meanwhile', async () => {
    const t = table();
    const to = [{ id: t.wren, ownerUserId: t.sam }];
    const otherTab = () =>
      runCommand(registry, t.world.db, t.gmUser, sendMessages, { campaignId: t.campaign, to, draft: { body: 'Meet at the ford.', disappears: false, attachment: null } });
    const db = failingUploads(t, otherTab);

    const sent = await runCommand(registry, db, t.gmUser, sendMessages, { campaignId: t.campaign, to, draft: { body: 'Here is the map.', disappears: false, attachment: picture } });

    expect(sent.ok).toBe(false);
    const byBody = (body: string) => t.world.tables.messages.find((m) => m.body === body);
    expect(byBody('Here is the map.')?.undone).toBe(true);
    expect(byBody('Meet at the ford.')?.undone).toBe(false);
  });

  // Purpose: when the take-back itself fails, the GM is told the message went without its picture, rather than the
  // plain "Couldn't upload" that suggests nothing was sent.
  it('says the message went without its picture when it could not be taken back', async () => {
    const t = table();
    const to = [{ id: t.wren, ownerUserId: t.sam }];
    const db = failingUploads(t, async () => undefined, { takeBackFails: true });

    const sent = await runCommand(registry, db, t.gmUser, sendMessages, { campaignId: t.campaign, to, draft: { body: 'Here is the map.', disappears: false, attachment: picture } });

    expect(sent.ok).toBe(false);
    expect(sent.ok ? '' : sent.message).toMatch(/without (the|its) picture/);
    expect(t.world.tables.messages.find((m) => m.body === 'Here is the map.')?.undone).toBe(false);
  });

  // Purpose: a picture refused for its type says so, whether or not the send could be taken back: the connection is fine.
  it.each([
    [false, "That type of picture can't be sent. Try a JPEG or PNG."],
    [true, "The message went without its picture: that type of picture can't be sent. Try a JPEG or PNG."],
  ])('says to try another type when the bucket refuses the type (take-back fails: %s)', async (takeBackFails, words) => {
    const t = table();
    const db = failingUploads(t, async () => undefined, { takeBackFails, error: { message: 'mime type image/svg+xml is not supported', statusCode: '415' } });
    const sent = await runCommand(registry, db, t.gmUser, sendMessages, { campaignId: t.campaign, to: [{ id: t.wren, ownerUserId: t.sam }], draft: { body: 'Here is the map.', disappears: false, attachment: picture } });
    expect(sent).toMatchObject({ ok: false, message: words });
    expect(t.world.tables.messages.find((m) => m.body === 'Here is the map.')?.undone).toBe(!takeBackFails);
  });
});
