// The layout page's drawing of a creature, for the GM's creature sheet and the players' picture tile (#1673; page 97, 97-G32
// and 97-P21). Invented (hard rule 2). A layout spec serves the players' copy itself: `TIDE_CRAB_SVG`.
import type { FakeWorld } from './fakeDb.ts';

/** The alternative text the pack gives with it: it says what is seen, never the creature's name. */
export const CRAB_ALT = 'A red crab as wide as a cart, its pincers raised, at the edge of the tide.';

export const TIDE_CRAB_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 628 300" width="1256" height="600">
<rect width="628" height="140" fill="#75898a"/><rect y="137" width="628" height="163" fill="#bfa67c"/>
<path d="M0 150Q160 138 314 152T628 148" fill="none" stroke="#e8e4da" stroke-width="3"/>
<g stroke="#5b2115" stroke-width="8" fill="none"><path d="M262 166L200 118M366 166L428 118M250 215L208 226 190 264M256 230L220 250 210 286M378 215L420 226 438 264M372 230L408 250 418 286"/></g>
<g fill="#8f3a22" stroke="#5b2115" stroke-width="4"><path d="M172 84Q200 58 236 86L212 92 208 116Q178 116 172 84ZM456 84Q428 58 392 86L416 92 420 116Q450 116 456 84Z"/><ellipse cx="314" cy="200" rx="78" ry="50"/></g>
<circle cx="294" cy="150" r="7" fill="#191512"/><circle cx="334" cy="150" r="7" fill="#191512"/>
</svg>`;

/** The drawing as a PNG, as a pack keeps its pictures; in a browser only. */
export async function crabPng(): Promise<Blob> {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(TIDE_CRAB_SVG)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No picture was drawn.'))), 'image/png'));
}

/** `&shownPicture=1`: the crab's picture shown to the P1-like character's group, as the GM's eye does it; `long`: its alternative text is long. */
export async function showPictures(world: FakeWorld, { gm, campaign, flag }: { gm: string; campaign: string; flag: '1' | 'long' }): Promise<void> {
  const [{ createAppRegistry }, { showEntryPicture }] = await Promise.all([import('../app/commandRegistry.ts'), import('../app/showEntryPicture.ts')]);
  const alt = flag === 'long' ? `${CRAB_ALT} Behind it, nine boats lie keel up on the bar, one for each night since the long storm, and a lantern still burns in the last of them.` : CRAB_ALT;
  world.tables.packs.push({ id: 'pack-shore', owner_user_id: gm, campaign_id: null, name: 'The Outer Bar', version: '0.1', kind: 'adventure', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-22T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'campaign-pack-shore', campaign_id: campaign, pack_id: 'pack-shore', option_choices: {}, overrides: {}, priority: 21 });
  world.tables.library_entries.push({ id: 'entry-shore-crab', pack_id: 'pack-shore', kind: 'statBlock', pack_entry_id: 'tide-crab', name: 'Tide crab', data: { id: 'tide-crab', name: 'Tide crab', imageId: 'art-shore', imageAlt: alt } });
  world.signInAs(gm);
  await world.db.storage.from('pack-files').upload('pack-shore/art-shore', await crabPng());
  const shown = await showEntryPicture(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, { campaignId: campaign, group: 1, entry: { packId: 'pack-shore', kind: 'statBlock', entryId: 'tide-crab' } });
  if (!shown.ok) throw new Error(shown.message);
}
