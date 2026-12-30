// The two parts that every screen of a rest shares (scene-build SB11; #1684; 97-P19): the two answers side by side, and
// the setting's rule in the book's words with its page.
import { Icon } from '../ui/icons.tsx';
import type { GroupAnswer } from '../modules/expedition/restFlow.ts';
import { useAccentTurn } from './accentTurn.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import { REST_WORDS, type RestRuleText } from './restWords.ts';
import './PlayersNotices.css';
import './RestRule.css';

export function RestRule({ rule }: { rule: RestRuleText }) {
  return (
    <div className="rest-rule">
      <p className="notice-words">
        {!rule.plain && <><span className="rest-rule__name">{rule.name ?? REST_WORDS.rest}.</span> </>}
        <LinkedNote text={rule.text} home={rule.home} links={rule.links} />
      </p>
      {rule.source && <p className="notice-origin">{rule.source}</p>}
    </div>
  );
}

const CHOICES = [
  { answer: 'push', word: REST_WORDS.push, icon: 'leather-boot' },
  { answer: 'rest', word: REST_WORDS.rest, icon: 'night-sleep' },
] as const;

/**
 * Push on and Rest, one size (97-P19). Before an answer Rest has the accent; after it, the answer has it (while no card before it
 * on the page has it, std-26; in a pop-up always). `given`: where
 * the answer stays on screen (the GM's), so each button says whether it is the one given.
 */
export function RestChoice({ given, inPopUp = false, onAnswer }: { given?: GroupAnswer | null; /** In a pop-up over the page, with a main button of its own. */ inPopUp?: boolean; onAnswer: (answer: GroupAnswer) => void }) {
  const { turn, mine } = useAccentTurn<HTMLDivElement>(!inPopUp);
  const main = inPopUp || mine;
  return (
    <div ref={turn} className="rest-choice" role="group" aria-label={REST_WORDS.answer}>
      {CHOICES.map(({ answer, word, icon }) => (
        <button
          key={answer}
          type="button"
          className={`${main && answer === (given ?? 'rest') ? 'button-primary' : 'button-secondary'} rest-choice__button`}
          {...(given === undefined ? {} : { 'aria-pressed': given === answer })}
          onClick={() => onAnswer(answer)}
        >
          <Icon name={icon} size={24} />
          {word}
        </button>
      ))}
    </div>
  );
}
