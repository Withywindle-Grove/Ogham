// @vitest-environment jsdom
// Where an ⓘ stands (std-21, #2456; Francis, 29 Dec 2026: "the "i" should be immediately next to what it explains").
// Invented words only (hard rule 2). What it checks, in plain words:
//   1. `WithInfo` puts the ⓘ after the words, beside them and not inside them; with no ⓘ it draws the words alone.
//   2. A pop-up's and a book table's title carry their ⓘ after the title's words, and keep their name without it.
//   3. No file draws a new ⓘ by hand: it is given to `WithInfo` (or to a shared part's `info` or `titleInfo`). The files
//      that drew their own before #2456 are counted, and a count may only go down.
//   4. No ⓘ goes to the right edge: not by the old `end` look, not by a pop-up's `headAction`.
// Where the ring stands on the page as drawn is measured in a real browser: `tests/layout/infoBesideWords.spec.ts`.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BookTable } from './BookTable.tsx';
import { Dialog } from './Dialog.tsx';
import { InfoWords } from './InfoWords.tsx';
import { WithInfo } from './WithInfo.tsx';

afterEach(() => cleanup());

const info = <InfoWords title="The heron" words="It fishes at dusk." />;
const infoButton = () => screen.getByRole('button', { name: 'It fishes at dusk.' });

describe('words with their ⓘ', () => {
  // Purpose: the ⓘ is the next thing after the words, and a label's tap or name never takes it in.
  it('puts the ⓘ right after the words, outside them', () => {
    render(<WithInfo info={info}><label>Grey heron</label></WithInfo>);
    const words = screen.getByText('Grey heron').closest('.with-info__words')!;
    expect(words.nextElementSibling).toBe(infoButton());
    expect(screen.getByText('Grey heron').contains(infoButton())).toBe(false);
  });

  // Purpose: words with nothing to explain are the words alone, with no room kept for an ⓘ.
  it('draws the words alone where there is no ⓘ', () => {
    const { container } = render(<WithInfo info={null}>Grey heron</WithInfo>);
    expect(container.innerHTML).toBe('Grey heron');
  });

  // Purpose: a pop-up's ⓘ stands after its title, and the pop-up's name is the title alone.
  it("a pop-up's title carries its ⓘ after its words", () => {
    render(<Dialog label="Grey heron" titleInfo={info} onClose={() => {}}><p>Reeds</p></Dialog>);
    expect(screen.getByRole('dialog', { name: 'Grey heron' })).toBeTruthy();
    const title = screen.getByRole('heading', { name: 'Grey heron' });
    expect(title.closest('.with-info__words')!.nextElementSibling).toBe(infoButton());
  });

  // Purpose: a book table's ⓘ stands after its title, inside the table's box.
  it("a book table's title carries its ⓘ after its words", () => {
    render(<BookTable title="Birds" titleInfo={info} head={['Bird', 'Seen']} rows={[['Heron', '2']]} />);
    expect(screen.getByText('Birds').closest('.with-info__words')!.nextElementSibling).toBe(infoButton());
    expect(infoButton().closest('caption')).toBeTruthy();
  });
});

// Every screen and shared part, read from disk; tests, the test tables and the gallery are left out.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const code = Object.keys(import.meta.glob(['/src/**/*.{tsx,css}', '!/src/**/*.test.tsx', '!/src/testing/**', '!/src/gallery/**'])).map(
  (p) => [p.replace('/src/', ''), fs.readFileSync(`.${p}`, 'utf8')] as const,
);

/** The ⓘ a file draws by hand: not given as `info`, `titleInfo` or a value whose name ends in `Info`. */
const byHand = (text: string) =>
  [...text.matchAll(/<Info(?:Button|Words)\b/g)].filter((m) => !/(?:\b(?:info|titleInfo)=\{|\b\w*[iI]nfo = |\binfo: )[^<>]*$/.test(text.slice(0, m.index))).length;

// Drawn by hand before #2456, each one beside its words already or named by another ticket: the shared rows of the Rules
// (`ruleRows`, `settingGroup`, `organisms`, `RuleHeading`) hold the ⓘ after the name; `FamiliarGround` holds the one
// that #2454 moved with its words from the turn tile, and `MapParts` is #2429's. `LogView`'s stands right after About, a button and not words (#2506, built beside #2456).
const DRAWN_BY_HAND: Record<string, number> = {
  'app/CampCard.tsx': 2,
  'app/CampNight.tsx': 1,
  'app/CampaignFields.tsx': 1,
  'app/CampaignSetupSteps.tsx': 2,
  'app/Campaigns.tsx': 2,
  'app/EntryEditor.tsx': 1,
  'app/FamiliarGround.tsx': 1,
  'app/FieldForm.tsx': 1,
  'app/FieldsEditor.tsx': 2,
  'app/FinishCreation.tsx': 1,
  'app/GmMentors.tsx': 2,
  'app/GmTownParts.tsx': 1,
  'app/GmTownSafety.tsx': 1,
  'app/GmWeatherSheet.tsx': 2,
  'app/KindredTables.tsx': 1,
  'app/LibraryScreen.tsx': 1,
  'app/LogView.tsx': 1,
  'app/PackPreview.tsx': 1,
  'app/PlacePicker.tsx': 1,
  'app/RequestCard.tsx': 3,
  'app/SettingRules.tsx': 1,
  'app/SettingRulesAdd.tsx': 1,
  'app/SharePartyXp.tsx': 2,
  'app/SheetSection.tsx': 1,
  'app/SignedIn.tsx': 1,
  'app/SpellSheet.tsx': 1,
  'app/Statuses.tsx': 3,
  'app/TravelCard.tsx': 1,
  'app/UpdateChanges.tsx': 1,
  'ui/InfoWords.tsx': 1,
  'ui/MapParts.tsx': 3,
  'ui/RuleHeading.tsx': 1,
  'ui/organisms.tsx': 1,
  'ui/ruleRows.tsx': 5,
  'ui/settingGroup.tsx': 1,
};

describe('no ⓘ away from its words', () => {
  // Purpose: the counting itself: an ⓘ given to a part is not counted, one that stands alone in a row is.
  it('counts an ⓘ that stands alone, not one given to its words', () => {
    expect(byHand('<WithInfo info={<InfoWords title="A" words="B" />}>A</WithInfo>')).toBe(0);
    expect(byHand('<Dialog titleInfo={\n  open && <InfoButton label="A" />}>')).toBe(0);
    expect(byHand('<div className="row"><InfoWords title="A" words="B" /></div>')).toBe(1);
  });

  // Purpose: a new screen gives its ⓘ to the words; a file on the list never gains one, and leaves the list as it moves.
  it('no file draws one more ⓘ by hand', () => {
    const drawn = Object.fromEntries(code.map(([path, text]) => [path, byHand(text)] as const).filter(([, n]) => n > 0));
    expect(drawn, 'give the ⓘ to WithInfo (src/ui/WithInfo.tsx) or to the part’s info or titleInfo').toEqual(DRAWN_BY_HAND);
  });

  // Purpose: the two ways an ⓘ stood alone at the right edge are gone.
  it('no ⓘ is sent to the right edge', () => {
    const atTheEdge = code.filter(([, text]) => /info-words--end|headAction=\{\s*<Info(?:Button|Words)\b/.test(text)).map(([path]) => path);
    expect(atTheEdge).toEqual([]);
  });
});
