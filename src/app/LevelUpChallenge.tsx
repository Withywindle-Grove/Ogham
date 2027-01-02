// What a level asks for before all else (clw-8, 124-4b), and the picks a level opens with.
import type { LevelUpPreview } from '../modules/characters/levelUpPreview.ts';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import type { LevelUpPicks } from './levelUpPickers.tsx';

/** The picks of a level just opened: the average hit points, nothing chosen. */
export const NO_LEVEL_PICKS = (preview: LevelUpPreview): LevelUpPicks => ({
  hp: { text: preview.hp.kind === 'roll' ? String(preview.hp.average) : '', touched: false },
  traits: {},
  spells: [],
  cantrips: [],
  expertise: null,
});

/** "A challenge": the book's words, with the red edge and the glow. It locks nothing. None without words. */
export function LevelUpChallenge({ words, level }: { words: string | null | undefined; level: number }) {
  if (!words) return null;
  return (
    <section className="level-up__group" aria-labelledby={`level-up-challenge-${level}`}>
      <SectionHeading level={3} id={`level-up-challenge-${level}`}>
        A challenge
      </SectionHeading>
      <div className="tile-surface tile-surface--glowing level-up__tile">
        <p className="reading level-up__set">{words}</p>
      </div>
    </section>
  );
}
