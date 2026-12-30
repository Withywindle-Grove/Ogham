// What the list "Players still see" (#2083) judges by: whether a card of the GM's draws the eye of a shown thing. Pure, on
// two invented packs, The Black Fen (the adventure) and The Reed Coast, which stands first in the setting rules. In plain
// words, a creature's picture has a card only where a place's text opens that very creature's sheet: of two packs with the
// same id the text's own pack's, unless the id names the other; and a card only where the place opens one.
import { describe, expect, it } from 'vitest';
import { stillIn, type LiveShow } from '../modules/expedition/stillShown.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { stillShownBook } from './stillShownBook.ts';

const pack = (packId: string, name: string, priority: number): CampaignPack => ({
  id: `link-${packId}`, campaignId: 'c', packId, name, shortName: name, metaId: packId, refId: packId, version: '1', kind: 'adventure', optionChoices: {}, priority, overrides: {}, campaignHomebrew: false, formatVersion: 4,
});
const PACKS = [pack('reed', 'The Reed Coast', 9), pack('fen', 'The Black Fen', 1)];
const creature = (packId: string, id: string, name = 'Bog lurker'): CampaignEntry => ({ packId, kind: 'statBlock', packEntryId: id, name, data: { id, name, imageId: 'art', imageAlt: 'One pale eye.' } });
/** A place of the fen whose text has a row, a picture and a stat line. */
const place = (id: string, statBlockId: string, more: Record<string, unknown> = {}): CampaignEntry => ({
  packId: 'fen', kind: 'location', packEntryId: id, name: id,
  data: { id, name: id, type: 'location', gm: { text: { blocks: [{ id: 'dust', p: 'Dust.' }, { picture: 'lamps' }, { box: [{ statLine: 'Bog lurker: bites.', statBlockId }], title: 'Here' }] } }, ...more },
});
const show = (packId: string, what: LiveShow['what']): LiveShow => ({ showId: 's', campaignId: 'c', group: 1, packId, words: '', of: null, what });
const lurkerOf = (packId: string, entryId = 'lurker') => show(packId, { kind: 'picture', entry: { packId, kind: 'statBlock', entryId } });
const lampsOf = show('fen', { kind: 'picture', entry: { packId: 'fen', kind: 'image', entryId: 'lamps' } });
const dustOf = (entryId: string) => show('fen', { kind: 'row', placeId: 'p', entryId, rowId: 'dust', tableRow: null });
const judge = (entries: CampaignEntry[], shows: LiveShow[]) => shows.map(stillIn(stillShownBook({ packs: PACKS, entries })));

describe('whether a card draws the eye', () => {
  // Purpose: an id that two packs have opens the creature of the text's own pack; the other pack's has no card, though
  // that pack stands first in the setting rules.
  it('takes the creature of the text’s own pack', () => {
    expect(judge([creature('reed', 'lurker'), creature('fen', 'lurker'), place('store', 'lurker')], [lurkerOf('fen'), lurkerOf('reed')])).toEqual([true, false]);
  });

  // Purpose: a stat line that names the other pack opens that pack's creature, and not the text's own pack's.
  it('takes the pack that the id names', () => {
    expect(judge([creature('reed', 'lurker'), creature('fen', 'lurker'), place('store', 'reed:lurker')], [lurkerOf('fen'), lurkerOf('reed')])).toEqual([false, true]);
  });

  // Purpose: an Area opens its card while it holds no Location; with one, nothing of its own text has a card any more: not
  // its row, its picture or its creature; the Location's have.
  it('leaves out an Area that has Locations', () => {
    const area = place('quay', 'lurker', { type: 'area' });
    const shows = [dustOf('quay'), lampsOf, lurkerOf('fen')];
    expect(judge([creature('fen', 'lurker'), area], shows)).toEqual([true, true, true]);
    const shed: CampaignEntry = { packId: 'fen', kind: 'location', packEntryId: 'shed', name: 'shed', data: { id: 'shed', type: 'location', parentId: 'quay' } };
    expect(judge([creature('fen', 'lurker'), area, shed], shows)).toEqual([false, false, false]);
    expect(judge([creature('fen', 'lurker'), area, place('shed', 'lurker', { parentId: 'quay' })], [...shows, dustOf('shed')])).toEqual([false, true, true, true]);
  });

  // Purpose: a creature that has no name any more has no sheet, and what an Update dropped and kept for a use is lost.
  it('leaves out a creature with no name, and a place an Update dropped', () => {
    expect(judge([creature('fen', 'lurker', 'lurker'), place('store', 'lurker')], [lurkerOf('fen'), dustOf('store')])).toEqual([false, true]);
    expect(judge([creature('fen', 'lurker'), { ...place('store', 'lurker'), removed: true }], [lurkerOf('fen'), lampsOf, dustOf('store')])).toEqual([false, false, false]);
  });
});
