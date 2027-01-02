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

/** The words for page 102's lamps and bins (#2043). */
export const LAMPS_ALT = 'Two lit lamps hang in the air under low beams, between dark barrels.';
export const BINS_ALT = 'The four bins from above, lettered A to D.';

const BARREL = (x: number) => `<ellipse cx="${x}" cy="248" rx="44" ry="58"/><path d="M${x - 42} 236h84M${x - 42} 264h84"/>`;
const LAMP = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="74" fill="#caa35a" opacity="0.28"/><circle cx="${x}" cy="${y}" r="46" fill="#caa35a" opacity="0.4"/><path d="M${x - 18} ${y - 6}l18 -20 18 20v30h-36z" fill="#ffe7b3" stroke="#101a1f" stroke-width="4"/>`;
/** The pictures of a place's text that the layout page keeps with the pack, by their ids (bookPlaces.ts; #2043). */
export const PLACE_PICTURE_SVGS: Readonly<Record<string, string>> = {
  'store-art-lamps': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 315" width="1120" height="630"><rect width="560" height="315" fill="#22323a"/><path d="M0 36h560v12H0zM0 58h560v10H0zM0 232h560v83H0z" fill="#17252b"/>${LAMP(238, 134)}${LAMP(322, 112)}<g fill="#33474f" stroke="#101a1f" stroke-width="4">${[62, 162, 398, 498].map(BARREL).join('')}</g></svg>`,
  'store-crop-bins': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"><rect width="240" height="240" fill="#fff"/><g fill="none" stroke="#6b2a20" stroke-width="4"><path d="M20 20h200v200H20z"/><path d="M40 40h36v66H40zM40 132h36v66H40zM164 40h36v66h-36zM164 132h36v66h-36z"/></g><g fill="#2f7d78" font-family="sans-serif">${[['A', 58, 73], ['B', 58, 165], ['C', 182, 73], ['D', 182, 165]].map(([letter, x, y]) => `<circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${Number(y) + 5}" fill="#fff" font-size="14" text-anchor="middle">${letter}</text>`).join('')}</g></svg>`,
  'long-art-tower': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 800" width="600" height="1600"><rect width="300" height="800" fill="#75898a"/><rect y="700" width="300" height="100" fill="#bfa67c"/><path d="M110 720L122 80 150 40 178 80 190 720z" fill="#4a4a46" stroke="#191512" stroke-width="4"/><path d="M142 140h16v30h-16zM142 340h16v30h-16zM138 660h24v60h-24z" fill="#ffe7b3"/></svg>`,
};

/** The drawing of the crab as a PNG, as a pack keeps its pictures; in a browser only. */
export const crabPng = (): Promise<Blob> => pngOf(TIDE_CRAB_SVG);

/** An address for a drawing that the app's security policy lets through (`blob:`; it refuses `data:`, #1645); in a browser only. */
export const svgAddress = (svg: string): string => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));

/** A drawing as a PNG; in a browser only. */
export async function pngOf(svg: string): Promise<Blob> {
  const image = new Image();
  const address = svgAddress(svg);
  image.src = address;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  URL.revokeObjectURL(address);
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
