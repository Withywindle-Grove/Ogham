// A creature's picture shown, hidden and put away, each command with the row it answers (M3 of the Scene build, #1664;
// answeredRows.ts). Every name is invented (hard rule 2).
import { hidePicture, putPictureAway, showPicture } from '../../modules/expedition/pictureShows.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-11T18:00:00Z';

/** A creature with a picture in a pack of the campaign, the party's players in play, and a copy uploaded. */
const readied = (w: RowWorld) => {
  const { tables, files } = w.fake;
  tables.packs.push({ id: 'pack-fen', owner_user_id: w.gm.id, campaign_id: null, name: 'The Black Fen', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: AT, extra_meta: {} });
  tables.campaign_packs.push({ id: 'link-fen', campaign_id: w.campaignId, pack_id: 'pack-fen', pack_name: 'The Black Fen', option_choices: {}, overrides: {}, priority: 1 });
  tables.library_entries.push({ id: 'entry-lurker', pack_id: 'pack-fen', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', imageId: 'fen-art', imageAlt: 'A pale eye.' } });
  tables.assets.push({ id: 'asset-copy', campaign_id: w.campaignId, kind: 'mapView', name: '', visibility: 'gm', visible_to: [], created_at: AT });
  files.set('pack-files/pack-fen/fen-art', new Blob(['art'], { type: 'image/png' }));
  files.set(`${w.campaignId}/asset-copy`, new Blob(['art'], { type: 'image/png' }));
  return { campaignId: w.campaignId, group: 1, entry: { packId: 'pack-fen', kind: 'statBlock' as const, entryId: 'bog-lurker' }, copyId: 'asset-copy' };
};

/** Its show, shown or hidden, on an earlier copy. */
const recorded = (w: RowWorld, shown: boolean) => {
  const input = readied(w);
  w.fake.tables.assets.push({ id: 'asset-earlier', campaign_id: w.campaignId, kind: 'mapView', name: '', visibility: 'gm', visible_to: [], created_at: AT });
  w.fake.tables.picture_shows.push({
    id: 'picture-show-lurker', campaign_id: w.campaignId, group_number: 1, pack_id: 'pack-fen', entry_kind: 'statBlock', entry_id: 'bog-lurker', entry_name: 'Bog lurker', asset_id: 'asset-earlier', alt: 'A pale eye.',
    shown, shown_at: AT, undone: false, replaced: false, replaced_at: null, carried: false, created_by: w.gm.id, created_at: AT,
  });
  return input;
};

export const PICTURE_ROW_CASES: RowCase[] = [
  rowCase("the GM shows a creature's picture", showPicture, 'gm', readied, { table: 'picture_shows' }),
  rowCase("the GM shows a creature's picture again, hidden earlier", showPicture, 'gm', (w) => recorded(w, false), { table: 'picture_shows' }),
  rowCase("the GM hides a creature's picture", hidePicture, 'gm', (w) => recorded(w, true), { table: 'picture_shows' }),
  rowCase('a player puts a picture away', putPictureAway, 'player', (w) => ({ campaignId: recorded(w, true).campaignId, copyId: 'asset-earlier' }), { table: 'picture_put_aways' }),
];
