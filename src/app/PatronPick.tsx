// A character in play picks a patron (a circle, or any kind the pack names) when its rule went on after the character was
// made (#2681; page 123, approved 2026-12-30; rulings pcp-1 to pcp-7). `patronOffer` says whether it is offered, and to
// what; the notice and the Magic tab's tile open `PatronPickPage`: creation's tiles, what the pick changes, Confirm.
import { useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { andList } from '../modules/characters/kindredTables.ts';
import { openToCharacter, pickPatron, sendPick, undoPickPatron } from '../modules/characters/patronPick.ts';
import { aOrAn, garbItemIds, patronClosedEntry, patronEntry, patronFitTo, patronNameOf, patronNotOpen, patronRowLine, patronsFor, swapsApplyTo, topSpellLevel, type OfferedPatron, type Patron, type PatronFitTo } from '../modules/characters/patrons.ts';
import { slotsOf } from '../modules/characters/playState.ts';
import { alignmentNamesOf } from '../modules/characters/whoTheyAre.ts';
import { patronsWordOf, patronWordsOf, type PatronWords } from '../modules/library/magicTabFields.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { pluralName } from '../modules/expedition/lightPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ApprovalFold, BookType, EntryPanel, PickRow } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { characterFigures } from './fromSetting.ts';
import { classListOf } from './patronGarb.ts';
import { PATRON_NOTICE_KEY, type Notice } from './player/NoticesSheet.tsx';
import { registry } from './services.ts';
import './PatronPick.css';

type Figures = Pick<ReturnType<typeof characterFigures>, 'filled'>;

/** The patrons a character in play may pick from, and what the pack calls them. */
export interface PatronOffer {
  offered: (OfferedPatron & { /** Whose the closed door is, as its row says it: the character's alignment, or its class. */ shutTo: string; /** The class's own limit, where that closed it. */ limit: PatronFitTo['limit'] })[];
  words: Pick<PatronWords, 'tile' | 'said'>;
  /** The kind's own sign, for the Magic tab's tile. */
  icon: PatronWords['icons']['favoured'];
}

const alignmentOf = (fields: unknown): string => {
  const value = typeof fields === 'object' && fields !== null && 'alignment' in fields ? fields.alignment : '';
  return typeof value === 'string' ? value.trim() : '';
};

/**
 * What this character is offered, or null (pcp-1, pcp-4): it is in play, its creation record names no patron (one whose
 * rule is off now counts as picked), and a patron in play is open to its class and its alignment. A freeform character is
 * never asked, as at creation.
 */
export function patronOffer(
  setting: CampaignSetting,
  character: Pick<MyCharacter, 'approval' | 'archived' | 'dead' | 'classRef' | 'creation' | 'fields'>,
  fieldDefs: readonly FieldDefinition[],
): PatronOffer | null {
  if (character.approval !== 'approved' || character.archived || character.dead || madeFreeform(character.creation) || patronNameOf(character.creation)) return null;
  const klass = entryByRef(setting.all, 'class', character.classRef);
  if (!klass) return null;
  const names = alignmentNamesOf(fieldDefs, setting.rulesSets);
  const alignment = alignmentOf(character.fields);
  const fitTo = patronFitTo(klass.data, names);
  const byClass = patronsFor(setting.all.filter((e) => e.kind === 'patron'), klass.packEntryId, setting.packs, fitTo);
  const offered = openToCharacter(byClass, alignment, names).map((o, i) => ({ ...o, ...(byClass[i]!.fit === 'closed' ? { shutTo: klass.name.toLowerCase(), limit: fitTo.limit } : { shutTo: alignment, limit: null }) }));
  if (!offered.some((o) => o.fit !== 'closed')) return null;
  const words = patronsWordOf(setting, offered.map((o) => o.patron));
  const first = patronWordsOf(setting, offered[0]!.patron);
  return { offered, words, icon: (first.tile === words.tile ? first : patronWordsOf(setting, null)).icons.favoured };
}

/** "Pick a circle": the tile, the notice's button and the page's title. */
export const pickWords = (offer: PatronOffer): string => `Pick ${aOrAn(offer.words.said)}`;

/** The notice (123-1): it stays until the pick. In the GM's view of a player it names the character. */
export const patronNotice = (offer: PatronOffer, name: string | null, onOpen: () => void): Notice => ({
  key: PATRON_NOTICE_KEY,
  title: `${name ?? 'You'} can ${lowerStart(pickWords(offer))}`,
  body: name ? `${upperStart(pluralName(offer.words.said))} are on in this campaign.` : `Your GM turned ${pluralName(offer.words.said)} on.`,
  action: (
    <button type="button" className="button-primary" onClick={onOpen}>
      {pickWords(offer)}
    </button>
  ),
});

const upperStart = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const lowerStart = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);

/** What a pick brings: the garb given now (its items by name), and the spells that change at the next rest. */
function changesOf(setting: CampaignSetting, character: Pick<MyCharacter, 'classRef' | 'creation'>, figures: Figures, patron: Patron) {
  const level = topSpellLevel(slotsOf(figures.filled));
  const garb = garbItemIds(patron, level);
  const nameOf = (kind: string, id: string) => entryByRef(setting.all, kind, id)?.name;
  const inPlay = entriesInPlay(setting.all);
  const swaps = swapsApplyTo(patron, character.classRef ?? '', classListOf(setting, character)) ? patron.swaps.filter((s) => s.level <= level && entryByRef(inPlay, 'spell', s.with)) : [];
  return {
    garb,
    garbNames: [...new Set(garb.flatMap((id) => nameOf('item', id) ?? []))],
    spells: swaps.map((s) => (s.replaces ? `${nameOf('spell', s.with)} in place of ${nameOf('spell', s.replaces) ?? s.replaces}` : `${nameOf('spell', s.with)}, new`)),
  };
}

