// "Who slipped?" (#1912; scene-build SB4, story 17; page 97, 97-G33, approved 2026-12-21; the phone by Claude): a tap on
// a rule's box in the book's words asks who it caught. The title and the button's words are the rule's own (`hits`,
// ruleHitField.ts); one tap on the button runs `rule.hit` for everyone picked, one logged change with one Undo.
//   * A figure of hit points for each one picked, from 0, where the rule says it hurts; the app rolls nothing.
//   * A condition whose length needs a figure or a roll asks for it next, as + Status does (`LengthAsk`).
//   * A rule with no effect the app can apply logs who it caught, and the button says so.
//   * The rule's own words are one tap away, behind the open book beside the ✕.
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { loadGroupPeople, type GroupPerson } from '../modules/expedition/marchingPlay.ts';
import type { PlaceRule } from '../modules/expedition/placeRules.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { hitButtonWords, hitPeopleWords, hitToastWords, restWarning } from '../modules/expedition/ruleHitField.ts';
import { hitByRule } from '../modules/expedition/ruleHits.ts';
import { defaultRoundsTimer, lengthPlan, offeredConditions, type Condition } from '../modules/expedition/statusPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon, packIconOf, StatusIcon, StepIcon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { RuleBook } from '../ui/RuleBook.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { circleInitials } from './partyCircles.ts';
import { PictureFailed } from './PlaceCard.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { LengthAsk } from './Statuses.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import './WhoSlippedSheet.css';

/** The most hit points one rule takes from one person (the database's own limit). */
const DAMAGE_MAX = 9999;

/** Who can be picked, and the rule's condition as the campaign has it. */
interface Read {
  people: GroupPerson[];
  condition: Condition | null;
  units: TimeUnits;
}

type Timer = { seconds: number; unit: string };

async function readHit(db: Db, userId: string, campaignId: string, group: number, conditionId: string | null): Promise<Read | null> {
  const [people, setting, settings] = await Promise.all([loadGroupPeople(db, campaignId, group), loadCampaignSetting(db, userId, campaignId), loadCampaignSettings(db, campaignId)]);
  if (!people || !setting) return null;
  // A renamed condition by its old id; one the packs lack, or an option switches off, is none.
  const id = entryByRef(setting.all, 'condition', conditionId)?.packEntryId;
  const conditions = offeredConditions(setting.all.filter((e) => e.kind === 'condition'));
  return { people, condition: conditions.find((c) => c.id === id) ?? null, units: campaignUnits(settings, setting.rulesSets) };
}

/** The button's icon: the rule's own, else its condition's, else the quill that writes in the log. */
function HitIcon({ rule, condition }: { rule: PlaceRule; condition: Condition | null }) {
  const named = typeof rule.button === 'string' ? rule.button : rule.button?.icon;
  const icon = packIconOf(named, 'step') ?? packIconOf(condition?.icon, 'condition');
  if (icon?.from === 'status') return <StatusIcon name={icon.name} size={20} />;
  if (icon?.from === 'step' && icon.drawn) return <StepIcon name={icon.name} size={20} />;
  return <Icon name={icon?.from === 'set' ? icon.name : 'quill-ink'} size={20} />;
}

