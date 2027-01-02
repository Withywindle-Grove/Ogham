// "Players still see" (#2083; "The list", ruled by Francis on 23 Dec 2026 with the drawing 2083-sheet-light.png shown):
// what players still see of a pack that the pack no longer has. A line tells how many, on the import's card after an
// Update and in the Scene's ⋯; it is there only when there is something to hide. It opens a pop-up of them: the words as
// they were shown, where they are from and which group sees them, each with the app's eye. A tap hides it and its row goes;
// with the last one the pop-up closes. Nothing is hidden by itself. A row that went has no eye to tap again, so its toast
// has Undo (docs/06, "Toasts with Undo": the change has left the view); the log has it too. In the Scene's ⋯ it also
// holds the old look of a hazard, shown before the eye of its row was (#2364): the pack has that one still, so the line
// then says that the page no longer shows them.
import { useEffect, useRef, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { groupName, PARTY } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { EVERYONE, hideBookRow } from '../modules/expedition/bookRowShows.ts';
import { inSentence } from '../modules/expedition/moveOn.ts';
import { hidePiece } from '../modules/expedition/placePlay.ts';
import { hidePicture } from '../modules/expedition/pictureShows.ts';
import { hideStillShown, loadStillShown, type LiveShow } from '../modules/expedition/stillShown.ts';
import { loadPackUses } from '../modules/library/library.ts';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { MenuItem } from '../ui/MoreMenu.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { EyeToggle, ListRow, RowList } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { checkCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { registry } from './services.ts';
import { stillShownBook } from './stillShownBook.ts';
import { whyNotUndone } from './undoWords.ts';
import './StillShown.css';

/** One thing on the list; `campaign`: its campaign's name, where the list is of more than one. */
export type StillShown = LiveShow & { campaign?: string };

export const STILL_SEE = 'Players still see';
const things = (count: number) => (count === 1 ? '1 thing' : `${count.toLocaleString('en')} things`);
/** The line that opens the list: on a pack's own card, and in the Scene's ⋯ (`this page`: with an old look among them). */
export const stillSeeWords = (count: number, gone: 'this pack' | 'the pack' | 'this page') => `${STILL_SEE} ${things(count)} that ${gone} no longer ${gone === 'this page' ? 'shows' : 'has'}`;

/** Who sees it: the party, a group, or, of a town's rows (#2244), all the players. */
const groupWords = (group: number) => (group === EVERYONE ? 'players' : group === PARTY ? 'the party' : groupName(group));
/** The quiet line under the words: what it is, whose place, who sees it. */
export function whereWords({ what, of, group, campaign }: StillShown): string {
  const kind = `${what.kind === 'picture' ? 'A picture' : 'Words'}${of === null ? '' : ` of ${inSentence(of)}`}`;
  return [kind, group === EVERYONE ? 'All players' : group === PARTY ? 'The party' : groupName(group), ...(campaign ? [campaign] : [])].join('. ');
}

const bookOf = (db: Db, user: CurrentUser, campaignId: string) => async () => {
  const rows = await loadCampaignPacksAndEntries(db, user.id, campaignId);
  return rows && stillShownBook(rows);
};

/** The list, open. `onClose` with the last one hidden too. `onUndone`: a toast's Undo showed one again, also after it closed. */
export function StillShownSheet({ db, user, shows, onClose, onUndone }: { db: Db; user: CurrentUser; shows: readonly StillShown[]; onClose: () => void; onUndone?: () => void }) {
  const show = useToast();
  const list = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const left = shows.filter(({ showId }) => !gone.has(showId));
  // Held outside the state: the answers of two quick taps come one after the other, each to know what the other hid.
  const hidden = useRef(new Set<string>());
  const mark = (showId: string, on: boolean) => {
    if (on) hidden.current.add(showId);
    else hidden.current.delete(showId);
    setGone(new Set(hidden.current));
  };

  async function undo(one: StillShown, on: ChangeTarget | null) {
    const type = { row: hideBookRow, picture: hidePicture, look: hidePiece }[one.what.kind].name;
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, one.campaignId, type, on) : { kind: 'nothing' });
    if (notUndone) return show({ text: notUndone, error: true, book: true });
    mark(one.showId, false);
    onUndone?.();
  }

  async function hide(one: StillShown) {
    if (asked.has(one.showId)) return;
    const button = tappedButton();
    const eyes = () => [...(list.current?.querySelectorAll<HTMLElement>('[role="switch"]') ?? [])];
    const at = eyes().findIndex((eye) => eye === button);
    setAsked((was) => new Set(was).add(one.showId));
    const done = await hideStillShown((command, input) => runCommand(registry, db, user, command, input), one);
    setAsked((was) => new Set([...was].filter((id) => id !== one.showId)));
    if (!done.ok) return show({ text: done.message, error: true, book: true });
    const focused = document.activeElement === button;
    mark(one.showId, true);
    show({ text: `Hidden from ${groupWords(one.group)}`, book: true, onUndo: () => void undo(one, done.target ?? null) });
    if (hidden.current.size === shows.length) return onClose();
    // The row took the eye with it: the next one has the focus, so a keyboard stays in the list. On a slow device the
    // frame can come before the row has gone, so its own eye is passed over.
    if (focused)
      requestAnimationFrame(() => {
        const rest = eyes().filter((eye) => eye !== button);
        (rest[at] ?? rest.at(-1))?.focus();
      });
  }

  return (
    <BookFacesScope.Provider value>
      <Dialog label={STILL_SEE} onClose={onClose}>
        <div ref={list} className="still-shown">
          <RowList>
            {left.map((one) => (
              <ListRow
                key={one.showId}
                title={<span className="still-shown__words">{one.words}</span>}
                sub={whereWords(one)}
                control={<EyeToggle label={`Players see: ${one.words}`} shown={!asked.has(one.showId)} onChange={() => void hide(one)} />}
              />
            ))}
          </RowList>
        </div>
      </Dialog>
    </BookFacesScope.Provider>
  );
}

