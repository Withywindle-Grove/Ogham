// @vitest-environment jsdom
// Which copy of a portrait is shown where (Francis, 29 Dec 2026: "Let's size up the copy kept of the image"): the circles
// show the picture's small file, and the Portrait pop-up its larger copy, or the small file where there is no larger one.
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FILES_BUCKET, forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Portrait, PortraitPicker } from './Portrait.tsx';

let world: FakeWorld;
const small = 'c-ferry/face';
const file = () => new Blob(['a face'], { type: 'image/jpeg' });
const link = (path: string) => `https://files.example/${path}?signed`;
const pictureIn = (element: HTMLElement) => element.querySelector('img')?.getAttribute('src') ?? null;

beforeEach(async () => {
  forgetFileLinks();
  world = createFakeDb();
  const gm = world.addPerson('gm@example.test', 'Ash');
  world.signInAs(gm);
  world.tables.members.push({ id: 'm-gm', campaign_id: 'c-ferry', user_id: gm, base_role: 'gm' });
  world.tables.assets.push({ id: 'face', campaign_id: 'c-ferry', kind: 'portrait', name: 'Wren', visibility: 'all', uploaded_by: gm });
  await world.db.storage.from(FILES_BUCKET).upload(small, file());
});
afterEach(cleanup);

const keepLarge = () => world.db.storage.from(FILES_BUCKET).upload(`${small}-large`, file());
/** The picker as the Portrait pop-up opens it, or as a page's own form does. */
const picker = (opensLarge = true) =>
  render(<PortraitPicker db={world.db} campaignId="c-ferry" name="Wren" currentAssetId="face" choice={null} onChoice={() => undefined} opensLarge={opensLarge} />).container;

describe('which copy of a portrait is shown', () => {
  // Purpose: the pop-up shows the larger copy; a circle elsewhere, and the picker inside a form, stay with the small file.
  it('shows the larger copy in the pop-up, and the small file everywhere else', async () => {
    await keepLarge();
    const popUp = picker();
    await waitFor(() => expect(pictureIn(popUp)).toBe(link(`${small}-large`)));
    const inForm = picker(false);
    await waitFor(() => expect(pictureIn(inForm)).toBe(link(small)));
    const circle = render(<Portrait db={world.db} campaignId="c-ferry" assetId="face" name="Wren" size="head" />).container;
    await waitFor(() => expect(pictureIn(circle)).toBe(link(small)));
  });

  // Purpose: a portrait set before larger copies were kept, or from a small picture, still shows: its small file.
  it('shows the small file in the pop-up when there is no larger copy', async () => {
    const popUp = picker();
    await waitFor(() => expect(pictureIn(popUp)).toBe(link(small)));
  });

  // Purpose: a larger copy whose link no longer opens (another device took it away) gives way to the small file.
  it('shows the small file when the larger copy does not open', async () => {
    await keepLarge();
    const popUp = picker();
    await waitFor(() => expect(pictureIn(popUp)).toBe(link(`${small}-large`)));
    fireEvent.error(popUp.querySelector('img')!);
    expect(pictureIn(popUp)).toBe(link(small));
  });
});
