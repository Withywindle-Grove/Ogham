// Code audit of 2 December 2026, finding 2: the `campaign-files` bucket (portraits, sigils, place pictures, maps)
// takes pictures only, and none larger than the app itself sends. Any player may write their own portrait's file, so
// without the bucket's limits a player could store a 50 MB file, or one that is not a picture, and every device that
// shows the portrait would fetch it. The limit is the app's own ceiling for a chosen picture (MAX_INPUT_BYTES,
// src/app/image.ts): a map that already fits goes up as it came, so a lower limit would refuse a map a GM can add today.
// CI's local database, or the TEST project; invented content. Each test's purpose is its first comment line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_INPUT_BYTES } from '../../src/app/image.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 120_000);

/** A fresh portrait of this person's in the world's campaign: the path of its file, which they may write. */
async function ownPortraitPath(person: Person): Promise<string> {
  const row = must(await person.db.from('assets').insert({ campaign_id: world.campaignId, kind: 'portrait', name: 'Wren, sketched', visibility: 'all' }).select('id').single());
  return `${world.campaignId}/${row.id as string}`;
}

/** What this person's upload of these bytes, named as this type, to a portrait of their own gets back: its error. */
async function upload(person: Person, bytes: BlobPart, type: string) {
  const path = await ownPortraitPath(person);
  const done = await person.db.storage.from(BUCKET).upload(path, new Blob([bytes], { type }), { contentType: type });
  return done.error;
}

describe('the campaign-files bucket’s limits (audit 2026-12-02, finding 2)', () => {
  it('takes a small picture into a player’s own portrait', async () => {
    // Purpose: the control: the access rules let the player write here, so a refusal below is the bucket's limits.
    expect(await upload(world.playerA, 'an invented portrait', 'image/png')).toBeNull();
  }, 60_000);

  it('takes a picture of exactly the app’s ceiling, so no map a GM can choose today is refused', async () => {
    // Purpose: a map that already fits is sent as it came, up to MAX_INPUT_BYTES; the bucket must take that much.
    expect(await upload(world.playerA, new Uint8Array(MAX_INPUT_BYTES), 'image/png')).toBeNull();
  }, 180_000);

  it('refuses a file that is not a picture, even in a slot the player may write', async () => {
    // Purpose: a file the device names as text (or anything not an image) never reaches the portrait list.
    const error = await upload(world.playerA, 'not a picture at all', 'text/plain');
    expect(error?.message ?? '').toMatch(/mime|type/i);
  }, 60_000);

  it('refuses a picture one byte larger than the app’s ceiling', async () => {
    // Purpose: no player can store a file larger than the app would ever send, straight at the bucket, past the app.
    const error = await upload(world.playerA, new Uint8Array(MAX_INPUT_BYTES + 1), 'image/png');
    expect(error?.message ?? '').toMatch(/exceeded|too large|size/i);
  }, 180_000);

  it('refuses an SVG, which can carry script, though it names itself a picture', async () => {
    // Purpose: the bucket takes only the four picture types the app sends; an SVG opened from its link could run script.
    const error = await upload(world.playerA, '<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml');
    expect(error?.message ?? '').toMatch(/mime|type/i);
  }, 60_000);

  it.each(['image/jpeg', 'image/webp', 'image/gif'])('takes a %s picture, one of the types the app sends', async (type) => {
    // Purpose: narrowing to four types refuses none the app's own uploads send (image/png is taken above).
    expect(await upload(world.playerA, 'an invented picture', type)).toBeNull();
  }, 60_000);
});
