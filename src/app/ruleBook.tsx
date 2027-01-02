// The book's whole words of an optional rule, for its ⓘ (#2493; std-39): on New campaign's step, on Rules for this campaign and
// while setting rules are added. Each piece under its heading, then its page; a heading that is the rule's own name again is
// left out of the first, because the pop-up's title says it. Drawn by the open book's own part (`BookBlocks`, through
// `StepWords`). `added`: what the app says beside the book (the fields the rule adds). None: undefined, and the row shows
// the rule's `notes` as before.
import type { ReactNode } from 'react';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { RuleWords } from '../modules/library/ruleWords.ts';
import { leadName } from '../modules/library/stepWords.ts';
import { StepWords } from '../ui/StepWords.tsx';
import { sectionWords } from './sectionWords.ts';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function ruleBook(words: RuleWords | undefined, name: string, added = ''): ReactNode | undefined {
  if (!words) return undefined;
  return (
    <>
      {words.sections.map((section, i) => {
        const { blocks, source } = sectionWords(section);
        // A marked lead says its own name in bold; two pieces of one panel with no heading of their own share its title.
        const [first] = blocks;
        const said = (i === 0 && same(section.title, name)) || (first?.kind === 'lead' && same(leadName(first.lead), section.title)) || words.sections[i - 1]?.title === section.title;
        return (
          <section key={section.key} aria-label={section.title || undefined}>
            <StepWords text={{ blocks: said || !section.title ? blocks : [{ kind: 'h', text: section.title }, ...blocks] }} tableOf={tablesOf(words.tables, section.packId)} />
            {source && <p className="book-source">{source}</p>}
          </section>
        );
      })}
      {added && <p className="rule-sheet__about">{added}</p>}
    </>
  );
}
