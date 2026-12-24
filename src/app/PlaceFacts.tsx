// A place's facts from its pack (December piece 2c; docs/plans/dec-2-3-places-and-port.md; rulings pf-3 … pf-5 and
// mc-15 … mc-20; mockup design/mockups/scene/09-place-and-settlement.html, variant B and frames 10 and 13): the facts
// as bold lead-ins in the pack's order, a section of the GM's headed prose, and a settlement's watch in its own box. A
// part with nothing in it isn't drawn (frame 13).
//   A section the pack sets out in blocks (pf-18b, page 22, approved 2026-11-18) draws with the rule text's one look
//   (RuleText); a plain-string section reads paragraph by paragraph with the same gap; an empty one opens to nothing;
//   one the app can't read keeps its heading and says so in one muted line.
// Players receive only a section the GM shared (SectionWords); the rest is the GM's. On the GM's place page and in the
// Region sheet, a fact or a watch lead that names a creature, a character or a thing draws it as the Link in text (pw-5;
// page 55, frame 55-8 A).
import { useState } from 'react';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { leadWords, type LeadLine, type PlaceFacts as Facts, type PlaceSection, type PlaceWatch } from '../modules/expedition/placeFacts.ts';
import { RuleText } from '../ui/RuleText.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { LinkInText } from '../ui/LinkInText.tsx';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import './PlaceFacts.css';

/**
 * The book entry a link in a fact names (pw-5), as its pop-up shows it; null when it can't be opened (its label then
 * stays plain words). Given only by the GM's place page, for the place facts and the watch's leads.
 */
export type FactLinks = (link: LinkMark) => BookDetail | null;

/**
 * One line with its bold lead-in ("Ruler. Warden Halewyn"); a plain line when it has none. With `links`, a name the
 * pack marks as a link is the Link in text, and a tap opens its entry in the book entry pop-up (pw-5, 55-8 A).
 */
export function LeadText({ line, className = 'place-facts__line', links }: { line: LeadLine; className?: string; links?: FactLinks | undefined }) {
  const [reading, setReading] = useState<BookDetail | null>(null);
  return (
    <p className={className}>
      {line.lead && <strong>{leadWords(line.lead)}</strong>}
      {line.lead && line.text ? ' ' : ''}
      {links && line.marked ? <LinkInText text={line.marked} canOpen={(link) => links(link) !== null} onOpen={(link) => setReading(links(link))} /> : line.text}
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </p>
  );
}

/** The facts as bold lead-ins, in the pack's order; with `links`, the names they mark are links (pw-5). */
export function PlaceFactLines({ facts, links }: { facts: Pick<Facts, 'facts'>; links?: FactLinks | undefined }) {
  if (facts.facts.length === 0) return null;
  return (
    <div className="place-facts__facts" role="group" aria-label="Facts">
      {facts.facts.map((line, i) => (
        <LeadText key={`${i}:${line.lead}`} line={line} links={links} />
      ))}
    </div>
  );
}

/**
 * A settlement's watch in its own box (pf-5): its words, its lead-ins, and the stat block it fights as. Drawn by the
 * place facts and, on its own, as the last part of the GM's place card in a town (trb-1).
 */
export function PlaceWatchBox({ watch, fightsAs, links }: { watch: PlaceWatch; fightsAs: string; links?: FactLinks | undefined }) {
  return (
    <div className="place-facts__watch" role="group" aria-label="The watch">
      <h4 className="place-facts__watch-title">The watch</h4>
      {watch.text && <p className="place-facts__line">{watch.text}</p>}
      {watch.leads.map((line, i) => (
        <LeadText key={`${i}:${line.lead}`} line={line} links={links} />
      ))}
      {fightsAs && <LeadText line={{ lead: 'In a fight', text: fightsAs }} />}
    </div>
  );
}

/**
 * What an opened section holds (pf-18b; page 22, approved 2026-11-18; Francis's three fixes, 2026-11-18): its blocks in
 * the book's look; a plain string's paragraphs through the same part, so they keep its gap between paragraphs; nothing
 * for an empty section (no words, no `text`); one muted line only for a section the app can't read (pick 1, as a place
 * rule with no words). The players' shared section (P4) draws by the same rule as the GM's sheet.
 */
export function SectionWords({ section }: { section: PlaceSection }) {
  if (section.blocks === null) return section.text ? <RuleText blocks={plainBlocks(section.text)} /> : null;
  if (section.blocks.length > 0) return <RuleText blocks={section.blocks} />;
  return <p className="auth__meta">The pack gives no words for this section.</p>;
}

/** Plain prose as paragraphs, one at each line end, for RuleText. */
const plainBlocks = (value: string): RuleBlock[] =>
  value
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => ({ kind: 'p', lead: '', text }));
