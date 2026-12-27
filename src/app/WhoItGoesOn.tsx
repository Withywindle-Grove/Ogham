// Who a spell's effect goes on (specs/magic-tab.md, MGT7, #1005; mgt-71; page 104, frames 104-H1 to H3, approved by
// Francis 2026-12-24, and Q22, Q23 on a phone): the spell's name, what it puts on, the party in two columns and Cast. A
// tap marks a person, a second one takes the mark off; nobody is marked at first, and Cast with nobody marked casts
// with no status (a foe, or all saved).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import '../ui/ThingPopUp.css';
import './MagicTab.css';
import './WhoItGoesOn.css';
import type { Db } from '../core/supabase.ts';
import { loadPartyOf, type GroupPerson } from '../modules/expedition/marchingPlay.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { loadStatuses, shownName, statusTime } from '../modules/expedition/statusPlay.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows, StackedButton } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { PickedPeople } from './PickedPeople.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import type { WhoRequest } from './whoItGoesOnContext.ts';

/** The host's side: `ask` goes to the tabs (`WhoItGoesOnContext`), and the host draws `sheet` above them. */
export function useWhoItGoesOn(db: Db): { ask: (request: WhoRequest) => void; sheet: ReactNode } {
  const [asked, setAsked] = useState<{ request: WhoRequest; n: number } | null>(null);
  const ask = useCallback((request: WhoRequest) => setAsked((was) => ({ request, n: (was?.n ?? 0) + 1 })), []);
  return { ask, sheet: asked && <WhoItGoesOnSheet key={asked.n} db={db} request={asked.request} onClose={() => setAsked(null)} /> };
}

interface Party {
  people: GroupPerson[];
  /** The people who have the status already, and how it reads: "Warded, 2 turns left". */
  has: ReadonlyMap<string, string>;
}

/** The caster's party, and who has the status already as a player reads it: a time that is the GM's is not said. */
async function readParty(db: Db, { campaignId, casterId, offerCaster, conditionId, units }: WhoRequest): Promise<Party | null> {
  const [people, statuses, now] = await Promise.all([loadPartyOf(db, campaignId, casterId), loadStatuses(db, campaignId), loadClockNow(db, campaignId)]);
  if (!people || !statuses || now === null) return null;
  const has = new Map<string, string>();
  for (const status of statuses) {
    if (status.conditionId !== conditionId) continue;
    const { shown, words } = statusTime(status, new Map(), now, units, 'player');
    // Its time is up: the clock's next answer ends it.
    if (shown?.left?.value === 0) continue;
    has.set(status.actorId, [plainLinks(shownName(status)), shown?.hiddenFromViewer ? null : words].filter(Boolean).join(', '));
  }
  return { people: people.filter((p) => offerCaster || p.id !== casterId), has };
}

function WhoItGoesOnSheet({ db, request, onClose }: { db: Db; request: WhoRequest; onClose: () => void }) {
  const { name, line, campaignId } = request;
  const [party, setParty] = useState<Party | 'failed' | null>(null);
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [casting, setCasting] = useState(false);
  const busy = useRef(false);
  // The request of each choice, kept while the pop-up is open: one whose answer was lost is sent again, never made anew.
  const requests = useRef(new Map<string, string>());
  const blocked = useBlockedSheet();
  const toast = useToast();

  const live = useRef(true);
  const read = useCallback(
    () =>
      readParty(db, request)
        .catch(() => null)
        .then((found) => {
          if (live.current) setParty(found ?? 'failed');
        }),
    [db, request],
  );
  useEffect(() => {
    live.current = true;
    void read();
    return () => {
      live.current = false;
    };
  }, [read]);

  function mark(id: string) {
    const next = new Set(marked);
    if (!next.delete(id)) next.add(id);
    setMarked(next);
  }

  async function cast(people: readonly GroupPerson[]) {
    if (busy.current) return;
    busy.current = true;
    setCasting(true);
    const button = tappedButton();
    const targets = people.filter((p) => marked.has(p.id)).map((p) => p.id);
    const key = targets.join(' ');
    const requestId = requests.current.get(key) ?? crypto.randomUUID();
    requests.current.set(key, requestId);
    const refused = await request.cast(targets, requestId);
    busy.current = false;
    if (refused === null) return onClose();
    setCasting(false);
    sayFailed(blocked.explain, toast, refused, button);
    // Someone may have left the party since: the people are read again, and a mark on one who left goes with them.
    void read();
  }

  return (
    <>
      <SheetScope.Provider value>
        <BookTypeScope.Provider value>
          <Dialog
            label={name}
            bookHeading
            titleIcon={
              <span className="thing-popup__icon thing-popup__icon--spell">
                <Icon name="crystal-shine" size={32} />
              </span>
            }
            onClose={onClose}
          >
            <div className="who-goes-on">
              <p className="who-goes-on__line">{plainLinks(line)}</p>
              {party === null ? (
                <SkeletonRows rows={3} label="Reading the party" />
              ) : party === 'failed' ? (
                <PictureFailed
                  words="The party couldn’t load."
                  onRetry={() => {
                    setParty(null);
                    void read();
                  }}
                />
              ) : (
                <>
                  {party.people.length === 0 ? (
                    <p>Nobody else is with you.</p>
                  ) : (
                    <PickedPeople
                      db={db}
                      campaignId={campaignId}
                      people={party.people}
                      label="Who it goes on"
                      pairs
                      isPicked={(id) => marked.has(id)}
                      onPick={mark}
                      line={(p) => party.has.get(p.id) ?? null}
                    />
                  )}
                  <div className="dialog__actions who-goes-on__foot">
                    <StackedButton icon="magic-palm" label="Cast" variant="primary" busy={casting} aria-label={`Cast ${name}`} onClick={() => void cast(party.people)} />
                  </div>
                </>
              )}
            </div>
          </Dialog>
        </BookTypeScope.Provider>
      </SheetScope.Provider>
      {blocked.sheet}
    </>
  );
}
