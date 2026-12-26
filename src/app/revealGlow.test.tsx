// @vitest-environment jsdom
// The reveal glow (ST5, spd-4; page 90, approved 2026-12-12): the one shared way a reveal arrives on a player's device.
// Invented names only. What it checks, in plain words:
//   * a part present when the screen opened does not glow; one that arrives after glows, then stops after 1 s;
//   * it glows once: taken away and shown again, it does not glow again;
//   * while the first read is still out nothing is counted; the first list read is the screen's own;
//   * a new campaign (scope) is a new first read: nothing glows on the switch;
//   * inside the GM's view as a player nothing glows;
//   * an item told while its row shows glows on a player's row, never on the GM's, never on a row drawn already told;
//   * What we know: a place, piece, map or handout shown after the first read glows on the card and in the panel;
//     nothing glows for what was there at open, and nothing in the GM's view.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { ShownBookRow } from '../modules/expedition/bookRowShows.ts';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { combineEncumbrance } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { plainPlace } from '../testing/itemPopUpParts.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { ItemRow } from './ItemRow.tsx';
import { PlayerViewContext } from './playerView.ts';
import { PlayersPlaceCard } from './PlayersPlaceCard.tsx';
import { REVEAL_GLOW, REVEAL_GLOW_MS, useRevealGlow } from './revealGlow.ts';
import { WhatWeKnow } from './WhatWeKnow.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A list of parts as a player's screen draws them, each marked when it glows. */
function Parts({ ids, scope }: { ids: string[] | null; scope?: string }) {
  const glowing = useRevealGlow(ids, scope);
  return (
    <ul>
      {(ids ?? []).map((id) => (
        <li key={id} data-testid={id} className={glowing.has(id) ? REVEAL_GLOW : undefined}>
          {id}
        </li>
      ))}
    </ul>
  );
}

const glows = (id: string) => screen.getByTestId(id).classList.contains(REVEAL_GLOW);
const VIEW = { player: 'Sam', character: 'Wren' };

describe('the reveal glow (ST5)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  // Purpose (spd-4): what was there when the screen opened does not glow; a reveal that lands later glows at once, in
  // the same draw, and goes after 1 s (the longer of the 450 ms fade and the reduced-motion hold).
  it('glows only for a part that arrives after the screen opened, for 1 s', () => {
    const { rerender } = render(<Parts ids={['words-1']} />);
    expect(glows('words-1')).toBe(false);
    rerender(<Parts ids={['words-1', 'words-2']} />);
    expect(glows('words-2')).toBe(true);
    expect(glows('words-1')).toBe(false);
    act(() => {
      vi.advanceTimersByTime(REVEAL_GLOW_MS - 1);
    });
    expect(glows('words-2')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(glows('words-2')).toBe(false);
  });

  // Purpose (spd-4, "once"): a reveal taken back and shown again while the screen stays open does not glow again.
  it('glows once for each part while the screen stays open', () => {
    const { rerender } = render(<Parts ids={[]} />);
    rerender(<Parts ids={['words-1']} />);
    act(() => {
      vi.advanceTimersByTime(REVEAL_GLOW_MS);
    });
    rerender(<Parts ids={[]} />);
    rerender(<Parts ids={['words-1']} />);
    expect(glows('words-1')).toBe(false);
  });

  // Purpose (a part present at open): while the first read is out (null), nothing counts; the first list is the
  // screen's own, so what it holds does not glow.
  it('takes the first list read, not the empty wait before it, as the screen at open', () => {
    const { rerender } = render(<Parts ids={null} />);
    rerender(<Parts ids={['words-1']} />);
    expect(glows('words-1')).toBe(false);
  });

  // Purpose: another campaign's reveals are that screen's own at open, not arrivals.
  it('glows nothing on a switch to another campaign', () => {
    const { rerender } = render(<Parts ids={['words-1']} scope="weirs" />);
    rerender(<Parts ids={['words-9']} scope="fens" />);
    expect(glows('words-9')).toBe(false);
  });

  // Purpose (spd-4: the GM's own screen does not glow): inside the GM's view as a player nothing glows.
  it("glows nothing in the GM's view as a player", () => {
    const { rerender } = render(
      <PlayerViewContext.Provider value={VIEW}>
        <Parts ids={[]} />
      </PlayerViewContext.Provider>,
    );
    rerender(
      <PlayerViewContext.Provider value={VIEW}>
        <Parts ids={['words-1']} />
      </PlayerViewContext.Provider>,
    );
    expect(glows('words-1')).toBe(false);
  });
});

