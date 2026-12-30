// The people a rule or a trap caught (#1912, #1697; page 97, 97-G33 and 97-G75): the group's people as tiles in two
// columns, one on a phone, a hireling's or an animal's circle dashed. A tap picks a person and a second one puts them
// back; a picked tile has the accent's edge and holds what goes with it, beside the name and under it.
import type { ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { GroupPerson } from '../modules/expedition/marchingPlay.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import './PickedPeople.css';

/** The most hit points one rule or trap takes from one person (the database's own limit). */
const DAMAGE_MAX = 9999;

/** The hit points a picked person loses, from 0: the app rolls nothing. */
export const DamageStepper = ({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) => (
  <LimitStepper label={`hit points ${name} loses`} value={value} min={0} max={DAMAGE_MAX} onChange={onChange} atLeast={{ title: 'It stops at 0.' }} atMost={{ title: `It stops at ${DAMAGE_MAX}.` }} />
);

export function PickedPeople({ db, campaignId, people, isPicked, onPick, beside, under, line, label = 'Who was here', pairs = false }: {
  db: Db;
  campaignId: string;
  people: readonly GroupPerson[];
  isPicked: (id: string) => boolean;
  onPick: (id: string) => void;
  /** Beside a picked person's name; under it where a word of the name would break. */
  beside?: (person: GroupPerson) => ReactNode;
  /** Under a picked person's name. */
  under?: (person: GroupPerson) => ReactNode;
  /** Words under a person's name, picked or not (104-H1: "Warded, 2 turns left"). */
  line?: (person: GroupPerson) => string | null;
  /** The list's spoken name. */
  label?: string;
  /** Variant **pairs** (#1005; 104-H1, Q22): two columns on a phone too, and a picked tile keeps its ground and glows. */
  pairs?: boolean;
}) {
  const letters = circleInitials(people);
  return (
    <ul className={pairs ? 'picked-people picked-people--pairs' : 'picked-people'} aria-label={label}>
      {people.map((p) => {
        const picked = isPicked(p.id);
        const words = line?.(p);
        return (
          <li key={p.id} className={`picked-people__person${picked ? ' picked-people__person--picked' : ''}${p.kind === 'pc' ? '' : ' picked-people__person--with'}`}>
            <button type="button" className="picked-people__pick" aria-pressed={picked} onClick={() => onPick(p.id)}>
              <span aria-hidden="true">
                <Portrait db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} size="small" initials={letters.get(p.id) ?? ''} />
              </span>
              <span className="picked-people__name">
                {p.name}
                {words && <span className="visually-hidden">, </span>}
                {words && <span className="picked-people__line">{words}</span>}
              </span>
            </button>
            {picked && beside?.(p)}
            {picked && under && <div className="picked-people__under">{under(p)}</div>}
          </li>
        );
      })}
    </ul>
  );
}
