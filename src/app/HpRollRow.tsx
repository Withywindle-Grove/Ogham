// The Roll row of hit points, in creation and at level up (page 124, frames 124-3a, 3b and 3S, approved 2027-01-01;
// clw-6, #2636): the line, and where a trait of the kindred gives two rolls, the trait's own words behind the ⓘ.
import { hpAskLine, type HpRoll } from '../modules/characters/whoTheyAre.ts';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';

export function HpRollRow({ rule }: { rule: HpRoll }) {
  const { twice } = rule;
  return (
    <RollRow die={dieOf(rule.dice)}>
      <WithInfo info={twice && <InfoWords title={twice.name} words={twice.words || 'Roll each hit die twice. The better roll counts.'} />}>{hpAskLine(rule)}</WithInfo>
    </RollRow>
  );
}