/**
 * What a read found, for the line; empty until it is read, and where it can't be: a line that opens nothing isn't there.
 * Read again when `round` changes; the line stands as it was until that is in.
 */
function useRead(load: () => Promise<readonly StillShown[] | null>, of: string, round = ''): readonly StillShown[] {
  const [read, setRead] = useState<{ of: string; shows: readonly StillShown[] } | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((shows) => live && setRead({ of, shows: shows ?? [] }), () => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` and `round` name all that `load` reads
  }, [of, round]);
  return read?.of === of ? read.shows : [];
}

/** The line in the Scene's ⋯, the GM's: read as the menu opens. It is the menu's last, so nothing moves as it comes. */
export function StillShownItem({ db, user, campaignId, onOpen }: { db: Db; user: CurrentUser; campaignId: string; onOpen: (shows: readonly StillShown[]) => void }) {
  const shows = useRead(() => loadStillShown(db, campaignId, bookOf(db, user, campaignId)), campaignId);
  if (shows.length === 0) return null;
  return (
    <MenuItem icon="eye" tone="rules" onClick={() => onOpen(shows)}>
      {stillSeeWords(shows.length, shows.some(({ what }) => what.kind === 'look') ? 'this page' : 'the pack')}
    </MenuItem>
  );
}

/** What players of the person's own campaigns still see of one pack, each with its campaign's name where there are more. */
async function loadOfPack(db: Db, user: CurrentUser, packId: string): Promise<StillShown[] | null> {
  const uses = (await loadPackUses(db, packId))?.filter(({ campaignId }) => isGm(user, campaignId) && !user.retired?.includes(campaignId));
  if (!uses) return null;
  const read = await Promise.all(
    uses.map(({ campaignId }) =>
      loadStillShown(
        db,
        campaignId,
        async () => {
          // The rules this device holds of the campaign may be from before the Update.
          await checkCampaignSetting(db, user.id, campaignId);
          return bookOf(db, user, campaignId)();
        },
        packId,
      ),
    ),
  );
  const all = read.flatMap((shows, i) => (shows ?? []).map((one) => ({ one, campaign: uses[i]!.campaignName })));
  const several = new Set(all.map(({ one }) => one.campaignId)).size > 1;
  return all.map(({ one, campaign }) => (several ? { ...one, campaign } : one));
}

/** The line on the import's card, once an Update is in. Read again when `version` changes (more of its pictures came in). */
export function StillShownRow({ db, user, packId, version }: { db: Db; user: CurrentUser; packId: string; version: string }) {
  const [round, setRound] = useState(0);
  const again = () => setRound((n) => n + 1);
  const [open, setOpen] = useState<readonly StillShown[] | null>(null);
  const shows = useRead(() => loadOfPack(db, user, packId), packId, `${version}|${round}`);
  return (
    <>
      {shows.length > 0 && <ListRow title={stillSeeWords(shows.length, 'this pack')} onOpen={() => setOpen(shows)} />}
      {open && (
        <StillShownSheet
          db={db}
          user={user}
          shows={open}
          onUndone={again}
          onClose={() => {
            setOpen(null);
            again();
          }}
        />
      )}
    </>
  );
}
