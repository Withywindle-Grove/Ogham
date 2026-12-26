// An item's plain notes with their link marks (pp-10; docs/specs/player-pack-loop.md; ruling pp-10, "All in",
// 2026-12-05): a paragraph read through the link-marks reader and drawn with the Link in text, as a place's facts are
// (pw-5): a name the pack marks opens its entry in the book entry pop-up (a creature, a named character or a thing);
// a spell's opens the spell's pop-up, to read, on a character's screens (`SpellLinksContext`, #2143); any other link, or
// one whose entry this person's setting doesn't hold, is its label in plain words. What a person's
// setting holds is the database's to say (hard rule 5): a player's device never receives a GM-only entry, so a link to
// one finds nothing and stays words; nothing here hides anything.
import { useContext, useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { withRulesSetsInForce } from '../modules/library/settingInPlay.ts';
import { LinkInText } from '../ui/LinkInText.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { useLogUserId, useLogVersion } from './campaignLog.tsx';
import { linkDetailsOf, type LinkDetails } from './placeLinesAtHand.ts';
import { SpellLinksContext } from './spellLinks.ts';

/**
 * The reader of a link's book entry over this person's read of the campaign's setting (the kept copy, so offline too),
 * read again whenever the log moves; null while the first read runs, when it fails, or with no campaign.
 */
export function useLinkDetails(db: Db, campaignId: string | null): LinkDetails | null {
  const userId = useLogUserId();
  const version = useLogVersion();
  const [read, setRead] = useState<Parameters<typeof linkDetailsOf>[0] | null>(null);
  useEffect(() => {
    if (!campaignId) return;
    let live = true;
    void loadCampaignPacksAndEntries(db, userId, campaignId).then(
      (rows) => live && rows && setRead({ packs: rows.packs, entries: withRulesSetsInForce(rows.packs, rows.entries) }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, version]);
  return useMemo(() => (read ? linkDetailsOf(read) : null), [read]);
}

/**
 * A note's words with their link marks as the Link in text (pw-5): a link `links` can open is a tap that opens its book
 * entry, and a spell's the spell's pop-up; any other is its label. Without `links` (still loading, or a screen with no
 * campaign) every link is its label.
 */
export function LinkedNote({ text, home, links }: { text: string; home: string | null; links: LinkDetails | null | undefined }) {
  const [reading, setReading] = useState<BookDetail | null>(null);
  const spells = useContext(SpellLinksContext);
  const [spell, setSpell] = useState<string | null>(null);
  const open = (link: LinkMark) => links?.(link, home) ?? null;
  const spellOf = (link: LinkMark) => (links && link.kind === 'spell' ? (spells?.spellOf(link.id) ?? null) : null);
  const onOpen = (link: LinkMark) => {
    const named = spellOf(link);
    if (named !== null) setSpell(named);
    else setReading(open(link));
  };
  return (
    <>
      <LinkInText text={text} canOpen={(link) => spellOf(link) !== null || open(link) !== null} onOpen={onOpen} />
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
      {spell !== null && spells?.sheet(spell, () => setSpell(null))}
    </>
  );
}
