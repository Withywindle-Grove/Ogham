// "Who is caught?" (scene-build SB24, SB25; #1697; page 97, 97-G75 and 97-G79, on a phone 97-H31 and 97-H34, approved
// 2026-12-22): a tap on Sprung asks who the trap caught. The title has the trap's icon; under it the row's words; the
// group's people, each picked one with the hit points they lose, from 0, and the effects put on them.
//   * "+ Effect" is + Status's own list (`AddStatusSheet`). A pick waits here as a tag and is put on at Apply. Typed
//     words can go only on the player's alert, so a hireling or an animal has no such row.
//   * Apply runs `trap.spring` for everyone picked: one logged change with one Undo. With nobody picked it says "No one
//     is caught", and the trap is sprung all the same. The ✕ changes nothing.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { loadGroupPeople, type GroupPerson } from '../modules/expedition/marchingPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { restWarning } from '../modules/expedition/ruleHitField.ts';
import { conditionsOf, loadLastFigures, offeredConditions, type Condition } from '../modules/expedition/statusPlay.ts';
import type { TrapRow } from '../modules/expedition/trapRows.ts';
import { springTrap, type TrapRef } from '../modules/expedition/trapState.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { FitWords } from '../ui/FitWords.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { RemoveChip, SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { DamageStepper, PickedPeople } from './PickedPeople.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { registry } from './services.ts';
import { AddStatusSheet, keepCustomStatus } from './Statuses.tsx';
import { TrapMark } from './TrapMark.tsx';
import { applyCountWords, applyWords, effectWords, sprungWords } from './trapWords.ts';
import { answeredRow } from './undoWords.ts';
import './WhoIsCaughtSheet.css';

/** The most typed lines one alert takes (the database's own limit). */
const WORDS_MAX = 10;

/** What waits on a picked person until Apply: a condition with its time, or words for the alert alone. */
type Effect = { words: string } | { id: string; name: string; timer: { seconds: number; unit: string } | null; untilRest: boolean; hidden: boolean };

interface Caught {
  damage: number;
  effects: readonly Effect[];
}

const NOTHING: Caught = { damage: 0, effects: [] };

interface Read {
  people: GroupPerson[];
  /** Every condition of the campaign, for a custom one's own id; and those the list offers. */
  conditions: Condition[];
  offered: Condition[];
  units: TimeUnits;
}

async function readCaught(db: Db, userId: string, campaignId: string, group: number): Promise<Read | null> {
  const [people, setting, settings] = await Promise.all([loadGroupPeople(db, campaignId, group), loadCampaignSetting(db, userId, campaignId), loadCampaignSettings(db, campaignId)]);
  if (!people || !setting) return null;
  const entries = setting.all.filter((e) => e.kind === 'condition');
  return { people, conditions: conditionsOf(entries), offered: offeredConditions(entries), units: campaignUnits(settings, setting.rulesSets) };
}

/** How soon after the button shows a tap with nobody picked is still the second half of the tap on Sprung (ms). */
const SECOND_TAP = 400;
const secondTap = (shownAt: number) => performance.now() - shownAt < SECOND_TAP;

export function WhoIsCaughtSheet({ db, user, campaignId, group, trap, at, words, explain, onSprung, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  trap: TrapRow;
  at: TrapRef;
  /** The row's words, as the text draws them. */
  words: ReactNode;
  explain: (title: string, why: string, button?: Element | null) => void;
  /** The trap is sprung: what its Undo takes back, what the toast says, and what this tap could not do. */
  onSprung: (on: ChangeTarget | null, text: string, warning?: string) => void;
  onClose: () => void;
}) {
  const [read, setRead] = useState<Read | 'failed' | null>(null);
  const [picked, setPicked] = useState<ReadonlyMap<string, Caught>>(new Map());
  /** Who "+ Effect" is open for. */
  const [adding, setAdding] = useState<GroupPerson | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const show = useToast();

  const load = useCallback(() => readCaught(db, user.id, campaignId, group).catch(() => null), [db, user.id, campaignId, group]);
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

  // On a phone the button comes up under the finger that tapped Sprung: a second tap there, before the GM can have read
  // the sheet, must not spring the trap on nobody.
  const shownAt = useRef(0);
  useEffect(() => {
    if (read !== null) shownAt.current = performance.now();
  }, [read]);

  const ready = read !== null && read !== 'failed' ? read : null;
  const people = ready?.people ?? [];
  const caught = people.filter((p) => picked.has(p.id));
  const names = caught.map((p) => p.name);

  const change = (id: string, to: (was: Caught) => Caught) => setPicked((now) => new Map(now).set(id, to(now.get(id) ?? NOTHING)));
  const pick = (id: string) =>
    setPicked((now) => {
      const next = new Map(now);
      if (!next.delete(id)) next.set(id, NOTHING);
      return next;
    });

  /** Puts an effect on the person as a tag; false when it says why not. */
  function put(person: GroupPerson, effect: Effect, button: Element | null): boolean {
    const has = picked.get(person.id)?.effects ?? [];
    if ('words' in effect) {
      if (has.filter((e) => 'words' in e).length >= WORDS_MAX) {
        explain(`An alert takes ${WORDS_MAX} lines of your own words.`, 'Take one off first.', button);
        return false;
      }
    } else if (has.some((e) => 'id' in e && e.id === effect.id)) {
      explain(`${effect.name} is on ${person.name} already`, 'To change its time, take it off and add it again.', button);
      return false;
    }
    change(person.id, (was) => ({ ...was, effects: [...was.effects, effect] }));
    setAdding(null);
    return true;
  }

  async function apply() {
    if (busy.current || !ready) return;
    if (caught.length === 0 && secondTap(shownAt.current)) return;
    busy.current = true;
    setSaving(true);
    const button = tappedButton();
    const result = await runCommand(registry, db, user, springTrap, {
      ...at,
      people: caught.map((p) => {
        const { damage, effects } = picked.get(p.id) ?? NOTHING;
        return {
          characterId: p.id,
          damage,
          conditions: effects.flatMap((e) => ('id' in e ? [{ id: e.id, timer: e.timer, untilRest: e.untilRest, hidden: e.hidden }] : [])),
          words: effects.flatMap((e) => ('words' in e ? [e.words] : [])),
        };
      }),
    });
    busy.current = false;
    setSaving(false);
    if (!result.ok) return sayFailed(explain, show, result.message, button);
    onSprung(answeredRow(result), sprungWords(trap.name, names), restWords() || undefined);
  }

  /** What no rest will end, for the toast: a length the pack keeps from players goes on with no end (#1954). */
  function restWords(): string {
    const resting = new Map(caught.flatMap((p) => (picked.get(p.id) ?? NOTHING).effects.flatMap((e) => ('id' in e && e.untilRest ? [[e.id, e.name] as const] : []))));
    const has = (p: GroupPerson, id: string) => (picked.get(p.id) ?? NOTHING).effects.some((e) => 'id' in e && e.id === id && e.untilRest);
    return [...resting]
      .flatMap(([id, name]) => {
        const whole = ready?.conditions.find((c) => c.id === id);
        const secret = whole?.durationHidden === true || whole?.secretParts?.includes('duration') === true;
        return restWarning(name, !secret, caught.filter((p) => has(p, id))) ?? [];
      })
      .join(' ');
  }

  const underOf = (p: GroupPerson) => (
    <>
      {(picked.get(p.id) ?? NOTHING).effects.map((effect, i) => {
        const tag = 'words' in effect ? effect.words : effectWords(effect.name, effect, ready?.units ?? {});
        return (
          <RemoveChip key={i} label={`Remove ${tag}`} onRemove={() => change(p.id, (was) => ({ ...was, effects: was.effects.filter((e) => e !== effect) }))}>
            {tag}
          </RemoveChip>
        );
      })}
      <button type="button" className="chip who-is-caught__add" aria-label={`Add an effect to ${p.name}`} onClick={() => setAdding(p)}>
        + Effect
      </button>
    </>
  );

  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog wide largeTitle label="Who is caught?" titleIcon={<TrapMark kind={trap.kind} size={28} />} onClose={onClose}>
          <div className="who-is-caught">
            {words}
            {read === null ? (
              <SkeletonRows rows={3} label="Reading the party" />
            ) : read === 'failed' ? (
              <PictureFailed words="The party couldn’t load." onRetry={again} />
            ) : (
              <>
                {people.length === 0 ? (
                  <p>Nobody is in this group.</p>
                ) : (
                  <PickedPeople
                    db={db}
                    campaignId={campaignId}
                    people={people}
                    isPicked={(id) => picked.has(id)}
                    onPick={pick}
                    beside={(p) => <DamageStepper name={p.name} value={(picked.get(p.id) ?? NOTHING).damage} onChange={(damage) => change(p.id, (was) => ({ ...was, damage }))} />}
                    under={underOf}
                  />
                )}
                <div className="dialog__actions who-is-caught__foot">
                  <button type="button" className="button-primary" onClick={() => void apply()}>
                    {saving ? 'Saving…' : <FitWords words={applyWords(names)} shorter={applyCountWords(names)} />}
                  </button>
                </div>
              </>
            )}
          </div>
        </Dialog>
        {adding && ready && (
          <AddStatusSheet
            book={{ offered: ready.offered, units: ready.units, statuses: [] }}
            who={adding.name}
            noun="an effect"
            loadLast={(conditionId) => loadLastFigures(db, campaignId, conditionId, new Map())}
            onClose={() => setAdding(null)}
            onAdd={({ condition, timer, untilRest = false, secret }) => {
              if (condition) put(adding, { id: condition.id, name: condition.name, timer, untilRest, hidden: secret }, tappedButton());
            }}
            onCustom={async (custom) => {
              const button = tappedButton();
              const kept = await keepCustomStatus(db, user, campaignId, ready.conditions, custom);
              if (!kept.ok) return sayFailed(explain, show, kept.message, button);
              // Offered from now on, as it is once the setting is read again.
              setRead({ ...ready, conditions: [...ready.conditions, kept.condition], offered: [...ready.offered, kept.condition] });
              put(adding, { id: kept.condition.id, name: kept.condition.name, timer: custom.timer, untilRest: custom.untilRest, hidden: custom.secret }, button);
            }}
            {...(adding.kind === 'pc' ? { onWords: (typed: string) => void put(adding, { words: typed }, tappedButton()) } : {})}
          />
        )}
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
