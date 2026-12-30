// A player's own chances over a rule in Adventure (scene-build SB17; pts-4; page 97, 97-P35; #1691): the character's
// circle and name, then a row for each action: its symbol, its name, what makes the chance theirs, the figure. Nothing
// is rolled, and no other character is named. A rule with nothing to say shows its words alone.
import type { Db } from '../core/supabase.ts';
import { possessive } from '../core/nameWords.ts';
import { ownChances } from '../modules/characters/actionFigures.ts';
import type { RuleAction } from '../modules/library/ruleActions.ts';
import { DieGlyph, isDieSize } from '../ui/dice.tsx';
import type { OwnCharacter } from './ownChances.ts';
import { ActionIcon, actionIcon, Figure } from './PartyFigures.tsx';
import { Portrait } from './Portrait.tsx';
import './OwnChances.css';

export function OwnChances({ db, campaignId, own, actions, rulesSets }: { db: Db; campaignId: string; own: OwnCharacter; actions: readonly RuleAction[]; rulesSets: readonly Record<string, unknown>[] }) {
  const rows = ownChances(actions, own.figures, rulesSets, own.abilityName);
  if (rows.length === 0) return null;
  // One action with a symbol sets every name in by as much, so the names stand in line.
  const symbols = actions.some((a) => actionIcon(a.icon) !== null);
  const title = `${possessive(own.name)} chances`;
  return (
    <section className="own-chances" aria-label={title}>
      <h3 className="own-chances__who">
        <Portrait db={db} campaignId={campaignId} assetId={own.portraitAssetId} name={own.name} initials={own.initials} size="small" />
        {title}
      </h3>
      <ul className="own-chances__list">
        {rows.map(({ action, figure, cannot, why }, i) => (
          <li key={i} className="own-chances__row">
            {symbols && (
              <span className="own-chances__symbol">
                <ActionIcon name={action.icon} />
              </span>
            )}
            <span className="own-chances__words">
              <span>{action.name}</span>
              {why.length > 0 && <span className="own-chances__why">{why.join(', ')}</span>}
            </span>
            {cannot ? (
              <span className="own-chances__cannot">Cannot</span>
            ) : (
              <span className="own-chances__figure">
                {figure && figure.sides !== null && figure.sides !== 100 && isDieSize(figure.sides) && <DieGlyph die={figure.sides} />}
                <Figure figure={figure} sides={null} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
