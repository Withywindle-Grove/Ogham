// The two parts that every screen of a rest shares (scene-build SB11; #1684; 97-P19): the two answers side by side, and
// the setting's rule in the book's words with its page.
import { Icon } from '../ui/icons.tsx';
import type { GroupAnswer } from '../modules/expedition/restFlow.ts';
import { LinkedNote, type LinkDetails } from './LinkedNote.tsx';
import { REST_WORDS } from './restWords.ts';
import './PlayersNotices.css';
import './RestRule.css';

/** The setting's rest rule: its words with their link marks, the pack they come from, and the book's page. */
export interface RestRuleText {
  text: string;
  home: string | null;
  links: LinkDetails | null;
  source: string | null;
  /** The app's own line, where the pack wrote none: it begins with the word itself, so no name stands before it. */
  plain?: boolean;
}

export function RestRule({ rule }: { rule: RestRuleText }) {
  return (
    <div className="rest-rule">
      <p className="notice-words">
        {!rule.plain && <><span className="rest-rule__name">Rest.</span> </>}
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
 * Push on and Rest, one size (97-P19). Before an answer Rest has the accent; after it, the answer has it. `given`: where
 * the answer stays on screen (the GM's), so each button says whether it is the one given.
 */
export function RestChoice({ given, onAnswer }: { given?: GroupAnswer | null; onAnswer: (answer: GroupAnswer) => void }) {
  return (
    <div className="rest-choice" role="group" aria-label={REST_WORDS.answer}>
      {CHOICES.map(({ answer, word, icon }) => (
        <button
          key={answer}
          type="button"
          className={`${answer === (given ?? 'rest') ? 'button-primary' : 'button-secondary'} rest-choice__button`}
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
