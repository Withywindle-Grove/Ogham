// Spellcasting (specs/magic-tab.md, MGT13; mgt-45; page 104, frames 104-G1 to G4 and Q18 to Q20): the open book of the
// setting's magic rules with the character's own spell lists as a part of it. A list's page has a band for each level,
// and a name opens that spell, to read, in the words of its list (#1503). Until the tab's new page is built (#2141) the
// Magic rules and the Spell lists buttons open it.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { spellIdNow } from '../modules/characters/firstSpells.ts';
import type { ChapterPack } from '../modules/characters/magicChapter.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { ownSpellLists, spellListsByLevel, type SpellListByLevel } from '../modules/characters/spellLists.ts';
import { characterListId, listIdsOf } from '../modules/characters/spellListPick.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { sourcePlace } from '../modules/library/describe.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef, ofKindByRef } from '../modules/library/stack.ts';
import { BookBand, BookNames } from '../ui/OpenBook.tsx';
import type { characterFigures } from './fromSetting.ts';
import { MagicRulesSheet } from './MagicRulesSheet.tsx';
import { SpellSheet } from './SpellSheet.tsx';
import { spellFacts } from './spellFacts.ts';

/** A list's section in the book; a rules section's id starts with its pack's. */
const LIST = 'spell-list|';

/** One list's page (104-G3): its spells by level, each with its duration and range, then the list's source. */
export function SpellListPage({ list, facts, source, onOpen }: { list: SpellListByLevel; facts: ReturnType<typeof spellFacts>; source: string | null; onOpen: (spell: string, level: number) => void }) {
  return (
    <>
      {list.levels.map(({ level, spells }) => (
        <div key={level}>
          <BookBand>{facts.levelTitle(level)}</BookBand>
          <BookNames
            names={spells.map((spell) => {
              const choice = facts.choiceOf(spell, level);
              return { id: spell, name: choice.name, line: facts.lineOf(choice) };
            })}
            onOpen={(spell) => onOpen(spell, level)}
          />
        </div>
      ))}
      {source && <p className="book-source">{source}</p>}
    </>
  );
}

export function SpellcastingBook({
  db,
  user,
  character,
  setting,
  figures,
  play,
  chapter,
  ready,
  at,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Pick<ReturnType<typeof characterFigures>, 'klass'>;
  play: CharacterPlay;
  chapter: readonly ChapterPack[];
  /** The spells ready today, by id. */
  ready: readonly string[];
  /** 'lists' opens at the first spell list; else a section of the chapter, or null for the caster's own first. */
  at: 'lists' | { section: string | null };
  onChanged: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<{ list: string; spell: string; level: number } | null>(null);
  const all = entriesInPlay(setting.all);
  const spells = all.filter((e) => e.kind === 'spell');
  const listEntries = all.filter((e) => e.kind === 'spellList');
  const listNow = (id: string) => ofKindByRef(listEntries, 'spellList', id)?.packEntryId ?? id;
  // The one list it casts from; every list its class offers while none is picked (cl-4).
  const picked = characterListId(figures.klass, character.creation);
  const offered = picked ? [picked] : listIdsOf(entryByRef(setting.all, 'class', character.classRef)?.data);
  const held = [...spellsKnown(character.spellBook), ...ready].map((id) => spellIdNow(spells, id));
  const lists = ownSpellLists(spellListsByLevel(listEntries, spells), offered.map(listNow), held);
  // The caster's own list has the class's words; any other list its own (#1503, MGT5).
  const factsOf = (list: string) => spellFacts(setting, figures, character, picked && list === listNow(picked) ? null : list);
  const casting = figures.klass?.spellcasting;
  const castingType = typeof casting === 'object' && casting !== null && 'castingType' in casting && typeof casting.castingType === 'string' ? casting.castingType.trim() : '';
  const openFacts = open && factsOf(open.list);

  return (
    <>
      <MagicRulesSheet
        label={at === 'lists' ? 'Spell lists' : 'Magic rules'}
        chapter={chapter}
        castingType={castingType || null}
        at={at === 'lists' ? (lists[0] ? LIST + lists[0].id : null) : at.section}
        tableOf={tablesOf(setting.all, null)}
        lists={{
          sections: lists.map((list) => ({ id: LIST + list.id, title: list.name })),
          page: (id) => {
            const list = lists.find((l) => LIST + l.id === id);
            if (!list) return null;
            const pack = setting.packs.find((p) => p.packId === list.entry.packId);
            const source = sourcePlace(list.entry.data.source, pack?.shortName ?? '', () => undefined, undefined, pack?.sourceTitles ?? {});
            return <SpellListPage list={list} facts={factsOf(list.id)} source={source} onOpen={(spell, level) => setOpen({ list: list.id, spell, level })} />;
          },
        }}
        onClose={onClose}
      />
      {open && openFacts && (
        <SpellSheet {...{ db, user, character, play, onChanged }} facts={openFacts} choice={openFacts.choiceOf(open.spell, open.level)} spell={open.spell} onClose={() => setOpen(null)} />
      )}
    </>
  );
}
