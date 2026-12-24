// Who reads a campaign file in the stand-in (review of PR 1534, nit 3; hard rule 5): a shown place's picture opens only
// an asset of kind 'place', as the real private.can_read_file tests
// (`kind = 'place' and private.place_picture_shown_to_me(id)`, supabase/migrations/20261218110000_ho2_dm_copy_per_group.sql),
// and never its row (the policy "assets: read by visibility", …_scene_2037_map_titles.sql).
// Invented: the "Reedmouth ferry" handout.
import { describe, expect, it } from 'vitest';
import { mayReadAsset, mayReadAssetRow, type AssetReader } from './fakeDb/assets.ts';

/** A player of the campaign, for whom every asset counts as a shown place's picture. */
const player: AssetReader = { me: 'player-a', isGm: () => false, isMember: () => true, groupCopyMine: () => false, placePictureShown: () => true, titleIsTold: () => true };

describe('the stand-in reads a shown place picture only for a place asset', () => {
  // Purpose: a GM-only handout that a place's picture also names stays the GM's, as the real rule keeps it; only a
  // place asset is opened by being shown.
  it("a GM-only handout stays hidden from a player, though a shown place's picture names it", () => {
    expect(mayReadAsset({ id: 'ferry', campaign_id: 'c', kind: 'handout', visibility: 'gm', name: 'Reedmouth ferry' }, player)).toBe(false);
  });

  // Purpose: the gate does not close the place's own picture: the file of a place asset shown to the player opens for them.
  // Its row does not come with it, for the row holds the GM's name of the place (#2037); the GM reads it.
  it('a place asset shown to the player opens for them, and its row stays with the GM', () => {
    const picture = { id: 'ferry', campaign_id: 'c', kind: 'place', visibility: 'gm', name: 'Reedmouth ferry' };
    expect(mayReadAsset(picture, player)).toBe(true);
    expect(mayReadAssetRow(picture, player)).toBe(false);
    expect(mayReadAssetRow(picture, { ...player, isGm: () => true })).toBe(true);
  });
});
