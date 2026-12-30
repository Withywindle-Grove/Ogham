// "Who is in it?" (#2278; docs/specs/town.md, TWN13; mockup M130, approved 2026-12-27): between expeditions the characters
// of a town are each on their own, so the GM picks who is in an encounter before it starts, and its run opens at its first
// question. Those at the place on the GM's page are picked at the start. It doesn't ask where. On an expedition nothing is
// asked: the encounter is its group's, as before. It starts nothing itself: `goOn` does, with the characters picked.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { PartyCircle } from './PartyCircle.tsx';
import type { TownPerson } from './TownMap.tsx';
import './TownWho.css';

export const TOWN_WHO_WORDS = { title: 'Who is in it?', nobody: 'Pick who is in it.', noTown: 'No character is in this town.' } as const;

/** Asks who is in an encounter, then goes on with their ids; null: nobody was asked, so it is the group's. */
export type AskWho = (goOn: (who: readonly string[] | null) => void) => void;

export interface TownWhoAt {
  db: Db;
  campaignId: string;
  /** Between expeditions; on one, `ask` goes straight on. */
  between: boolean;
  /** The characters in the town. */
  people: readonly TownPerson[];
  /** The key of the place on the GM's page; null: the town's own page. */
  at: string | null;
}

export function useTownWho({ between, ...rest }: TownWhoAt): { ask: AskWho; sheet: ReactNode } {
  const [asking, setAsking] = useState<{ goOn: (who: readonly string[] | null) => void } | null>(null);
  return {
    ask: (goOn) => (between ? setAsking({ goOn }) : goOn(null)),
    sheet: asking && (
      <WhoIsInIt
        {...rest}
        onNext={(who) => {
          setAsking(null);
          asking.goOn(who);
        }}
        onClose={() => setAsking(null)}
      />
    ),
  };
}

function WhoIsInIt({ db, campaignId, people, at, onNext, onClose }: Omit<TownWhoAt, 'between'> & { onNext: (who: string[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(people.filter((p) => p.at === at).map((p) => p.id)));
  const blocked = useBlockedSheet();
  // Those who left the town meanwhile are no longer here to pick.
  const who = useMemo(() => people.filter((p) => picked.has(p.id)).map((p) => p.id), [people, picked]);
  const sent = useRef(false);
  const flip = (id: string) =>
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const next = (button: Element) => {
    if (who.length === 0) return blocked.explain(TOWN_WHO_WORDS.nobody, '', button);
    if (sent.current) return;
    sent.current = true;
    onNext(who);
  };
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label={TOWN_WHO_WORDS.title} onClose={onClose}>
          <div className="town-who book-faces">
            {people.length === 0 ? (
              <p className="town-who__none">{TOWN_WHO_WORDS.noTown}</p>
            ) : (
              <div className="town-who__people" role="group" aria-label={TOWN_WHO_WORDS.title}>
                {people.map((p) => (
                  <PartyCircle key={p.id} db={db} campaignId={campaignId} name={p.name} initials={p.initials} portraitAssetId={p.portraitAssetId} light={null} label={p.name} toggle={{ chosen: picked.has(p.id) }} onOpen={() => flip(p.id)} />
                ))}
              </div>
            )}
          </div>
          {people.length > 0 && (
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={(event) => next(event.currentTarget)}>
                Next
              </button>
            </div>
          )}
        </Dialog>
      </SheetScope.Provider>
      {blocked.sheet}
    </BookFacesScope.Provider>
  );
}
