// @vitest-environment jsdom
// The Scene's creature sheet and person sheet (#1673; docs/specs/scene-build.md, SB4; page 97, 97-G29 and 97-G32), from
// the book's own words on the GM's page, on the stand-in database. Invented places, people and words only (hard rule 2).
// What it checks, in plain words:
//   1. a creature's box: every word of its entry once, in the book's order, its links as plain words; a person's: their
//      part, their description, the GM's notes, Wants, each secret, then the stat block they use;
//   2. a stat line's tap opens the creature with no title over it, and Fight meets it with its number at the place;
//   3. the picture's eye: shown at once and stored for the group on the page, no toast, a second tap hides it, two quick
//      taps end as the last one, a refusal puts it back and says why, a failed read says so; no picture, no eye;
//   4. a picture that can't be loaded says so, and Try again loads it;
//   5. a person's box opens their sheet, with a piece or without one, whether they carry anything or not; Fight meets them;
//   6. between expeditions Fight and the eye say why they do nothing, and the sheet stays; a picture players still see can
//      be hidden; at a place read ahead the eye, Fight, Give and Send all each say that the party isn't here.
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { addPackPicture } from '../modules/library/packPictures.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { EYE_UNREAD } from './EntrySheet.tsx';
import { entryWordsOf } from './entryWords.ts';
import { GmPlacePage, NOT_HERE, NOT_SHOWN_YET, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { SceneWaitingProvider } from './sceneWaiting.tsx';
import { usePersonSetting } from './usePersonSetting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const ALT = 'A hunched shape under duckweed, one pale eye open.';
const LURKER = {
  description: 'A grey shape under the [[rule:weed|duckweed]].',
  notes: 'It waits for the last one in line.',
  fields: { AC: '6', HD: '2 (9 hp)' },
  abilities: [{ name: 'Grip', note: 'Holds [[rule:fast|fast]] once it hits.' }],
  imageId: 'art-lurker',
  imageAlt: ALT,
};
const SEDGE = {
  role: 'the weir keeper',
  playerView: { description: 'A tall woman in a salt-stiff coat.' },
  gm: { notes: 'She counts the eels at dawn.', wants: 'her brother’s boat', secrets: ['She waters the ledger ink.', 'The key is false.'] },
  statBlockId: ' keeper-stats ',
  holds: [{ itemId: 'iron-key', note: 'On a cord' }, { itemId: 'reed-lamp' }],
};
const SHED = {
  id: 'eel-shed',
  name: 'The Eel Shed',
  key: '4',
  type: 'location',
  parentId: 'the-weirs',
  playerView: { text: 'A long shed over the water.', people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] },
  contents: [{ statBlockId: 'bog-lurker', count: 3 }],
  gm: {
    text: {
      blocks: [
        { title: 'Danger', box: [{ p: 'Lurkers rise.' }, { statLine: 'Bog lurker: armour 6.', statBlockId: 'bog-lurker' }], tap: { fight: ['bog-lurker'] } },
        { title: 'Reeds', box: [{ p: 'A hag sleeps.' }, { statLine: 'Reed hag: armour 8.', statBlockId: 'reed-hag' }], tap: { fight: ['reed-hag'] } },
        { title: 'Mother Sedge', box: [{ p: 'She knows the tides.' }, { statLine: 'Sedge: armour 7.', statBlockId: 'keeper-stats' }, { statLine: 'Her hound: armour 8.', statBlockId: 'reed-hag' }], tap: { npc: 'mother-sedge' } },
        { title: 'Old Harl', box: [{ p: 'Asleep.' }], tap: { npc: 'old-harl' } },
      ],
    },
  },
};
const WEIRS = { id: 'the-weirs', name: 'The Weirs', type: 'area' };
const SLUICE = { id: 'the-sluice', name: 'The Sluice', key: '5', type: 'location', parentId: 'the-weirs' };

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }));
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
  let made = 0;
  URL.createObjectURL = vi.fn(() => `blob:picture-${++made}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The party at the shed, its pack attached; `picture`: the lurker's file is kept with the pack. */
async function atShed({ picture = true } = {}) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, more: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name, ...more } });
  for (const place of [WEIRS, SHED, SLUICE]) entry('location', place.id, place.name, place);
  entry('statBlock', 'bog-lurker', 'Bog lurker', LURKER);
  entry('statBlock', 'reed-hag', 'Reed hag', { description: 'Older than the weir.' });
  entry('statBlock', 'keeper-stats', 'Harbour keeper', { fields: { AC: '7' } });
  entry('npc', 'mother-sedge', 'Mother Sedge', SEDGE);
  entry('npc', 'old-harl', 'Old Harl', { role: 'a ferryman' });
  entry('item', 'iron-key', 'Iron key', { description: 'Cold, and too large for the door.' });
  entry('item', 'reed-lamp', 'Reed lamp', {});
  if (picture) {
    const kept = await runCommand(registry, world.db, gm(), addPackPicture, { packId: 'pack-reed', ownerUserId: gmId, mapId: 'art-lurker', type: 'art', image: new Blob(['lurker'], { type: 'image/png' }) });
    if (!kept.ok) throw new Error(kept.message);
  }
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  return { trip, row: await moveTo(trip, SHED) };
}

/** The party moved to `place`; where it now is. */
async function moveTo(trip: string, place: { id: string; name: string } & Record<string, unknown>) {
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: place.id, name: place.name, data: place } });
  if (!moved.ok) throw new Error(moved.message);
  return (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
}

function page({ trip, row }: Awaited<ReturnType<typeof atShed>>, between = false) {
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={between ? null : trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

const LURKER_LINE = 'Bog lurker: armour 6.';
async function openLurker(user: ReturnType<typeof page>) {
  await user.click(await screen.findByRole('button', { name: LURKER_LINE }));
  return screen.findByRole('dialog', { name: 'Bog lurker' });
}
const eyeIn = (sheet: HTMLElement) => within(sheet).findByRole('switch', { name: 'Show the picture to the players' });
const isOpen = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true';
/** The pictures shown now, as stored. */
const shown = () => world.tables.picture_shows.filter((s) => s.shown === true && !s.undone).map((s) => [s.group_number, s.pack_entry_id ?? s.entry_id ?? s.entry_name]);
const box = (sheet: HTMLElement) => sheet.querySelector('.entry-box')!.textContent;

describe('1. the pack’s box, word for word', () => {
  const read = (entries: { kind: string; id: string; name: string; data: Record<string, unknown> }[]): AtHandRead => ({
    packs: [{ packId: 'reed', shortName: 'Reed' }],
    entries: entries.map((e) => ({ packId: 'reed', kind: e.kind, packEntryId: e.id, name: e.name, data: { id: e.id, name: e.name, ...e.data } })),
  });
  const keeper = { kind: 'statBlock', id: 'keeper-stats', name: 'Harbour keeper', data: { fields: { AC: '7' } } };

  // Purpose: a creature's first words follow its name, its other words come next, and a link in them reads as its words.
  it('reads a creature whole, with its links as plain words', () => {
    const found = entryWordsOf(read([{ kind: 'statBlock', id: 'bog-lurker', name: 'Bog lurker', data: LURKER }]), 'reed', 'statBlock', 'bog-lurker')!;
    expect(found.lead).toBe('A grey shape under the duckweed.');
    expect(found.paragraphs).toEqual(['It waits for the last one in line.']);
    expect(found.shown!.abilities).toEqual([{ name: 'Grip', note: 'Holds fast once it hits.' }]);
    expect(found.shown!.notes).toEqual([]);
    expect(found.picture).toEqual({ path: 'reed/art-lurker', alt: ALT });
  });

  // Purpose: nothing the pack wrote of a person is left out, and nothing is said twice.
  it('reads a person’s part, words, notes, wants and every secret, each once', () => {
    const found = entryWordsOf(read([{ kind: 'npc', id: 'mother-sedge', name: 'Mother Sedge', data: SEDGE }, keeper]), 'reed', 'npc', 'mother-sedge')!;
    expect([found.lead, ...found.paragraphs]).toEqual(['the weir keeper', 'A tall woman in a salt-stiff coat.', 'She counts the eels at dawn.']);
    expect(found.lines).toEqual([{ label: 'Wants', text: 'her brother’s boat' }, { label: 'Secret', text: 'She waters the ledger ink.' }, { label: 'Secret', text: 'The key is false.' }]);
    expect(found.uses).toBe('Harbour keeper');
    const same = entryWordsOf(read([{ kind: 'npc', id: 'odo', name: 'Odo', data: { role: 'A smuggler.', playerView: { description: 'A smuggler.' }, statBlockId: 'odo-stats' } }, { ...keeper, id: 'odo-stats', name: 'Odo' }]), 'reed', 'npc', 'odo')!;
    expect([same.lead, ...same.paragraphs]).toEqual(['A smuggler.']);
    expect(same.uses).toBeNull();
  });

  // Purpose: an entry no attached pack has, and a person with no stat block, are told apart from an empty one.
  it('gives nothing for an entry no pack has, and no block for a person with none', () => {
    const packs = read([{ kind: 'npc', id: 'old-harl', name: 'Old Harl', data: {} }]);
    expect(entryWordsOf(packs, 'reed', 'npc', 'nobody')).toBeNull();
    expect(entryWordsOf(packs, 'reed', 'npc', 'old-harl')).toMatchObject({ lead: '', paragraphs: [], shown: null, picture: null });
  });
});

describe('2. a creature’s sheet', () => {
  // Purpose (97-G32; Francis, 22 Dec): the stat line's tap opens the box with no title over it, and one accent, Fight.
  it('opens from the stat line, with the pack’s words and one Fight', async () => {
    const user = page(await atShed());
    const sheet = await openLurker(user);
    expect(sheet.querySelector('.dialog__title')).toBeNull();
    expect(box(sheet)).toBe('Bog lurker – A grey shape under the duckweed.It waits for the last one in line.AC 6 HD 2 (9 hp)Grip: Holds fast once it hits.');
    expect([...sheet.querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Fight']);
  });

  // Purpose: Fight meets that creature with the number the place gives, once, and the sheet leaves the encounter its room.
  it('Fight starts the encounter with its number at the place', async () => {
    const user = page(await atShed());
    const sheet = await openLurker(user);
    await user.click(within(sheet).getByRole('button', { name: 'Fight' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toMatchObject([{ statBlockId: 'bog-lurker', count: 3 }]);
    expect(screen.queryByRole('dialog', { name: 'Bog lurker' })).toBeNull();
  });

  // Purpose (#2096): a creature opened from the night's Danger box meets the night's group, as the box itself does; the same
  // creature opened from a box that starts no fight meets every group of it at the place.
  it.each([
    ['the night’s box', 0, [{ statBlockId: 'bog-lurker', count: 5 }]],
    ['a box that starts no fight', 1, [{ statBlockId: 'bog-lurker', count: 2 }, { statBlockId: 'bog-lurker', count: 5 }]],
  ])('Fight from %s starts its own creatures', async (_from, at, pieces) => {
    const line = { statLine: LURKER_LINE, statBlockId: 'bog-lurker' };
    const reeds = {
      id: 'the-reeds',
      name: 'The Reeds',
      key: '6',
      type: 'location',
      parentId: 'the-weirs',
      contents: [{ id: 'by-day', statBlockId: 'bog-lurker', count: 2 }, { id: 'by-night', statBlockId: 'bog-lurker', count: 5 }],
      gm: { text: { blocks: [{ title: 'By night', box: [{ p: 'Lurkers rise.' }, line], tap: { fight: ['by-night'] } }, { title: 'Tracks', box: [{ p: 'Claws.' }, line] }] } },
    };
    const { trip } = await atShed();
    world.tables.library_entries.push({ id: 'entry-the-reeds', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'the-reeds', name: reeds.name, data: reeds });
    const user = page({ trip, row: await moveTo(trip, reeds) });
    await user.click((await screen.findAllByRole('button', { name: LURKER_LINE }))[at]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Bog lurker' })).getByRole('button', { name: 'Fight' }));
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([pieces]));
  });

  // Purpose (#2446): a creature met only by chance is not in Location, so its own sheet still starts it with its number.
  it('Fight starts a creature met only by chance with its number', async () => {
    const reeds = {
      id: 'the-reeds',
      name: 'The Reeds',
      key: '6',
      type: 'location',
      parentId: 'the-weirs',
      contents: [{ statBlockId: 'bog-lurker', count: '4d6', ifMet: true }],
      gm: { text: { blocks: [{ title: 'Tracks', box: [{ p: 'Claws.' }, { statLine: LURKER_LINE, statBlockId: 'bog-lurker' }] }] } },
    };
    const { trip } = await atShed();
    world.tables.library_entries.push({ id: 'entry-the-reeds', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'the-reeds', name: reeds.name, data: reeds });
    const user = page({ trip, row: await moveTo(trip, reeds) });
    await user.click(await screen.findByRole('button', { name: LURKER_LINE }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Bog lurker' })).getByRole('button', { name: 'Fight' }));
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([[{ statBlockId: 'bog-lurker', count: '4d6' }]]));
  });

  // Purpose (hard rule 10): between expeditions Fight still answers, starts nothing, and the sheet stays to be read.
  it('between expeditions, Fight says why it starts nothing', async () => {
    const user = page(await atShed(), true);
    const sheet = await openLurker(user);
    await user.click(within(sheet).getByRole('button', { name: 'Fight' }));
    expect(await screen.findByText(NOT_UNDER_WAY.title)).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: 'Bog lurker' })).toBeTruthy();
  });
});

describe('3. the picture’s eye', () => {
  // Purpose: one tap shows the picture to the group and stores it, with no toast; the sheet opened again has the eye
  // open; a second tap hides it.
  it('shows the picture to the group, and hides it again', async () => {
    const user = page(await atShed());
    let sheet = await openLurker(user);
    expect(await within(sheet).findByRole('img', { name: ALT })).toBeTruthy();
    const eye = await eyeIn(sheet);
    expect(isOpen(eye)).toBe(false);
    await user.click(eye);
    expect(isOpen(eye)).toBe(true);
    await waitFor(() => expect(shown()).toHaveLength(1));
    expect(shown()[0]![0]).toBe(1);
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    sheet = await openLurker(user);
    const again = await eyeIn(sheet);
    await waitFor(() => expect(isOpen(again)).toBe(true));
    await user.click(again);
    await waitFor(() => expect(shown()).toEqual([]));
    expect(isOpen(again)).toBe(false);
  });

  // Purpose: two quick taps end as the last one: the second waits for the first, and never makes a second copy.
  it('two quick taps end hidden', async () => {
    const user = page(await atShed());
    const eye = await eyeIn(await openLurker(user));
    await user.dblClick(eye);
    expect(isOpen(eye)).toBe(false);
    await waitFor(() => expect(world.tables.picture_shows).toHaveLength(1));
    await waitFor(() => expect(shown()).toEqual([]));
    expect(isOpen(eye)).toBe(false);
  });

  // Purpose: a show the database refuses puts the eye back and says the reason as it came.
  it('goes back and says why when it is refused', async () => {
    const user = page(await atShed());
    const eye = await eyeIn(await openLurker(user));
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'show_picture' ? Promise.resolve({ data: null, error: { code: 'P0001', message: "There's nobody in that group." } }) : rpc(name as never, args))) as never);
    await user.click(eye);
    expect(await screen.findByText("There's nobody in that group.")).toBeTruthy();
    expect(isOpen(eye)).toBe(false);
    expect(shown()).toEqual([]);
  });

  // Purpose: an eye that may be wrong never looks sure: a failed read draws no eye, says so, and Try again reads it.
  it('says a failed read of the eye, and Try again reads it', async () => {
    const there = await atShed();
    const rpc = world.db.rpc.bind(world.db);
    let down = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (down && name === 'picture_eye' ? Promise.resolve({ data: null, error: { message: 'down' } }) : rpc(name as never, args))) as never);
    const user = page(there);
    const sheet = await openLurker(user);
    expect(await within(sheet).findByText(EYE_UNREAD)).toBeTruthy();
    expect(within(sheet).queryByRole('switch')).toBeNull();
    down = false;
    await user.click(within(sheet).getByRole('button', { name: 'Try again' }));
    expect(await eyeIn(sheet)).toBeTruthy();
    expect(within(sheet).queryByText(EYE_UNREAD)).toBeNull();
  });

  // Purpose: a creature whose pack gives no picture has none, no eye, and nothing is asked of the database for it.
  it('draws no picture and no eye for a creature with none', async () => {
    const user = page(await atShed());
    const rpc = vi.spyOn(world.db, 'rpc');
    await user.click(await screen.findByRole('button', { name: 'Reed hag: armour 8.' }));
    const sheet = await screen.findByRole('dialog', { name: 'Reed hag' });
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(within(sheet).queryByRole('img')).toBeNull();
    expect(within(sheet).queryByRole('switch')).toBeNull();
    expect(rpc.mock.calls.filter(([name]) => (name as string) === 'picture_eye')).toHaveLength(0);
  });
});

describe('6. where nothing here may be shown or given', () => {
  // Purpose (town-rest, story 50): between expeditions the eye says so and shows no player the picture.
  it('between expeditions, the eye says so and writes nothing', async () => {
    const user = page(await atShed(), true);
    const sheet = await openLurker(user);
    const eye = await eyeIn(sheet);
    await user.click(eye);
    expect(await screen.findByText(NOT_SHOWN_YET.title)).toBeTruthy();
    expect(isOpen(eye)).toBe(false);
    expect(world.tables.picture_shows).toEqual([]);
    expect(world.tables.assets.filter((a) => a.kind === 'mapView')).toEqual([]);
  });

  // Purpose: a picture still shown when the expedition ended has its eye open, as players see it still; a tap hides it,
  // and the next tap says that nothing new is shown now.
  it('between expeditions, a picture still shown has its eye open and can be hidden', async () => {
    const there = await atShed();
    const during = page(there);
    await during.click(await eyeIn(await openLurker(during)));
    await waitFor(() => expect(shown()).toHaveLength(1));
    cleanup();
    const user = page(there, true);
    const eye = await eyeIn(await openLurker(user));
    expect(isOpen(eye)).toBe(true);
    await user.click(eye);
    await waitFor(() => expect(shown()).toEqual([]));
    expect(isOpen(eye)).toBe(false);
    await user.click(eye);
    expect(await screen.findByText(NOT_SHOWN_YET.title)).toBeTruthy();
    expect(shown()).toEqual([]);
  });

  // Purpose: the party is at the sluice and the GM reads the shed ahead: the creature and the person open to be read,
  // but the eye, Fight, Give and Send all each say that the party isn't here and write nothing; a thing Sedge gave away
  // at the shed before says at which place.
  it('at a place read ahead, each button says that the party isn’t here and writes nothing', async () => {
    const { trip, row: shed } = await atShed();
    const wren = world.tables.actors.find((a) => a.name === 'Wren')!.id as string;
    const gave = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: wren, placeId: shed.place!.id, things: [{ libraryEntryId: 'entry-iron-key', qty: 1 }], coins: {}, rows: ['held:mother-sedge:iron-key'] });
    expect(gave.ok).toBe(true);
    const user = page({ trip, row: await moveTo(trip, SLUICE) });
    await user.click(await within(await screen.findByRole('navigation', { name: 'Where it sits' })).findByRole('button', { name: 'The Weirs' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'The Weirs: Locations' })).getByRole('button', { name: /^4 The Eel Shed/ }));
    await screen.findByRole('region', { name: /^Reading ahead/ });
    const before = world.tables.events.length;
    const refuses = async (button: HTMLElement) => {
      await user.click(button);
      expect(await screen.findByText(NOT_HERE.title)).toBeTruthy();
      // The next tap puts the pop-up away.
      await user.click(document.querySelector('.entry-box')!);
      await waitFor(() => expect(screen.queryByText(NOT_HERE.title)).toBeNull());
    };
    const lurker = await openLurker(user);
    await refuses(await eyeIn(lurker));
    await refuses(within(lurker).getByRole('button', { name: 'Fight' }));
    await user.click(within(lurker).getByRole('button', { name: /Close/ }));
    await user.click(screen.getByRole('button', { name: 'Open Mother Sedge' }));
    const sedge = await screen.findByRole('dialog', { name: 'Mother Sedge' });
    expect(await within(sedge).findByText('Sent before: Iron key, to Wren, at 4. The Eel Shed.')).toBeTruthy();
    for (const name of ['Give Reed lamp', 'Send all', 'Fight']) await refuses(within(sedge).getByRole('button', { name }));
    expect(world.tables.events).toHaveLength(before);
    expect(world.tables.waiting_encounters).toEqual([]);
    expect(world.tables.picture_shows).toEqual([]);
  });

  // Purpose (#2191; 97-G31): at a place read ahead a magic item she carries opens to be read, its real name and each row,
  // with no eye and no word that the eyes can't be read; its Give says that the party isn't here.
  it('at a place read ahead, a magic item opens to be read, with no eyes', async () => {
    const { trip } = await atShed();
    const sedge = world.tables.library_entries.find((e) => e.id === 'entry-mother-sedge')!;
    const magicItem = { name: 'Comb of the Tides', properties: [{ id: 'calm', lead: 'Calm', text: 'It calms one wave.' }] };
    sedge.data = { ...(sedge.data as object), holds: [{ itemId: 'iron-key', text: 'A shell comb', magicItem }] };
    const user = page({ trip, row: await moveTo(trip, SLUICE) });
    await user.click(await within(await screen.findByRole('navigation', { name: 'Where it sits' })).findByRole('button', { name: 'The Weirs' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'The Weirs: Locations' })).getByRole('button', { name: /^4 The Eel Shed/ }));
    await screen.findByRole('region', { name: /^Reading ahead/ });
    await user.click(screen.getByRole('button', { name: 'Open Mother Sedge' }));
    await user.click(await within(await screen.findByRole('dialog', { name: 'Mother Sedge' })).findByText('A shell comb'));
    const item = await screen.findByRole('dialog', { name: 'Comb of the Tides' });
    expect(within(item).getByText('It calms one wave.', { exact: false })).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(within(item).queryAllByRole('switch')).toEqual([]);
    expect(within(item).queryByText(EYES_UNREAD)).toBeNull();
    await user.click(within(item).getByRole('button', { name: 'Give' }));
    expect(await screen.findByText(NOT_HERE.title)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Give a shell comb' })).toBeNull();
  });
});

describe('4. a picture that can’t be loaded', () => {
  // Purpose: a file that isn't there is said in words with Try again; the box is read all the same.
  it('says so, and Try again loads it', async () => {
    const user = page(await atShed({ picture: false }));
    const sheet = await openLurker(user);
    expect(await within(sheet).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(box(sheet)).toContain('A grey shape under the duckweed.');
    await runCommand(registry, world.db, gm(), addPackPicture, { packId: 'pack-reed', ownerUserId: gmId, mapId: 'art-lurker', type: 'art', image: new Blob(['lurker'], { type: 'image/png' }) });
    await user.click(within(sheet).getByRole('button', { name: 'Try again' }));
    expect(await within(sheet).findByRole('img', { name: ALT })).toBeTruthy();
  });
});

describe('5. a person’s sheet', () => {
  // Purpose (97-G29): the box, then what she carries with what it does and the book's note; Hire is not on the sheet yet.
  it('shows the box and what she carries, with Fight and no Hire', async () => {
    const user = page(await atShed());
    await user.click(await screen.findByRole('button', { name: 'Open Mother Sedge' }));
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge' });
    expect(box(sheet)).toBe(
      'Mother Sedge – the weir keeperA tall woman in a salt-stiff coat.She counts the eels at dawn.Wants: her brother’s boatSecret: She waters the ledger ink.Secret: The key is false.Harbour keeperAC 7',
    );
    expect((await within(sheet).findByText('Iron key')).closest('li')!.textContent).toBe('Iron key – Cold, and too large for the door.On a cord');
    expect(within(sheet).queryByRole('button', { name: /Hire/ })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Give Iron key' }));
    expect(await screen.findByRole('dialog', { name: 'Give the Iron key' })).toBeTruthy();
  });

  // Purpose: her own stat line in her box is words of the box and no button of its own, so it never opens her numbers
  // without her name (its tap is in `tests/layout/entrySheets.spec.ts`), also when the pack writes her stat block's id with
  // spaces round it, as SEDGE's here; another creature's line opens that creature.
  it('her own stat line is no button of its own, and another creature’s line opens that one', async () => {
    const user = page(await atShed());
    expect(await screen.findByText('Sedge: armour 7.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sedge: armour 7.' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Her hound: armour 8.' }));
    expect(await screen.findByRole('dialog', { name: 'Reed hag' })).toBeTruthy();
  });

  // Purpose: a person opened from another pack, with the same id as one named here, has things of their own: neither's
  // things stand in for the other's, so nothing of the wrong person can be given.
  it('keeps two packs’ people of one id apart', async () => {
    await atShed();
    world.tables.packs.push({ ...world.tables.packs.find((p) => p.id === 'pack-reed')!, id: 'pack-marsh', name: 'The Low Marsh' });
    world.tables.campaign_packs.push({ id: 'cp-marsh', campaign_id: campaign, pack_id: 'pack-marsh', pack_name: 'The Low Marsh', option_choices: {}, overrides: {}, priority: 2 });
    const add = (kind: string, id: string, name: string, more: Record<string, unknown>) => world.tables.library_entries.push({ id: `marsh-${id}`, pack_id: 'pack-marsh', kind, pack_entry_id: id, name, data: { id, name, ...more } });
    add('npc', 'mother-sedge', 'Mother Sedge of the Marsh', { holds: [{ itemId: 'marsh-bell' }] });
    add('item', 'marsh-bell', 'Marsh bell', {});
    const opened = { packId: 'pack-marsh', entryId: 'mother-sedge' };
    const { result } = renderHook(() => usePersonSetting({ db: world.db, userId: gmId, readerId: gmId, campaignId: campaign, here: ['mother-sedge'], opened, placePack: 'pack-reed', version: 0 }));
    await waitFor(() => expect(result.current.known).toBe(true));
    const thingsOf = (key: string) => result.current.setting!.holds.get(key)!.holds.things.map((t) => t.name);
    expect(thingsOf('mother-sedge')).toEqual(['Iron key', 'Reed lamp']);
    expect(thingsOf(result.current.openedKey!)).toEqual(['Marsh bell']);
  });

  // Purpose: things that can't be read say so, and Try again reads them; they never read as "carries nothing".
  it('says when what she carries couldn’t be read, and Try again reads it', async () => {
    const there = await atShed();
    world.failTable('events', 'down');
    const user = page(there);
    await user.click(await screen.findByRole('button', { name: 'Open Mother Sedge' }));
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge' });
    const again = await within(sheet).findByRole('button', { name: 'Try again' });
    expect(within(sheet).getByText('Carries')).toBeTruthy();
    world.failTable('events', null);
    await user.click(again);
    expect(await within(sheet).findByText('Iron key')).toBeTruthy();
  });

  // Purpose: someone who carries nothing and whom no piece names opens the same sheet, with no Carries; Fight meets them.
  it('opens for a person who carries nothing, and Fight meets them', async () => {
    const user = page(await atShed());
    await user.click(await screen.findByRole('button', { name: 'Open Old Harl' }));
    const sheet = await screen.findByRole('dialog', { name: 'Old Harl' });
    expect(box(sheet)).toBe('Old Harl – a ferrymanNot in your packs: a stat line for this character.');
    await waitFor(() => expect(within(sheet).queryByLabelText('Reading what they carry')).toBeNull());
    expect(within(sheet).queryByText('Carries')).toBeNull();
    expect(within(sheet).queryByText(/Edit the piece/)).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Fight' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toMatchObject([{ npcId: 'old-harl' }]);
    expect(screen.queryByRole('dialog', { name: 'Old Harl' })).toBeNull();
  });
});
