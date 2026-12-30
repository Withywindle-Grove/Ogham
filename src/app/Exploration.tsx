// The way the party explores its place, set by the GM (scene-build SB1, SB2; scn-2, scn-12; #1680): the pop-up behind the
// ⋯ menu's last row, "Exploration", which has the way as it is now at its right (page 97, 97-G46): Dungeon, Point to
// point, Wilderness and Waterborne as one joined row, two by two on a phone (97-G47; with Point to point, #2296, approved
// 2026-12-27).
//   - The row is always there, also where the pack marks the way (scn-12): the GM's choice wins over the pack's.
//   - One tap sets the way for the place the shown group is at, and the places inside it, and closes the pop-up. The
//     pack's own way ends the GM's choice (the database does it). Every tap is sent, as the page may still show the way of
//     a moment ago; the way it already is changes nothing there.
//   - Point to point is the expedition's method, not the place's way (`exploringChoice.ts`): its tap changes the method and
//     leaves the place's way alone. From it, another choice changes the place's way and the method in one request (one line,
//     one Undo); where the second half is refused, a toast says so. A move into another Area changes the method as ever.
//   - A split party has one method and a way for each group, so its pop-up has the three ways alone.
//   - No toast: the row and the page's tiles say it; the log has the Undo (92-7).
//   - No title in the pop-up: the row just tapped says it (Francis, 2026-12-22); its spoken name is "Exploration".
//   - Under the ways stands the switch "Outdoors" (#2432; drawing B, Francis 2026-12-29), only in a campaign with weather
//     rules (`GmSceneNow.weather`). It starts as the place is now, by the GM's mark, the pack's or its way. A tap marks the
//     place, and the places inside it, at once; the pop-up stays, and the page's Weather tile comes or goes behind it.
//   - With no expedition under way, no place yet, or the place not read, the row's tap says why.
// The page says what it is now (`ExploringOffer`), and the row, in the time strip, opens it (`setOpen`), so this stands
// beside both.
import { useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { chooseExploration, markOutdoors } from '../modules/expedition/exploration.ts';
import { methodOfArea } from '../modules/expedition/areas.ts';
import { choiceNow, EXPLORING_CHOICES, WAY_CHOICES, type ExploringChoice } from '../modules/expedition/exploringChoice.ts';
import { changeMethod } from '../modules/expedition/play.ts';
import { startModeOf } from '../modules/expedition/startWhere.ts';
import { BlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import { usePartRefusal } from './refusal.tsx';
import { useSceneMoveMethod } from './sceneMove.tsx';
import { registry } from './services.ts';
import './Exploration.css';

export const NO_WAY_YET = {
  notRead: { title: 'The place isn’t read yet', why: 'Try again in a moment.' },
  noExpedition: { title: 'No expedition under way', why: 'The way of exploring is set during an expedition.' },
  noPlace: { title: 'No place yet', why: 'The way of exploring is kept with a place. Set one first.' },
} as const;

/** The switch "Outdoors" of one place: it turns as it is tapped, and goes by the page again once the page has read it. */
function OutdoorsSwitch({ db, user, place, outdoors }: { db: Db; user: CurrentUser; place: { id: string; campaignId: string }; outdoors: boolean }) {
  const refusal = usePartRefusal();
  const saving = useRef(false);
  // What was tapped, over what the page said then; the page's next word ends it.
  const [tapped, setTapped] = useState<{ over: boolean; on: boolean } | null>(null);
  if (tapped && tapped.over !== outdoors) setTapped(null);
  const mark = async (on: boolean) => {
    if (saving.current) return refusal.refuse('Still saving…');
    saving.current = true;
    setTapped({ over: outdoors, on });
    const result = await runCommand(registry, db, user, markOutdoors, { place, outdoors: on });
    saving.current = false;
    if (result.ok) return;
    setTapped(null);
    refusal.failed(result.message);
  };
  return (
    <div className="exploration-sheet__sky" onClickCapture={refusal.heard}>
      <Switch label="Outdoors" on={tapped?.on ?? outdoors} onChange={(on) => void mark(on)} />
      {refusal.sheet}
    </div>
  );
}

export function Exploration({ db, user, campaignId }: { db: Db; user: CurrentUser; campaignId: string }) {
  const page = useGmScenePage();
  const method = useSceneMoveMethod();
  const show = useToast();
  if (!page?.exploringOpen) return null;
  const now = page.exploring;
  const close = () => page.setExploringOpen(false);
  if (!now?.way || !now.placeId) {
    const why = NO_WAY_YET[!now ? 'notRead' : !now.way ? 'noExpedition' : 'noPlace'];
    return <BlockedSheet title={why.title} why={why.why} onClose={close} />;
  }
  const { way, outdoors, placeId, expeditionId, settlement, groupLabel } = now;
  // The method is known by the campaign's rules, and a town's own mode by its pack: without them the row would guess.
  const whole = groupLabel === null && method && !method.rulesUnread && expeditionId && settlement !== null ? { method, expeditionId, settlement } : null;
  if (groupLabel === null && !whole) return <BlockedSheet title={NO_WAY_YET.notRead.title} why={NO_WAY_YET.notRead.why} onClose={close} />;
  const chosen = choiceNow(way, groupLabel, method);
  const send = (choice: ExploringChoice) => {
    if (choice === 'pointToPoint') return whole && runCommand(registry, db, user, changeMethod, { campaignId, expedition: { id: whole.expeditionId }, mode: chosen === choice ? whole.method.current : methodOfArea('pointToPoint', whole.method.modes) });
    const leaves = whole && chosen === 'pointToPoint' ? { method: { expeditionId: whole.expeditionId, mode: startModeOf(whole.method.modes, { way: choice, settlement: whole.settlement }).id } } : {};
    return runCommand(registry, db, user, chooseExploration, { place: { id: placeId, campaignId }, way: choice, ...leaves });
  };
  const pick = (choice: ExploringChoice) => {
    close();
    void send(choice)?.then((result) => {
      if (!result.ok) show({ text: result.message, error: true });
    });
  };
  const ways = (
    <div className="exploration-sheet">
      <ButtonRow label="Way of exploring" options={whole ? EXPLORING_CHOICES : WAY_CHOICES} value={chosen} onChange={pick} />
    </div>
  );
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label={groupLabel ? `Exploration, ${groupLabel}` : 'Exploration'} onClose={close} firstRow={ways}>
          {page.now?.weather && outdoors !== null && <OutdoorsSwitch key={placeId} db={db} user={user} place={{ id: placeId, campaignId }} outdoors={outdoors} />}
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
