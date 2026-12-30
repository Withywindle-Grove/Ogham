// The new Player tab's right, under Saves (#1837; docs/specs/player-tab.md, "The right"; page 99, 99-P3 to P7, P32, P33,
// Q3, Q4, Q19, approved 2026-12-22): what is intrinsic.
//   - The star line and the pinned half tiles, two across; with nothing pinned, neither (`pinnedAtRight`).
//   - The pinned details are drawn from here into the left's foot (`details`; Francis, 29 Dec 2026): their tap opens the
//     Details book, held here.
//   - Character, Domain, Rules. One open at a time, its three tiles under the row; a second tap closes it.
//   - A tile not built yet, or with nothing behind it, looks unavailable and says why on its tap.
// Skills and Abilities open one book each (#1838; `PinnableBook`), Details its own (#1839; `DetailsBook`) and Reference its
// own (#1840; `ReferenceBook`), a pinned one's tile at its page.
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { PinnableAbility } from '../../modules/characters/pinPlaces.ts';
import type { Pin, PinKind } from '../../modules/characters/playState.ts';
import { living, loadCarriers, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { denominationsOf, metalHeld } from '../../modules/inventory/coinWords.ts';
import { loadPurse, type Coins } from '../../modules/inventory/purse.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { checkSaid } from '../../ui/CheckFigure.tsx';
import { DieGlyph } from '../../ui/dice.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { OpenTiles } from '../../ui/OpenTiles.tsx';
import { RaisedTile, RaisedTiles, type TileMeaning } from '../../ui/RaisedTile.tsx';
import { StarLine } from '../../ui/StarLine.tsx';
import type { SheetParts } from '../CharacterSheet.tsx';
import { PlayerNotesSheet } from '../player/PlayerNotesSheet.tsx';
import { PursePopUp } from '../PursePopUp.tsx';
import { DetailsBook } from './DetailsBook.tsx';
import { PinnableBook } from './PinnableBook.tsx';
import { atTimesWords, PinnedCheck } from './PinnedCheck.tsx';
import { pinnedAtRight, pinnedDetails, type BookPlace, type PinnedTile } from './pinnedAtRight.ts';
import { ReferenceBook, referenceOf, sectionPin } from './ReferenceBook.tsx';
import './PlayerPageRight.css';

/** What the Player screen gives the right, beside the sheet's own parts. */
export type RightData = {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  character: { id: string; name: string; ownerUserId: string | null; level: number };
  pins: readonly Pin[];
  /** The abilities with uses and the acts with their own button: pinned, they stand at the left (#1835). */
  acts: readonly PinnableAbility[];
  setting: CampaignSetting | null;
  /** The star that pins a thing by its kind and key, or takes its pin off; its name is said with it. None before the play state is read. */
  star: (kind: PinKind, key: string, name: string) => ReactNode;
  /** The character has a Magic tab. */
  magic: boolean;
  onOpenMagic: () => void;
  /** The person is the campaign's GM. */
  gm: boolean;
  /** The GM reads this page as its player's (the GM's view). */
  asPlayer: boolean;
  /** Coin moved: the page reads what it shows of it again. */
  onCoinChanged: () => void;
};

/** Where the right, or the pinned details, stand in the page. */
export function RightPlace({ place }: { place: Ref<HTMLDivElement> }) {
  return <div className="player__slot" ref={place} />;
}

type TileIcon = ComponentProps<typeof Icon>['name'];
type Group = 'character' | 'domain' | 'rules';
type Sheet = BookPlace | 'purse' | 'notes' | { rule: string | null } | { detail: string | null };

/** `place` is where the page has it, `details` where it has the pinned details (each a `RightPlace`). What is open is held here, over it: turning a tablet moves the place. */
export function PlayerPageRight({ place, details: detailsPlace, data, parts, fullSheet }: { place: HTMLElement | null; details: HTMLElement | null; data: RightData; parts: SheetParts; fullSheet: ReactNode }) {
  const { db, user, campaignId, character, setting } = data;
  const [group, setGroup] = useState<Group | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const blocked = useBlockedSheet();
  // The GM's view shows the player's own page (pg32-3): a section the pack keeps for the GM is never here.
  const chapters = useMemo(() => (setting ? referenceOf(setting) : []), [setting]);
  const rules = useMemo(() => new Map(chapters.flatMap((c) => c.packs.flatMap((p) => p.sections)).map((s) => [sectionPin(s), s.title])), [chapters]);
  const details = parts.detailPages();
  const pinned = pinnedAtRight(data.pins, parts, data.acts, rules);
  const atLeft = pinnedDetails(data.pins, details);
  const close = () => setSheet(null);
  // The Purse tile has the metal of the largest coin held (std-27). Not on the campaign store (the GM's view): read as Domain opens.
  const [readPurse, setReadPurse] = useState<Coins | null>(null);
  const toRead = parts.purse === undefined && group === 'domain' && sheet === null;
  useEffect(() => {
    if (!toRead) return;
    let live = true;
    void loadPurse(db, campaignId, character.id).then((coins) => live && setReadPurse(coins), () => undefined);
    return () => {
      live = false;
    };
  }, [toRead, db, campaignId, character.id]);
  const metal = metalHeld(denominationsOf(setting?.rulesSets ?? []), parts.purse ?? readPurse);

  const parent = (which: Group, word: string, icon: ReactNode, tone: TileMeaning) => (
    <RaisedTile icon={icon} tone={tone} word={word} open={group === which} onClick={() => setGroup(group === which ? null : which)} />
  );
  const tile = (tone: TileMeaning | 'muted', word: string, icon: TileIcon, open: () => void, why?: string) => (
    <RaisedTile icon={<Icon name={icon} />} tone={why === undefined ? tone : 'muted'} word={word} unavailable={why !== undefined} onClick={why === undefined ? open : () => blocked.explain(word, why)} />
  );
  const soon = (word: string, icon: TileIcon) => tile('land', word, icon, () => undefined, 'Not built yet.');

  function openNotes() {
    if (data.asPlayer && !character.ownerUserId) blocked.explain('Notes', `No player has ${character.name}.`);
    else setSheet('notes');
  }

  const tiles = (shownTiles: PinnedTile[]) =>
    shownTiles.map((p) => (
      <button
        key={p.key}
        type="button"
        className={`tile-surface pinned-tile${p.check ? ' pinned-tile--check' : ''}`}
        aria-label={[p.name, ...(p.check ? [checkSaid(p.check.shown, p.check.chance), ...atTimesWords(p.check)] : [p.words])].filter(Boolean).join(', ')}
        onClick={() => {
          if (typeof p.open === 'function') p.open();
          else setSheet(p.open ?? { detail: null });
        }}
      >
        {p.check ? (
          <PinnedCheck name={p.name} check={p.check} />
        ) : (
          <span>
            {p.name}
            {p.words && <span className="pinned-tile__words">{p.words}</span>}
          </span>
        )}
      </button>
    ));

  const shown = (
    <>
      {pinned.length > 0 && (
        <>
          <StarLine label="Pinned" />
          <div className="pinned-tiles">{tiles(pinned)}</div>
        </>
      )}
      <div className="page-groups">
        <RaisedTiles>
          {parent('character', 'Character', <Icon name="queen-crown" />, 'people')}
          {parent('domain', 'Domain', <Icon name="tower-flag" />, 'land')}
          {parent('rules', 'Rules', <DieGlyph die={20} />, 'rules')}
        </RaisedTiles>
        {group === 'character' && (
          <OpenTiles key={group} label="Character">
            {tile('people', 'Skills', 'bullseye', () => setSheet({ book: 'skills', at: null }))}
            {tile('people', 'Abilities', 'heraldic-sun', () => setSheet({ book: 'abilities', at: null }))}
            {tile('people', 'Details', 'scroll-unfurled', () => setSheet({ detail: null }))}
          </OpenTiles>
        )}
        {group === 'domain' && (
          <OpenTiles key={group} label="Domain">
            {tile(metal ? `coin-${metal}` : 'muted', 'Purse', 'two-coins', () => setSheet('purse'))}
            {soon('Retinue', 'rally-the-troops')}
            {soon('Strongholds', 'medieval-gate')}
          </OpenTiles>
        )}
        {group === 'rules' && (
          <OpenTiles key={group} label="Rules">
            {tile('rules', 'Notes', 'quill-ink', openNotes)}
            {tile('rules', 'Reference', 'open-book-full', () => setSheet({ rule: null }), chapters.length === 0 ? 'This setting has no rules marked for it.' : undefined)}
            {tile('rules', 'Magic', 'magic', data.onOpenMagic, data.magic ? undefined : `${character.name} has no magic.`)}
          </OpenTiles>
        )}
      </div>
    </>
  );
  return (
    <>
      {place && createPortal(shown, place)}
      {detailsPlace &&
        atLeft.length > 0 &&
        createPortal(
          <section className="pinned-tiles" aria-label="Pinned details">
            {tiles(atLeft)}
          </section>,
          detailsPlace,
        )}
      {/* The hosted sheet's section, hidden: it opens the GM's Move points pop-up. */}
      <div hidden>{fullSheet}</div>
      {sheet !== null && typeof sheet === 'object' && 'book' in sheet && (
        <PinnableBook
          label={sheet.book === 'skills' ? 'Skills' : 'Abilities'}
          pages={parts.books[sheet.book]}
          at={sheet.at}
          star={({ kind, pinKeys, name }) => data.star(kind, pinKeys.find((key) => data.pins.some((p) => p.kind === kind && p.key === key)) ?? pinKeys[0], name)}
          onClose={close}
        />
      )}
      {sheet !== null && typeof sheet === 'object' && 'detail' in sheet && (
        <DetailsBook db={db} campaignId={campaignId} setting={setting} pages={details} level={character.level} at={sheet.detail} star={(key, name) => data.star('detail', key, name)} onClose={close} />
      )}
      {sheet === 'purse' && <PagePurse data={data} onClose={close} />}
      {sheet === 'notes' && <PlayerNotesSheet db={db} user={user} campaignId={campaignId} reads={data.asPlayer ? character.ownerUserId : null} onClose={close} />}
      {sheet !== null && typeof sheet === 'object' && 'rule' in sheet && setting && chapters.length > 0 && (
        <ReferenceBook db={db} campaignId={campaignId} setting={setting} chapters={chapters} whole={parts.wholeEntry} level={character.level} at={sheet.rule} star={(key, name) => data.star('reference', key, name)} onClose={close} />
      )}
      {blocked.sheet}
    </>
  );
}

/** The Purse tile's pop-up: the Purse (`PursePopUp`), on the coin read at the tap. */
function PagePurse({ data: { db, user, campaignId, character, setting, gm, onCoinChanged }, onClose }: { data: RightData; onClose: () => void }) {
  const [version, setVersion] = useState(0);
  const [read, setRead] = useState<{ carriers: NamedCarrier[]; coins: Coins } | 'failed' | null>(null);
  useEffect(() => {
    let current = true;
    Promise.all([loadCarriers(db, campaignId), loadPurse(db, campaignId, character.id)]).then(
      // Every character has a purse, so no answer is one that couldn't be read, never an empty one (cs-22).
      ([carriers, coins]) => current && setRead(carriers && coins ? { carriers, coins } : 'failed'),
      () => current && setRead('failed'),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, character.id, version]);
  if (read === null) return null;
  const carrier = read === 'failed' ? undefined : read.carriers.find((c) => c.actorId === character.id);
  if (read === 'failed' || !carrier) {
    return (
      <Dialog label="Purse" onClose={onClose}>
        <p role="alert">Couldn’t load the purse. Check your connection and try again.</p>
      </Dialog>
    );
  }
  return (
    <PursePopUp
      db={db}
      user={user}
      carrier={carrier}
      recipients={living(read.carriers).filter((c) => c !== carrier)}
      denominations={denominationsOf(setting?.rulesSets ?? [])}
      coins={read.coins}
      gm={gm && carrier.ownerUserId !== user.id}
      onClose={onClose}
      onChanged={() => {
        setVersion((v) => v + 1);
        onCoinChanged();
      }}
    />
  );
}
