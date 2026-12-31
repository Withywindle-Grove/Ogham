// Character portraits: uploading, linking, who may see or change them, and cleaning up. TEST project only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { fileLinks, forgetFileLinks } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { archiveCharacter, deleteCharacter, toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { clearPortrait, setPortrait } from '../../src/modules/characters/portraits.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const picture = () => new Blob(['an invented picture'], { type: 'image/jpeg' });

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
}

async function fresh(approval: 'pending' | 'approved', owner = world.playerA): Promise<CharacterRef> {
  return toCharacterRef(
    must(
      await world.admin
        .from('actors')
        .insert({
          campaign_id: world.campaignId,
          kind: 'pc',
          name: 'Hollis',
          owner_type: 'user',
          owner_user_id: owner.id,
          approval,
        })
        .select()
        .single(),
    ),
  );
}

const portraitOf = async (id: string) =>
  must(await world.admin.from('actors').select('portrait_asset_id').eq('id', id).single()).portrait_asset_id;
const fileExists = async (campaignId: string, assetId: string) =>
  ((await world.admin.storage.from(BUCKET).list(campaignId, { search: assetId })).data ?? []).some((f) => f.name === assetId);

async function portraitAsset(person: Person, campaignId = world.campaignId) {
  return must(
    await person.db.from('assets').insert({ campaign_id: campaignId, kind: 'portrait', name: 'A face', visibility: 'all' }).select().single(),
  );
}

describe('setting a portrait', () => {
  it("the owner sets their character's portrait; members can see it, outsiders cannot", async () => {
    const character = await fresh('approved');
    const result = await as(world.playerA, setPortrait, { character, image: picture() });
    if (!result.ok) throw new Error(result.message);
    expect(await portraitOf(character.id)).toBe(result.value);
    expect(await fileExists(world.campaignId, result.value)).toBe(true);

    const path = `${world.campaignId}/${result.value}`;
    for (const person of [world.gm, world.playerB]) {
      forgetFileLinks();
      expect((await fileLinks(asDb(person), [path])).has(path)).toBe(true);
    }
    forgetFileLinks();
    expect((await fileLinks(asDb(world.outsider), [path])).has(path)).toBe(false);
  });

  it('changing the picture replaces the file in the same place', async () => {
    const character = await fresh('approved');
    const first = await as(world.playerA, setPortrait, { character, image: picture() });
    const second = await as(world.playerA, setPortrait, { character, image: picture() });
    expect(first.ok && second.ok && first.value === second.value).toBe(true);
  });

  it("another player can't set or change someone else's character's portrait", async () => {
    const character = await fresh('approved');
    expect(await as(world.playerB, setPortrait, { character, image: picture() })).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(await portraitOf(character.id)).toBeNull();
  });

  it('the GM can set a portrait on a player character', async () => {
    const character = await fresh('pending');
    expect((await as(world.gm, setPortrait, { character, image: picture() })).ok).toBe(true);
    expect(await portraitOf(character.id)).not.toBeNull();
  });
});

describe("a character's portrait must be a portrait from its own campaign", () => {
  it("a player can't link a picture someone else uploaded", async () => {
    const theirs = await portraitAsset(world.playerB);
    const character = await fresh('approved');
    const attempt = await world.playerA.db.from('actors').update({ portrait_asset_id: theirs.id }).eq('id', character.id).select();
    expect(attempt.error).not.toBeNull();
    expect(await portraitOf(character.id)).toBeNull();
  });

  it("not even the GM can link a picture from another campaign, or a handout", async () => {
    const elsewhere = await portraitAsset(world.gm, world.otherCampaignId);
    const handout = must(
      await world.gm.db
        .from('assets')
        .insert({ campaign_id: world.campaignId, kind: 'handout', name: 'A letter', visibility: 'all' })
        .select()
        .single(),
    );
    const character = await fresh('approved');
    for (const asset of [elsewhere, handout]) {
      const attempt = await world.gm.db.from('actors').update({ portrait_asset_id: asset.id }).eq('id', character.id).select();
      expect(attempt.error, asset.kind).not.toBeNull();
    }
  });
});

