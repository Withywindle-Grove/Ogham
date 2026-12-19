// @vitest-environment jsdom
// The location view's follow-up (M5b step 1, build orders 7 and 8; docs/plans/m5b-1-travel.md; 06 "Wilderness day",
// "Location view"), clicked through against the stand-in database with the invented Mirewalk rules:
//   the GM's wilderness day puts the time strip and the day controls in one column and the place card and marching
//   order in the other (side by side on a landscape tablet, stacked below that);
//   the GM's place page has no "+ Picture" (gpp-1); a place's picture is hidden, with no toast, the GM shows it with its
//   own eye (ruled B, no toast), and the log's Undo takes it off again; a player's place line shows the picture only when the scene gives them one;
//   a Move that sets off a check (alsoWhen) puts its Hit / Miss line on the time strip's card; its Undo takes it off.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { typePlace } from '../testing/pickPlace.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { registry } from './services.ts';
import { mireRules } from '../modules/expedition/fixtures.ts';
import { addPlacePicture, setPlacePicture } from '../modules/expedition/placePicture.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PlaceLine } from './PlaceCard.tsx';
import { startExpedition } from '../testing/depart.ts';
import { openTab } from '../testing/playerTabs.ts';
import { closePopUp, openDue } from '../testing/openWaiting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
// jsdom has no canvas: the picture goes up as chosen.
vi.mock('./image.ts', async (actual) => ({ ...(await actual<typeof import('./image.ts')>()), shrinkImage: async (file: Blob) => file }));

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash');
  world.addMember(campaign, sam, 'player', wren);
  world.tables.campaigns[0]!.settings = { encumbrance: { mode: 'coin' } };
  world.tables.packs.push({ id: 'pack-mire', owner_user_id: gm, campaign_id: null, name: 'Mirewalk Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const data = { ...mireRules, encumbrance: { mode: 'coin', coin: { tiers: [{ label: 'Light', max: 450, effect: 'Nothing slows you', movement: '115 ft' }] } } };
  world.tables.library_entries.push({ id: 'entry-mire', pack_id: 'pack-mire', kind: 'rulesSet', pack_entry_id: 'mire-rules', name: 'Mirewalk rules', data });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaign, pack_id: 'pack-mire', pack_name: 'Mirewalk Rules', option_choices: {}, overrides: {}, priority: 1 });
  for (const actor of [wren, ash]) world.tables.carrier_loads.push({ actor_id: actor, campaign_id: campaign, tier: 'Light', load: 0, version: 1 });
  return { gm, sam, campaign };
}

async function openScene(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  // The GM's band reads "No session yet" before the first session (st-2).
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await startExpedition(user);
  await waitFor(() => expect(world.tables.travel_groups).toHaveLength(1));
  return user;
}

/**
 * Moss Landing's picture, put on by the two commands "+ Picture" ran (place.addPicture, then place.setPicture): the GM's
 * place page has no "+ Picture" since gpp-1 (gm-place-page GP3, #1387), and the picture's row and pop-up stay.
 */
async function addPicture(gm: string) {
  const landing = world.tables.places.find((p) => p.name === 'Moss Landing')!;
  const campaignId = String(world.tables.campaigns[0]!.id);
  const me = { id: gm, roles: { [campaignId]: 'gm' as const } };
  const place = { id: String(landing.id), name: 'Moss Landing' } as Place;
  const added = await runCommand(registry, world.db, me, addPlacePicture, { campaignId, place, image: new File(['heron'], 'landing.jpg', { type: 'image/jpeg' }) });
  if (!added.ok) throw new Error(added.message);
  const linked = await runCommand(registry, world.db, me, setPlacePicture, { campaignId, place, assetId: added.value });
  if (!linked.ok) throw new Error(linked.message);
}

const toastUndo = async (text: string | RegExp) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });

