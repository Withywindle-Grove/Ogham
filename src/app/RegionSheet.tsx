// Region, the GM's sheet of what the book says about where the party is (scene-build SB17; pts-4; page 97, frame 97-G68,
// approved 2026-12-22, its Rules tab's words as 97-G24, approved 2026-12-21; #1742). It reads the levels the party is in
// (`levelsAt`), narrowest first, the book's words and layout whole.
//   - No title: the two tabs, Knowledge and Rules, stand on the ✕'s line. It opens on
//     Knowledge.
//   - A level with nothing of its own is left out; of several encounter rules only the narrowest shows.
//   - A level's short facts stand first under its name on Knowledge, with no heading and no eye (rgs-1).
//   - The eye at the right end of each heading, on both tabs, shows that piece to the players (rgs-2, `useRegionEyes`): no
//     count and no line. While what the players see is not read, no eye is drawn (never a shut one by mistake).
//   - The Encounters and Resting switches stand first on Rules (97-G24; #1680), also where the book has no rule.
// A place entry is the GM's, so this sheet is never a player's (hard rule 5).
import { useRef, useState, type ReactNode } from 'react';
import { knowledgeLevels, ruleLevels, type Level } from '../modules/expedition/placeLevels.ts';
import { blocksUnderName } from '../modules/expedition/placeRules.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { Icon } from '../ui/icons.tsx';
import { HeadedPiece } from '../ui/HeadedPiece.tsx';
import { EyeToggle, Switch } from '../ui/parts.tsx';
import { PlaceFactLines, SectionWords, type FactLinks } from './PlaceFacts.tsx';
import type { PieceEye, RegionEyes } from './regionEyes.tsx';
import './RegionSheet.css';

const TABS = ['Knowledge', 'Rules'] as const;
type RegionTab = (typeof TABS)[number];

/** The line over a tab whose eyes, on Rules the two switches too, could not be read. */
export const EYES_UNREAD = 'Couldn’t read what the players see. Close this and try again.';
export const RULES_UNREAD = 'Couldn’t read the switches or what the players see. Close this and try again.';

export function RegionSheet({
  levels,
  eyes,
  links,
  onClose,
  preview = false,
}: {
  levels: readonly Level[];
  eyes: RegionEyes;
  links?: FactLinks | undefined;
  onClose: () => void;
  /** Drawn in place, for the gallery. */
  preview?: boolean;
}) {
  const [tab, setTab] = useState<RegionTab>('Knowledge');
  const body = useRef<HTMLDivElement>(null);
  const turnTo = (next: RegionTab) => {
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
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog label="Region" wide firstRow={tabs} onClose={onClose} preview={preview}>
            <div ref={body} className="region-sheet">
              {(tab === 'Knowledge' ? eyes.sectionsUnread : eyes.rulesUnread) && <p className="auth__meta region-sheet__none">{tab === 'Knowledge' ? EYES_UNREAD : RULES_UNREAD}</p>}
              {tab === 'Knowledge' ? <Knowledge levels={knowledgeLevels(levels)} eyes={eyes} links={links} /> : <Rules levels={ruleLevels(levels)} eyes={eyes} />}
            </div>
          </Dialog>
        </SheetScope.Provider>
      </BookFacesScope.Provider>
      {/* Outside the sheet's scope: the pop-up keeps its own form. */}
      {eyes.sheet}
    </>
  );
}

function Knowledge({ levels, eyes, links }: { levels: readonly Level[]; eyes: RegionEyes; links: FactLinks | undefined }) {
  if (levels.length === 0) return <Nothing>The book has no knowledge for this region.</Nothing>;
  return levels.map((level, i) => (
    <LevelPart key={i} name={level.name}>
      <PlaceFactLines facts={level} links={links} />
      {level.sections.map((section, at) => (
        <Piece key={at} heading={section.heading} eye={level.owner && eyes.section(level.owner, section)}>
          <SectionWords section={section} />
        </Piece>
      ))}
    </LevelPart>
  ));
}

function Rules({ levels, eyes }: { levels: readonly Level[]; eyes: RegionEyes }) {
  return (
    <>
      <RegionSwitches eyes={eyes} />
      {levels.length === 0 ? <Nothing>The book has no rules of its own for this region.</Nothing> : <RuleLevels levels={levels} eyes={eyes} />}
    </>
  );
}

const SWITCHES = [
  { which: 'encounters', name: 'Encounters' },
  { which: 'resting', name: 'Resting' },
] as const;

/**
 * The two switches side by side (97-G24), each spoken with the place it is kept for. While they are read their place is
 * kept, empty, so nothing under them moves; a failed read draws none.
 */
function RegionSwitches({ eyes }: { eyes: RegionEyes }) {
  const drawn = SWITCHES.flatMap(({ which, name }) => {
    const toggle = eyes.region(which);
    return toggle ? [{ which, name, toggle }] : [];
  });
  if (eyes.switchesComing)
    return (
      <div className="region-sheet__switches region-sheet__switches--coming" aria-hidden="true">
        {SWITCHES.map(({ which, name }) => (
          <div key={which} className="region-sheet__switch">
            <Switch boxed label={name} on={false} onChange={() => undefined} />
          </div>
        ))}
      </div>
    );
  if (drawn.length === 0) return null;
  return (
    <div className="region-sheet__switches">
      {drawn.map(({ which, name, toggle }) => (
        <div key={which} role="group" aria-label={toggle.placeName} className={toggle.glowClass('region-sheet__switch')}>
          <Switch boxed label={name} on={toggle.on} onChange={toggle.onTap} />
        </div>
      ))}
    </div>
  );
}

function RuleLevels({ levels, eyes }: { levels: readonly Level[]; eyes: RegionEyes }) {
  return levels.map((level, i) => (
    <LevelPart key={i} name={level.name}>
      {level.rules.map(({ rule }) => (
        <Piece key={rule.id} heading={rule.name} eye={level.owner && eyes.rule(level.owner, rule)}>
          {rule.blocks.length > 0 ? <RuleText blocks={blocksUnderName(rule.name, rule.blocks)} /> : <p className="auth__meta">The pack gives no words for this rule.</p>}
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

/** One headed piece, its heading in the accent, its eye at the right; a piece the book gives no heading is its words. */
const Piece = ({ heading, eye, children }: { heading: string; eye: PieceEye | null; children: ReactNode }) => (
  <HeadedPiece heading={heading} end={eye && <Eye eye={eye} />}>
    {children}
  </HeadedPiece>
);

/** The piece's eye, open or shut; for a rule the book keeps for the GM, the crossed eye, whose tap says so (ds-2). */
const Eye = ({ eye }: { eye: PieceEye }) => (
  <span className={eye.glowClass('region-sheet__eye')}>
    {eye.gmOnly ? (
      <button type="button" className="eye-toggle" aria-label={eye.label} onClick={(e) => eye.onTap(e.currentTarget)}>
        <Icon name="eye-off" size={28} />
      </button>
    ) : (
      <EyeToggle label={eye.label} shown={eye.shown} onChange={() => eye.onTap(null)} />
    )}
  </span>
);
