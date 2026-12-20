// Share party XP (the level-up loop, LU4, #827; docs/specs/level-up-loop.md, "The screens", LU4; page 75, frames 75-B1,
// 75-B2, 75-M2 and 75-P1, approved 2026-12-08; rulings lu-8, lu-10 to lu-12, E36):
//   ShareXpRow: on the GM's Expedition ended card, once In a safe place? is Yes (or No where the setting puts no place
//     gate on it), "Share party XP, 255" with its sources in words under it; none at 0. Its tap opens the sheet.
//   ShareXpSheet: a whole-screen sheet (the Full screen Dialog, as Prepare is built). Left: "Party XP by source" as a
//     book table, "XP from the GM", Who shares as the marching order's party circles in their toggle variant, each
//     saying its share in words. Right: "The split" as a book table (Who, Share, Bonus, Gets) and the sum line under it.
//     The foot: what is given out in words, and the one accent, "Give out 259 XP": one request, one log line, a toast
//     with Undo. With nothing waiting it says "Nothing waiting." (75-M2), what fills it behind ⓘ (R4-42). One column on
//     a phone, the foot kept (75-P1).
//   XpFromGm: "XP from the GM"'s pop-up: How much and Why, a line into party XP (xp.addToParty, the GM's source).
//   LU5 (#828; 75-B3, 75-M1): a tap anywhere on a row of the split opens where-from (WhereFromPopUp); the one-level cap
//     by the campaign's session (B3, loadSessionXp), "Capped, N lost" under the name and Keep beside the figure, which
//     overrules it for this share-out and is written into the record (parts.capKept) and the log line.
// Pop-ups opened from inside the sheet keep their own form (SheetScope.Provider value={false}).
import { useEffect, useMemo, useState } from 'react';
import type { Command } from '../core/commands.ts';
import type { ChangeTarget } from '../core/undo.ts';
import type { Db } from '../core/supabase.ts';
import { addToPartyXp, loadPartyXpLines, SHARE_WHEN_MAX, shareOutPartyXp, type PartyXpLine } from '../modules/characters/partyXp.ts';
import { partyXpOf, standingLine, type PartyXpView } from '../modules/characters/partyXpRead.ts';
import { sharesOf, splitOf } from '../modules/characters/split.ts';
import { levelGatesOf, xpRulesOf, xpSourcesOf } from '../modules/library/levelUpRules.ts';
import { optionSpecOn } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ListRow, RowList } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useHeardShares, usePartyXpVersion, useShownShares } from './campaignLog.tsx';
import { SharePartyXp, XpFromGm } from './SharePartyXp.tsx';
import { loadSharePeople, offersShare, sourcesInWords, type ShareFolk } from './shareXp.ts';

const figure = (n: number) => n.toLocaleString('en');

/** How the End card's screen runs a command: the answer, with the row it changed (for its toast's Undo). */
export type RunCommand = <I, T, O>(command: Command<I, T, O>, input: I) => Promise<{ value: O; on: ChangeTarget | null } | null>;

/**
 * The campaign's party XP lines, read again after a log line about party XP, and at once after this device's own
 * change (`reread`), so the sheet doesn't wait for its log line; null until read, or when the read failed.
 */
