// The level-up preview's smaller parts (split from LevelUpPreview.tsx for cs-10): a made choice's words and its
// description line (75-E2), what changes at the level, and Read on an ability (75-E1).
import { useState } from 'react';
import { levelRolled } from '../modules/characters/levelRoll.ts';
import type { LevelUpPreview, PreviewAbility, PreviewChange, PreviewChoice } from '../modules/characters/levelUpPreview.ts';
import { traitPickWords } from '../modules/characters/traitLists.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { BookBlocks, BookWords } from '../ui/BookBlocks.tsx';
import { BookTable } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { Embers } from '../ui/Embers.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import type { LevelUpPickers, LevelUpPicks } from './levelUpPickers.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';

/** Whether a choice is made, and its words once it is ("Fen knack: Reed-step"). */
export function madeWords(choice: PreviewChoice, picks: LevelUpPicks, pickers: LevelUpPickers, names: (id: string) => string): string | null {
  if (choice.kind === 'trait') {
    const list = pickers.traitList(choice.listId);
    const chosen = picks.traits[choice.listId] ?? [];
    return list && chosen.length >= choice.count ? `${choice.name}: ${chosen.map((p) => traitPickWords(list, p)).join(', ')}` : null;
  }
  if (choice.kind === 'spell') return picks.spells.length >= choice.count ? `${choice.name}: ${picks.spells.map(names).join(', ')}` : null;
  if (choice.kind === 'roll') {
    // A miss is a made choice too (#2569): the row's own words.
    const rolled = pickers.roll && levelRolled(pickers.roll, picks.roll ?? []);
    return rolled?.done ? `${choice.name}: ${rolled.words}` : null;
  }
  if (choice.kind === 'growth') return picks.growth ? `${choice.name}: ${picks.growth}` : null;
  if (choice.kind === 'language') {
    const said = languagePicked(picks, pickers);
    return said ? `${choice.name}: ${said}` : null;
  }
  if (choice.kind === 'known') return picks.cantrips.length >= choice.count ? `${choice.name}: ${picks.cantrips.map(names).join(', ')}` : null;
  return picks.expertise ? `${choice.name}: ${choice.count === 1 ? '1 point' : `${choice.count} points`} spent` : null;
}

/** The language picked, in words; null until one is. */
export function languagePicked(picks: LevelUpPicks, pickers: LevelUpPickers): string | null {
  const pick = picks.language?.[0];
  return pick && pickers.languages ? traitPickWords(pickers.languages, pick) : null;
}

/** The word at a choice's right: Roll for a power rolled on its class's own table (106-7) and for a roll of its own (#2569), else Choose; Change once made. */
export function choiceAct(choice: PreviewChoice, made: boolean): 'Change' | 'Roll' | 'Choose' {
  if (made) return 'Change';
  return choice.kind === 'roll' || choice.kind === 'growth' || (choice.kind === 'known' && choice.rolled) ? 'Roll' : 'Choose';
}

/**
 * A made choice's description line (75-E2): one picked entry with words of its own gives them ("Walk the soft fen at
 * full speed"); a roll that led to a second table gives the first one's words ("One bright sign"); else the choice keeps
 * its own line, which a roll, a growth and a language made do not need (#2569).
 */
export function madeSub(choice: PreviewChoice, picks: LevelUpPicks, pickers: LevelUpPickers): string | undefined {
  if (choice.kind === 'trait') {
    const chosen = picks.traits[choice.listId] ?? [];
    const only = chosen.length === 1 ? chosen[0] : undefined;
    const blurb = only && 'entryId' in only ? pickers.traitList(choice.listId)?.entries.find((e) => e.id === only.entryId)?.blurb : undefined;
    if (blurb) return blurb;
  }
  if (choice.kind === 'language' || choice.kind === 'growth') return undefined;
  if (choice.kind === 'roll') return (pickers.roll && levelRolled(pickers.roll, picks.roll ?? []).before) || undefined;
  return choice.sub || undefined;
}

/** Whether a choice can't be made before the GM picks the character's spell list (#2575). */
export const waitsForList = (choice: PreviewChoice, pickers: LevelUpPickers): boolean => !!pickers.listFirst?.choices.includes(choice);

/** The level's choices, a row each: its words, or what was picked, and the act at its right. `mayPickList`: who reads may pick a missing spell list. */
export function ChoiceRows({ preview, made, picks, pickers, mayPickList, onOpen }: { preview: LevelUpPreview; made: readonly (string | null)[]; picks: LevelUpPicks; pickers: LevelUpPickers; mayPickList: boolean; onOpen: (choice: PreviewChoice) => void }) {
  if (preview.choices.length === 0) return <p className="reading level-up__quiet">{`Nothing to choose at level ${preview.to}.`}</p>;
  const sub = (c: PreviewChoice, done: boolean) => (waitsForList(c, pickers) ? `No spell list yet.${mayPickList ? '' : ' Ask your GM.'}` : done ? madeSub(c, picks, pickers) : c.sub);
  return (
    <RowList tile>
      {preview.choices.map((c, i) => (
        <ListRow key={c.key} title={made[i] ?? c.name} sub={sub(c, !!made[i])} value={choiceAct(c, !!made[i])} onOpen={() => onOpen(c)} openLabel={`${made[i] ?? c.name}, ${choiceAct(c, !!made[i]).toLowerCase()}`} />
      ))}
    </RowList>
  );
}

