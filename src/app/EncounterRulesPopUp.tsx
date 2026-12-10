// The encounter rules the run's counter opens (encounter steps, ET3; es-3; page 78, 78-3 and 78-P3, approved 2026-12-09).
import { useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { EncounterRules } from '../modules/library/encounterRules.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { SpreadPages } from '../ui/SpreadPages.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { useLinkDetails } from './LinkedNote.tsx';

/**
 * The setting's encounter rules over the sheet (es-3; 78-3, 78-P3): the Spread pages titled "Encounters", in the book's
 * faces, with their source line and Got it. On a phone it is the sheet from the foot, the chevrons beside the page count
 * (78-P3, user story 13): `SheetScope.Provider value`, on purpose against CLAUDE.md's "keeps its own form" for this
 * one pop-up, by the driver's ruling on #856's ⚑ 1 (phone layouts are Claude's to approve; 06, Encounter: the run of
 * sheets; docs/09-new/et3-head-back-rules.md). A link mark opens its book entry, as on the class's pages (fx2-22),
 * when it names its pack; any other is its label. It writes nothing; focus goes back to the link as it closes
 * (Dialog's opener).
 */
export function EncounterRulesPopUp({ db, campaignId, rules, onClose }: { db: Db; campaignId: string; rules: EncounterRules; onClose: () => void }) {
  const links = useLinkDetails(db, campaignId);
  const [detail, setDetail] = useState<BookDetail | null>(null);
  const open = (link: LinkMark) => links?.(link, null) ?? null;
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog label="Encounters" bookHeading onClose={onClose}>
          <SpreadPages
            name="Encounters"
            blocks={rules.blocks}
            source={rules.source}
            links={{ canOpen: (link) => open(link) !== null, onOpen: (link) => setDetail(open(link)) }}
            foot={
              <button type="button" className="button-secondary" onClick={onClose}>
                Got it
              </button>
            }
          />
        </Dialog>
        {detail && <BookDetailPopUp detail={detail} onClose={() => setDetail(null)} />}
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