function usePartyXpLines(db: Db, campaignId: string): { lines: PartyXpLine[] | null; reread: () => void } {
  const version = usePartyXpVersion();
  const [lines, setLines] = useState<PartyXpLine[] | null>(null);
  const [mine, setMine] = useState(0);
  useEffect(() => {
    let current = true;
    void loadPartyXpLines(db, campaignId).then(
      (read) => current && setLines(read),
      () => current && setLines(null),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, version, mine]);
  return { lines, reread: () => setMine((n) => n + 1) };
}

/**
 * The End card's "Share party XP" row (75-B1) and the sheet it opens. Nothing while party XP is 0, the question is
 * unanswered, or the answer is No where a place gate holds (lu-8, lu-14).
 */
export function ShareXpRow({
  db,
  campaignId,
  setting,
  safe,
  whoWent,
  when = null,
  run,
  undo,
}: {
  db: Db;
  campaignId: string;
  setting: CampaignSetting | null;
  /** In a safe place?: Yes, No, or not answered yet. */
  safe: boolean | null;
  whoWent: readonly string[];
  /** The day and place in words ("Day 14, in Brindle"), kept on each record for the player's Last share-out (LU13). */
  when?: string | null;
  run: RunCommand;
  undo: (type: string, on: ChangeTarget | null) => void;
}) {
  const { lines, reread } = usePartyXpLines(db, campaignId);
  const [open, setOpen] = useState(false);
  const view = useMemo(() => (lines ? partyXpOf(lines, xpSourcesOf(setting?.rulesSets ?? [])) : null), [lines, setting]);
  return (
    <>
      {view && offersShare(view.total, safe, setting) && (
        <RowList label="Party XP">
          <ListRow title={`Share party XP, ${figure(view.total)}`} sub={sourcesInWords(view)} openLabel={`Share party XP, ${figure(view.total)}`} onOpen={() => setOpen(true)} />
        </RowList>
      )}
      {open && lines && view && (
        <ShareXpSheet
          db={db}
          campaignId={campaignId}
          setting={setting}
          lines={lines.filter(standingLine)}
          view={view}
          whoWent={whoWent}
          when={when}
          run={async (command, input) => {
            const done = await run(command, input);
            reread();
            return done;
          }}
          undo={(type, on) => {
            undo(type, on);
            reread();
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** The sheet's container: reads who could share, then draws the sheet; a skeleton while they load, Try again on a fail. */
function ShareXpSheet({
  db,
  campaignId,
  setting,
  lines,
  view,
  whoWent,
  when,
  run,
  undo,
  onClose,
}: {
  db: Db;
  campaignId: string;
  setting: CampaignSetting | null;
  lines: PartyXpLine[];
  view: PartyXpView;
  whoWent: readonly string[];
  when: string | null;
  run: RunCommand;
  undo: (type: string, on: ChangeTarget | null) => void;
  onClose: () => void;
}) {
  const [folk, setFolk] = useState<ShareFolk[] | null | 'failed'>(null);
  const [tries, setTries] = useState(0);
  const [chosen, setChosen] = useState<Map<string, boolean>>(new Map());
  // Keep on a capped row (LU5, lu-12): the people whose cap the GM overrules for this share-out.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  // Keep on a row training takes (LU10, lu-18): the people whose training loss the GM overrules for this share-out.
  const [trainingKept, setTrainingKept] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const show = useToast();
  useEffect(() => {
    let current = true;
    void loadSharePeople(db, campaignId, setting, whoWent).then(
      (read) => current && setFolk(read ?? 'failed'),
      () => current && setFolk('failed'),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, setting, whoWent, tries]);
  const rules = { ...xpRulesOf(setting?.rulesSets ?? []), trainingLoses: trainingLosesXp(setting) };
  const people = Array.isArray(folk) ? folk.map((p) => ({ ...p, chosen: chosen.get(p.id) ?? p.chosen })) : [];
  const split = splitOf({ total: view.total, people, rules, kept, trainingKept });

  async function giveOut() {
    // Each record keeps the day and place it was given out (LU13, lu-37), for the player's Last share-out row.
    const shares = sharesOf(split, lines).map((share) => (when ? { ...share, parts: { ...share.parts, when: when.slice(0, SHARE_WHEN_MAX) } } : share));
    const done = await run(shareOutPartyXp, { campaignId, lineIds: lines.map((l) => l.id), shares });
    if (!done) return;
    onClose();
    show({ text: `Gave out ${figure(split.all.gets)} XP`, onUndo: () => undo(shareOutPartyXp.name, done.on) });
  }

  return (
    <SharePartyXp
      db={db}
      campaignId={campaignId}
      view={view}
      split={split}
      folk={folk}
      onTryAgain={() => setTries((n) => n + 1)}
      onToggle={(id) => {
        const was = split.people.find((p) => p.id === id);
        if (was) setChosen((m) => new Map(m).set(id, !was.chosen));
      }}
      onKeep={(id) =>
        setKept((was) => {
          const next = new Set(was);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        })
      }
      onKeepTraining={(id) =>
        setTrainingKept((was) => {
          const next = new Set(was);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        })
      }
      onAdd={() => setAdding(true)}
      onGiveOut={() => void giveOut()}
      onClose={onClose}
    >
      {adding && (
        <XpFromGm
          onClose={() => setAdding(false)}
          onAdd={(amount, why) =>
            void run(addToPartyXp, { campaignId, source: 'gm', amount, what: why }).then((done) => {
              if (done) setAdding(false);
            })
          }
        />
      )}
    </SharePartyXp>
  );
}

/** Whether the setting's training gate, in force, loses XP shared while training (lu-18; 07 `xpWhile: "lost"`). */
export function trainingLosesXp(setting: CampaignSetting | null): boolean {
  const choices = setting?.choices ?? {};
  return levelGatesOf(setting?.rulesSets ?? []).gates.some((g) => g.kind === 'requirement' && g.xpWhile === 'lost' && (g.option === null || optionSpecOn(g.option, choices)));
}

/**
 * The player's quiet "+77 XP" (LU4, story 32; 05, Award XP): each share-out record of the player's character that a
 * log line brings while the screen is open, once; a toast with no Undo (the GM's to take back). The record comes in the
 * line itself (`useHeardShares`), so nothing is read and no device clock is compared with the server's (review of
 * #1049, nit 9). Once per visit: the shown ones are kept beside the heard ones, so a Player screen mounted again (a
 * phone back from the full sheet) shows none twice (review of #1049 delta, Important 4). `actorId` null (the GM's view
 * of a character): nothing.
 */
export function useXpGivenToast(actorId: string | null): void {
  const heard = useHeardShares();
  const show = useToast();
  const [own] = useState(() => new Set<string>());
  const shown = useShownShares() ?? own;
  useEffect(() => {
    if (!actorId) return;
    for (const share of heard) {
      if (share.actorId !== actorId || shown.has(share.id)) continue;
      shown.add(share.id);
      show({ text: `+${figure(share.given)} XP` });
    }
  }, [actorId, heard, show, shown]);
}
