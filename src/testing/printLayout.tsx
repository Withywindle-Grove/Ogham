// The Print pop-up for the layout checks (`?print=…`, tests/layout/printSheet.spec.ts; #1979, frames 101-5 to 101-10 and
// 101-P2 to 101-P7). The app's own PrintSheet over an empty page, on a stand-in database of its own
// (printSheet/lowMarshWorld.ts). Every name and picture is invented.
//   two      Brannoch: a sheet of two pages
//   many     the laden Brannoch (a long name, more things than the lines hold): a third page
//   nopages  the setting has the sheet's boxes, and no picture of its pages (101-9)
//   app      the whole app on that database, for the Print rows that open the pop-up (#1980, #2578; tests/layout/printRow.spec.ts)
//   &as=gm   the GM prints Sam's character (101-8); without it, Sam does
// `window.__printNet(net)` sets how the stand-in database answers (`Net`, printSheet/device.ts); `&net=…` does from the start.
// `window.__signOut()` lets go of what the device keeps, as a sign-out does.
import { useState } from 'react';
import { releaseDevice } from '../app/packCache.ts';
import { PrintSheet } from '../app/PrintSheet.tsx';
import type { Db } from '../core/supabase.ts';
import { brannoch, laden } from './printSheet/brannoch.ts';
import { behind, keepOnDevice, type Net } from './printSheet/device.ts';
import back from './printSheet/low-marsh-back.png';
import front from './printSheet/low-marsh-front.png';
import { lowMarshWorld } from './printSheet/lowMarshWorld.ts';

export interface PrintScene {
  db: Db;
  userId: string;
  character: { id: string; campaignId: string };
  shownTo?: string;
}

export async function printScene(state: string, byGm: boolean, first: string | null): Promise<PrintScene> {
  const picture = async (address: string) => (await fetch(address)).blob();
  const pages: Record<string, Blob> = state === 'nopages' ? {} : { 'low-marsh-front': await picture(front), 'low-marsh-back': await picture(back) };
  const { world, gm, sam, character } = await lowMarshWorld(state === 'many' ? laden : brannoch, pages);
  const userId = byGm ? gm : sam;
  world.signInAs(userId);
  await keepOnDevice(world.db, userId, character.campaignId);
  const { db, net } = behind(world.db, (first as Net | null) ?? 'live');
  Object.assign(window, { __printNet: net, __signOut: releaseDevice });
  return { db, userId, character, ...(byGm && { shownTo: 'Sam' }) };
}

/** An empty page with the pop-up open, and a button that opens it again. */
export function PrintLayoutPage({ scene }: { scene: PrintScene }) {
  const [open, setOpen] = useState(true);
  return (
    <main>
      <h1>The Low Marsh</h1>
      <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
        Print
      </button>
      {open && <PrintSheet {...scene} onClose={() => setOpen(false)} />}
    </main>
  );
}
