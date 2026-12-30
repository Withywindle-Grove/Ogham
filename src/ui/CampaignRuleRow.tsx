// One of the app's own settings in Rules for this campaign (B15; `RulesForThisCampaign`, organisms.tsx): as New campaign
// draws it, and in the standard look on the GM's tile (#2509).
import { Fragment, type ReactNode } from 'react';
import { ButtonRow, InfoButton, OptionRow, Switch } from './parts.tsx';
import { WithInfo } from './WithInfo.tsx';

export interface CampaignRule {
  id: string;
  name: string;
  /** One line of meaning per choice ("Party's lowest · Matches the lowest active character"). */
  /** `extra` sits right under its choice while chosen (the fixed level's stepper under "Fixed level"). */
  choices: { value: string; label: string; meaning?: string; extra?: ReactNode }[];
  value: string;
  defaultValue: string;
  /** The pack's short name, or the app's own name. */
  source: string;
  /** What the rule is, one tap away (ⓘ beside its name). */
  onInfo?: () => void;
  /** Under the choices: what the chosen value needs (the fixed level's stepper). */
  extra?: ReactNode;
}

/** A yes or a no: the one kind of rule that is a toggle in the standard look (std-8). */
const isYesNo = (r: CampaignRule) => r.choices.length === 2 && r.choices.every((c) => c.value === 'yes' || c.value === 'no');

/** A rule in the standard look (#2509): a yes or no is one line with its toggle, any other rule its name over its rows. */
export function TileRule({ rule: r, onChange }: { rule: CampaignRule; onChange: (ruleId: string, value: string) => void }) {
  const byDefault = r.choices.find((c) => c.value === r.defaultValue);
  const words = (
    <div className="campaign-rules__words">
      <p className="campaign-rules__rule-name">
        <WithInfo info={r.onInfo && <InfoButton label={r.name} onOpen={r.onInfo} />}>{r.name}</WithInfo>
      </p>
      {r.value !== r.defaultValue && <p className="campaign-rules__changed">Changed. Default: {byDefault?.label ?? r.defaultValue}</p>}
    </div>
  );
  if (isYesNo(r))
    return (
      <div className="campaign-rules__rule campaign-rules__rule--toggle">
        {words}
        <Switch bare label={r.name} on={r.value === 'yes'} onChange={(on) => onChange(r.id, on ? 'yes' : 'no')} />
      </div>
    );
  return (
    <div className="campaign-rules__rule" role="radiogroup" aria-label={r.name}>
      {words}
      <div className="campaign-rules__picks">
        {r.choices.map((c) => (
          <Fragment key={c.value}>
            <OptionRow name={c.label} summary={c.meaning ?? ''} selected={c.value === r.value} onPick={() => onChange(r.id, c.value)} />
            {c.value === r.value && c.extra && <div className="campaign-rules__extra">{c.extra}</div>}
          </Fragment>
        ))}
      </div>
      {r.extra}
    </div>
  );
}

/** A rule as New campaign draws it: its name and source over its choices, buttons where they are few and short. */
export function Rule({ rule: r, onChange }: { rule: CampaignRule; onChange: (ruleId: string, value: string) => void }) {
  const fits = r.choices.length <= 3 && r.choices.every((c) => c.label.length <= 12 && !c.meaning);
  const chosen = r.choices.find((c) => c.value === r.value);
  const byDefault = r.choices.find((c) => c.value === r.defaultValue);
  return (
    // A button row is its own group; a list is a radio group named by the rule.
    <div className="campaign-rules__rule" role={fits ? undefined : 'radiogroup'} aria-label={fits ? undefined : r.name}>
      <p className="campaign-rules__rule-name">
        {r.name} <span className="campaign-rules__source">{r.source}</span>
        {r.onInfo && <InfoButton label={r.name} onOpen={r.onInfo} />}
      </p>
      {r.value !== r.defaultValue && <p className="campaign-rules__changed">Changed. Default: {byDefault?.label ?? r.defaultValue}</p>}
      {fits ? (
        <ButtonRow label={r.name} options={r.choices} value={r.value} onChange={(v) => onChange(r.id, v)} />
      ) : (
        r.choices.map((c) => (
          <Fragment key={c.value}>
            <OptionRow name={c.label} summary={c.meaning ?? ''} selected={c.value === r.value} onPick={() => onChange(r.id, c.value)} />
            {c.value === r.value && c.extra}
          </Fragment>
        ))
      )}
      {fits && chosen?.meaning && <p className="campaign-rules__meaning">{chosen.meaning}</p>}
      {r.extra}
    </div>
  );
}
