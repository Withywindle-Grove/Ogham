// @vitest-environment jsdom
// The run asked for over a new card (EN5, Start encounter on a place; runAsk.tsx), against the stand-in database. In
// plain words: when the card is drawn before its loop is read (who they meet not yet known), the ask is kept, and the
// first sheet opens once the loop is read (review of #647, finding 4).
import { cleanup, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { FALLBACK_MODES } from '../modules/expedition/modes.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { EncounterLoop } from './EncounterCardRun.tsx';
import { RunAskProvider, useAskRun } from './runAsk.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let user: CurrentUser;
beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaign]: 'gm' } };
});
afterEach(() => cleanup());

const CARD: MetCard = {
  encounter: { id: 'waiting-shed', campaignId: 'c', expeditionId: null, checkResultId: null, placeId: 'place-shed', pieces: [{ npcId: 'mother-sedge' }], groupNumber: null, watch: null, state: 'waiting', createdAt: '2026-12-05T10:00:00Z', version: 1 },
  hit: null,
  placeName: '3. The Customs Shed',
};
const SEDGE: EncounterPiece = { kind: 'npc', id: 'mother-sedge', name: 'Mother Sedge', data: { shortName: 'Sedge' } };

/** The place page's ask, made once on mount, as Start encounter makes it. */
function Ask() {
  const ask = useAskRun();
  useEffect(() => ask(CARD.encounter.id), [ask]);
  return null;
}

function Loop({ pieces }: { pieces: EncounterPiece[] }) {
  return (
    <EncounterLoop
      db={world.db}
      user={user}
      campaignId={campaign}
      cards={[CARD]}
      tables={new Map()}
      statBlock={() => null}
      setting={null}
      mode={FALLBACK_MODES[0]!}
      settings={null}
      partyOf={() => []}
      metPieces={() => pieces}
      refresh={0}
    >
      {() => null}
    </EncounterLoop>
  );
}

const page = (pieces: EncounterPiece[]) => (
  <ToastHost>
    <RunAskProvider>
      <Ask />
      <Loop pieces={pieces} />
    </RunAskProvider>
  </ToastHost>
);

describe('A run asked for over a new card', () => {
  // Purpose (finding 4): the card is drawn before who they meet is read; the ask waits, and the first sheet opens
  // once it is read, instead of the ask being dropped with no sheet and no word.
  it('keeps the ask until the loop is read, then opens the first sheet', async () => {
    const { rerender } = render(page([]));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(page([SEDGE]));
    expect(await screen.findByRole('dialog', { name: /^An encounter, 1 of \d+: Surprise$/ })).toBeTruthy();
  });
});