const CAMPAIGN = { id: 'campaign-ash', name: 'Ash barrows' } as unknown as OpenCampaign;
const SAM = { id: 'user-sam', roles: { 'campaign-ash': 'player' } } as CurrentUser;
const GM = { id: 'user-priya', roles: { 'campaign-ash': 'gm' } } as CurrentUser;
const ring = (told: boolean): InventoryLine =>
  ({
    id: 'line-ring', actorId: 'actor-wren', locationId: null, name: told ? 'Ring of the Heron' : 'Green ring', category: 'treasure', slots: null, stack: 1, qty: 1,
    containerLineId: null, equipped: false, approval: 'approved', details: told ? { truthPiece: 'piece-heron', description: 'Walk dry through the reeds.' } : {},
    weightCoin: 1, perUnits: 1, pinned: false, atHandHidden: false, chargesLeft: null, chargesHidden: false, chargesUsed: 0, spentShown: false, notes: '',
    libraryEntryId: null, sourcePackId: null, sourceEntryId: null, version: 1,
  }) as unknown as InventoryLine;
const WREN = { actorId: 'actor-wren', locationId: null, name: 'Wren', ownerUserId: 'user-sam' } as NamedCarrier;

function Row({ user, told }: { user: CurrentUser; told: boolean }) {
  const line = ring(told);
  return (
    <ul>
      <ItemRow
        placeRow={plainPlace}
        db={null as unknown as Db}
        user={user}
        campaign={CAMPAIGN}
        line={line}
        carrier={WREN}
        lines={[line]}
        mode="coin"
        rules={combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 500, tiers: [{ label: 'Unburdened', max: 300, movement: '40 ft' }] } }])}
        others={[]}
        may
        open={false}
        onToggle={() => undefined}
        busy={false}
        run={async () => false}
        entry={null}
        chargeRules={{ hidden: false, dice: {}, rechargeable: false }}
        rechargeDefault={false}
        onNote={() => undefined}
        secret={null}
        packShortName={null}
        problem={null}
        castingNote={null}
        blockedEquip={null}
      />
    </ul>
  );
}

const rowGlows = () => document.querySelector('li.thing-row-item')!.classList.contains(REVEAL_GLOW);

describe('an item told (ST5)', () => {
  // Purpose (spd-4, "an item told"): the GM shows a magic item's truth while the player's row shows: the row, now with
  // its real name, arrives with the glow.
  it("glows on the player's row when the item is told", () => {
    const { rerender } = render(<Row user={SAM} told={false} />);
    expect(rowGlows()).toBe(false);
    rerender(<Row user={SAM} told />);
    expect(screen.getByText('Ring of the Heron')).toBeTruthy();
    expect(rowGlows()).toBe(true);
  });

  // Purpose: a row drawn already told (the Pack opened later) does not glow.
  it('does not glow on a row drawn already told', () => {
    render(<Row user={SAM} told />);
    expect(rowGlows()).toBe(false);
  });

  // Purpose (spd-4): the GM's own screen never glows, on his own Pack or in his view as the player.
  it("never glows on the GM's screen", () => {
    const { rerender } = render(<Row user={GM} told={false} />);
    rerender(<Row user={GM} told />);
    expect(rowGlows()).toBe(false);
    cleanup();
    const inView = (told: boolean) => (
      <PlayerViewContext.Provider value={VIEW}>
        <Row user={GM} told={told} />
      </PlayerViewContext.Provider>
    );
    const again = render(inView(false));
    again.rerender(inView(true));
    expect(rowGlows()).toBe(false);
  });
});

const HARBOUR: ShownBookRow = { showId: 'row-harbour', aloud: true, block: { kind: 'p', text: 'A silted harbour: black water and a dry bar.' } };
const FERRY: ShownBookRow = { showId: 'row-ferry', aloud: false, block: { kind: 'p', text: 'A ferryman watches from the far bank.' } };
const TIDE: PlayersRule = { group: 1, placeName: 'The jetty', name: 'The tide', blocks: [{ kind: 'p', lead: '', text: 'It turns at dusk.' }], button: null };