export function PatronPickPage({
  db,
  user,
  character,
  setting,
  figures,
  offer,
  name,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  offer: PatronOffer;
  /** The character's name in the GM's view of a player; null for the player's own, who reads "you". */
  name: string | null;
  /** Reads the character again, after the pick and after its Undo. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const sending = useRef(false);
  const { said } = offer.words;
  const open = offer.offered.filter((o) => o.fit !== 'closed');
  const closed = offer.offered.filter((o) => o.fit === 'closed');
  const picked = open.find((o) => o.patron.id === pickedId) ?? null;
  const shown = offer.offered.find((o) => o.patron.id === openId) ?? null;
  const changes = picked && changesOf(setting, character, figures, picked.patron);
  const entryOf = (p: Patron) =>
    patronEntry(
      p,
      { spell: (id) => entryByRef(setting.all, 'spell', id)?.name, klass: (id) => entryByRef(setting.all, 'class', id)?.name, words: patronWordsOf(setting, p) },
      setting.packs.find((pack) => pack.packId === p.packId)?.name ?? '',
    );
  const pick = (id: string) => {
    setOpenId(null);
    setPickedId((was) => (was === id ? null : id));
  };
  const row = (o: PatronOffer['offered'][number]) => (
    <PickRow
      key={o.patron.id}
      name={o.label}
      blurb={patronRowLine(o.patron)}
      {...(o.fit === 'closed' ? { fit: [{ text: patronNotOpen(o.shutTo), warn: true }], closed: true } : {})}
      picked={o === picked}
      onPick={() => pick(o.patron.id)}
      onOpen={() => setOpenId(o.patron.id)}
      entry={entryOf(o.patron)}
    />
  );
  const entry = shown && entryOf(shown.patron);

  async function confirm(button: Element) {
    if (!picked || !changes) return blocked.explain(`Pick ${aOrAn(said)} first`, '', button);
    if (sending.current) return;
    sending.current = true;
    const items = setting.all.filter((e) => e.kind === 'item');
    const done = await sendPick(changes.garb, items, (garb) => runCommand(registry, db, user, pickPatron, { character, patronId: picked.patron.id, garb }));
    sending.current = false;
    onChanged();
    if (!done.ok) return toast({ text: done.message, error: true });
    onClose();
    // A circle is joined; the app's own word for a deity or a patron is followed.
    const verb = said === patronWordsOf(null, null).said ? 'now follow' : 'joined';
    const who = name === null ? `You ${verb}` : `${name} ${verb.replace('follow', 'follows')}`;
    const { garbNames } = changes;
    toast({
      text: [`${who} ${picked.patron.name}.`, garbNames.length > 0 && `${andList(garbNames)} ${garbNames.length === 1 ? 'is' : 'are'} in ${name === null ? 'your' : 'the'} Pack.`].filter(Boolean).join(' '),
      onUndo: () =>
        void runCommand(registry, db, user, undoPickPatron, { campaignId: character.campaignId, characterId: character.id, authorUserId: user.id }).then((undone) => {
          if (!undone.ok) toast({ text: undone.message, error: true });
          onChanged();
        }),
    });
  }

  return (
    <BookType>
      <Dialog label={pickWords(offer)} full onClose={onClose}>
        <div className="patron-pick">
          <div className="patron-pick__rows">
            <div className="pick-rows" role="group" aria-label={upperStart(pluralName(offer.words.said))}>
              {open.map(row)}
              <ApprovalFold count={closed.length} label={`${closed.length} more ${closed.length === 1 ? 'is' : 'are'} not open to ${name ?? 'you'}`}>
                <div className="pick-rows">{closed.map(row)}</div>
              </ApprovalFold>
            </div>
            {changes && changes.garbNames.length + changes.spells.length > 0 && (
              <section className="patron-pick__what" aria-labelledby="patron-pick-changes">
                <SectionHeading level={3} id="patron-pick-changes">
                  What changes
                </SectionHeading>
                <dl className="patron-pick__changes">
                  {changes.garbNames.length > 0 && (
                    <div>
                      <dt>Now</dt>
                      <dd>{`${andList(changes.garbNames)} in ${name === null ? 'your' : 'the'} Pack, free`}</dd>
                    </div>
                  )}
                  {changes.spells.length > 0 && (
                    <div>
                      <dt>{`From ${name === null ? 'your' : 'the'} next rest`}</dt>
                      {changes.spells.map((words) => (
                        <dd key={words}>{words}</dd>
                      ))}
                    </div>
                  )}
                </dl>
              </section>
            )}
          </div>
          <div className="patron-pick__foot">
            <span className="patron-pick__say" role="status">
              {picked ? `${picked.label} picked` : `Pick ${aOrAn(said)} first.`}
            </span>
            <button type="button" className="button-primary" onClick={(event) => void confirm(event.currentTarget)}>
              Confirm
            </button>
          </div>
        </div>
        {/* Pop-ups opened from the page keep their own form (CLAUDE.md; #864, #877). */}
        <SheetScope.Provider value={false}>
          {blocked.sheet}
          {shown && entry && (
            <EntryPanel
              name={shown.label}
              meta={entry.meta || undefined}
              tagline={entry.tagline || undefined}
              source={entry.source}
              lead={entry.lead || undefined}
              description={entry.description}
              headings={entry.headings}
              picked={shown === picked}
              {...(shown.fit === 'closed' ? { closed: patronClosedEntry(shown.patron, shown.limit, shown.shutTo) } : { onPick: () => pick(shown.patron.id) })}
              onClose={() => setOpenId(null)}
              asSheet
            />
          )}
        </SheetScope.Provider>
      </Dialog>
    </BookType>
  );
}
