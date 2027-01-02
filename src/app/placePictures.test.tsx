// @vitest-environment jsdom
// The pictures of a place's book text on the GM's card (sfm-1, #2043; docs/design/rulings/scene-folds-and-map-labels-
// 2026-12-23.md; page 102, 102-G1 and 102-G2), on the stand-in database. Invented place, words and pictures only (hard
// rule 2). What a player receives is placePictures.scenario.ts. In plain words:
//   * a picture stands in its own section, above its words, with its eye beside it; a diagram has none;
//   * a shut section shows a small copy of its first picture, which takes no tap of its own and says nothing;
//   * an eye's tap shows the picture to the group on the page, a second one hides it; "shown" counts it on a shut heading;
//   * a picture the pack holds no file of leaves nothing, unless players still see it: then its eye stays, to hide it;
//   * a file or the eyes that can't be read say so, with Try again, and no eye is drawn before it is read;
//   * read ahead or between expeditions a shut eye says why it shows nothing; an open one still hides;
//   * a place with no picture asks for none.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { hidePicture } from '../modules/expedition/pictureShows.ts';
import { addPackPicture } from '../modules/library/packPictures.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { PICTURE_LOST } from '../ui/BookRowPictures.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { EYES_UNREAD, PlaceBook } from './PlaceBook.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const LAMPS = { id: 'art-lamps', type: 'art', alt: 'Two lit lamps under low beams.', title: 'The drifting lamps' };
const DOOR = { id: 'art-door', type: 'art', alt: 'An oak door, a letter burnt into its middle plank.', title: '' };
const BINS = { id: 'crop-bins', type: 'crop', alt: 'The four bins from above.', title: 'The bins' };
const STORE = {
  id: 'long-store',
  name: 'Long store',
  type: 'location',
  bookPictures: [LAMPS, DOOR, BINS],
  gm: {
    text: {
      blocks: [
        { id: 'beams', p: 'Low beams.' },
        { h: 'Drifting lamps' },
        { id: 'lamps', p: 'They follow as far as the door.' },
        { picture: LAMPS.id },
        { picture: DOOR.id },
        { h: 'Salt bins' },
        { picture: BINS.id },
        { id: 'bins', p: 'Four long bins.' },
      ],
    },
  },
};
let world: FakeWorld;
let campaign: string;
let gmId: string;
let said: string[];
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