describe('removing pictures', () => {
  it('the owner can remove their character’s portrait; the file goes too', async () => {
    const character = await fresh('approved');
    const set = await as(world.playerA, setPortrait, { character, image: picture() });
    if (!set.ok) throw new Error(set.message);
    expect((await as(world.playerA, clearPortrait, { character })).ok).toBe(true);
    expect(await portraitOf(character.id)).toBeNull();
    expect(await fileExists(world.campaignId, set.value)).toBe(false);
  });

  it("another player can't delete someone's portrait file or row", async () => {
    const character = await fresh('approved');
    const set = await as(world.playerA, setPortrait, { character, image: picture() });
    if (!set.ok) throw new Error(set.message);
    await world.playerB.db.storage.from(BUCKET).remove([`${world.campaignId}/${set.value}`]);
    await world.playerB.db.from('assets').delete().eq('id', set.value);
    expect(await fileExists(world.campaignId, set.value)).toBe(true);
    expect((await world.admin.from('assets').select('id').eq('id', set.value)).data).toHaveLength(1);
  });

  it("deleting a never-approved character removes its portrait; archiving keeps it", async () => {
    const waiting = await fresh('pending');
    const gone = await as(world.playerA, setPortrait, { character: waiting, image: picture() });
    if (!gone.ok) throw new Error(gone.message);
    expect((await as(world.playerA, deleteCharacter, { character: waiting })).ok).toBe(true);
    expect(await fileExists(world.campaignId, gone.value)).toBe(false);
    expect((await world.admin.from('assets').select('id').eq('id', gone.value)).data).toEqual([]);

    const approved = await fresh('approved');
    const kept = await as(world.playerA, setPortrait, { character: approved, image: picture() });
    if (!kept.ok) throw new Error(kept.message);
    expect((await as(world.playerA, archiveCharacter, { character: approved })).ok).toBe(true);
    expect(await fileExists(world.campaignId, kept.value)).toBe(true);
  });
});