/** Move with a terrain, an optional route and a place name. */
async function move(user: ReturnType<typeof userEvent.setup>, terrain: RegExp, route: RegExp | null, place: string) {
  await user.click(await screen.findByRole('button', { name: 'Move' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Move the party' }));
  await user.click(within(dialog.getByRole('group', { name: 'Terrain' })).getByRole('button', { name: terrain }));
  if (route) await user.click(within(dialog.getByRole('group', { name: 'Route' })).getByRole('button', { name: route }));
  await typePlace(user, place, 'Place (optional)', dialog);
  await user.click(dialog.getByRole('button', { name: 'Move' }));
}

describe('The wilderness day layout (build order 7)', () => {
  // Purpose: on the GM's wilderness day the time strip heads the day controls (travel card) in the first column, and
  // the place card with the marching order sit in the second column; the CSS puts them side by side from 1024 px.
  it('puts the time strip and the travel card in one column, the place and the marching order in the other', async () => {
    const { gm } = table();
    await openScene(gm);
    const layout = (await screen.findByRole('region', { name: "The party's travel" })).closest('.groups-layout') as HTMLElement;
    expect(layout.className).toContain('groups-layout--day');
    const [main, side] = [layout.querySelector('.groups-layout__main') as HTMLElement, layout.querySelector('.groups-layout__side') as HTMLElement];
    expect(within(main).getByRole('region', { name: "The party's travel" })).toBeTruthy();
    // The time strip (its procedure strip, S7's "Sequence of play") leads the first column.
    expect(within(main).getByRole('group', { name: 'Sequence of play' })).toBeTruthy();
    expect(within(side).queryByRole('group', { name: 'Sequence of play' })).toBeNull();
    expect(within(side).getByRole('region', { name: 'Where the party is' }) && within(layout).getByRole('region', { name: 'The place and the marching order' })).toBeTruthy();
    expect(within(side).getByRole('list', { name: 'Marching order, front to back' })).toBeTruthy();
    expect(within(main).queryByRole('list', { name: 'Marching order, front to back' })).toBeNull();
  });
});

describe("A place's picture (build order 7; ruled B, 2026-11-03)", () => {
  // Purpose: the GM's place page has no "+ Picture" (gpp-1); a picture the GM put on the place is the place's own (an
  // asset of kind 'place', the GM's), its picture piece hidden, shown on the card with its own eye, with no toast (page
  // 92 part 2, 92-7); the eye shows it to the party with no toast too (92-6); the log's Undo of the add takes the
  // picture off again.
  it('no + Picture; a place’s picture is hidden, with its own eye and no toast; the eye shows it; the log’s Undo takes it off', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await move(user, /Bog, 3/, null, 'Moss Landing');
    await screen.findByRole('heading', { name: 'Moss Landing' });
    expect(screen.queryByRole('button', { name: '+ Picture' })).toBeNull();

    await addPicture(gm);
    await screen.findByRole('button', { name: 'Picture: open it' });
    // No toast of the picture's own (the Move's may still stand).
    expect(document.querySelector('.toast')?.textContent ?? '').not.toMatch(/picture/i);
    const landing = world.tables.places.find((p) => p.name === 'Moss Landing')!;
    const pictureOf = () => world.tables.place_pieces.find((pc) => pc.place_id === landing.id && pc.kind === 'picture' && !pc.undone);
    await waitFor(() => expect(pictureOf()).toBeTruthy());
    expect(world.tables.assets.find((a) => a.id === pictureOf()!.asset_id)).toMatchObject({ kind: 'place', visibility: 'gm' });
    // The place page (5b, page 11; TW13, ic-4): the picture is the first row of Pieces and counts with them; the row
    // is the tap that opens it, its eye says the state (closed, not pressed); no state line, no buttons on the row.
    // (Changed by TW13: the row's "Change picture" moved into the picture's pop-up.)
    expect(await screen.findByRole('button', { name: 'Picture: open it' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show players the picture' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Change picture' })).toBeNull();
    // No count at the foot (#1133 B, G3).
    expect(screen.queryByText(/of \d+ shown/)).toBeNull();

    // Its eye shows it to the party with no toast, and a second tap hides it again.
    await user.click(await screen.findByRole('button', { name: 'Show players the picture' }));
    await waitFor(() => expect(world.tables.piece_shows.some((s) => s.piece_id === pictureOf()!.id && s.shown === true && !s.undone)).toBe(true));
    expect(await screen.findByRole('button', { name: 'Hide the picture from players' })).toBeTruthy();
    expect(screen.queryByText('Shown to the party: the picture')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Hide the picture from players' }));
    expect(await screen.findByRole('button', { name: 'Show players the picture' })).toBeTruthy();

    // The log's Undo of the add (the door LogView uses) takes the picture off again.
    const added = [...world.tables.events].reverse().find((e) => e.target_table === 'place_pieces' && e.target_id === pictureOf()!.id && !e.reverts_event_id)!;
    const campaignId = String(world.tables.campaigns[0]!.id);
    expect(await runCommand(registry, world.db, { id: gm, roles: { [campaignId]: 'gm' } }, undoChange, { campaignId, eventId: String(added.id), authorUserId: gm })).toMatchObject({ ok: true });
    await waitFor(() => expect(pictureOf()).toBeUndefined());
  });

  // Purpose (TW13, ic-4): the picture row keeps the thumbnail, "Picture." and its eye, and no buttons of its own; a tap
  // opens it large in the standing pop-up titled "Picture", whose foot has Change and Take it off as stacked buttons
  // with their icons; Take it off happens at once, "Picture taken off." with Undo, which puts it back.
  it('opens the picture from its row; Change and Take it off in the pop-up; Undo puts it back', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await move(user, /Bog, 3/, null, 'Moss Landing');
    await screen.findByRole('heading', { name: 'Moss Landing' });
    await addPicture(gm);
    await screen.findByRole('button', { name: 'Picture: open it' });
    const landing = world.tables.places.find((p) => p.name === 'Moss Landing')!;
    const pictureOf = () => world.tables.place_pieces.find((pc) => pc.place_id === landing.id && pc.kind === 'picture' && !pc.undone);
    const row = (await screen.findByRole('button', { name: 'Picture: open it' })).closest('li') as HTMLElement;
    expect(within(row).getByText('Picture.')).toBeTruthy();
    expect(within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Picture: open it', 'Show players the picture']);
    await user.click(within(row).getByRole('button', { name: 'Picture: open it' }));
    const pop = await screen.findByRole('dialog', { name: 'Picture' });
    const change = within(pop).getByRole('button', { name: 'Change the picture' });
    const takeOff = within(pop).getByRole('button', { name: 'Take the picture off' });
    for (const button of [change, takeOff]) expect(button.className).toContain('stacked-button');
    expect(change.textContent).toBe('Change');
    expect(takeOff.textContent).toBe('Take it off');
    // Change and Take it off are one button group in the foot's own box (la-4; 79-4 G2; #1121), in that order.
    const group = pop.querySelector('.dialog__actions > .button-group');
    expect([...(group?.children ?? [])]).toEqual([change, takeOff]);
    await user.click(takeOff);
    const undo = await toastUndo('Picture taken off.');
    await waitFor(() => expect(pictureOf()).toBeUndefined());
    expect(screen.queryByRole('dialog', { name: 'Picture' })).toBeNull();
    await user.click(undo);
    await waitFor(() => expect(pictureOf()).toBeTruthy());
    expect(await screen.findByRole('button', { name: 'Picture: open it' })).toBeTruthy();
  });

  // Purpose: a player's "where you are" shows the place's picture only when the scene gives them one (the database
  // gives it only once the GM shows the picture itself); the picture alone shows the place's name with it.
  it("a player's place line shows the picture only when the scene gives one", async () => {
    const db = world.db;
    const { container, rerender } = render(<PlaceLine db={db} campaignId="c" place={{ group: 1, name: 'Moss Landing', pieces: [], pictureAssetId: null }} />);
    expect(container.innerHTML).toBe('');
    rerender(<PlaceLine db={db} campaignId="c" place={{ group: 1, name: 'Moss Landing', pieces: [{ id: 'p', kind: 'exit', text: 'A jetty, rotten' }], pictureAssetId: null }} />);
    expect(screen.queryByRole('img', { name: /picture/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /picture/ })).toBeNull();
    rerender(<PlaceLine db={db} campaignId="c" place={{ group: 1, name: 'Moss Landing', pieces: [], pictureAssetId: 'asset-1' }} />);
    expect(screen.getByRole('heading', { name: 'Moss Landing' })).toBeTruthy();
    // No such file for this reader: it says so, and never shows another picture. (Changed by TC8, #270: the failed
    // link says the failed file's line, with Try again; the old words are gone.)
    expect(await screen.findByText('The picture couldn’t load.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText(/couldn't be opened/)).toBeNull();
    expect(screen.queryByRole('img', { name: /picture/ })).toBeNull();
  });

  // Purpose (52-1, TC8): the GM's picture row whose file fails keeps the still block in the thumbnail's place, and
  // under "Picture." says "The picture couldn’t load." with Try again; the eye stays live; the row opens no pop-up
  // while it fails; Try again brings the picture (and the row's tap) back; a second failure says so again.
  it("the GM's picture row says a failed file with Try again; the eye stays live; the row opens nothing", async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await move(user, /Bog, 3/, null, 'Moss Landing');
    await screen.findByRole('heading', { name: 'Moss Landing' });
    await addPicture(gm);
    await screen.findByRole('button', { name: 'Picture: open it' });
    const row = (await screen.findByRole('button', { name: 'Picture: open it' })).closest('li') as HTMLElement;
    fireEvent.error(row.querySelector('img')!);
    expect(await within(row).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(within(row).getByText('Picture.')).toBeTruthy();
    expect(row.querySelector('img')).toBeNull();
    expect(row.querySelector('.place-page__thumb .place-picture--loading')).not.toBeNull();
    expect(within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Try again', 'Show players the picture']);

    // The eye stays live.
    await user.click(within(row).getByRole('button', { name: 'Show players the picture' }));
    await screen.findByRole('button', { name: 'Hide the picture from players' });
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Picture' })).toBeNull();

    // Try again brings the picture and the row's tap back; a second failure says so again.
    await user.click(within(row).getByRole('button', { name: 'Try again' }));
    expect(await within(row).findByRole('button', { name: 'Picture: open it' })).toBeTruthy();
    expect(within(row).queryByText('The picture couldn’t load.')).toBeNull();
    fireEvent.error(row.querySelector('img')!);
    expect(await within(row).findByText('The picture couldn’t load.')).toBeTruthy();
  });

  // Purpose (52-2, TC8): a picture that fails large in its pop-up keeps the still block, says the same line under it
  // with Try again, and keeps the foot's Change and Take it off; Try again shows the picture again.
  it("the picture's pop-up says a failed file under the still block and keeps its foot", async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await move(user, /Bog, 3/, null, 'Moss Landing');
    await screen.findByRole('heading', { name: 'Moss Landing' });
    await addPicture(gm);
    await screen.findByRole('button', { name: 'Picture: open it' });
    await user.click(await screen.findByRole('button', { name: 'Picture: open it' }));
    const pop = await screen.findByRole('dialog', { name: 'Picture' });
    fireEvent.error(pop.querySelector('img.place-picture__full')!);
    const line = await within(pop).findByText('The picture couldn’t load.');
    expect(pop.querySelector('img')).toBeNull();
    const block = pop.querySelector('.place-picture--loading')!;
    expect(block.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Change the picture' })).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Take the picture off' })).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(pop.querySelector('img.place-picture__full')).not.toBeNull());
    expect(within(pop).queryByText('The picture couldn’t load.')).toBeNull();
  });
});

