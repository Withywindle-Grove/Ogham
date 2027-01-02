// @vitest-environment jsdom
// End expedition's pop-up and the packs' places (#2496; the drawing `near-and-tree`, approved 2026-12-29): the pick as it
// opens, the path and its levels, a typed name, and what it does while the places are read or can't be. The rules of
// Near here have their own tests (`endPlaces.test.ts`). On the stand-in database; invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPackPlaces, type Place } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { EndExpedition, PICK_WHERE_FIRST, type EndPlace } from './EndExpedition.tsx';

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetPackPlaces();
});
afterEach(() => cleanup());

const UNITS = { turn: 600, hour: 3600, day: 86_400 };

const PLACES = [
  { id: 'fen', name: 'Saltmere Fen', type: 'region', parentId: null },
  { id: 'banks', name: 'The Sallow Banks', type: 'area', parentId: 'fen' },
  { id: 'chapel', name: 'The Drowned Chapel', type: 'location', parentId: 'banks', key: '4', exploration: 'dungeon' },
  { id: 'mossford', name: 'Mossford', type: 'location', parentId: 'banks', key: '1', settlement: { size: 'Small town' } },
  { id: 'inn', name: 'Thornwick Ferry Inn', type: 'location', parentId: 'banks', key: '2', settlement: { size: 'Inn' } },
  { id: 'port', name: 'Eelport', type: 'area', parentId: 'fen', settlement: { size: 'Town' } },
  { id: 'quay', name: 'The Eel Quay', type: 'building', parentId: 'port', key: '1' },
  { id: 'marsh', name: 'The Marsh', type: 'area', parentId: 'fen' },
  { id: 'hut', name: 'The Hut', type: 'location', parentId: 'marsh' },
];

/** The GM of a campaign with the fen's pack; `placeRow` makes one of the campaign's own places, the last one the newest. */
function table({ packs = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  if (packs) {
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'The Fen', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-11-14T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'The Fen', option_choices: {}, overrides: {}, priority: 1 });
    for (const data of PLACES) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  }
  let made = 0;
  const placeRow = (name: string, entryId: string | null = null): Place => {
    const at = `2026-11-14T00:00:0${++made}Z`;
    world.tables.places.push({
      id: `place-${made}`, campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: gm, pack_id: entryId && 'pack-fen', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: at, updated_at: at,
    });
    return { id: `place-${made}`, campaignId: campaign, name, description: '', notes: null, version: 1, notesVersion: 0, pack: entryId ? { packId: 'pack-fen', entryId, type: '', parentId: null, key: null } : null } as unknown as Place;
  };
  world.signInAs(gm);
  return { campaign, placeRow };
}

/** The pop-up, for a party at `current`; gives what it is told at the end. */
function open(campaignId: string, current: Place | null, recent: readonly Place[] = []) {
  const onEnd = vi.fn<(place: EndPlace, days: number) => void>();
  render(<EndExpedition db={world.db} campaignId={campaignId} recent={recent} current={current} units={UNITS} onEnd={onEnd} onClose={() => undefined} />);
  return { onEnd, user: userEvent.setup() };
}

const part = (name: string) => within(screen.getByRole('region', { name }));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const pressed = () => screen.getAllByRole('button', { pressed: true }).map((el) => el.textContent?.trim());
const ended = (onEnd: ReturnType<typeof open>['onEnd']) => {
  const [place, days] = onEnd.mock.calls.at(-1)!;
  return [place.kind === 'pack' ? place.place.entryId : place.kind === 'place' ? place.place.id : place.name, days];
};