export function WhoSlippedSheet({ db, user, campaignId, group, placeId, entryId, rule, explain, onDone, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  placeId: string;
  /** The pack's location that has the rule. */
  entryId: string;
  rule: PlaceRule;
  explain: (title: string, why: string, button?: Element | null) => void;
  /** Hit points and statuses changed: the page reads them again. */
  onDone: () => void;
  onClose: () => void;
}) {
  const { hits } = rule;
  const conditionId = hits?.condition ?? null;
  const [read, setRead] = useState<Read | 'failed' | null>(null);
  /** Everyone picked, and the hit points each loses. */
  const [picked, setPicked] = useState<ReadonlyMap<string, number>>(new Map());
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const show = useToast();
  const changed = useLogChanged();

  const load = useCallback(() => readHit(db, user.id, campaignId, group, conditionId).catch(() => null), [db, user.id, campaignId, group, conditionId]);
  useEffect(() => {
    let live = true;
    void load().then((found) => live && setRead(found ?? 'failed'));
    return () => {
      live = false;
    };
  }, [load]);
  const again = () => {
    setRead(null);
    void load().then((found) => setRead(found ?? 'failed'));
  };

  const { people, condition, units } = read && read !== 'failed' ? read : { people: [], condition: null, units: {} };
  const chosen = people.filter((p) => picked.has(p.id));
  const names = chosen.map((p) => p.name);
  const effect = { done: hits?.done ?? '', condition: condition?.name ?? null, damage: hits?.damage ?? false };
  const letters = circleInitials(people);

  async function undo(on: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, 'rule.hit', row), on));
    changed();
    onDone();
    if (notUndone) show({ text: notUndone, error: true });
  }

  async function hit(timer: Timer | null, untilRest = false) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    const button = tappedButton();
    const result = await runCommand(registry, db, user, hitByRule, {
      campaignId,
      group,
      placeId,
      entryId,
      ruleId: rule.id,
      people: chosen.map((p) => ({ characterId: p.id, damage: picked.get(p.id) ?? 0 })),
      condition: condition ? { id: condition.id, timer, untilRest, hidden: condition.durationHidden === true } : null,
    });
    busy.current = false;
    setSaving(false);
    if (!result.ok) return sayFailed(explain, show, result.message, button);
    const on = answeredRow(result);
    // What the rule names and this tap could not do.
    const warning = conditionId && !condition ? 'Its condition isn’t in your packs, so none was put on.' : condition && untilRest ? restWarning(condition.name, result.value.condition?.untilRest === true, chosen) : null;
    onClose();
    changed();
    onDone();
    show({ text: hitToastWords(names, effect), onUndo: () => void undo(on), ...(warning ? { warning } : {}) });
  }

  function tapButton() {
    if (chosen.length === 0) return explain('Nobody is picked.', 'Tap who it caught first.', tappedButton());
    const plan = condition ? lengthPlan(condition, units) : null;
    if (plan?.kind === 'ask') return setAsking(true);
    if (plan?.kind === 'set') return void hit(plan.timer, plan.untilRest);
    void hit(condition && defaultRoundsTimer(condition, units));
  }

  const pick = (id: string) => {
    const next = new Map(picked);
    if (!next.delete(id)) next.set(id, 0);
    setPicked(next);
  };

  const title = asking && condition ? `${condition.name} on ${hitPeopleWords(names)}` : hits?.ask || rule.name;
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog wide largeTitle label={title} onClose={onClose} headAction={<RuleBook name={rule.name} blocks={rule.blocks} />} {...(asking ? { onEscape: () => setAsking(false) } : {})}>
          {read === null ? (
            <SkeletonRows rows={3} label="Reading the party" />
          ) : read === 'failed' ? (
            <PictureFailed words="The party couldn’t load." onRetry={again} />
          ) : people.length === 0 ? (
            <p>Nobody is in this group.</p>
          ) : asking && condition ? (
            <LengthAsk condition={condition} last={null} units={units} busy={saving} onBack={() => setAsking(false)} onAdd={(timer) => void hit(timer)} />
          ) : (
            <div className="who-slipped">
              <ul className="who-slipped__people" aria-label="Who was here">
                {people.map((p) => (
                  <li key={p.id} className={`who-slipped__person${picked.has(p.id) ? ' who-slipped__person--picked' : ''}${p.kind === 'pc' ? '' : ' who-slipped__person--with'}`}>
                    <button type="button" className="who-slipped__pick" aria-pressed={picked.has(p.id)} onClick={() => pick(p.id)}>
                      <span aria-hidden="true">
                        <Portrait db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} size="small" initials={letters.get(p.id) ?? ''} />
                      </span>
                      <span className="who-slipped__name">{p.name}</span>
                    </button>
                    {effect.damage && picked.has(p.id) && (
                      <LimitStepper
                        label={`hit points ${p.name} loses`}
                        value={picked.get(p.id) ?? 0}
                        min={0}
                        max={DAMAGE_MAX}
                        onChange={(value) => setPicked(new Map(picked).set(p.id, value))}
                        atLeast={{ title: 'It stops at 0.' }}
                        atMost={{ title: `It stops at ${DAMAGE_MAX}.` }}
                      />
                    )}
                  </li>
                ))}
              </ul>
              <div className="dialog__actions who-slipped__foot">
                <button type="button" className="button-primary" onClick={tapButton}>
                  <HitIcon rule={rule} condition={condition} />
                  <span>{saving ? 'Saving…' : hitButtonWords(names, effect)}</span>
                </button>
              </div>
            </div>
          )}
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
