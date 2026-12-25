// The GM's own door to a sheet of the Scene, for the sheets' own tests (Treasure here, a person's sheet, Edit piece): the
// GM's place page as the Scene draws it, on the stand-in database, and a tap on a box of the book's words. A hoard's box
// opens Treasure here, a person's box opens their sheet, and Edit piece is behind the edit row of either.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect } from 'vitest';
import type { OpenCampaign } from '../app/Campaigns.tsx';
import { GmPlacePage } from '../app/GmPlacePage.tsx';
import { SceneWaitingProvider } from '../app/sceneWaiting.tsx';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { loadGroupPlaces, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { noCaller } from './noCaller.ts';
import { TEST_UNITS } from './travel.ts';

export interface ScenePlaceProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  expeditionId: string;
  /** The first group's place (null: none yet); read again after each change, as the Scene does. */
  row: GroupPlace | null;
  turns?: TurnClock | null;
}

export function ScenePlace({ db, user, campaign, expeditionId, row, turns = null }: ScenePlaceProps) {
  const [read, setRead] = useState({ given: row, now: row });
  const changed = () =>
    void loadGroupPlaces(db, campaign.id, expeditionId).then((rows) => {
      const now = rows?.get(1);
      if (now) setRead({ given: row, now });
    });
  return (
    <SceneWaitingProvider>
      <GmPlacePage
        db={db}
        user={user}
        campaign={campaign}
        expeditionId={expeditionId}
        group={1}
        groupLabel={null}
        row={read.given === row ? read.now : row}
        recent={[]}
        turns={turns}
        units={TEST_UNITS}
        callerNow={noCaller}
        onChanged={changed}
      />
    </SceneWaitingProvider>
  );
}

/**
 * Taps the box named `box` and answers the sheet it opens, `sheet` by its name. The pack and the log are read after the
 * book's words, so a tap too early opens a pop-up that says so: it is closed, and the box is tapped again.
 */
export async function openFromBox(box: string, sheet: string): Promise<HTMLElement> {
  const button = await screen.findByRole('button', { name: box });
  await waitFor(async () => {
    await userEvent.click(button);
    const opened = screen.queryByRole('dialog', { name: sheet });
    const early = opened ? null : screen.queryByRole('dialog');
    if (early) await userEvent.click(within(early).getAllByRole('button').at(-1)!);
    expect(opened).not.toBeNull();
  });
  return screen.getByRole('dialog', { name: sheet });
}
