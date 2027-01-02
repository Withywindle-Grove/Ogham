// The camp card for one group (M5b step 4, build orders 1–4; ruled 2026-10-30, D5, D13–D17, S4-5; docs/05 Camp;
// docs/06 "Wilderness on Scene": during camp the middle of the players' screen swaps to the camp steps). The camp's
// steps in the pack's order (camp.ts): set up and note lines; the **campfire** (lit or out, time left, "Add firewood
// from packs"); **cooking** (the cook's ingredients into portions in the pot); **campfire talk** (It worked / It
// didn't); **eating** (each character eats once: a portion from the pot first, then fresh, then preserved food from
// their own pack; the GM sees who hasn't eaten; Give food to a character with none, from your own pack); and the
// watches, night check and sleep as lines until their step is built (part 2). The GM sees and does all of it; a
// player does it for their own characters. Every change is at once, with Undo on the toast.
import { useEffect, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { showUndo, type StoreChange } from '../core/commandQueue.ts';
import { dropUndo, undoGone } from '../core/tapUndo.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { TurnButton } from './accentTurn.tsx';
import { answeredRow, whyNotUndone } from './undoWords.ts';
import { campFire, campFlags, mealsOf, mealWords, potOf, talkOf, watchesOf, WATCH_MAX, type CampEntry, type CampEntryKind, type CampStep } from '../modules/expedition/camp.ts';
import { setHp, splitHpChange } from '../modules/characters/hp.ts';
import { useTapState, wentBackWords } from './tapShown.tsx';
import { addStatus } from '../modules/expedition/statusPlay.ts';
import { loadMarchingOrders } from '../modules/expedition/marchingPlay.ts';
import { SleepStep, WatchesStep } from './CampNight.tsx';
import { addCampFuel, campEntryKey, loadCasters, campSleep, campTalk, cookAtCamp, eatAtCamp, setCampWatches, type CampActor, type CampRow } from '../modules/expedition/campPlay.ts';
import { cookPortions, foodChoices, type FoodLine } from '../modules/expedition/eating.ts';
import { leftWords } from '../modules/expedition/lightPlay.ts';
import { foodKindOf } from '../modules/expedition/wildPack.ts';
import { carriedBy } from './campMorning.ts';
import { loadInventory, moveItem, type CarrierRef, type InventoryLine } from '../modules/inventory/inventory.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { Chip, Note, SkeletonRows, SyncTag, ValueReturn } from '../ui/parts.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { usePartRefusal } from './refusal.tsx';
import { useCampBroken } from './campBroken.tsx';
import type { CampInfo } from './campView.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import './CampCard.css';
import { possessive } from '../core/nameWords.ts';
import { useViewer } from './playerView.ts';

/** Words behind the camp card's ⓘ (#1133 C-34, C-35; Francis's pick of 19 Dec 2026): off the face, a tap away. */
export const CAMP_WORDS = {
  quick: 'Quick camp',
  quickAbout: 'Quick camp: one tap, as the optional rule says. The night passes on Next day.',
  nightGm: 'Next day asks it first, while the camp is up; a hit asks Which watch? on its waiting card.',
  nightPlayer: 'The GM rolls it in the night.',
} as const;

export interface CampMember {
  id: string;
  name: string;
  ownerUserId: string | null;
  /** For a good rest's Heal (part 2). */
  hpCurrent?: number | null;
  hpMax?: number | null;
}

export interface CampCardProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The group's name when the party is split ("Group 2"), else null. */
  groupLabel: string | null;
  info: CampInfo;
  camp: CampRow;
  entries: readonly CampEntry[];
  /** The group's characters and hirelings in play. */
  members: readonly CampMember[];
  /** The campaign clock now (seconds). */
  now: number;
  /** One hour in seconds (the campfire's time left), when the campaign's units have hours. */
  hour: number | null;
  /** The group forced the march today: the Sleep step says "Rest due (forced march)" (ruled 2026-11-03, SC-4-3 A). */
  forcedMarch?: boolean;
  onChanged: () => void;
  /**
   * A player's own Scene on the campaign store (DC8; review S1 of the device copy loop): a camp tap shows at once, its
   * sheet shuts at the tap, a second tap queues behind it instead of being held, and the step it waits on gets page 71's
   * "waiting" tag and fade. Elsewhere (the GM, the GM's view as a player) a tap waits for its answer, as before.
   */
  atOnce?: boolean;
  /**
   * The GM's view as the player (pg32-3; #1071): whose characters are "mine" here. The card then shows what that player
   * sees (no GM-only lines); the GM's taps still run as his, through `can()`.
   */
  player?: string;
  /** This player only watches the group (#2685): they read the camp, and nothing in it asks for a tap. */
  watching?: boolean;
}

