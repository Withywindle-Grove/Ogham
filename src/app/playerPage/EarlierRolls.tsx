// "From earlier levels" in the Experience pop-up (#2569, part 2; sheet 5-earlier-levels, approved 2026-12-30): the rolls
// this character still has from levels it already passed, one row a kind, "2 rolls, for levels 2 and 3". A tap opens the
// roll of the lowest such level, the same pop-up as on the level-up page; Done keeps what came of it, a miss too, with
// Undo. It blocks nothing, and the section goes once every roll is made. To finish lists the same rows
// (2027-01-01). It reads only for a character whose class or kindred has such a roll.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { NO_ROLL_LEFT, rollEarlier, type EarlierPicks } from '../../modules/characters/earlierRoll.ts';
import { levelsOwed, loadEarlierLevels, owedWords, type EarlierKind, type EarlierLevels } from '../../modules/characters/earlierLevels.ts';
import { levelRolled, runeRollOf, type LevelRollStep } from '../../modules/characters/levelRoll.ts';
import { classEntry, raceEntry } from '../../modules/characters/listEntries.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { EntryPanel } from '../../ui/creation.tsx';
import { SheetScope } from '../../ui/Dialog.tsx';
import { ErrorLine } from '../../ui/ErrorLine.tsx';
import { ListRow, RowList } from '../../ui/parts.tsx';
import { tappedButton, useRefusal } from '../../ui/refusal.tsx';
import { RuleBookButton } from '../../ui/RuleBookButton.tsx';
import { SectionHeading } from '../../ui/SectionHeading.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { characterFigures } from '../fromSetting.ts';
import { entryContextOf, Missing, RollPicker, type LevelUpCharacter } from '../levelUpPickers.tsx';
import { classRoll, growthRoll } from '../levelRolls.ts';
import { registry } from '../services.ts';
import { whyNotUndone } from '../undoWords.ts';

export interface EarlierRollsOf {
  db: Db;
  user: CurrentUser;
  setting: CampaignSetting | null;
  character: LevelUpCharacter & { id: string; campaignId: string; ownerUserId: string | null };
  /** Moves when a line about levels comes (`useLevelVersion`): the records are read again. */
  version: number | string;
}

/** The rolls this character's class and kindred give, whatever the level; the class's from the level it casts at. */
function kindsOf(setting: CampaignSetting | null, character: LevelUpCharacter) {
  if (!setting) return null;
  const { klass, race } = characterFigures(setting, character, []);
  const casting = klass?.spellcasting as { fromLevel?: unknown } | undefined;
  const rune = runeRollOf(klass) !== null;
  const growth = growthRoll(setting, race, character) !== null;
  return rune || growth ? { klass, race, rune, growth, from: typeof casting?.fromLevel === 'number' ? casting.fromLevel : 1 } : null;
}

export interface EarlierRow {
  kind: EarlierKind;
  levels: number[];
  name: string;
}

/**
 * The rolls owed, one row a kind, and the pop-up a row opens: the Experience pop-up's section and To finish's lines
 * (2027-01-01) both read it. Without a character, or for one with no such roll, it reads nothing.
 */