/** The figures that change, and where they come from behind the ⓘ after the table's heading, or after the one line that says none do. */
export function WhatChanges({ changes, to, source }: { changes: readonly PreviewChange[]; to: number; source: string | null }) {
  const info = source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${source}`} />;
  const title = `What changes at level ${to}`;
  return (
    <section className="level-up__group" aria-label={title}>
      {changes.length > 0 ? (
        <>
          <SectionHeading level={3}>
            <WithInfo info={info}>{title}</WithInfo>
          </SectionHeading>
          <BookTable tile title={title} head={['What', 'Now', `Level ${to}`]} rows={changes.map((c) => [c.what, c.now, c.then])} wordsColumn={0} className="level-up__figures" />
        </>
      ) : (
        <p className="reading">
          <WithInfo info={info}>{`No figure on your sheet changes at level ${to}.`}</WithInfo>
        </p>
      )}
    </section>
  );
}

/** An ability or trait of the level (75-E1): its name with New or Changed, its uses or what changes, and Read. */
export function AbilityRow({ ability: a, onRead }: { ability: PreviewAbility; onRead: (ability: PreviewAbility) => void }) {
  const usesWords = a.uses ? `${a.uses.count} of ${a.uses.count}${a.uses.per ? `, back each ${a.uses.per}` : ''}` : '';
  const sub = a.sub || [usesWords, a.note].filter(Boolean).join('. ');
  return (
    <ListRow
      title={
        <span>
          {a.name} <span className="level-up__tag">{a.tag}</span>
        </span>
      }
      // At the row's right where it fits, else on a line of its own under the words (#2514); each roll with its die.
      value={a.change ? <DiceWords>{a.change}</DiceWords> : undefined}
      sub={
        a.uses && !a.sub ? (
          <>
            <Embers left={a.uses.count} spent={0} kind="plain" /> {sub}
          </>
        ) : (
          sub
        )
      }
      onOpen={() => onRead(a)}
      openLabel={`${a.name}, ${a.tag.toLowerCase()}${a.change ? `, ${a.change}` : ''}`}
      action="Read"
      actionLabel={`Read ${a.name}`}
      onAction={() => onRead(a)}
    />
  );
}

/** What an ability's tables and links are read with (#2021): the setting, the pack its words are from, and the entries this person can open. */
export interface AbilityBook {
  setting: Pick<CampaignSetting, 'all'>;
  packId: string | null;
  links: LinkDetails | null;
}

/**
 * Read on an ability (75-E1): its words, its uses, its source; a garb tier's words and that it goes into the pack. Words
 * in blocks are set out as the book prints them (#2021; 72-B2), plain ones are one paragraph; a link opens its entry
 * over this pop-up, or is its label where `book` can't open it.
 */
export function ReadAbility({ ability, source, book, onClose }: { ability: PreviewAbility; source: string | null; book?: AbilityBook | undefined; onClose: () => void }) {
  const [linked, setLinked] = useState<BookDetail | null>(null);
  const entryOf = (link: LinkMark) => book?.links?.(link, book.packId) ?? null;
  const links = { canOpen: (link: LinkMark) => entryOf(link) !== null, onOpen: (link: LinkMark) => setLinked(entryOf(link)) };
  const words = ability.words ?? ability.note;
  const plain = typeof words === 'string' ? words : null;
  // Where the words come from, after their last word; after the name where there are none, or they are in blocks (std-21, #2456).
  const sourceInfo = source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${source}`} />;
  return (
    <>
      <Dialog label={ability.name} titleInfo={plain ? null : sourceInfo} reading onClose={onClose}>
        {ability.from === 'garb' ? <p className="reading">{ability.sub}.</p> : null}
        {typeof words !== 'string' && <BookBlocks text={words} tableOf={tablesOf(book?.setting.all ?? [], book?.packId ?? null)} links={links} />}
        {plain && <p className="reading"><WithInfo info={sourceInfo}><BookWords text={plain} links={links} /></WithInfo></p>}
        {plain === '' && <p className="reading level-up__quiet">Your setting doesn't describe this ability.</p>}
        {ability.change && <p className="reading">{`From this level: ${ability.change}.`}</p>}
        {ability.uses && <p className="reading">{`${ability.uses.count === 1 ? '1 use' : `${ability.uses.count} uses`}${ability.uses.per ? `, back each ${ability.uses.per}.` : '. Your GM says when they come back.'}`}</p>}
      </Dialog>
      {linked && <BookDetailPopUp detail={linked} onClose={() => setLinked(null)} />}
    </>
  );
}