describe('as it opens', () => {
  // Purpose: the nearest settlement outside the dungeon is picked and named on the main button, so one tap ends the
  // expedition there; what it is and its Region stand under its name.
  it('picks the nearest settlement, and one tap ends there', async () => {
    const t = table();
    const { onEnd, user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await user.click(await screen.findByRole('button', { name: 'End at Mossford' }));
    expect(ended(onEnd)).toEqual(['mossford', 0]);
    expect(part('Near here').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['Mossford Small town, Saltmere Fen', 'Thornwick Ferry Inn Inn, Saltmere Fen']);
    expect(pressed()).toEqual(['Mossford Small town, Saltmere Fen']);
  });

  // Purpose: Recently visited has two rows at most, settlements and typed places, newest first; it leaves out the
  // party's own place, a pack's place that is no settlement, and one that Near here has.
  it('lists what was visited lately, with nothing twice', async () => {
    const t = table();
    t.placeRow('The oldest camp');
    t.placeRow('Eelport', 'port');
    t.placeRow('The Hut', 'hut');
    t.placeRow('Mossford', 'mossford');
    t.placeRow('Camp by the Weir');
    open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await screen.findByRole('button', { name: 'End at Mossford' });
    expect(part('Recently visited').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['Camp by the Weir Added by you', 'Eelport Town, Saltmere Fen']);
  });

  // Purpose: where the app can't tell which is near, none is picked; End expedition then says why and ends nothing
  // (hard rule 10).
  it('picks none in an Area with no settlement, and says why', async () => {
    const t = table();
    const { onEnd, user } = open(t.campaign, t.placeRow('The Hut', 'hut'));
    expect(await screen.findByRole('region', { name: 'Near here' })).toBeTruthy();
    await screen.findByRole('button', { name: /^Mossford/ });
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
    await user.click(button('End expedition'));
    expect(await screen.findByText(PICK_WHERE_FIRST.title)).toBeTruthy();
    expect(onEnd).not.toHaveBeenCalled();
  });

  // Purpose: with no pack's place and nothing visited, New place is a field from the start, with no heading over nothing
  // and no path; it does not take the focus, so no keyboard opens by itself (A4).
  it('with nothing to pick, has the field from the start, with no keyboard', async () => {
    const t = table({ packs: false });
    open(t.campaign, t.placeRow('The Old Mill'));
    expect(document.activeElement).not.toBe(await screen.findByRole('textbox', { name: 'New place' }));
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('the path and its levels', () => {
  // Purpose: the path runs from World to the Area of the party's place. A name opens its level over Near here: a row
  // that holds places goes in, any other is picked; the row the party is in says so.
  it('goes from the Area to World and into another Area', async () => {
    const t = table();
    const { onEnd, user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    const path = within(await screen.findByRole('navigation', { name: 'Where it sits' }));
    expect(path.getAllByRole('button').map((el) => el.textContent)).toEqual(['World', 'Saltmere Fen', 'The Sallow Banks']);
    await user.click(path.getByRole('button', { name: 'The Sallow Banks' }));
    expect(part('The Sallow Banks').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['1 Mossford Small town', '2 Thornwick Ferry Inn Inn', '4 The Drowned Chapel Location Party here']);
    await user.click(path.getByRole('button', { name: 'World' }));
    await user.click(part('World').getByRole('button', { name: /Saltmere Fen/ }));
    expect(part('Saltmere Fen').getByRole('button', { name: /The Sallow Banks/ }).textContent).toContain('Party here');
    // An Area that only holds places goes in, and is no pick itself.
    await user.click(part('Saltmere Fen').getByRole('button', { name: /The Marsh/ }));
    expect(button('End at Mossford')).toBeTruthy();
    expect(part('The Marsh').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['The Hut Location']);
    await user.click(part('The Marsh').getByRole('button', { name: /The Hut/ }));
    await user.click(button('End at The Hut'));
    expect(ended(onEnd)).toEqual(['hut', 0]);
  });

  // Purpose: a settlement that holds places is a place to end at too: it stands first in its own level.
  it('offers a town with places in it, first in its own level', async () => {
    const t = table();
    const { onEnd, user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await user.click(await screen.findByRole('button', { name: 'Saltmere Fen' }));
    await user.click(part('Saltmere Fen').getByRole('button', { name: /Eelport/ }));
    expect(part('Eelport').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['Eelport Town', '1 The Eel Quay Building']);
    await user.click(part('Eelport').getByRole('button', { name: 'Eelport Town' }));
    await user.click(button('End at Eelport'));
    expect(ended(onEnd)).toEqual(['port', 0]);
  });

  // Purpose: one place that stands in the open level and in Near here is ticked in both, and each says so to a screen
  // reader.
  it('ticks the picked place in both lists', async () => {
    const t = table();
    const { user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await user.click(await screen.findByRole('button', { name: 'The Sallow Banks' }));
    expect(pressed()).toEqual(['1 Mossford Small town','Mossford Small town, Saltmere Fen']);
    await user.click(part('Near here').getByRole('button', { name: /^Thornwick/ }));
    expect(pressed()).toEqual(['2 Thornwick Ferry Inn Inn', 'Thornwick Ferry Inn Inn, Saltmere Fen']);
  });

  // Purpose: a place typed by name is in no Region, so it stands under World, every one of them.
  it('has the places typed by name under World', async () => {
    const t = table();
    for (const name of ['Reed Cross', 'Camp by the Weir', 'Ash Ford']) t.placeRow(name);
    const { onEnd, user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await user.click(await screen.findByRole('button', { name: 'World' }));
    expect(part('World').getAllByRole('button').map((el) => el.textContent?.trim())).toEqual(['Saltmere Fen Region Party here', 'Ash Ford Added by you', 'Camp by the Weir Added by you', 'Reed Cross Added by you']);
    await user.click(part('World').getByRole('button', { name: /^Ash Ford/ }));
    await user.click(button('End at Ash Ford'));
    expect(ended(onEnd)).toEqual(['place-3', 0]);
  });
});

describe('New place', () => {
  // Purpose: the typed name is the pick while the field has one; an empty field brings the old pick back; the days go
  // with it.
  it('is the pick while a name stands in it', async () => {
    const t = table();
    const { onEnd, user } = open(t.campaign, t.placeRow('The Drowned Chapel', 'chapel'));
    await screen.findByRole('button', { name: 'End at Mossford' });
    await user.click(button('New place'));
    const field = screen.getByRole('textbox', { name: 'New place' });
    expect(document.activeElement).toBe(field);
    expect(button('End at Mossford')).toBeTruthy();
    await user.type(field, 'Reed Cross');
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
    await user.click(button('More Transit time'));
    await user.click(button('End at Reed Cross'));
    expect(ended(onEnd)).toEqual(['Reed Cross', 1]);
    await user.clear(field);
    expect(button('End at Mossford')).toBeTruthy();
  });

  // Purpose: a name too long for one line is not put on the button.
  it('keeps "End expedition" on the button for a long name', async () => {
    const t = table({ packs: false });
    const { onEnd, user } = open(t.campaign, null);
    await user.type(await screen.findByRole('textbox', { name: 'New place' }), 'The Customs Shed of the Wardens');
    await user.click(button('End expedition'));
    expect(ended(onEnd)).toEqual(['The Customs Shed of the Wardens', 0]);
  });
});

describe('while the places are read, and when they can’t be', () => {
  // Purpose: places that come after the GM's own tap or typing never take that pick away.
  it.each(['tapped', 'typed'] as const)('keeps what the GM %s before they came', async (how) => {
    const t = table();
    const camp = t.placeRow('Camp by the Weir');
    const chapel = t.placeRow('The Drowned Chapel', 'chapel');
    let release = () => {};
    const held = new Promise<void>((go) => (release = go));
    const from = world.db.from.bind(world.db);
    // The packs' own read waits; the rest answers.
    const db = new Proxy(world.db, { get: (target, key) => (key === 'from' ? (name: string) => (name === 'campaign_packs' ? slow(from(name as never) as object, held) : from(name as never)) : Reflect.get(target, key)) });
    const onEnd = vi.fn<(place: EndPlace, days: number) => void>();
    const user = userEvent.setup();
    render(<EndExpedition db={db as typeof world.db} campaignId={t.campaign} recent={[chapel, camp]} current={chapel} units={UNITS} onEnd={onEnd} onClose={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'End at Mossford' })).toBeNull();
    if (how === 'tapped') await user.click(button(/^Camp by the Weir/));
    else {
      await user.click(button('New place'));
      await user.type(screen.getByRole('textbox', { name: 'New place' }), 'Camp by the Weir');
    }
    release();
    await screen.findByRole('button', { name: /^Mossford/ });
    await user.click(button('End at Camp by the Weir'));
    expect(ended(onEnd)[0]).toBe(how === 'tapped' ? camp.id : 'Camp by the Weir');
  });

  // Purpose: with the packs' places unread (offline), the pop-up says so, and Recently visited and New place still work.
  it('still ends at a visited or a typed place when they can’t be read', async () => {
    const t = table();
    const camp = t.placeRow('Camp by the Weir');
    const chapel = t.placeRow('The Drowned Chapel', 'chapel');
    world.failTable('campaign_packs', 'Failed to fetch');
    const { onEnd, user } = open(t.campaign, chapel, [chapel, camp]);
    expect(await screen.findByText("Your packs' places couldn't be read. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Near here' })).toBeNull();
    await user.click(part('Recently visited').getByRole('button', { name: /^Camp by the Weir/ }));
    await user.click(button('End at Camp by the Weir'));
    expect(ended(onEnd)).toEqual([camp.id, 0]);
    await user.click(button('New place'));
    await user.type(screen.getByRole('textbox', { name: 'New place' }), 'Ash Ford');
    await waitFor(() => expect(button('End at Ash Ford')).toBeTruthy());
  });
});

/** A query whose answer waits for `held`. */
function slow<T extends object>(query: T, held: Promise<void>): T {
  return new Proxy(query, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (typeof value !== 'function') return value;
      if (key === 'then') return (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => held.then(() => target as unknown as PromiseLike<unknown>).then(ok, no);
      return (...args: unknown[]) => {
        const next: unknown = (value as (...a: unknown[]) => unknown).apply(target, args);
        return next && typeof next === 'object' ? slow(next, held) : next;
      };
    },
  });
}
