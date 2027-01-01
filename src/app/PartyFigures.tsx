// The party's figures for a rule's actions (#1744; scene-build SB8; pts-5; page 97, frame 97-G69, chosen 2026-12-22; the
// phone's by Claude), over the rule's words in the rule reader: each action a row, each character a column under their
// circle. For the GM alone (pts-4: no player's screen compares characters); the reader draws it for no one else.
//   - No best figure is marked, and nothing is rolled: "–" is a character with no figure.
//   - The die stands once, at the head of its rows; a figure read on another die names its own.
//   - A phone has each action's name on a line of its own, over its figures. More characters than fit scroll in the
//     table's own box.
//   - The circles and the actions stand while the figures are read, so the words under them do not move.
import { useEffect, useState, type CSSProperties } from 'react';
import type { Db } from '../core/supabase.ts';
import { figureTable, type ActionCharacter, type ActionFigure, type FigureGroup } from '../modules/characters/actionFigures.ts';
import { loadFieldDefinitions } from '../modules/characters/fields.ts';
import { loadShareActors } from '../modules/characters/partyXp.ts';
import type { RuleAction } from '../modules/library/ruleActions.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { DieGlyph, isDieSize } from '../ui/dice.tsx';
import { Icon, packIconOf, StatusIcon, StepIcon } from '../ui/icons.tsx';
import { characterFigures } from './fromSetting.ts';
import { Portrait } from './Portrait.tsx';
import './PartyFigures.css';

/** One of the party, as the Scene's circles show them. */
export interface PartyMemberShown {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
}

/** The party with their sheets' figures: `characters` in the order of `people`; undefined while read, null when it can't be. */
export interface PartyRead {
  people: readonly PartyMemberShown[];
  characters: readonly ActionCharacter[] | null | undefined;
}

/** The party's sheets, worked out on the campaign's setting. Null when they can't be read, one missing included. */
async function loadPartyCharacters(db: Db, campaignId: string, setting: CampaignSetting, people: readonly PartyMemberShown[]): Promise<ActionCharacter[] | null> {
  // The fields say which figure a value is typed over (#1846).
  const [rows, fieldDefs] = await Promise.all([loadShareActors(db, campaignId), loadFieldDefinitions(db, campaignId)]);
  if (!rows || !fieldDefs) return null;
  const found = people.flatMap((p): ActionCharacter[] => {
    const row = rows.find((r) => r.id === p.id);
    if (!row) return [];
    const first = Array.isArray(row.classes) ? (row.classes[0] as { classRef?: unknown } | undefined) : undefined;
    const level = typeof row.level === 'number' ? row.level : 1;
    const classRef = typeof first?.classRef === 'string' ? first.classRef : null;
    const raceRef = typeof row.race_ref === 'string' ? row.race_ref : null;
    const editedFields = Array.isArray(row.edited_fields) ? row.edited_fields.map(String) : [];
    const { klass, race, chanceRaceRef, filled, typed, bests, skillTraits } = characterFigures(setting, { level, fields: row.fields, creation: row.creation, classRef, raceRef, expertise: row.expertise, editedFields }, fieldDefs);
    return [{ level, classRef, raceRef: chanceRaceRef, klass, race, filled, typed, bests, skillTraits }];
  });
  return found.length === people.length ? found : null;
}

/** The party read once the setting is here; undefined with no party to read (a player's reader). */
export function usePartyRead(db: Db, campaignId: string, setting: CampaignSetting | null | undefined, people: readonly PartyMemberShown[] | undefined): PartyRead | undefined {
  // Kept with what it was read for, so a changed party or pack never shows the last one's figures.
  const [read, setRead] = useState<{ setting: CampaignSetting; ids: string; characters: readonly ActionCharacter[] | null }>();
  // The page makes a new list each time it draws; who is in it is what counts.
  const ids = people?.map((p) => p.id).join(' ');
  useEffect(() => {
    if (!setting || !people || ids === undefined) return;
    let current = true;
    const done = (characters: readonly ActionCharacter[] | null) => current && setRead({ setting, ids, characters });
    void loadPartyCharacters(db, campaignId, setting, people).then(done, () => done(null));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaignId, setting, ids]);
  return people && { people, characters: read && read.setting === setting && read.ids === ids ? read.characters : undefined };
}

