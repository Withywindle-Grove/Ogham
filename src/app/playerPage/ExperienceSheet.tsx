// The Experience pop-up (#1842; ptb-27; page 99, 99-P34, 99-Q20, approved 2026-12-22): the character's experience, where
// the last of it came from, then the party's: what is not shared out yet, and the last share-out. Opened by the Player
// tab's level tile, and over the needs of a level that waits. A row opens the pop-up that already explains it: where-from
// (75-B3) and party XP's sources (75-A2). It reads nothing: `usePartyXp` and `useLastShare` have it. Between the two stand the rolls from
// earlier levels (#2569; `EarlierRolls`), which read their own records.
import { useState, type ReactNode } from 'react';
import type { PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { ListRow, RowList, SourceLine } from '../../ui/parts.tsx';
import { SectionHeading } from '../../ui/SectionHeading.tsx';
import { PartyXpSheet } from '../player/PlayerLevel.tsx';
import { WhereFromPopUp } from '../SharePartyXp.tsx';
import type { LastShare } from '../useLastShare.ts';
import './ExperienceSheet.css';

const figure = (n: number) => n.toLocaleString('en');

/** A record's day inside a sentence: "Day 14, in Brindle" reads "day 14, in Brindle"; a date keeps its month's capital. */
const dayInWords = (when: string) => when.replace(/^Day (?=\d)/, 'day ');

export function ExperienceSheet({ xp, nextXp, highest = null, partyXp, lastShare, earlier, onClose }: { xp: number | null; nextXp: number | null; /** The line at the highest level (124-2c, clw-5; #2635); null below it. */ highest?: string | null; partyXp: PartyXpPart | null; lastShare: LastShare | null; earlier?: ReactNode; onClose: () => void }) {
  const [open, setOpen] = useState<'share' | 'party' | null>(null);
  const waiting = partyXp?.view.total ?? 0;
  const hasSources = partyXp !== null && (waiting > 0 || partyXp.view.notCounted.length > 0);
  const when = lastShare?.when ?? null;
  return (
    <Dialog label="Experience" onClose={onClose} reading>
      <div className="experience">
        {xp !== null && (
          <p className="experience__figure">
            <b>{figure(xp)}</b>
            {nextXp !== null && ` of ${figure(nextXp)}`}
          </p>
        )}
        {highest && <p className="reading experience__highest">{highest}</p>}
        {lastShare && (
          <RowList tile>
            <ListRow title={when ? `Your share, ${dayInWords(when)}` : 'Your last share'} value={`+${figure(lastShare.given)}`} onOpen={() => setOpen('share')} />
          </RowList>
        )}
        {earlier}
        {(partyXp || when) && (
          <section aria-labelledby="experience-party">
            <SectionHeading level={3} id="experience-party">
              The party
            </SectionHeading>
            <RowList tile>
              {partyXp && <ListRow title="Not shared out yet" value={figure(waiting)} {...(hasSources ? { onOpen: () => setOpen('party') } : {})} />}
              {when && <ListRow title="Last share-out" sub={when} />}
            </RowList>
          </section>
        )}
        {partyXp?.source && <SourceLine>{partyXp.source}</SourceLine>}
      </div>
      {/* Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {open === 'share' && lastShare && <WhereFromPopUp name={lastShare.name} given={lastShare.given} read={lastShare.read} onClose={() => setOpen(null)} />}
        {open === 'party' && partyXp && <PartyXpSheet part={partyXp} onClose={() => setOpen(null)} />}
      </SheetScope.Provider>
    </Dialog>
  );
}