// The larger copy, "<campaign>/<asset>-large" (migration …000920): whoever may read, replace or delete the portrait may do
// the same with it, and nobody else.
describe("a portrait's larger copy", () => {
  const largePicture = () => new Blob(['an invented picture, larger'], { type: 'image/jpeg' });
  const reads = async (person: Person, path: string) => {
    forgetFileLinks();
    return (await fileLinks(asDb(person), [path])).has(path);
  };
  const writes = async (person: Person, path: string) =>
    (await person.db.storage.from(BUCKET).upload(path, picture(), { upsert: true, contentType: 'image/jpeg' })).error === null;
  const largeExists = (campaignId: string, assetId: string) => fileExists(campaignId, `${assetId}-large`);
  /** Player A's character with a portrait and its larger copy. */
  async function pictured(character?: CharacterRef) {
    const whose = character ?? (await fresh('approved'));
    const set = await as(world.playerA, setPortrait, { character: whose, image: picture(), large: largePicture() });
    if (!set.ok) throw new Error(set.message);
    const small = `${whose.campaignId}/${set.value}`;
    return { character: whose, assetId: set.value, small, large: `${small}-large` };
  }

  // Purpose: every member reads the larger copy as they read the portrait; a player of no campaign here reads neither.
  it('is read by the members, and not by an outsider', async () => {
    const face = await pictured();
    expect(await largeExists(world.campaignId, face.assetId)).toBe(true);
    for (const path of [face.small, face.large]) {
      for (const person of [world.gm, world.playerA, world.playerB]) expect(await reads(person, path), path).toBe(true);
      expect(await reads(world.outsider, path), path).toBe(false);
    }
  });

  // Purpose: hard rule 5: a larger copy can hide nothing its portrait shows, as the table refuses a hidden portrait outright
  // (assets_check); and a hidden picture of another kind can't be read under the larger copy's name, should a file be there.
  it('never opens a hidden picture', async () => {
    const face = await pictured();
    for (const visibility of ['gm', 'users'] as const) {
      expect((await world.admin.from('assets').update({ visibility }).eq('id', face.assetId).select('id')).error, visibility).not.toBeNull();
    }
    const map = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'map', name: 'A sealed vault', visibility: 'gm' }).select('id').single());
    const path = `${world.campaignId}/${map.id}`;
    for (const file of [path, `${path}-large`]) {
      expect((await world.admin.storage.from(BUCKET).upload(file, picture(), { contentType: 'image/jpeg' })).error).toBeNull();
      for (const person of [world.playerA, world.playerB, world.outsider]) expect(await reads(person, file), file).toBe(false);
    }
    expect(await reads(world.gm, path)).toBe(true);
    expect(await reads(world.gm, `${path}-large`)).toBe(false);
  });

  // Purpose: another player and an outsider neither replace nor delete it; the uploader and the GM may.
  it('is written by the uploader and the GM alone', async () => {
    const face = await pictured();
    for (const person of [world.playerB, world.outsider]) {
      expect(await writes(person, face.large)).toBe(false);
      await person.db.storage.from(BUCKET).remove([face.large]);
      expect(await largeExists(world.campaignId, face.assetId)).toBe(true);
    }
    expect(await writes(world.playerA, face.large)).toBe(true);
    expect(await writes(world.gm, face.large)).toBe(true);
  });

  // Purpose: only a portrait has one: a file named "-large" beside any other asset, or beside none, is refused, to the GM too.
  it('is refused beside any other kind of picture', async () => {
    for (const kind of ['handout', 'sigil', 'map', 'place', 'mapView'] as const) {
      const asset = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind, name: 'A letter', visibility: kind === 'mapView' ? 'gm' : 'all' }).select('id').single());
      expect(await writes(world.gm, `${world.campaignId}/${asset.id}-large`), kind).toBe(false);
    }
    expect(await writes(world.gm, `${world.campaignId}/${crypto.randomUUID()}-large`)).toBe(false);
    const face = await pictured();
    expect(await writes(world.playerA, `${face.large}-large`)).toBe(false);
  });

  // Purpose: a player the GM removed reads and changes neither file any more, though they uploaded both.
  it('is closed to a player removed from the campaign', async () => {
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Reed Ferry', created_by: world.gm.id }).select('id').single());
    must(
      await world.admin.from('members').insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
      ]).select('id'),
    );
    const actor = must(
      await world.admin.from('actors').insert({ campaign_id: campaign.id, kind: 'pc', name: 'Hollis', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select().single(),
    );
    const face = await pictured(toCharacterRef(actor));
    for (const path of [face.small, face.large]) expect(await reads(world.playerA, path), path).toBe(true);
    must(await world.gm.db.rpc('remove_player', { campaign: campaign.id, player: world.playerA.id, close_links: true }));
    for (const path of [face.small, face.large]) {
      expect(await reads(world.playerA, path), path).toBe(false);
      expect(await writes(world.playerA, path), path).toBe(false);
      await world.playerA.db.storage.from(BUCKET).remove([path]);
      expect(await reads(world.gm, path), path).toBe(true);
    }
  });

  // Purpose: an old face never stays: a new small picture takes the last one's larger copy away, and so does Remove.
  it('goes when the portrait is replaced by a small picture, or removed', async () => {
    const face = await pictured();
    expect((await as(world.playerA, setPortrait, { character: face.character, image: picture() })).ok).toBe(true);
    expect(await fileExists(world.campaignId, face.assetId)).toBe(true);
    expect(await largeExists(world.campaignId, face.assetId)).toBe(false);
    // The pop-up asks for both at once: the one that isn't there is left out, and the portrait still opens.
    forgetFileLinks();
    expect([...(await fileLinks(asDb(world.playerB), [face.large, face.small])).keys()]).toEqual([face.small]);

    const again = await pictured(face.character);
    expect((await as(world.playerA, clearPortrait, { character: face.character })).ok).toBe(true);
    expect(await fileExists(world.campaignId, again.assetId)).toBe(false);
    expect(await largeExists(world.campaignId, again.assetId)).toBe(false);
  });

  // Purpose: the GM's new portrait stands in a slot of the GM's own, so the player's slot goes with both its files.
  it("goes with the player's portrait when the GM sets another", async () => {
    const face = await pictured();
    const theirs = await as(world.gm, setPortrait, { character: face.character, image: picture(), large: largePicture() });
    if (!theirs.ok) throw new Error(theirs.message);
    expect(theirs.value).not.toBe(face.assetId);
    expect(await fileExists(world.campaignId, face.assetId)).toBe(false);
    expect(await largeExists(world.campaignId, face.assetId)).toBe(false);
    expect(await largeExists(world.campaignId, theirs.value)).toBe(true);
  });
});