/** An action's symbol, by the names a pack may use: a step's, one of the set, or a status's (07 "A rule's actions"). */
export const actionIcon = (name: string | null) => packIconOf(name, 'step') ?? packIconOf(name, 'condition');

export function ActionIcon({ name }: { name: string | null }) {
  const icon = actionIcon(name);
  if (icon?.from === 'set') return <Icon name={icon.name} size={24} />;
  if (icon?.from === 'status') return <StatusIcon name={icon.name} size={24} />;
  return icon?.drawn ? <StepIcon name={icon.name} size={24} /> : null;
}

const dieWords = (sides: number) => `d${sides}`;

/** A figure and its die where that is not `sides`, the die its rows stand under (null: none, so it names its own). */
export function Figure({ figure, sides }: { figure: ActionFigure | null; sides: number | null }) {
  if (!figure) {
    return (
      <>
        <span aria-hidden="true">–</span>
        <span className="visually-hidden">no figure</span>
      </>
    );
  }
  // A percentage names its die itself.
  const on = figure.sides !== null && figure.sides !== sides && figure.sides !== 100 ? ` on ${dieWords(figure.sides)}` : '';
  return (
    <>
      <span aria-hidden="true">
        <span className={figure.sides === null ? undefined : 'party-figures__faces'}>{figure.shown}</span>
        {on}
      </span>
      <span className="visually-hidden">{figure.said + on}</span>
    </>
  );
}

/** `stacked`: the phone's rows. */
export function PartyFigures({ db, campaignId, party, actions, rulesSets, stacked }: { db: Db; campaignId: string; party: PartyRead; actions: readonly RuleAction[]; rulesSets: readonly Record<string, unknown>[]; stacked: boolean }) {
  const { people, characters } = party;
  if (people.length === 0 || actions.length === 0) return null;
  if (characters === null) {
    return (
      <p className="party-figures__failed" role="status">
        Couldn’t read the party’s figures. Close this and try again.
      </p>
    );
  }
  const reading = characters === undefined;
  const groups: FigureGroup[] = reading ? [{ sides: null, rows: actions.map((action) => ({ action, figures: [] })) }] : figureTable(actions, characters, rulesSets);
  if (groups.length === 0) return null;
  const span = people.length + (stacked ? 0 : 1);
  const die = (sides: number | null) =>
    sides !== null && (
      <span className="party-figures__die">
        {isDieSize(sides) && <DieGlyph die={sides} />}
        {dieWords(sides)}
      </span>
    );
  const [first] = groups;
  // One action with a symbol sets every name in by as much, so the names stand in line.
  const symbols = actions.some((a) => actionIcon(a.icon) !== null);
  return (
    // Scrolls on its own when the party is wider than the page, so the keyboard can reach it.
    <div className="party-figures" role="region" aria-label="The party’s figures" tabIndex={0}>
      <table className={stacked ? 'party-figures__table party-figures__table--stacked' : 'party-figures__table'} aria-busy={reading} style={{ '--party-size': people.length } as CSSProperties}>
        <thead>
          {stacked && first!.sides !== null && (
            <tr className="party-figures__on">
              <td colSpan={span}>{die(first!.sides)}</td>
            </tr>
          )}
          <tr>
            {!stacked && <td className="party-figures__corner">{die(first!.sides)}</td>}
            {people.map((p) => (
              <th key={p.id} scope="col" className="party-figures__who">
                <Portrait db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} initials={p.initials} size="small" />
                <span className="visually-hidden">{p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group, g) => (
          <tbody key={g}>
            {g > 0 && group.sides !== null && (
              <tr className="party-figures__on">
                <td colSpan={span}>{die(group.sides)}</td>
              </tr>
            )}
            {group.rows.map(({ action, figures }, i) => {
              const name = (
                <span className="party-figures__name">
                  {symbols && (
                    <span className="party-figures__symbol">
                      <ActionIcon name={action.icon} />
                    </span>
                  )}
                  {action.name}
                </span>
              );
              const cells = people.map((p, at) => <td key={p.id}>{!reading && <Figure figure={figures[at] ?? null} sides={group.sides} />}</td>);
              return stacked ? (
                [
                  <tr key={`${i}-name`} className="party-figures__action">
                    <th scope="rowgroup" colSpan={span}>
                      {name}
                    </th>
                  </tr>,
                  <tr key={i}>{cells}</tr>,
                ]
              ) : (
                <tr key={i}>
                  <th scope="row">{name}</th>
                  {cells}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
