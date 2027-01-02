// The Share party XP sheet's parts (the level-up loop, LU4, #827; page 75, 75-B2, M2, P1, approved 2026-12-08): the
// whole-screen sheet drawn from the split (`SharePartyXp`), Who shares's ⓘ (`shareRuleLines`; #1330), and "XP from the
// GM"'s pop-up (`XpFromGm`). What reads and runs them is ShareXp.tsx.
import { useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { PartyXpView } from '../modules/characters/partyXpRead.ts';
import { possessive } from '../core/nameWords.ts';
import { sharesOf, whereFromOf, type Split, type SplitRow } from '../modules/characters/split.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BreakdownSheet } from '../ui/BreakdownSheet.tsx';
import { BookTable } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { PartyCircle } from './PartyCircle.tsx';
import { circleInitials } from './partyCircles.ts';
import './ShareXp.css';

const figure = (n: number) => n.toLocaleString('en');
const signed = (n: number) => (n === 0 ? '' : n < 0 ? `−${figure(-n)}` : `+${figure(n)}`);

/**
 * The sheet itself (75-B2, M2, P1), drawn from its parts: the sources, the people and the split. `folk`: null while
 * they load, 'failed' when they couldn't be read. The Give out button stays tappable and says why when nobody shares.
 */
export function SharePartyXp({
  db,
  campaignId,
  view,
  split,
  folk,
  onTryAgain,
  onToggle,
  onKeep,
  onKeepTraining = () => {},
  onAdd,
  onGiveOut,
  onClose,
  preview = false,
  children,
}: {
  db: Db;
  campaignId: string;
  view: PartyXpView;
  split: Split;
  folk: readonly { id: string; name: string; portraitAssetId: string | null }[] | null | 'failed';
  onTryAgain: () => void;
  onToggle: (id: string) => void;
  /** Keep on a capped row (LU5, lu-12, 75-M1): the cap overruled for this share-out, or put back. */
  onKeep: (id: string) => void;
  /** Keep on a row training takes (LU10, lu-18): the loss overruled for this share-out, or put back. */
  onKeepTraining?: (id: string) => void;
  onAdd: () => void;
  onGiveOut: () => void;
  onClose: () => void;
  preview?: boolean;
  children?: ReactNode;
}) {
  const blocked = useBlockedSheet();
  const [fromId, setFromId] = useState<string | null>(null);
  const nothing = view.total <= 0;
  const from = fromId === null ? null : (split.rows.find((r) => r.id === fromId) ?? null);
  const sources = view.buckets.filter((b) => b.lines.length > 0).map((b) => [b.source.name, b.lines.map((l) => l.what).join(', '), figure(b.sum)]);
  const initials = circleInitials(Array.isArray(folk) ? folk : []);
  const portraits = new Map((Array.isArray(folk) ? folk : []).map((f) => [f.id, f.portraitAssetId]));
  const say = nothing ? 'Nothing to give out' : footWords(view.total, split);
  const left = (
    <div className="share-xp__left">
      {nothing ? (
        // "Nothing waiting." stays; how party XP gathers goes behind ⓘ (#1133 rule 4, R4-42).
        <p className="reading share-xp__nothing">
          Nothing waiting. <InfoWords title="Where party XP comes from" words={WHERE_PARTY_XP_GATHERS} />
        </p>
      ) : (
        <>
          <SectionHeading level={3}>Party XP by source</SectionHeading>
          <BookTable title="Party XP by source" head={['Source', 'What', 'XP']} rows={[...sources, ['All', '', figure(view.total)]]} marked={sources.length} wordsColumn={[0, 1]} tile />
        </>
      )}
      <button type="button" className="button-quiet share-xp__add" onClick={onAdd}>
        XP from the GM
      </button>
      {!nothing && (
        <section className="share-xp__who" aria-labelledby="share-xp-who">
          {/* The how-to and the rules behind ⓘ (page 75's redraw, 75-B2, D6; #1330). */}
          <SectionHeading level={3}>
            <WithInfo
              info={
                <InfoWords title="How party XP is shared" words={WHO_SHARES_HOW}>
                  {shareRuleLines(split).map((line) => (
                    <p key={line} className="reading">
                      {line}
                    </p>
                  ))}
                </InfoWords>
              }
            >
              <span id="share-xp-who">Who shares</span>
            </WithInfo>
          </SectionHeading>
          {folk === null ? (
            <SkeletonRows rows={2} label="Loading who shares" />
          ) : folk === 'failed' ? (
            <div className="share-xp__failed">
              <ErrorLine>Couldn’t read who shares. Check your connection and try again.</ErrorLine>
              <button type="button" className="button-secondary button-secondary--small" onClick={onTryAgain}>
                Try again
              </button>
            </div>
          ) : split.people.length === 0 ? (
            <p className="reading">No characters are in play yet.</p>
          ) : (
            <div className="share-xp__people">
              {split.people.map((p) => (
                <PartyCircle
                  key={p.id}
                  db={db}
                  campaignId={campaignId}
                  name={p.name}
                  initials={initials.get(p.id) ?? '?'}
                  portraitAssetId={portraits.get(p.id) ?? null}
                  light={null}
                  label={`${p.name}, ${p.words}`}
                  toggle={{ chosen: p.chosen, words: p.words }}
                  onOpen={() => (p.canShare ? onToggle(p.id) : blocked.explain(`${p.name} takes no share`, `${p.words.replace(/^No share: /, `${p.name} is `)}, so takes no share of party XP.`))}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
  const right = !nothing && (
    <div className="share-xp__right">
      {split.rows.length > 0 && (
        <>
          <SectionHeading level={3}>
            <WithInfo info={<InfoWords title="How the split is worked out" words={split.sumLine} />}>The split</WithInfo>
          </SectionHeading>
          <BookTable
            title="The split"
            head={['Who', 'Share', 'Bonus', 'Gets']}
            rows={[
              ...split.rows.map((r) => [<SplitWho key="who" row={r} onOpen={() => setFromId(r.id)} />, figure(r.share), signed(r.bonus), <SplitGets key="gets" row={r} onKeep={() => onKeep(r.id)} onKeepTraining={() => onKeepTraining(r.id)} />]),
              ['All', figure(split.all.share), signed(split.all.bonus), figure(split.all.gets)],
            ]}
            marked={split.rows.length}
            wordsColumn={0}
            tile
            className="share-xp__split"
          />
        </>
      )}
      {/* How the split is worked out stands behind the ⓘ after its heading (75-B2; std-21, #2456); "Nobody shares yet" stays a line, once who may share is read. */}
      {split.rows.length === 0 && Array.isArray(folk) && <p className="reading share-xp__sum">{split.sumLine}</p>}
    </div>
  );
  return (
    <Dialog label="Share party XP" full onClose={onClose} preview={preview}>
      <div className="share-xp">
        <div className={`share-xp__cols${nothing ? '' : ' share-xp__cols--two'}`}>
          {left}
          {right}
        </div>
        <div className="share-xp__foot">
          <span className="share-xp__say">{say}</span>
          {nothing ? null : (
            <button
              type="button"
              className="button-primary"
              onClick={() => (split.rows.length === 0 ? blocked.explain('Nobody shares yet', 'Tap a person under Who shares to put them in, then give the XP out.') : onGiveOut())}
            >
              {`Give out ${figure(split.all.gets)} XP`}
            </button>
          )}
        </div>
      </div>
      {/* Pop-ups opened from the sheet keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {blocked.sheet}
        {from && <WhereFromSheet row={from} split={split} view={view} onClose={() => setFromId(null)} />}
        {children}
      </SheetScope.Provider>
    </Dialog>
  );
}

/** The foot's words: "255 party XP and 4 from bonuses"; with a loss, "28,000 party XP, 400 from bonuses, 1,781 lost". */
function footWords(pot: number, split: Split): string {
  // The pot's own figure (75-B2, M1), never the shares' sum: rounding can make that one more or less (review nit 1).
  const parts = [`${figure(pot)} party XP`, ...(split.all.bonus !== 0 ? [`${figure(split.all.bonus)} from bonuses`] : []), ...(split.lost > 0 ? [`${figure(split.lost)} lost`] : [])];
  return split.lost > 0 ? parts.join(', ') : parts.join(' and ');
}

/**
 * The split's Who cell (LU5; critique finding 1 of page 75): the whole row opens where-from. The cell's button carries
 * the row's name and, stretched over the row (`.share-xp__row-open::after`), takes a tap anywhere on it; under a capped
 * name, "Capped, 1,781 lost" (75-M1; a comma for the drawn middle dot, words rule 11) and why, behind the ⓘ after it
 * (#1133 rule 4, R4-43; std-21, #2456), which lies over the row's tap; or what Keep kept.
 */
function SplitWho({ row, onOpen }: { row: SplitRow; onOpen: () => void }) {
  return (
    <span className="share-xp__who-cell">
      <button type="button" className="share-xp__row-open" aria-label={`${row.label}: where ${possessive(row.name)} ${figure(row.gets)} XP comes from`} onClick={onOpen}>
        <span className="share-xp__row-name">{row.label}</span>
      </button>
      {row.capLost > 0 && (
        <span className="share-xp__capped">
          <WithInfo info={row.cap && <InfoWords title="Why it is capped" words={cappedWords(row)} />}>{`Capped, ${figure(row.capLost)} lost`}</WithInfo>
        </span>
      )}
      {row.capKept > 0 && <span className="share-xp__capped share-xp__capped--kept">{`Kept past the limit, ${figure(row.capKept)}`}</span>}
      {/* Training (LU10, lu-18): the loss where the pack says so, said as the cap's is (75-M1's form), or what Keep kept. */}
      {row.trainingLost > 0 && <span className="share-xp__capped">{`In training, ${figure(row.trainingLost)} lost`}</span>}
      {row.trainingKept > 0 && <span className="share-xp__capped share-xp__capped--kept">{`Kept while training, ${figure(row.trainingKept)}`}</span>}
    </span>
  );
}

/**
 * The split's Gets cell: the figure, and on a capped row Keep (a house rule), pressed while kept (75-M1); on a row
 * training takes (LU10, lu-18), its own Keep in the same form.
 */
function SplitGets({ row, onKeep, onKeepTraining }: { row: SplitRow; onKeep: () => void; onKeepTraining: () => void }) {
  return (
    <span className="share-xp__gets">
      <span className="share-xp__gets-figure">{figure(row.gets)}</span>
      {row.cap && (
        <button
          type="button"
          className="button-secondary button-secondary--small share-xp__keep"
          aria-pressed={row.capKept > 0}
          aria-label={row.capKept > 0 ? `Kept: ${row.name} keeps ${figure(row.capKept)} XP past the one-level limit. Tap to cap it` : `Keep: ${row.name} keeps the ${figure(row.capLost)} XP the one-level limit would take`}
          onClick={onKeep}
        >
          <Icon name="check-mark" size={20} />
          {row.capKept > 0 ? 'Kept' : 'Keep'}
        </button>
      )}
      {!row.cap && (row.trainingLost > 0 || row.trainingKept > 0) && (
        <button
          type="button"
          className="button-secondary button-secondary--small share-xp__keep"
          aria-pressed={row.trainingKept > 0}
          aria-label={row.trainingKept > 0 ? `Kept: ${row.name} keeps ${figure(row.trainingKept)} XP while training. Tap to lose it` : `Keep: ${row.name} keeps the ${figure(row.trainingLost)} XP training would take`}
          onClick={onKeepTraining}
        >
          <Icon name="check-mark" size={20} />
          {row.trainingKept > 0 ? 'Kept' : 'Keep'}
        </button>
      )}
    </span>
  );
}

/**
 * Where-from (LU5, lu-10; 75-B3): "Wren’s 77 XP", the share's table "Wren’s share" (each source's part, each bonus by
 * name, the cap's loss, "Wren gets"), and what Keep kept, under it. Read through `whereFromOf` from the record the
 * share-out writes (`sharesOf`), so it reads the same before Give out as the record will after it.
 */
function WhereFromSheet({ row, split, view, onClose }: { row: SplitRow; split: Split; view: Props['view']; onClose: () => void }) {
  const share = sharesOf(split, view.buckets.flatMap((b) => b.lines)).find((s) => s.actorId === row.id);
  const names = new Map(view.buckets.map((b) => [b.source.id, b.source.name]));
  const read = whereFromOf({ given: row.gets, parts: share?.parts ?? {} }, (id) => names.get(id) ?? id);
  return <WhereFromPopUp name={row.name} given={row.gets} read={read} onClose={onClose} />;
}

/** The where-from pop-up itself (75-B3), drawn from `whereFromOf`'s rows; the same for a record read later. */
export function WhereFromPopUp({ name, given, read, onClose, preview = false }: { name: string; given: number; read: ReturnType<typeof whereFromOf>; onClose: () => void; preview?: boolean }) {
  return (
    <BreakdownSheet title={`${possessive(name)} ${figure(given)} XP`} onClose={onClose} preview={preview}>
      <div className="share-xp__from">
        <div>
          <SectionHeading level={3}>{`${possessive(name)} share`}</SectionHeading>
          <BookTable title={`${possessive(name)} share`} head={['From', 'XP']} rows={[...read.rows, [`${name} gets`, read.total]]} marked={read.rows.length} wordsColumn={0} tile />
        </div>
        {read.notes.map((note) => (
          <p key={note} className="reading">
            {note}
          </p>
        ))}
      </div>
    </BreakdownSheet>
  );
}

type Props = Parameters<typeof SharePartyXp>[0];

/** Who shares's how-to, behind its ⓘ (page 75's redraw, D6; #1330). */
export const WHO_SHARES_HOW = 'Tap a person to leave them out or put them back. Shares follow your setting’s rules.';

/** The empty sheet's second sentence, behind ⓘ beside "Nothing waiting." (#1133 rule 4, R4-42). */
export const WHERE_PARTY_XP_GATHERS = 'XP from foes, finds and treasure gathers here until the party is back in a safe place.';

/** XP from the GM's line, behind the ⓘ after the title (#1133 rule 4, R4-44; #2456). */
export const XP_FROM_GM_GOES = 'Joins party XP and is shared out with the rest. The log says why.';

/** Why a row is capped, behind the ⓘ after "Capped, N lost" (#1133 rule 4, R4-43; #2456). */
export function cappedWords(row: SplitRow): string {
  return `Capped: one level at a time. ${row.name} stops at ${figure(row.cap!.stopsAt)}, one short of level ${row.cap!.level}.`;
}

/** Under Who shares's ⓘ: how this setting shares party XP, in the app's words from the pack's figures. */
function shareRuleLines(split: Split): string[] {
  const kinds = new Map<string, string>();
  for (const p of split.people) if (!kinds.has(p.kind)) kinds.set(p.kind, p.words.replace(/, .*’s retainer$/, ''));
  return [
    'Party XP is shared out among those who share, back in a safe place.',
    ...(kinds.has('character') ? ['A character takes a full share.'] : []),
    ...(kinds.has('retainer') ? [`A retainer takes a ${kinds.get('retainer')!.toLowerCase().replace(/ share.*$/, '')} share.`] : []),
    ...(kinds.has('hireling') ? [kinds.get('hireling')!.startsWith('No share') ? 'A hireling takes no share.' : `A hireling takes a ${kinds.get('hireling')!.toLowerCase().replace(/ share.*$/, '')} share.`] : []),
    'Each person’s bonuses are added to their share.',
  ];
}

/** "XP from the GM": How much and Why; Add puts one line into party XP. Add stays tappable and says what is missing. */
export function XpFromGm({ onClose, onAdd }: { onClose: () => void; onAdd: (amount: number, why: string) => void }) {
  const [amount, setAmount] = useState('');
  const [why, setWhy] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  const n = /^\d{1,8}$/.test(amount.trim()) ? Number(amount.trim()) : null;
  return (
    <Dialog label="XP from the GM" titleInfo={<InfoWords title="Where this XP goes" words={XP_FROM_GM_GOES} />} onClose={onClose}>
      <div className="share-xp__from-gm">
        <div className="field">
          <label className="share-xp__label" htmlFor="xp-from-gm-amount">
            How much
          </label>
          <input id="xp-from-gm-amount" className="field__input field__input--short" type="text" inputMode="numeric" autoComplete="off" maxLength={8} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label className="share-xp__label" htmlFor="xp-from-gm-why">
            Why
          </label>
          <input id="xp-from-gm-why" className="field__input" type="text" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} />
        </div>
        {missing && <ErrorLine>{missing}</ErrorLine>}
      </div>
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            if (n === null || n === 0) return setMissing('Say how much XP, a whole number above 0.');
            if (!why.trim()) return setMissing('Say what the XP is for.');
            onAdd(n, why.trim());
          }}
        >
          {n ? `Add ${figure(n)} XP` : 'Add XP'}
        </button>
      </div>
    </Dialog>
  );
}
