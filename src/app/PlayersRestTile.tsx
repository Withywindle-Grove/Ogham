// A rest on the players' Scene (scene-build SB11; #1684; page 97, 97-P19, 97-P20, approved 2026-12-21): one glowing tile
// over the notices. The caller's asks Rest or Push on for the whole party; with no caller everyone's says to elect one.
// Neither can be put away: the tile goes once the rest is answered.
import { createContext, useContext, useRef } from 'react';
import type { GroupAnswer, RestAsk } from '../modules/expedition/restFlow.ts';
import { Icon } from '../ui/icons.tsx';
import { useLeftWithFocus } from './leftWithFocus.ts';
import { usePlayerOnly } from './playerOnly.tsx';
import { RestChoice, RestRule } from './RestRule.tsx';
import { REST_WORDS, type RestRuleText } from './restWords.ts';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';

export interface PlayersRestView {
  /** What waits for this player: usually one, both where they play in the caller's group and in one without a caller. */
  asks: readonly RestAsk[];
  /** The setting's rule; null where its words can't be read. */
  rule: RestRuleText | null;
  answer: (answer: GroupAnswer) => void;
}

/** The rest round the players' Scene; null where the Scene has none. */
export const PlayersRestContext = createContext<PlayersRestView | null>(null);

/** The tiles; nothing while no rest asks this player, or outside `PlayersRestContext`. */
export function PlayersRestTile({ onGone }: { onGone: () => void }) {
  const view = useContext(PlayersRestContext);
  return view?.asks.map((ask) => <RestTile key={ask} ask={ask} view={view} onGone={onGone} />);
}

export function RestTile({ ask, view, onGone }: { ask: RestAsk; view: Pick<PlayersRestView, 'rule' | 'answer'>; onGone?: () => void }) {
  const tile = useRef<HTMLElement>(null);
  const playerOnly = usePlayerOnly();
  useLeftWithFocus(tile, onGone);
  return (
    <section ref={tile} className="notice-tile rest-tile raised-tile--glowing" aria-label={REST_WORDS[ask]} data-rest={ask}>
      <div className="notice-tile__head">
        <span className={`notice-mark notice-mark--${ask === 'due' ? 'time' : 'people'}`} aria-hidden="true">
          <Icon name={ask === 'due' ? 'night-sleep' : 'vote'} size={ask === 'due' ? 32 : 36} />
        </span>
        <h3 className="notice-tile__title rest-tile__title">{REST_WORDS[ask]}</h3>
      </div>
      {ask === 'elect' ? (
        <p className="notice-words">{REST_WORDS.electWhy}</p>
      ) : (
        <>
          <RestChoice onAnswer={(answer) => void (playerOnly.blocked('answerRest') || view.answer(answer))} />
          {view.rule && <RestRule rule={view.rule} />}
        </>
      )}
      {playerOnly.sheet}
    </section>
  );
}
