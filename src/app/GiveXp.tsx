// Give XP or a level (the level-up loop, LU6, #829; docs/specs/level-up-loop.md, "The screens", LU6; page 75, frames
// 75-G1, 75-G2, 75-P5 and 75-P6, approved 2026-12-08; rulings lu-28, lu-29):
//   GiveXp: under the GM console's ⋯. A book pop-up (a sheet from the foot on a phone, 75-P6): XP · A level as the
//     row of choices; To, a
//     field showing the chosen circles, opening Give to; How much each; Why; one line on what happens; one accent naming
//     what and how many. XP to characters is taken at once (lu-29), through the split (`giveInput`); XP to party XP is a
//     line that waits for safety. One request, logged with the reason (a GM ruling), a toast with Undo.
//   GiveTo (75-G2, P5): the party as the marching order's circles in their toggle variant, Party XP's first (its
//     variant icon, the sack); picking Party XP clears the people, and a person clears Party XP. Done goes back.
//   A level (LU9, #831; 75-G3; lu-28 to lu-30): no amount; each character picked gets their next level at once, with no
//     gate, the XP below the level's start raised to it (`giveLevelInputs`); one level.give a character, each logged
//     with the reason; one toast whose Undo takes each back. Somebody at their highest level is asked about first
//     (124-2a, 2b, approved 2027-01-01; clw-3, clw-4; #2635): the pop-up takes this one's place, says each one's highest,
//     and leaves them out; over a kindred's limit the GM may give it anyway.
// The standard look (#2515, approved 2026-12-29): the labels in Bitter, To a raised tile.
// Give to takes the pop-up's place while it is open, so a phone shows one sheet at a time (75-P5). The pop-ups opened
// from inside keep their own form (SheetScope.Provider value={false}).
import { useEffect, useState } from 'react';
import type { Command } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { ChangeTarget } from '../core/undo.ts';
import { giveXp } from '../modules/characters/partyXp.ts';
import { xpRulesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { ButtonRow, SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { giveLevel } from '../modules/characters/levelUpData.ts';
import { atHighest, atHighestTitle, circleWords, giveInput, giveLevelInputs, giveLevelWords, givenLevelWords, givenWords, giveWords, notTakenWords, startChosen, toWords, type GiveTo as GiveToWho } from './giveXp.ts';
import { PartyCircle } from './PartyCircle.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import { loadGivenLevels, loadSharePeople, type ShareFolk } from './shareXp.ts';
import './GiveXp.css';

/** How the console runs xp.give and level.give: with the reason on its log line; the answer and the row it changed, or null. */
export type RunGive = <I, O>(command: Command<I, unknown, O>, input: I, reason: string) => Promise<{ value: unknown; on: ChangeTarget | null } | null>;

/** Who the pop-up may give to, read once: the campaign's approved, active characters and hirelings. */
function useGiveFolk(db: Db, campaignId: string, setting: CampaignSetting | null, tries: number): ShareFolk[] | null | 'failed' {
  const [folk, setFolk] = useState<ShareFolk[] | null | 'failed'>(null);
  useEffect(() => {
    let current = true;
    void loadSharePeople(db, campaignId, setting, []).then(
      (read) => current && setFolk(read ?? 'failed'),
      () => current && setFolk('failed'),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, setting, tries]);
  return folk;
}

/** The pop-up and Give to, as the console opens them. */
export function GiveXp({
  db,
  campaignId,
  setting,
  run,
  undo,
  onClose,
  preview = false,
}: {
  db: Db;
  campaignId: string;
  setting: CampaignSetting | null;
  run: RunGive;
  undo: (type: string, on: ChangeTarget | null) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const [tries, setTries] = useState(0);
  const folk = useGiveFolk(db, campaignId, setting, tries);
  // The people picked (null: Give to's start, every character with a class), or Party XP.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [party, setParty] = useState(false);
  const [picking, setPicking] = useState(false);
  // XP or A level (75-G1, G3).
  const [kind, setKind] = useState<'xp' | 'level'>('xp');
  const [amount, setAmount] = useState('');
  const [why, setWhy] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  // Those at their highest level, asked about before a level is given (124-2a, 2b).
  const [stopped, setStopped] = useState<ReturnType<typeof atHighest>>(null);
  const show = useToast();
  const people = Array.isArray(folk) ? folk : [];
  const chosenIds = picked ?? startChosen(people);
  const to: GiveToWho = party ? 'party' : people.filter((p) => chosenIds.includes(p.id));
  const n = /^\d{1,8}$/.test(amount.trim()) ? Number(amount.trim()) : null;
  const initials = circleInitials(people);

  /** `who`: those left once the ones at their highest level are left out; `anyway`: over a kindred's limit too. */
  async function giveALevel(who: GiveToWho = to, anyway = false) {
    if (who === 'party') return setMissing('A level goes to characters, not to party XP. Pick who gets it.');
    if (who.length === 0) return setMissing('Pick who gets the level.');
    if (!why.trim()) return setMissing('Say why. The log keeps it.');
    const top = atHighest(who);
    setStopped(anyway && top?.by === 'kindred' ? null : top);
    if (top && !(anyway && top.by === 'kindred')) return;
    // A level given before and not taken yet stops all of it, and says whose (clw-11, 124-7). Unread, the database refuses it.
    const waiting = notTakenWords(who, (await loadGivenLevels(db, campaignId).catch(() => null)) ?? new Map());
    if (waiting) return setMissing(waiting);
    // One request a character (each its own log line with the reason); a refusal stops the rest and says why.
    const given: { who: ShareFolk; on: ChangeTarget | null }[] = [];
    for (const input of giveLevelInputs({ campaignId, why: why.trim(), to: who })) {
      const done = await run(giveLevel, input, why.trim());
      if (!done) break;
      given.push({ who: who.find((p) => p.id === input.character.id)!, on: done.on });
    }
    if (given.length === 0) return;
    onClose();
    show({ text: givenLevelWords(given.map((g) => g.who)), onUndo: () => given.forEach((g) => undo(giveLevel.name, g.on)) });
  }

  async function give() {
    if (kind === 'level') return giveALevel();
    if (to !== 'party' && to.length === 0) return setMissing('Pick who gets the XP.');
    if (n === null || n === 0) return setMissing('Say how much XP each, a whole number above 0.');
    if (!why.trim()) return setMissing('Say why. The log keeps it.');
    const input = giveInput({ campaignId, amount: n, why: why.trim(), to, rules: xpRulesOf(setting?.rulesSets ?? []) });
    const done = await run(giveXp, input, why.trim());
    if (!done) return;
    onClose();
    show({ text: givenWords(n, to), onUndo: () => undo(giveXp.name, done.on) });
  }

  if (stopped && to !== 'party') {
    const { by, people: out } = stopped;
    const rest = to.filter((p) => !out.includes(p));
    return (
      <Dialog label={atHighestTitle(out)} onClose={() => setStopped(null)} preview={preview}>
        <div className="give-xp__highest">
          {out.map((p) => (
            <p key={p.id} className="reading">
              {out.length > 1 && `${p.name}: `}
              {p.highest?.words}
            </p>
          ))}
        </div>
        <div className="dialog__actions">
          {by === 'kindred' && (
            <button type="button" className="button-secondary" onClick={() => void giveALevel(to, true)}>
              Give it anyway
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              setPicked(rest.map((p) => p.id));
              setStopped(null);
              if (rest.length > 0) void giveALevel(rest);
            }}
          >
            {out.length === 1 ? `Leave ${out[0]!.name} out` : 'Leave them out'}
          </button>
        </div>
      </Dialog>
    );
  }

  if (picking) {
    return (
      <GiveTo
        db={db}
        campaignId={campaignId}
        folk={folk}
        chosen={chosenIds}
        party={party}
        initials={initials}
        preview={preview}
        onTryAgain={() => setTries((t) => t + 1)}
        onParty={() => {
          setParty((was) => !was);
          setPicked([]);
        }}
        onPerson={(id) => {
          setParty(false);
          setPicked((was) => {
            const now = was ?? chosenIds;
            return now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
          });
        }}
        onDone={() => {
          setPicking(false);
          setMissing(null);
        }}
      />
    );
  }

  return (
    <Dialog
      label="Give XP or a level"
      onClose={onClose}
      preview={preview}
      firstRow={
        <ButtonRow
          label="Give XP or a level"
          options={[
            { value: 'xp', label: 'XP' },
            { value: 'level', label: 'A level' },
          ]}
          value={kind}
          onChange={(v) => {
            setKind(v === 'level' ? 'level' : 'xp');
            setMissing(null);
          }}
        />
      }
    >
      <div className="give-xp">
        <div className="field">
          {/* What happens, behind the ⓘ after To (page 75's redraw, 75-G1, G3, D6; #1330; std-21, #2456). */}
          <WithInfo
            className="give-xp__label"
            info={
              <InfoWords
                title="What happens"
                words={
                  kind === 'level'
                    ? 'Each can level up at once, with no gate. XP below the level’s start rises to it.'
                    : party
                      ? 'Goes into party XP and waits for safety. The log says why.'
                      : 'Taken at once, with no wait for safety. The log says why.'
                }
              />
            }
          >
            <span id="give-xp-to">To</span>
          </WithInfo>
          <button type="button" className="give-xp__to tile-surface" aria-labelledby="give-xp-to give-xp-to-words" onClick={() => setPicking(true)}>
            {to === 'party' ? (
              <span className="give-xp__faces" aria-hidden="true">
                <span className="portrait portrait--small give-xp__sack">
                  <Icon name="sack" size={16} />
                </span>
              </span>
            ) : (
              to.length > 0 && (
                <span className="give-xp__faces" aria-hidden="true">
                  {to.slice(0, 5).map((p) => (
                    <Portrait key={p.id} db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} initials={initials.get(p.id)} size="small" />
                  ))}
                </span>
              )
            )}
            <span id="give-xp-to-words" className="give-xp__to-words">
              {folk === null ? 'Reading the party…' : folk === 'failed' ? 'Couldn’t read the party' : toWords(to)}
            </span>
            <Icon name="chevron" size={20} />
          </button>
        </div>
        {kind === 'xp' && (
        <div className="field">
          <label className="give-xp__label" htmlFor="give-xp-amount">
            How much each
          </label>
          <input
            id="give-xp-amount"
            className="field__input give-xp__amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        )}
        <div className="field">
          <label className="give-xp__label" htmlFor="give-xp-why">
            Why
          </label>
          <input id="give-xp-why" className="field__input" type="text" autoComplete="off" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} />
        </div>
        {missing && <ErrorLine>{missing}</ErrorLine>}
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-primary" onClick={() => void give()}>
          {kind === 'level' ? giveLevelWords(to === 'party' ? [] : to) : giveWords(n, to)}
        </button>
      </div>
    </Dialog>
  );
}

/** Give to (75-G2, P5): Party XP and the party's circles, each a toggle; Done goes back to the pop-up. */
function GiveTo({
  db,
  campaignId,
  folk,
  chosen,
  party,
  initials,
  preview,
  onTryAgain,
  onParty,
  onPerson,
  onDone,
}: {
  db: Db;
  campaignId: string;
  folk: ShareFolk[] | null | 'failed';
  chosen: readonly string[];
  party: boolean;
  initials: Map<string, string>;
  preview: boolean;
  onTryAgain: () => void;
  onParty: () => void;
  onPerson: (id: string) => void;
  onDone: () => void;
}) {
  const blocked = useBlockedSheet();
  return (
    <Dialog label="Give to" onClose={onDone} preview={preview}>
      {folk === null ? (
        <SkeletonRows rows={2} label="Reading the party" />
      ) : folk === 'failed' ? (
        <div className="give-xp__failed">
          <ErrorLine>Couldn’t read the party. Check your connection and try again.</ErrorLine>
          <button type="button" className="button-secondary button-secondary--small" onClick={onTryAgain}>
            Try again
          </button>
        </div>
      ) : (
        <div className="give-xp__people">
          <PartyCircle
            db={db}
            campaignId={campaignId}
            name="Party XP"
            initials=""
            portraitAssetId={null}
            light={null}
            label="Party XP, waits for safety"
            icon="sack"
            toggle={{ chosen: party, words: 'Waits for safety' }}
            onOpen={onParty}
          />
          {folk.map((p) => (
            <PartyCircle
              key={p.id}
              db={db}
              campaignId={campaignId}
              name={p.name}
              initials={initials.get(p.id) ?? '?'}
              portraitAssetId={p.portraitAssetId}
              light={null}
              label={`${p.name}, ${circleWords(p)}`}
              toggle={{ chosen: !party && chosen.includes(p.id), words: circleWords(p) }}
              onOpen={() => (p.hasClass ? onPerson(p.id) : blocked.explain(`${p.name} has no class yet`, `XP is kept on a class, so ${p.name} can be given XP once they have one.`))}
            />
          ))}
        </div>
      )}
      <p className="reading give-xp__hint">Party XP goes to the party’s pot and waits for safety; picking it clears the people.</p>
      <div className="dialog__actions">
        <button type="button" className="button-primary" onClick={onDone}>
          Done
        </button>
      </div>
      <SheetScope.Provider value={false}>{blocked.sheet}</SheetScope.Provider>
    </Dialog>
  );
}