/** The store in the campaign's pack; every picture of it kept but those `without`. */
async function kept({ place = STORE as Record<string, unknown>, without = [] as string[] } = {}) {
  world.tables.library_entries.push({ id: 'entry-store', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'long-store', name: 'Long store', data: place });
  for (const { id } of [LAMPS, DOOR, BINS]) {
    if (without.includes(id)) continue;
    const done = await runCommand(registry, world.db, gm(), addPackPicture, { packId: 'pack-reed', ownerUserId: gmId, mapId: id, type: 'art', image: new Blob([id], { type: 'image/png' }) });
    if (!done.ok) throw new Error(done.message);
  }
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }));
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  said = [];
  let made = 0;
  URL.createObjectURL = vi.fn(() => `blob:picture-${++made}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function card({ place = STORE as Record<string, unknown>, held = false } = {}) {
  const eyes = held ? { blocked: () => void said.push('not here'), group: 1 } : { placeId: 'place-store', group: 1 };
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <PlaceBook db={world.db} user={gm()} campaignId={campaign} data={place} packId="pack-reed" entryId={String(place.id)} read={null} eyes={eyes} explain={(title) => void said.push(title)} onTap={() => undefined} onCreature={() => undefined} onTable={() => undefined} traps={{ group: 1, placeId: held ? null : 'place-store', party: [], held: null, onDone: () => undefined }} />
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
const heading = (name: RegExp) => screen.findByRole('button', { name });
const small = (el: HTMLElement) => el.querySelectorAll('.book-rows__small');
/** A shut section opened once its small copy has come. */
async function open(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const fold = await heading(name);
  await waitFor(() => expect(small(fold)).toHaveLength(1));
  await user.click(fold);
  return document.getElementById(fold.getAttribute('aria-controls')!)!;
}
const lampsEye = () => screen.findByRole('switch', { name: 'Show players: The drifting lamps' });
const isOpen = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true';
/** The pictures shown now, as stored. */
const shown = () => world.tables.picture_shows.filter((s) => s.shown === true && !s.undone).map((s) => [s.group_number, s.entry_kind, s.entry_id]);

describe('the pictures of a place’s text', () => {
  // Purpose (sfm-1, 102-G2): the pictures stand above the section's words though the book prints them after, in the
  // book's order; the eye of each is named by its title, or by what it shows.
  it('stand above their own section’s words, each with its eye', async () => {
    await kept();
    const section = await open(card(), /^Drifting lamps/);
    const drawn = [...section.querySelectorAll('img, p')].map((el) => el.getAttribute('alt') ?? el.textContent);
    expect(drawn).toEqual([LAMPS.alt, DOOR.alt, 'They follow as far as the door.']);
    expect(within(section).getAllByRole('switch').map((eye) => eye.getAttribute('aria-label'))).toEqual(['Show players: The drifting lamps', 'Show players: An oak door, a letter burnt…', 'Show players: They follow as far as the…']);
    expect(screen.queryByRole('img', { name: BINS.alt })).toBeNull();
  });

  // Purpose (hard rule 5): the diagram is there for the GM, with nothing that could show it.
  it('give a diagram no eye', async () => {
    await kept();
    const section = await open(card(), /^Salt bins/);
    expect(within(section).getByRole('img', { name: BINS.alt })).toBeTruthy();
    expect(within(section).getAllByRole('switch').map((eye) => eye.getAttribute('aria-label'))).toEqual(['Show players: Four long bins.']);
  });

  // Purpose (102-G1): the small copy is part of the heading's tap: no control of its own, no words, and gone once the
  // section is open.
  it('show a small copy on a shut heading, with no tap of its own', async () => {
    await kept();
    const user = card();
    const fold = await heading(/^Drifting lamps/);
    await waitFor(() => expect(small(fold)).toHaveLength(1));
    expect(fold.textContent).toBe('Drifting lamps');
    expect(small(fold)[0]!.getAttribute('alt')).toBe('');
    expect(fold.querySelector('button, a, [role], [tabindex]')).toBeNull();
    await user.click(small(fold)[0]!);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(small(fold)).toHaveLength(0);
  });

  // Purpose (sfm-1 with #1697): a heading that is a trap has two taps, its name and its chevron. The small copy stands
  // beside them while it is shut, inside neither, and the chevron opens the section on its pictures.
  it('show the small copy on a shut heading that is a trap, too', async () => {
    const [beams, , ...rest] = STORE.gm.text.blocks;
    const trapped = { ...STORE, hazards: [{ name: 'Drifting lamps', row: 'lamps-head', kind: 'room' }], gm: { text: { blocks: [beams, { id: 'lamps-head', h: 'Drifting lamps' }, ...rest] } } };
    await kept({ place: trapped });
    const user = card({ place: trapped });
    const chevron = await heading(/^What stands under Drifting lamps/);
    const line = chevron.closest('h3')!;
    await waitFor(() => expect(small(line)).toHaveLength(1));
    expect(small(line)[0]!.closest('button')).toBeNull();
    await user.click(chevron);
    expect(small(line)).toHaveLength(0);
    const section = document.getElementById(chevron.getAttribute('aria-controls')!)!;
    expect(within(section).getByRole('img', { name: LAMPS.alt })).toBeTruthy();
  });

  // Purpose (sfm-1): one tap shows it to the group on the page and stores it, the next hides it; a shut heading counts it.
  it('are shown and hidden by their eye, and counted on a shut heading', async () => {
    await kept();
    const user = card();
    await open(user, /^Drifting lamps/);
    await user.click(await lampsEye());
    await waitFor(() => expect(shown()).toEqual([[1, 'image', 'art-lamps']]));
    expect(isOpen(await lampsEye())).toBe(true);
    await user.click(await screen.findByRole('switch', { name: /^Show players: An oak door/ }));
    await waitFor(() => expect(shown()).toHaveLength(2));
    const fold = await heading(/^Drifting lamps/);
    await user.click(fold);
    expect(fold.textContent).toBe('Drifting lamps 2 shown');
    await user.click(fold);
    await user.click(await lampsEye());
    await waitFor(() => expect(shown()).toEqual([[1, 'image', 'art-door']]));
    await user.click(fold);
    expect(fold.textContent).toBe('Drifting lamps 1 shown');
  });

  // Purpose: another device's change is heard, as for the book's rows: its log line asks for the eyes again.
  it('shut the eye that another device hid', async () => {
    await kept();
    const user = card();
    await open(user, /^Drifting lamps/);
    await user.click(await lampsEye());
    await waitFor(() => expect(shown()).toHaveLength(1));
    await runCommand(registry, world.db, gm(), hidePicture, { campaignId: campaign, group: 1, entry: { packId: 'pack-reed', kind: 'image', entryId: 'art-lamps' } });
    await waitFor(async () => expect(isOpen(await lampsEye())).toBe(false));
  });
});

describe('a picture that isn’t there', () => {
  // Purpose (ticket): a picture the pack names and does not hold leaves no hole: no frame, no eye, no small copy, no line.
  it('leaves nothing on the card', async () => {
    await kept({ without: [LAMPS.id, BINS.id] });
    const user = card();
    const section = await open(user, /^Drifting lamps/);
    expect([...section.querySelectorAll('img')].map((img) => img.alt)).toEqual([DOOR.alt]);
    expect(screen.queryByRole('switch', { name: /The drifting lamps/ })).toBeNull();
    const bins = await heading(/^Salt bins/);
    expect(small(bins)).toHaveLength(0);
    await user.click(bins);
    expect(within(document.getElementById(bins.getAttribute('aria-controls')!)!).queryByRole('img')).toBeNull();
    expect(section.parentElement!.parentElement!.querySelectorAll('.place-picture-failed')).toHaveLength(0);
  });

  // Purpose: a heading that held only such a picture has nothing under it, so it is words and no button.
  it('leaves its heading with nothing to open', async () => {
    const place = { ...STORE, gm: { text: { blocks: [{ h: 'The crack' }, { picture: 'art-gone' }, { h: 'Salt bins' }, { picture: BINS.id }] } } };
    await kept({ place });
    await open(card({ place }), /^Salt bins/);
    expect(screen.getByRole('heading', { name: 'The crack' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /The crack/ })).toBeNull();
  });

  // Purpose (hard rule 5: the GM always sees what players see): the pack was updated and lost a picture that players
  // still have. The heading counts it, and its eye is there to hide it; then nothing of it is left.
  it('keeps its eye while players still see it', async () => {
    await kept();
    const first = card();
    await open(first, /^Drifting lamps/);
    await first.click(await lampsEye());
    await waitFor(() => expect(shown()).toHaveLength(1));
    cleanup();
    const place = { ...STORE, bookPictures: [DOOR, BINS] };
    const user = card({ place });
    await waitFor(async () => expect((await heading(/^Drifting lamps/)).textContent).toBe('Drifting lamps 1 shown'));
    const section = await open(user, /^Drifting lamps/);
    expect(within(section).getByText(PICTURE_LOST)).toBeTruthy();
    const lost = within(section).getByRole('switch', { name: 'Show players: the picture' });
    expect(isOpen(lost)).toBe(true);
    await user.click(lost);
    await waitFor(() => expect(shown()).toEqual([]));
    expect(within(section).queryByText(PICTURE_LOST)).toBeNull();
  });

  // Purpose (hard rule 5; review of #2043): the pack was updated and made a diagram of a picture that players still have.
  // A diagram has no eye, but this one's stays until it is hidden, and the heading counts it; also where it is the
  // place's only picture.
  it('keeps its eye while players still see it, though the pack makes a diagram of it', async () => {
    await kept();
    const first = card();
    await open(first, /^Drifting lamps/);
    await first.click(await lampsEye());
    await waitFor(() => expect(shown()).toHaveLength(1));
    cleanup();
    const place = { ...STORE, bookPictures: [{ ...LAMPS, type: 'crop' }], gm: { text: { blocks: [{ h: 'Drifting lamps' }, { picture: LAMPS.id }] } } };
    const user = card({ place });
    await waitFor(async () => expect((await heading(/^Drifting lamps/)).textContent).toBe('Drifting lamps 1 shown'));
    const section = await open(user, /^Drifting lamps/);
    await user.click(within(section).getByRole('switch', { name: 'Show players: The drifting lamps' }));
    await waitFor(() => expect(shown()).toEqual([]));
    expect(within(section).queryByRole('switch')).toBeNull();
    expect(within(section).getByRole('img', { name: LAMPS.alt })).toBeTruthy();
  });
});

describe('a read that fails', () => {
  // Purpose: a lost connection is not a picture the pack lacks: the card says so in the picture's place, and Try again reads it.
  it('says that the picture couldn’t load, and Try again reads it', async () => {
    await kept();
    const from = world.db.storage.from.bind(world.db.storage);
    const storage = vi.spyOn(world.db.storage, 'from').mockImplementation(((bucket: string) => ({ ...from(bucket), list: async () => ({ data: null, error: { message: 'down' } }) })) as never);
    const user = card();
    await user.click(await heading(/^Salt bins/));
    expect(await screen.findByText('The picture couldn’t load.')).toBeTruthy();
    storage.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('img', { name: BINS.alt })).toBeTruthy();
    expect(screen.queryByText('The picture couldn’t load.')).toBeNull();
  });

  // Purpose (#1962): a shut eye would say that players don't see a picture they may be seeing. Until the eyes are read
  // there is none, a shut heading gives no count, and the line above the words says why.
  it('draws no picture’s eye before the eyes are read', async () => {
    await kept();
    world.failTable('picture_shows', 'The connection dropped.');
    const user = card();
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    await open(user, /^Drifting lamps/);
    expect(screen.queryByRole('switch', { name: /The drifting lamps/ })).toBeNull();
    world.failTable('picture_shows', null);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(isOpen(await lampsEye())).toBe(false);
    expect(screen.queryByText(EYES_UNREAD)).toBeNull();
  });
});

describe('where nothing new is shown', () => {
  // Purpose (town-rest, story 50): between expeditions and at a place read ahead a shut eye says why; players keep a
  // picture there, so an open eye says so and still hides it.
  it('says why a shut eye shows nothing, and still hides an open one', async () => {
    await kept();
    const first = card();
    await open(first, /^Drifting lamps/);
    await first.click(await lampsEye());
    await waitFor(() => expect(shown()).toHaveLength(1));
    cleanup();
    const user = card({ held: true });
    await open(user, /^Drifting lamps/);
    await user.click(await screen.findByRole('switch', { name: /^Show players: An oak door/ }));
    expect(said).toEqual(['not here']);
    expect(isOpen(await lampsEye())).toBe(true);
    await user.click(await lampsEye());
    await waitFor(() => expect(shown()).toEqual([]));
    await user.click(await lampsEye());
    expect(said).toEqual(['not here', 'not here']);
    expect(shown()).toEqual([]);
  });
});

// Purpose (ticket: an old pack reads as before): a place with no picture in its text asks for no file and no picture's eye.
it('asks for nothing at a place with no pictures', async () => {
  const place = { ...STORE, bookPictures: undefined, gm: { text: { blocks: [{ h: 'Salt bins' }, { id: 'bins', p: 'Four long bins.' }] } } };
  await kept({ place });
  const files = vi.spyOn(world.db.storage, 'from');
  const tables = vi.spyOn(world.db, 'from');
  await userEvent.click((card({ place }), await heading(/^Salt bins/)));
  expect(await screen.findByRole('switch', { name: 'Show players: Four long bins.' })).toBeTruthy();
  expect(files).not.toHaveBeenCalled();
  expect(tables.mock.calls.map(([table]) => table)).not.toContain('picture_shows');
});