describe("A Move's checks go on the card (build order 8)", () => {
  // Purpose: leaving the causeway sets off the lost check (alsoWhen); its Hit / Miss line lands on the time strip's
  // card, named with why, and the move's Undo takes the line off again.
  it('puts the check a move sets off on the card as Hit / Miss, and Undo takes it off', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await move(user, /Bog, 3/, /Causeway, 1/, 'Moss Landing');
    await toastUndo(/Moved into Moss Landing/);
    expect(screen.queryByRole('button', { name: /Left the Causeway/ })).toBeNull();

    // Move starts on the route the party is on: a tap lets go of the causeway.
    await move(user, /Bog, 3/, /Causeway, 1/, 'Reed Hollow');
    const undo = await toastUndo(/On the card: Going astray/);
    // The check's line is an item of Notices on the place page (notices-for-the-gm), opened to be read.
    const due = await waitFor(() => openDue(user, 'Going astray, Left the Causeway'));
    expect(due.getByRole('button', { name: 'Hit, Going astray, Left the Causeway' })).toBeTruthy();
    expect(due.getByRole('button', { name: 'Miss, Going astray, Left the Causeway' })).toBeTruthy();
    await closePopUp(user);

    await user.click(undo);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hit, Going astray, Left the Causeway' })).toBeNull());
  });
});
