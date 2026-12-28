// What players still see of the layout page's reed pack that it no longer has (#2083; the drawing 2083-sheet-light.png),
// on the jetty of `?placePage=spot&bookRows=1&session=running`:
//   &stillShown=1      the drawing's three: a row and a picture of the place, seen by the party, and a creature's
//                      picture, seen by Group 2;
//   &stillShown=many   the messy one: 24 of them, one a very long text, one a long word with no space, long names,
//                      0 and 999, and a group of a high number;
//   &stillShown=town   three as a town's eyes leave them (#2244): two rows open to everyone, one of them long, and an
//                      older one that Group 2 alone was shown.
// The packs here never had them, as after an Update that dropped them.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Four bins of black oak stand along the north wall, lids nailed down with square iron nails, each one marked with a lantern in white chalk by the wardens who left them here before the flood took the lower road, and none has been opened since.';

export function addStillShown(world: FakeWorld, { campaign, flag }: { campaign: string; flag: string }): void {
  const jetty = world.tables.places.find((place) => place.campaign_id === campaign && place.pack_id === 'pack-reed');
  if (!jetty) throw new Error('&stillShown needs &placePage=spot, whose place is the reed pack’s.');
  const now = { campaign_id: campaign, shown: true, undone: false, replaced: false, carried: false, created_by: null, shown_at: '2026-12-20T12:00:00Z' };
  const row = (id: string, words: string, group = 1) => world.tables.place_row_shows.push({ id: `still-${id}`, place_id: jetty.id, group_number: group, row_id: id, table_row: null, words: { blocks: [{ p: words }] }, book_order: 1, ...now });
  const picture = (id: string, kind: string, name: string, alt: string, group = 1) =>
    world.tables.picture_shows.push({ id: `still-${id}`, group_number: group, pack_id: 'pack-reed', entry_kind: kind, entry_id: id, entry_name: name, asset_id: `copy-${id}`, alt, ...now });
  if (flag === 'many') {
    row('gone-long', LONG);
    row('gone-word', 'Saltmarshwatchtowerstairsofthedrownedwardenandhiseighthundredlanterns');
    row('gone-none', '0');
    for (let i = 1; i <= 18; i += 1) row(`gone-${i}`, `${i === 18 ? 999 : i} grey feathers.`, 1 + (i % 3));
    picture('gone-lamps', 'image', 'The Flooded Gatehouses of the Drowned Wardens of the Lower Lantern Coast', LONG);
    picture('gone-lurker', 'statBlock', 'Bartholomew Reedwater-Finch of the Lower Fens, warden of the last lantern', 'One pale eye.', 12);
    picture('gone-warden', 'npc', 'Old Mother Heronfoot', 'A tall hat.', 2);
    return;
  }
  if (flag === 'town') {
    row('gone-lamps', 'Lamps hang from every stilt.', 0);
    row('gone-long', LONG, 0);
    row('gone-toll', 'The toll keeper wears a green hat.', 2);
    return;
  }
  row('gone-bins', 'Four bins of black oak, lids nailed down.');
  picture('gone-lamps', 'image', 'The Long store', 'Two lit lamps under low beams.');
  picture('gone-lurker', 'statBlock', 'Bog lurker', 'One pale eye.', 2);
}
