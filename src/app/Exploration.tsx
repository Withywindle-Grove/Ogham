// The way the party explores its place, set by the GM (scene-build SB1, SB2; scn-2, scn-12; #1680): the pop-up behind the
// ⋯ menu's last row, "Exploration", which has the way as it is now at its right (page 97, 97-G46): Dungeon, Wilderness
// and Waterborne as one joined row (97-G47; both approved 2026-12-21).
//   - The row is always there, also where the pack marks the way (scn-12): the GM's choice wins over the pack's.
//   - One tap sets the way for the place the shown group is at, and the places inside it, and closes the pop-up. The
//     pack's own way ends the GM's choice (the database does it). Every tap is sent, as the page may still show the way of
//     a moment ago; the way it already is changes nothing there.
//   - No toast: the row and the page's tiles say it; the log has the Undo (92-7).
//   - No title in the pop-up: the row just tapped says it (Francis, 2026-12-22); its spoken name is "Exploration".
//   - With no expedition under way, no place yet, or the place not read, the row's tap says why.
// The page says what it is now (`ExploringOffer`), and the row, in the time strip, opens it (`setOpen`), so this stands
// beside both.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { chooseExploration } from '../modules/expedition/exploration.ts';
import { WAY_NAMES, WAYS_OF_EXPLORING, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { BlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import { registry } from './services.ts';
import './Exploration.css';

const OPTIONS = WAYS_OF_EXPLORING.map((value) => ({ value, label: WAY_NAMES[value] }));

export const NO_WAY_YET = {
  notRead: { title: 'The place isn’t read yet', why: 'Try again in a moment.' },
  noExpedition: { title: 'No expedition under way', why: 'The way of exploring is set during an expedition.' },
  noPlace: { title: 'No place yet', why: 'The way of exploring is kept with a place. Set one first.' },
} as const;

export function Exploration({ db, user, campaignId }: { db: Db; user: CurrentUser; campaignId: string }) {
  const page = useGmScenePage();
  const show = useToast();
  if (!page?.exploringOpen) return null;
  const now = page.exploring;
  const close = () => page.setExploringOpen(false);
  if (!now?.way || !now.placeId) {
    const why = NO_WAY_YET[!now ? 'notRead' : !now.way ? 'noExpedition' : 'noPlace'];
    return <BlockedSheet title={why.title} why={why.why} onClose={close} />;
  }
  const { placeId, groupLabel } = now;
  const pick = (way: WayOfExploring) => {
    close();
    void runCommand(registry, db, user, chooseExploration, { place: { id: placeId, campaignId }, way }).then((result) => {
      if (!result.ok) show({ text: result.message, error: true });
    });
  };
  const ways = (
    <div className="exploration-sheet">
      <ButtonRow sides even label="Way of exploring" options={OPTIONS} value={now.way} onChange={pick} />
    </div>
  );
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label={groupLabel ? `Exploration, ${groupLabel}` : 'Exploration'} onClose={close} firstRow={ways}>
          {null}
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