describe("the players' place card (ST5; #1688)", () => {
  /** The card at one place, with these rows and rules shown. */
  const cardWith = (rows: ShownBookRow[], rules: PlayersRule[] = [], placeId = 'jetty') => (
    <PlayersPlaceCard here={{ placeId, name: 'The jetty' }} bookRows={[{ group: 1, placeId, placeName: 'The jetty', rows }]} visited={[]} knowledge={[]} rules={rules} />
  );
  const glows = (words: string) => screen.getByText(words).closest(`.${REVEAL_GLOW}`) !== null;

  // Purpose (spd-4, "a piece of a place shown"): a row or a rule the GM shows while the card shows glows where it lands;
  // the row there at open does not; in the GM's view as a player nothing glows.
  it('glows a row and a rule shown while the card shows, not the row there at open, nor in the GM view', () => {
    const { rerender } = render(cardWith([HARBOUR]));
    rerender(cardWith([HARBOUR, FERRY], [TIDE]));
    expect(glows('A ferryman watches from the far bank.')).toBe(true);
    expect(glows('It turns at dusk.')).toBe(true);
    expect(glows('A silted harbour: black water and a dry bar.')).toBe(false);
    cleanup();
    const inView = (card: ReactElement) => <PlayerViewContext.Provider value={VIEW}>{card}</PlayerViewContext.Provider>;
    const again = render(inView(cardWith([HARBOUR])));
    again.rerender(inView(cardWith([HARBOUR, FERRY], [TIDE])));
    expect(glows('A ferryman watches from the far bank.')).toBe(false);
  });

  // Purpose (spd-4): the party's move to another place is a new card: what is shown there already does not glow.
  it('glows nothing on a move to another place', () => {
    const { rerender } = render(cardWith([HARBOUR]));
    rerender(cardWith([FERRY], [], 'far-bank'));
    expect(glows('A ferryman watches from the far bank.')).toBe(false);
  });
});

/** A stand-in database for What we know: the known places call answers `rows`, the assets read nothing. */
function knownDb(rows: Record<string, unknown>[]): Db {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'order']) chain[m] = () => chain;
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
  // It has no maps or handouts.
  return { rpc: async (name: string) => ({ data: name === 'shown_images' ? [] : rows, error: null }), from: () => chain } as unknown as Db;
}
const PIER = { current: true, place_id: 'p1', place_name: 'Moss Landing', piece_id: 'a', kind: 'read', body: 'A rotten pier.' };
const LANTERNS = { current: true, place_id: 'p1', place_name: 'Moss Landing', piece_id: 'b', kind: 'read', body: 'Lanterns hang low.' };
const HOLLOW = { current: true, place_id: 'p2', place_name: 'Reed Hollow', piece_id: 'c', kind: 'read', body: 'A silent ring of stones.' };

describe('What we know (ST5)', () => {
  // Purpose (spd-4, "a place or piece shown"): with the panel open, a piece shown at a known place glows alone, and a
  // new place glows whole; the card glows too; what was there at open does not.
  it('glows a new piece, a new place and the card; not what was there at open', async () => {
    const { rerender } = render(<WhatWeKnow db={knownDb([PIER])} campaignId="camp" />);
    const card = await screen.findByRole('button', { name: 'What we know: 1 place' });
    expect(card.classList.contains(REVEAL_GLOW)).toBe(false);
    await userEvent.setup().click(card);
    const panel = within(await screen.findByRole('dialog', { name: 'What we know' }));
    expect(panel.getByText('A rotten pier.').closest('article')!.classList.contains(REVEAL_GLOW)).toBe(false);
    rerender(<WhatWeKnow db={knownDb([PIER, LANTERNS, HOLLOW])} campaignId="camp" />);
    expect(await screen.findByRole('button', { name: 'What we know: 2 places' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'What we know: 2 places' }).classList.contains(REVEAL_GLOW)).toBe(true);
    expect(panel.getByText('Lanterns hang low.').classList.contains(REVEAL_GLOW)).toBe(true);
    expect(panel.getByText('A rotten pier.').classList.contains(REVEAL_GLOW)).toBe(false);
    expect(panel.getByText('A rotten pier.').closest('article')!.classList.contains(REVEAL_GLOW)).toBe(false);
    const hollow = panel.getByText('A silent ring of stones.');
    expect(hollow.closest('article')!.classList.contains(REVEAL_GLOW)).toBe(true);
    expect(hollow.classList.contains(REVEAL_GLOW)).toBe(false);
  });

  // Purpose (spd-4): in the GM's view as a player, a place shown glows nowhere.
  it("glows nothing in the GM's view as a player", async () => {
    const inView = (rows: Record<string, unknown>[]) => (
      <PlayerViewContext.Provider value={VIEW}>
        <WhatWeKnow db={knownDb(rows)} campaignId="camp" asPlayer="user-sam" />
      </PlayerViewContext.Provider>
    );
    const { rerender } = render(inView([PIER]));
    await screen.findByRole('button', { name: 'What we know: 1 place' });
    rerender(inView([PIER, HOLLOW]));
    const card = await screen.findByRole('button', { name: 'What we know: 2 places' });
    expect(card.classList.contains(REVEAL_GLOW)).toBe(false);
  });
});