export function useEarlierRolls({ db, user, setting, character, version }: Omit<EarlierRollsOf, 'character'> & { character: EarlierRollsOf['character'] | null }): { rows: EarlierRow[]; unread: boolean; open: (row: EarlierRow) => void; popUps: ReactNode } {
  const toast = useToast();
  const { tip, failed } = useRefusal();
  const kinds = useMemo(() => character && kindsOf(setting, character), [setting, character]);
  const [read, setRead] = useState<EarlierLevels | 'unread' | null>(null);
  const [again, setAgain] = useState(0);
  const [open, setOpen] = useState<{ kind: EarlierKind; level: number } | null>(null);
  const [rules, setRules] = useState(false);
  const sending = useRef(false);
  const asks = kinds !== null;
  const actorId = character?.id ?? null;
  const fields = character?.fields;
  useEffect(() => {
    if (!asks || !actorId) return;
    let current = true;
    void loadEarlierLevels(db, actorId).then(
      (found) => current && setRead(found),
      () => current && setRead('unread'),
    );
    return () => {
      current = false;
    };
  }, [asks, db, actorId, fields, version, again]);

  if (!setting || !character || !kinds || !read || read === 'unread') return { rows: [], unread: asks && read === 'unread', open: () => undefined, popUps: null };

  const now = { ...character, fields: read.fields };
  // The class's roll at that level, or the growth, with what the character has now.
  const rollAt = (kind: EarlierKind, level: number) =>
    kind === 'growth' ? growthRoll(setting, kinds.race, now) : { name: null, plan: classRoll(setting, kinds.klass, level, read.spellBook) };
  const rows: EarlierRow[] = ([['roll', kinds.rune], ['growth', kinds.growth]] as const).flatMap(([kind, has]) => {
    const levels = has ? levelsOwed(kind, read, kinds.from) : [];
    if (levels.length === 0) return [];
    const roll = rollAt(kind, levels[0]!);
    return [{ kind, levels, name: roll?.name ?? roll?.plan?.name ?? 'Magic' }];
  });
  const picked = open && { ...open, plan: rollAt(open.kind, open.level)?.plan ?? null, name: rows.find((r) => r.kind === open.kind)?.name ?? '' };

  const keep = async (steps: LevelRollStep[]) => {
    if (!picked?.plan || sending.current) return;
    sending.current = true;
    const button = tappedButton();
    const rolled = levelRolled(picked.plan, steps);
    const words = [`${picked.plan.name}: ${rolled.words}`];
    const picks: EarlierPicks = picked.kind === 'growth' ? { growth: [rolled.words], words } : { roll: { steps, added: rolled.spells.filter((id) => !read.spellBook.includes(id)) }, spells: rolled.spells, words };
    const { id, campaignId, ownerUserId } = character;
    const done = await runCommand(registry, db, user, rollEarlier, { character: { id, campaignId, ownerUserId }, level: picked.level, picks });
    sending.current = false;
    setAgain((n) => n + 1);
    // Made on another device since: this pop-up has nothing left to keep, and the rows are read again.
    if (!done.ok && done.message === NO_ROLL_LEFT) {
      setOpen(null);
      return toast({ text: done.message, error: true });
    }
    if (!done.ok) return failed(done.message, button);
    setOpen(null);
    toast({
      text: `${picked.plan.name} at level ${picked.level}: ${rolled.words}`,
      onUndo: () =>
        void undoLatest(registry, db, user, campaignId, rollEarlier.name, done.target ?? null).then((undone) => {
          setAgain((n) => n + 1);
          const why = whyNotUndone(undone);
          if (why) toast({ text: why, error: true });
        }),
    });
  };

  const ctx = rules && picked ? entryContextOf(setting, character, picked.level) : null;
  const entry = ctx && (picked?.kind === 'growth' ? raceEntry(ctx, character.raceRef) : classEntry(ctx, character.classRef));
  const book = <RuleBookButton label={picked?.kind === 'growth' ? 'Your kindred’s rules' : 'Your class’s level rules'} onOpen={() => setRules(true)} />;
  return {
    rows,
    unread: false,
    open: ({ kind, levels }) => setOpen({ kind, level: levels[0]! }),
    // Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877).
    popUps: (
      <SheetScope.Provider value={false}>
        {picked && (picked.plan ? <RollPicker title={`${picked.name || picked.plan.name} at level ${picked.level}`} plan={picked.plan} start={[]} level={picked.level} rules={book} onDone={(steps) => void keep(steps)} onClose={() => setOpen(null)} /> : <Missing name={picked.name} onClose={() => setOpen(null)} />)}
        {entry && <EntryPanel name={entry.name} meta={entry.meta} lead={entry.lead} description={entry.description} headings={entry.headings} onClose={() => setRules(false)} asSheet />}
        {tip}
      </SheetScope.Provider>
    ),
  };
}

export function EarlierRolls(of: EarlierRollsOf) {
  const { rows, unread, open, popUps } = useEarlierRolls(of);
  if (unread) return <ErrorLine>Couldn't read the rolls from earlier levels. Check your connection, then open this again.</ErrorLine>;
  return (
    <>
      {rows.length > 0 && (
        <section aria-labelledby="experience-earlier">
          <SectionHeading level={3} id="experience-earlier">
            From earlier levels
          </SectionHeading>
          <RowList tile>
            {rows.map((row) => (
              <ListRow key={row.kind} title={row.name} sub={owedWords(row.levels)} value="Roll" onOpen={() => open(row)} />
            ))}
          </RowList>
        </section>
      )}
      {popUps}
    </>
  );
}