type Sheet = { kind: 'fuel' } | { kind: 'cook' } | { kind: 'eat'; member: CampMember } | null;

/** "Heal 1": the pack's bonus effects in words (the onGoodRest shape). */
export function effectWords(effects: readonly Record<string, unknown>[]): string {
  return effects
    .map((e) =>
      Object.entries(e)
        .map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)} ${String(value)}`)
        .join(', '),
    )
    .join(', ');
}

const kindWord = (kind: string | null) => (kind ? ` (${kind})` : '');

export function CampCard({ db, user, campaign, groupLabel, info, camp, entries, members, now, hour, forcedMarch = false, onChanged, atOnce = false, player, watching = false }: CampCardProps) {
  const show = useToast();
  // Refusals and errors back while the tapped button stands: the pop-up from that button (92-8; #1342).
  const refusal = usePartRefusal();
  // Who is looking (ap5-10): what the GM sees, but not in his view as a player, which shows the player's card exactly
  // (pg32-3, #1071); "mine" is that player's, else the user's.
  const { seesAsGm: gm, readsAs: me } = useViewer(user, campaign.id, player);
  const [lines, setLines] = useState<InventoryLine[] | null | 'error'>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const linesKey = entries.map((e) => e.id).join(',');

  useEffect(() => {
    let current = true;
    void loadInventory(db, campaign.id).then((found) => current && setLines(found ? found.lines : 'error'));
    return () => {
      current = false;
    };
  }, [db, campaign.id, linesKey]);

  const night = useCampBroken({ db, gm, info, camp });

  const mine = members.filter((m) => gm || m.ownerUserId === me);
  const actorOf = (m: CampMember): CampActor => ({ campaignId: campaign.id, id: m.id, ownerUserId: m.ownerUserId });
  const carried = (actorId: string) => (lines === null || lines === 'error' ? [] : carriedBy(lines, actorId));
  const fire = campFire(entries, now);
  const pot = potOf(entries);
  const meals = mealsOf(entries);
  const talk = talkOf(entries);
  const cooking = info.camp.cooking ?? null;
  // Who casts (D18's warning): their class in the setting has spellcasting, minor spells only aside (#717).
  const [casters, setCasters] = useState<Set<string>>(new Set());
  const memberKey = members.map((m) => m.id).join(',');
  useEffect(() => {
    let current = true;
    if (members.length === 0 || info.casterClasses.size === 0) return;
    void loadCasters(db, members.map((m) => m.id), info.casterClasses).then((found) => current && setCasters(found));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, memberKey, info.casterClasses]);

  // The group's marching order, front to back: Split evenly follows it (fl-3). Unread, the members' order stands in.
  const [order, setOrder] = useState<string[] | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void loadMarchingOrders(db, campaign.id).then((found) => current && found !== 'error' && setOrder(found.find((o) => o.group === camp.group)?.rows.flat()));
    return () => {
      current = false;
    };
  }, [db, campaign.id, camp.group]);

  /**
   * Undoes this person's newest change of a kind on the row the command answered (#711; FX3-15, #939): a camp entry, a
   * status, a thing given. A tap shown at once (DC8, #894) is undone at once, found by its value's key (`shownKey`): a
   * new camp entry's row is the database's, so the tap can't be found by it.
   */
  const undoNewest = async (type: string, on: ChangeTarget | null | undefined, shownKey?: string) => {
    const shown = shownKey ? showUndo(db, user.id, campaign.id, type, { value: shownKey }) : null;
    // With no row to undo on, the values shown back fade with the words, as the purse's (PurseSheet's `undo`).
    if (!on && shown) dropUndo(shown, undoGone(shown) ? null : whyNotUndone({ kind: 'nothing' }));
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, type, on, undefined, shown ?? undefined) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };

  /**
   * A camp tap. `done`: the toast's words, kept only where the change leaves the view (the packs: fuel, cooking, food
   * eaten or given; 92-9); null where the camp card shows it (the watches, the sleep, the talk, a portion from the pot):
   * no toast, its Undo in the log (92-7; #1342).
   */
  async function write<I>(command: { name: string; change?: (input: I) => StoreChange | null }, input: I, done: string | null): Promise<boolean> {
    const shownKey = command.change?.(input)?.values[0];
    // On the store a camp tap shows at once (review S1): its sheet shuts now and it is never held by the one before.
    const shown = atOnce && shownKey !== undefined && command.name.startsWith('camp.');
    if (busy && !shown) return false;
    if (shown) setSheet(null);
    else setBusy(true);
    const result = await runCommand(registry, db, user, command as never, input as never);
    if (!shown) setBusy(false);
    onChanged();
    if (!result.ok) {
      refusal.failed(result.message);
      return false;
    }
    if (!shown) setSheet(null);
    if (done !== null) show({ text: done, onUndo: () => void undoNewest(command.name, result.target, shownKey) });
    return true;
  }

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? 'Someone';
  /** The values a step shows that a camp tap changes (campEntryKey): its tap's waiting tag and fade go on that step. */
  const tapKeys = (step: CampStep): string[] => {
    const kind = TAP_KINDS[step.part];
    if (!kind) return [];
    return kind === 'watches' ? [campEntryKey(camp.id, kind, null)] : members.map((m) => campEntryKey(camp.id, kind, m.id));
  };

  function fireLine(): string {
    if (!fire.lit) return 'Not lit yet';
    if (!fire.burning) return `Out, ${fire.bundles} ${fire.bundles === 1 ? 'bundle' : 'bundles'} used`;
    const left = fire.now?.left ?? null;
    return `Burning, ${leftWords(left, hour ? { name: 'hour', seconds: hour } : null)}`;
  }

  function stepBody(step: CampStep) {
    switch (step.part) {
      case 'fire':
        return (
          <>
            <p className="camp__state">{`${info.fire?.name ?? 'Campfire'}, ${fireLine()}`}</p>
            {!watching && (
              <button type="button" className="button-secondary" onClick={() => setSheet({ kind: 'fuel' })}>
                Add firewood from packs
              </button>
            )}
          </>
        );
      case 'cooking':
        return (
          <>
            <p className="camp__state">{pot.made === 0 ? 'Nothing cooked yet' : `The pot: ${pot.left} of ${pot.made} ${pot.made === 1 ? 'portion' : 'portions'} left`}</p>
            {cooking?.bonus.length ? <p className="camp__note">{`A portion also gives: ${effectWords(cooking.bonus)}`}</p> : null}
            {!watching && (
              <button
                type="button"
                className="button-secondary"
                onClick={() =>
                  !cooking
                    ? refusal.refuse('The setting has no cooking rule: cook at the table, and eat from your packs.')
                    : mine.length === 0
                      ? refusal.refuse(ONLY_IN_CAMP_COOKS, NOT_IN_THIS_CAMP)
                      : setSheet({ kind: 'cook' })
                }
              >
                Cook
              </button>
            )}
          </>
        );
      case 'talk':
        return talk ? (
          <p className="camp__state">{`${nameOf(talk.actorId)} led it, ${talk.outcome === 'worked' ? 'it worked' : 'it didn’t work'}`}</p>
        ) : watching ? (
          <p className="camp__state">Nobody has led it yet</p>
        ) : (
          <div className="camp__buttons camp__talk">
            {/* A button group (la-4; 79-4 G2; #1121): one height, equal widths, filling the step's row. */}
            <ButtonGroup>
              <button type="button" className="button-secondary" onClick={() => void talkNow('worked')}>
                <Icon name="check-mark" size={20} />
                It worked
              </button>
              <button type="button" className="button-secondary" onClick={() => void talkNow('failed')}>
                <Icon name="cross" size={20} />
                It didn’t work
              </button>
            </ButtonGroup>
          </div>
        );
      case 'eat': {
        const notEaten = members.filter((m) => !meals.has(m.id));
        // With one Eat left it is the step's one button; two or more are a list (std-26).
        const toEat = mine.filter((m) => !meals.has(m.id)).length;
        return (
          <>
            <ul className="camp__eaters">
              {mine.map((m) => {
                const meal = meals.get(m.id);
                return (
                  <li key={m.id} className="camp__eater">
                    <span className="camp__who">{m.name}</span>
                    {meal ? (
                      <span className="camp__done">{`✓ ${mealWords(meal)}`}</span>
                    ) : (
                      <TurnButton wants={toEat === 1} onClick={() => setSheet({ kind: 'eat', member: m })}>
                        Eat
                      </TurnButton>
                    )}
                  </li>
                );
              })}
            </ul>
            {gm && <p className="camp__state">{notEaten.length === 0 ? 'Everyone has eaten' : `Not eaten yet: ${notEaten.map((m) => m.name).join(', ')}`}</p>}
            {info.hunger && <p className="camp__note">{info.hunger}</p>}
          </>
        );
      }
      case 'watches':
        return (
          <WatchesStep
            info={info}
            members={members}
            mine={mine}
            watching={watching}
            watches={watchesOf(entries)}
            casters={casters}
            order={order}
            onSet={(next) => {
              if (next === 'full') return refusal.refuse(`That watch has ${WATCH_MAX} already: pick another.`);
              const setter = mine[0];
              if (!setter) return refusal.refuse('Only someone in the camp can set the watches.');
              void write(setCampWatches, { campId: camp.id, actor: actorOf(setter), watches: next }, null);
            }}
          />
        );
      case 'night':
        // Its how-to opens from the ⓘ beside the step's name (#1133 C-34): nothing on the face.
        return null;
      case 'sleep':
        return (
          <SleepStep
            info={info}
            step={step}
            gm={gm}
            members={members}
            mine={mine}
            entries={entries}
            carried={carried}
            fire={fire.burning}
            flags={campFlags(entries)}
            forcedMarch={forcedMarch}
            broken={night.broken}
            onSleep={(m, change) =>
              void write(campSleep, { campId: camp.id, actor: actorOf(m), ...change }, null)
            }
            onHeal={(healed, amount) => void healAll(healed, amount)}
            onCondition={(marked, conditionId) => void markAll(marked, conditionId)}
          />
        );
      default:
        return null;
    }
  }

  /**
   * A good rest's heal (D19: offered, one confirm): each ticked character's HP up by the amount, to their most, by the
   * one rule (FX3-13): with no maximum the whole amount, and never lower than it was.
   */
  async function healAll(healed: CampMember[], amount: number) {
    for (const m of healed) {
      const max = m.hpMax ?? null;
      const to = splitHpChange({ hp: m.hpCurrent ?? max ?? 0, max, bonus: 0, change: amount }).hp;
      const character = { id: m.id, campaignId: campaign.id, ownerType: 'user' as const, ownerUserId: m.ownerUserId, approval: 'approved' as const, archived: false };
      const result = await runCommand(registry, db, user, setHp, { character, hpCurrent: to });
      // Ruling 1's sentences, once the answer is in (P7b ⚑ 4).
      if (!result.ok) return refusal.failed(wentBackWords(result));
    }
    onChanged();
    // Kept: the hit points are on the characters' sheets, out of sight (92-9).
    show({ text: `Healed ${amount} HP: ${healed.map((m) => m.name).join(', ')}` });
  }

  /** A bad rest's condition (the GM's; offered, one confirm). */
  async function markAll(marked: CampMember[], conditionId: string) {
    const condition = info.conditions.find((c) => c.id === conditionId);
    if (!condition || marked.length === 0) return;
    const result = await runCommand(registry, db, user, addStatus, {
      target: { campaignId: campaign.id, characters: marked.map((m) => ({ id: m.id, campaignId: campaign.id, ownerUserId: m.ownerUserId })), secret: false },
      status: { name: condition.name, condition, timer: null, secret: false },
    });
    onChanged();
    if (!result.ok) return refusal.failed(result.message);
    // Kept, with Undo: the status is on the characters' sheets, out of sight (92-9).
    show({ text: `${condition.name}: ${marked.map((m) => m.name).join(', ')}`, onUndo: () => void undoNewest('status.add', answeredRow(result)) });
  }

  async function talkNow(outcome: 'worked' | 'failed') {
    const leader = mine[0];
    if (!leader) return refusal.refuse('Only someone in the camp can lead it.');
    await write(campTalk, { campId: camp.id, actor: actorOf(leader), outcome }, null);
  }

  const title = `Camp${groupLabel ? `: ${groupLabel}` : ''}`;
  return (
    <section className="camp" aria-label={title} onClickCapture={refusal.heard}>
      {refusal.sheet}
      <h3 className="camp__title">{title}</h3>
      {camp.quick ? (
        // The how-to opens from the ⓘ beside "Quick camp" (#1133 C-35).
        <p className="camp__name">
          {CAMP_WORDS.quick}
          <InfoWords title={CAMP_WORDS.quick} words={CAMP_WORDS.quickAbout} />
        </p>
      ) : (
        <ol className="camp__steps">
          {info.steps.map((step) => (
            <li key={step.id} className="camp__step">
              <p className="camp__name">
                {step.name}
                {step.part === 'night' && <InfoWords title={step.name} words={gm ? CAMP_WORDS.nightGm : CAMP_WORDS.nightPlayer} />}
              </p>
              {step.note && <p className="camp__note">{step.note}</p>}
              <StepTap db={atOnce ? db : null} campaignId={campaign.id} keys={tapKeys(step)}>
                {stepBody(step)}
              </StepTap>
            </li>
          ))}
        </ol>
      )}
      {night.failed && <Note tone="warning">Couldn't read the night's check. Check your connection and try again.</Note>}
      {lines === 'error' && <Note tone="warning">Couldn't load what's in the packs. Check your connection and try again.</Note>}
      {sheet?.kind === 'fuel' && (
        <FuelSheet
          info={info}
          loading={lines === null}
          mine={mine}
          carried={carried}
          onClose={() => setSheet(null)}
          onPut={(m, line, qty) =>
            void write(addCampFuel, { campId: camp.id, actor: actorOf(m), lineId: line.id, qty, secondsEach: info.fire?.secondsEach ?? 0 }, `${qty} ${qty === 1 ? 'bundle' : 'bundles'} on the fire, from ${possessive(m.name)} pack`)
          }
        />
      )}
      {sheet?.kind === 'cook' && cooking && (
        <CookSheet
          loading={lines === null}
          mine={mine}
          carried={(id) => carried(id).filter((l) => isFood(l) && (cooking.ingredients.length === 0 || (l.sourceEntryId !== null && cooking.ingredients.includes(l.sourceEntryId))))}
          cooking={cooking}
          onClose={() => setSheet(null)}
          onCook={(m, used, portions) =>
            void write(cookAtCamp, { campId: camp.id, actor: actorOf(m), ingredients: used, portions }, `${m.name} cooked, ${portions} ${portions === 1 ? 'portion' : 'portions'} in the pot`)
          }
        />
      )}
      {sheet?.kind === 'eat' && (
        <EatSheet
          loading={lines === null}
          member={sheet.member}
          pot={pot.left}
          bonus={cooking?.bonus ?? []}
          food={carried(sheet.member.id).filter(isFood)}
          givers={members.filter((g) => g.id !== sheet.member.id && (gm || g.ownerUserId === me)).map((g) => ({ member: g, food: carried(g.id).filter(isFood) }))}
          onClose={() => setSheet(null)}
          onEat={(choice) =>
            void write(
              eatAtCamp,
              { campId: camp.id, actor: actorOf(sheet.member), fromPot: choice === 'pot', lineId: choice === 'pot' ? null : choice.id },
              choice === 'pot' ? null : `${sheet.member.name} ate ${choice.name}`,
            )
          }
          onGive={(giver, line) => {
            const from: CarrierRef = { campaignId: campaign.id, actorId: giver.id, locationId: null, ownerUserId: giver.ownerUserId, archived: false };
            const to: CarrierRef = { campaignId: campaign.id, actorId: sheet.member.id, locationId: null, ownerUserId: sheet.member.ownerUserId, archived: false };
            void write(moveItem, { line: { id: line.id, carrier: from, version: line.version }, to, qty: 1, of: line.qty }, `${giver.name} gave ${line.name} to ${sheet.member.name}`).then((done) => {
              if (done) setSheet({ kind: 'eat', member: sheet.member });
            });
          }}
        />
      )}
    </section>
  );
}

const isFood = (line: InventoryLine) => foodKindOf(line.details) !== null;

/** Cook's refusal with nobody of yours in the camp (92-8): on the camp's Cook and the sheet's. */
export const ONLY_IN_CAMP_COOKS = 'Only someone in the camp can cook.';
/** Cook's second line (92-8; review Important 5): the card knows only who is in the camp, not where the others are. */
export const NOT_IN_THIS_CAMP = 'None of your characters is in this camp.';

/** The entry kind each step's camp tap makes (campPlay's taps shown at once: eat, fuel, watches, sleep). */
const TAP_KINDS: Partial<Record<string, CampEntryKind>> = { fire: 'fuel', eat: 'meal', watches: 'watches', sleep: 'sleep' };

/**
 * A step's body with page 71's states of a camp tap on it (pst-2, pst-8; review S1): the body fades when the tap went
 * back, and the dashed "waiting" tag follows it once the tap has waited a second. With `db` null, neither.
 */
function StepTap({ db, campaignId, keys, children }: { db: Db | null; campaignId: string; keys: readonly string[]; children: ReactNode }) {
  const tap = useTapState(db, campaignId, keys);
  return (
    <>
      <ValueReturn at={tap.returnedAt} className="camp__body">
        {children}
      </ValueReturn>
      {tap.waiting && <SyncTag waiting />}
    </>
  );
}

function FuelSheet({ info, mine, carried, loading, onClose, onPut }: { info: CampInfo; loading: boolean; mine: readonly CampMember[]; carried: (id: string) => InventoryLine[]; onClose: () => void; onPut: (m: CampMember, line: InventoryLine, qty: number) => void }) {
  const fuel = info.fire?.fuelItem ?? null;
  const rows = mine.flatMap((m) => carried(m.id).filter((l) => fuel !== null && l.sourceEntryId === fuel).map((line) => ({ m, line })));
  const [qty, setQty] = useState<Record<string, number>>({});
  return (
    <Dialog label="Add firewood from packs" onClose={onClose}>
      <div className="camp__sheet">
        {loading ? (
          <SkeletonRows rows={2} label="Loading the packs" />
        ) : fuel === null ? (
          <p className="camp__note">The setting names no firewood for this fire.</p>
        ) : rows.length === 0 ? (
          <p className="camp__note">No firewood in your packs.</p>
        ) : (
          rows.map(({ m, line }) => (
            <div key={line.id} className="camp__row">
              <p className="camp__who">{`${line.name} ×${line.qty}, ${m.name}`}</p>
              <LimitStepper
                label={`bundles of ${line.name}`}
                value={qty[line.id] ?? 1}
                min={1}
                max={line.qty}
                onChange={(v) => setQty({ ...qty, [line.id]: v })}
                atLeast={{ title: '1 bundle at least.', why: 'To add none, close this.' }}
                atMost={{ title: `${line.qty} ${line.qty === 1 ? 'bundle' : 'bundles'} at most.`, why: "That's the whole stack." }}
              />
              <button type="button" className={rows.length === 1 ? 'button-primary' : 'button-secondary'} onClick={() => onPut(m, line, qty[line.id] ?? 1)}>
                Put on the fire
              </button>
            </div>
          ))
        )}
        {info.fire?.secondsEach === null && fuel !== null && <Note tone="info">The setting's burning time can't be read: the fire shows as out.</Note>}
      </div>
    </Dialog>
  );
}

function CookSheet({ mine, carried, cooking, loading, onClose, onCook }: {
  loading: boolean;
  mine: readonly CampMember[];
  carried: (id: string) => InventoryLine[];
  cooking: NonNullable<CampInfo['camp']['cooking']>;
  onClose: () => void;
  onCook: (m: CampMember, used: { lineId: string; qty: number }[], portions: number) => void;
}) {
  // A refusal: the pop-up from Cook (92-8; #1342).
  const blocked = useBlockedSheet();
  const [cook, setCook] = useState<CampMember | null>(mine[0] ?? null);
  const [used, setUsed] = useState<Record<string, number>>({});
  const [rolled, setRolled] = useState('');
  const food = cook ? carried(cook.id) : [];
  const count = food.reduce((sum, l) => sum + (used[l.id] ?? 0), 0);
  const made = cookPortions(cooking, count);
  const nothingToCook = `Nothing to cook in ${cook ? possessive(cook.name) : 'your'} pack.`;
  return (
    <Dialog label="Cook" onClose={onClose}>
      {blocked.sheet}
      <div className="camp__sheet">
        {mine.length > 1 && (
          <div className="camp__chips" role="group" aria-label="Who cooks?">
            {mine.map((m) => (
              <Chip key={m.id} pressed={cook?.id === m.id} onClick={() => {
                  setCook(m);
                  setUsed({});
                }}>
                {`${cook?.id === m.id ? '✓ ' : ''}${m.name}`}
              </Chip>
            ))}
          </div>
        )}
        {cooking.note && <p className="camp__note">{cooking.note}</p>}
        {loading ? (
          <SkeletonRows rows={2} label="Loading the packs" />
        ) : food.length === 0 ? (
          <p className="camp__note">{nothingToCook}</p>
        ) : (
          food.map((l) => (
            <div key={l.id} className="camp__row">
              <p className="camp__who">{`${l.name} ×${l.qty}`}</p>
              <LimitStepper
                label={`${l.name} to cook`}
                value={used[l.id] ?? 0}
                min={0}
                max={l.qty}
                onChange={(v) => setUsed({ ...used, [l.id]: v })}
                atLeast={{ title: 'None picked.', why: 'Tap + to cook some.' }}
                atMost={{ title: `${l.qty} at most.`, why: "That's the whole stack." }}
              />
            </div>
          ))
        )}
        {made.roll ? (
          <label className="camp__field">
            {`Roll ${made.roll} for the portions`}
            <input className="travel__roll-input" inputMode="numeric" value={rolled} onChange={(e) => setRolled(e.target.value)} />
          </label>
        ) : (
          <p className="camp__state">{`${made.portions ?? 0} ${made.portions === 1 ? 'portion' : 'portions'}`}</p>
        )}
        <div className="dialog__actions">
          <button
            type="button"
            className="button-primary"
            onClick={(event) => {
              const button = event.currentTarget;
              if (!cook) return blocked.explain(ONLY_IN_CAMP_COOKS, '', button);
              // With an empty pack the reason is the pack, not the pick (review of c6ad5cef, nit 2; 92-8).
              if (food.length === 0) return blocked.explain(nothingToCook, '', button);
              if (count === 0) return blocked.explain('Pick what to cook first.', '', button);
              const portions = made.roll ? Number(rolled) : (made.portions ?? 0);
              if (!Number.isInteger(portions) || portions < 0 || (made.roll && !rolled.trim())) return blocked.explain('Enter the roll as a whole number.', '', button);
              onCook(cook, food.filter((l) => (used[l.id] ?? 0) > 0).map((l) => ({ lineId: l.id, qty: used[l.id]! })), portions);
            }}
          >
            Cook
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function EatSheet({ member, pot, bonus, food, givers, loading, onClose, onEat, onGive }: {
  loading: boolean;
  member: CampMember;
  pot: number;
  bonus: readonly Record<string, unknown>[];
  food: InventoryLine[];
  givers: { member: CampMember; food: InventoryLine[] }[];
  onClose: () => void;
  onEat: (choice: 'pot' | InventoryLine) => void;
  onGive: (giver: CampMember, line: InventoryLine) => void;
}) {
  const lines: FoodLine[] = food.map((l) => ({ lineId: l.id, itemId: l.sourceEntryId ?? l.id, name: l.name, qty: l.qty, kind: foodKindOf(l.details)! }));
  if (pot > 0) lines.unshift({ lineId: 'pot', itemId: 'pot', name: 'A portion from the pot', qty: pot, kind: 'cooked' });
  const choices = foodChoices({ id: member.id, name: member.name, food: lines, eaten: false });
  const giving = givers.flatMap((g) => g.food.map((line) => ({ giver: g.member, line })));
  return (
    <Dialog label={`What does ${member.name} eat?`} onClose={onClose}>
      <div className="camp__sheet">
        {loading ? (
          <SkeletonRows rows={2} label="Loading the packs" />
        ) : choices.length === 0 ? (
          <>
            <Note tone="warning">{`${member.name} has nothing to eat.`}</Note>
            {giving.length > 0 ? (
              <>
                <p className="camp__name">Give food</p>
                {giving.map(({ giver, line }) => (
                  <div key={line.id} className="camp__row">
                    <p className="camp__who">{`${line.name}${kindWord(foodKindOf(line.details))}, ${giver.name}`}</p>
                    <button type="button" className="button-secondary" onClick={() => onGive(giver, line)}>
                      {`Give 1 to ${member.name}`}
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <p className="camp__note">Someone with food can give them some from their own pack.</p>
            )}
          </>
        ) : (
          choices.map((c) => (
            <button key={c.lineId} type="button" className="button-secondary camp__food" onClick={() => onEat(c.lineId === 'pot' ? 'pot' : food.find((l) => l.id === c.lineId)!)}>
              <span>{`${c.name}${c.lineId === 'pot' ? '' : ` ×${c.qty}`}${kindWord(c.kind)}`}</span>
              {c.suggested && <span className="camp__suggested">Suggested</span>}
              {c.lineId === 'pot' && bonus.length > 0 && <span className="camp__note">{`Also: ${effectWords(bonus)}`}</span>}
            </button>
          ))
        )}
      </div>
    </Dialog>
  );
}
