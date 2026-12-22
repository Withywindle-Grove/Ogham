// Region, the GM's sheet of what the book says about where the party is (scene-build SB17; pts-4; page 97, frame 97-G68,
// approved 2026-12-22, its Rules tab's words as 97-G24, approved 2026-12-21; #1742). It reads the levels the party is in
// (`levelsAt`), narrowest first, the book's words and layout whole.
//   - No title: the two tabs, Knowledge and Rules, stand on the ✕'s line. It opens on Knowledge.
//   - A level with nothing of its own is left out; of several encounter rules only the narrowest shows.
//   - It is read, not worked: no eye and no switch. The Encounters and Resting switches are #1680's.
// A place entry is the GM's, so this sheet is never a player's (hard rule 5).
import { useRef, useState, type ReactNode } from 'react';
import { knowledgeLevels, ruleLevels, type Level } from '../modules/expedition/placeLevels.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { SectionWords } from './PlaceFacts.tsx';
import './RegionSheet.css';

const TABS = ['Knowledge', 'Rules'] as const;
type Tab = (typeof TABS)[number];

export function RegionSheet({ levels, onClose }: { levels: readonly Level[]; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('Knowledge');
  const body = useRef<HTMLDivElement>(null);
  const turnTo = (next: Tab) => {
    setTab(next);
    // The other tab starts at its top.
    const card = body.current?.closest('[role="dialog"]');
    if (card) card.scrollTop = 0;
  };
  const tabs = (
    <div role="group" aria-label="Region">
      <ButtonGroup variant="tabs">
        {TABS.map((name) => (
          <button key={name} type="button" className="button-secondary" aria-pressed={tab === name} onClick={() => turnTo(name)}>
            {name}
          </button>
        ))}
      </ButtonGroup>
    </div>
  );
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label="Region" wide firstRow={tabs} onClose={onClose}>
          <div ref={body} className="region-sheet">
            {tab === 'Knowledge' ? <Knowledge levels={knowledgeLevels(levels)} /> : <Rules levels={ruleLevels(levels)} />}
          </div>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}

function Knowledge({ levels }: { levels: readonly Level[] }) {
  if (levels.length === 0) return <Nothing>The book has no knowledge for this region.</Nothing>;
  return levels.map((level, i) => (
    <LevelPart key={i} name={level.name}>
      {level.sections.map((section, at) => (
        <Piece key={at} heading={section.heading}>
          <SectionWords section={section} />
        </Piece>
      ))}
    </LevelPart>
  ));
}

function Rules({ levels }: { levels: readonly Level[] }) {
  if (levels.length === 0) return <Nothing>The book has no rules of its own for this region.</Nothing>;
  return levels.map((level, i) => (
    <LevelPart key={i} name={level.name}>
      {level.rules.map(({ rule }) => (
        <Piece key={rule.id} heading={rule.name}>
          {rule.blocks.length > 0 ? <RuleText blocks={rule.blocks} /> : <p className="auth__meta">The pack gives no words for this rule.</p>}
        </Piece>
      ))}
    </LevelPart>
  ));
}

const Nothing = ({ children }: { children: string }) => <p className="region-sheet__none">{children}</p>;

/** One level: the place's name in ink, then its pieces; a rule line stands between two levels. */
const LevelPart = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="region-sheet__level" aria-label={name}>
    <h3 className="region-sheet__name">{name}</h3>
    {children}
  </section>
);

/** One headed piece, its heading in the accent; a piece the book gives no heading is its words alone. */
const Piece = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <div className="region-sheet__piece">
    {heading && <h4 className="region-sheet__heading">{heading}</h4>}
    {children}
  </div>
);
