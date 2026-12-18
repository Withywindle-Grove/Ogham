// The town's parts on the GM's place card (loop 5b piece F, TC2; spec docs/specs/town-rest.md "Piece F"; tn-3, p2p-3,
// hx-2; page 19 TW1b, approved ap-8; TW12, ap-12; TW1d, ap-21). Under the card's Overview:
//   Places in town: a pack town's own places (one level under it) in the map key's order, each by its numbered name;
//   a town with none lists the setting's services and lodgings, as before. A row: the name, its few words, "Closed
//   today." when closed, and its eye (`town.showPlace`, at once, toast with Undo); the name opens the place's pop-up,
//   in the wide sheet (piece G, `TownPlaceSheet`), where Open today is set. No count (#1133 B, G3): each eye says what players see;
//   Hide all (only while something is shown) hides exactly what is shown, in one write: one log line, one Undo. Eight rows,
//   then "Show all N" (three on a phone); a find field past twenty places. "Still shown from before" (TW1d): entries
//   still shown that are not in the town's own list, as ordinary rows with their eyes, the label only while one is.
//   Things to do: the setting's town activities, a row each; a note folds under its row.
//   Safety and encounters: the fact as built (mc-15), opening its sheet with the checks and the two town switches.
// The sheet's eyes (piece I, TC5): `useTownPartEyes`. Drawn in `GmPlacePage`'s `town` slot.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { Check } from '../modules/expedition/modes.ts';
import { chanceWords } from '../modules/expedition/play.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { couldNotRead, loadPackPlaces, loadReadablePlaceEntry, loadPlaceLines, type GroupPlace, type Place } from '../modules/expedition/placePlay.ts';
import { placeOf, placesInTown, type PackPlace } from '../modules/expedition/placeTree.ts';
import { changedPlace, entryOf, leftoversOf, packTownPlaces, shownOf, thingsToDoOf, townPlaceName, townPlacesOf, type TownPlace, type TownRules } from '../modules/expedition/town.ts';
import { loadShopPlaces, openTownPlace, showTownPlace } from '../modules/expedition/townPlaces.ts';
import { setActiveNight, setOutDay } from '../modules/expedition/townPlay.ts';
import { ACTIVE_NIGHT, flipToastWords, OUT_DAY, type TownSwitches } from '../modules/expedition/townSwitches.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonRow, EyeToggle, ListRow, OpenCard, RowList, SkeletonRows, StackedButton } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import { useOneAtATime } from './useOneAtATime.ts';
import { stockShopOf } from '../modules/requests/stockTable.ts';
import { StockTable } from './StockTable.tsx';
import { TownPlaceSheet, type SheetPlace } from './TownPlaceSheet.tsx';
import { useTownPartEyes } from './useTownPartEyes.ts';
import { whyNotUndone } from './undoWords.ts';
import './GmTownParts.css';

/** Rows before "Show all N" (TW1b, TW12), and on a phone; a find field once a town has more than this many (TW12). */
export const TOWN_ROWS = 8;
export const TOWN_ROWS_PHONE = 3;
export const TOWN_FIND_FROM = 21;

export interface GmTownPartsProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The town (a settlement place). */
  place: Place;
  /** The group's visit there: the first place shown shows the town too, through its description (review finding 2, ruled B). */
  visit: Pick<GroupPlace, 'id' | 'pieces' | 'picture'> | null;
  /** What the setting says about towns (readTown); null: nothing. */
  rules: TownRules | null;
  /** The current mode's checks (Safety and encounters). */
  checks: readonly Check[];
  switches: TownSwitches | null;
  offerSwitches: boolean;
  /** An expedition is under way (the checks come due only then, bq3-2). */
  underWay: boolean;
  phone?: boolean;
  onChanged: () => void;
}

/** The town's list as read: the places and the pack's places (a lodging's inn), or null while it loads; 'failed' if it couldn't. */
type Read = { places: TownPlace[]; pack: readonly PackPlace[] } | 'failed' | null;

/**
 * The town's own list: a pack town's places one level under it (with which are shops, and each one's line), else the
 * setting's services and lodgings. Read again on `tries`.
 */
function useTownList(db: Db, campaignId: string, place: Place, rules: TownRules | null, tries: number): Read {
  const link = place.pack ?? null;
  const [read, setRead] = useState<{ at: string; read: Read } | null>(null);
  const at = `${link?.packId ?? ''}/${link?.entryId ?? ''}#${tries}`;
  useEffect(() => {
    if (!link) return;
    let live = true;
    void (async () => {
      const pack = await loadPackPlaces(db, campaignId);
      const inside = pack ? placesInTown(pack, link.packId, link.entryId) : [];
      const shops = pack && inside.length > 0 ? await loadShopPlaces(db, link.packId) : new Set<string>();
      if (!pack || !shops) return live && setRead({ at, read: 'failed' });
      const lines = inside.length > 0 ? await loadPlaceLines(db, link.packId, inside.map((p) => p.entryId)) : new Map<string, string>();
      if (live) setRead({ at, read: { places: inside.length > 0 ? packTownPlaces(inside, shops, couldNotRead(lines) ? new Map<string, string>() : lines) : townPlacesOf(rules), pack } });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the town's pack place and the try
  }, [db, campaignId, at]);
  if (!link) return { places: townPlacesOf(rules), pack: [] };
  if (!read || read.at !== at) return null;
  const found = read.read;
  // The setting's list follows the campaign's choices as they are now (a town with no places of its own).
  return found && found !== 'failed' && !found.places.some((p) => p.key.startsWith('place:')) ? { places: townPlacesOf(rules), pack: found.pack } : found;
}

/** A pack's place in town made in the campaign (place.fromPack), or why not: null when it is made (or was already). */
async function makePackPlace(db: Db, user: CurrentUser, campaignId: string, packId: string, entry: TownPlace): Promise<{ ok: false; message: string } | null> {
  const found = await loadReadablePlaceEntry(db, packId, entry.key.slice('place:'.length));
  if (!found) return { ok: false, message: `Couldn't read ${townPlaceName(entry)} from its pack. Check your connection and try again.` };
  const made = await runCommand(registry, db, user, placeFromPack, { campaignId, entry: found });
  return made.ok ? null : made;
}

export function GmTownParts({ db, user, campaign, place, visit, rules, checks, switches, offerSwitches, underWay, phone = false, onChanged }: GmTownPartsProps) {
  const show = useToast();
  const [tries, setTries] = useState(0);
  const read = useTownList(db, campaign.id, place, rules, tries);
  // The place opened in the wide sheet (piece G): its row's key, then each place opened inside it.
  const [opened, setOpened] = useState<{ key: string; inside: readonly PackPlace[] } | null>(null);
  const [all, setAll] = useState(false);
  const [find, setFind] = useState('');
  const todo = thingsToDoOf(rules);

  const list = read && read !== 'failed' ? read.places : [];
  const leftovers = read && read !== 'failed' ? leftoversOf(place.town, list, rules) : [];
  const shown = shownOf([...list, ...leftovers], place.town);
  const total = list.length + leftovers.length;
  const packId = place.pack?.packId ?? '';
  const innOf = (p: TownPlace): string => (p.placeId && packId && read && read !== 'failed' ? (placeOf(read.pack, packId, p.placeId)?.name ?? '') : '');
  // The place is shown to the group once a piece of it (or its picture) is; the description is what shows it.
  const townShown = visit === null || visit.pieces.some((p) => p.shown) || visit.picture?.shown === true;
  const description = visit?.pieces.find((p) => p.kind === 'description') ?? null;

  // A shop's stock in its sheet (piece J): a pack's shop or a setting's shop that sells.
  const eyesOf = useTownPartEyes({ db, user, campaignId: campaign.id, town: place, visit, packId, townShown, townDescriptionId: description?.id ?? null, underWay, onChanged });
  const stockOf = (p: TownPlace) => {
    const shop = stockShopOf(p, rules, packId);
    return shop ? <StockTable db={db} user={user} campaignId={campaign.id} shop={shop} townSize={place.settlement?.size ?? null} /> : null;
  };

  // The town's row as the command answered it (FX3-15, #938; #711), and its place's own change (#847). None: nothing to undo.
  const undoNewest = async (type: string, on: ChangeTarget | null, of: TownPlace) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, type, on, changedPlace(of)) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };
  // One change at a time: a second tap before the first lands would be saved from an old copy (and refused).
  const once = useOneAtATime();

  async function toggleShown(entry: TownPlace) {
    const on = !entryOf(place.town, entry).shown;
    // The first place shown in a town players don't see yet shows the town with it, in the same tap; only during an
    // expedition: between them the visit has ended and the database refuses a piece shown on it.
    const withTown = on && underWay && visit !== null && !townShown;
    if (withTown && !description) return show({ text: `Players see ${place.name} once a piece of it is shown: add a Description to the place first.`, error: true });
    const alsoShow = withTown && description ? { visitId: visit.id, pieceId: description.id } : null;
    const done = await once(async () => {
      // A pack's shop shown is made a place of the campaign first (place.fromPack; nothing written when it is made
      // already), so an ask at it is offered and answered from its stock at once (private.shop_offered_to needs the
      // place's row; stories 57, 58). It stays made after an Undo, as a part's eye leaves it (tri-4): only the GM sees it.
      if (on && packId && entry.group === 'shop' && entry.key.startsWith('place:')) {
        const made = await makePackPlace(db, user, campaign.id, packId, entry);
        if (made) return made;
      }
      return runCommand(registry, db, user, showTownPlace, { campaignId: campaign.id, place, entry, shown: on, alsoShow });
    });
    if (!done) return;
    onChanged();
    if (!done.ok) return show({ text: done.message, error: true });
    const name = townPlaceName(entry);
    show({ text: withTown ? `Shown: ${place.name} and ${name}` : `${on ? 'Shown to players' : 'Hidden from players'}: ${name}`, onUndo: () => void undoNewest(showTownPlace.name, done.target ?? null, entry) });
  }

  // Hide all (hx-2): exactly the rows shown, in one write (one log line, one Undo).
  async function hideAll() {
    const [first, ...others] = shown;
    if (!first) return;
    const done = await once(() => runCommand(registry, db, user, showTownPlace, { campaignId: campaign.id, place, entry: first, others, shown: false }));
    if (!done) return;
    onChanged();
    if (!done.ok) return show({ text: done.message, error: true });
    show({ text: `Hidden from players: ${shown.length === 1 ? '1 place' : `${shown.length} places`}`, onUndo: () => void undoNewest(showTownPlace.name, done.target ?? null, first) });
  }

  async function setOpen(entry: TownPlace, open: boolean) {
    if (entryOf(place.town, entry).open === open) return;
    const done = await once(() => runCommand(registry, db, user, openTownPlace, { campaignId: campaign.id, place, entry, open }));
    if (!done) return;
    onChanged();
    if (!done.ok) return show({ text: done.message, error: true });
    show({ text: `${townPlaceName(entry)}: ${open ? 'Open' : 'Closed'}`, onUndo: () => void undoNewest(openTownPlace.name, done.target ?? null, entry) });
  }

  const row = (p: TownPlace) => {
    const name = townPlaceName(p);
    const words = [p.words, innOf(p) ? `at ${innOf(p)}` : ''].filter(Boolean).join(', ');
    const closed = !entryOf(place.town, p).open;
    return (
      <ListRow
        key={p.key}
        title={name}
        sub={
          words || closed ? (
            <>
              {words}
              {closed && <strong className="gm-town__closed">{words ? ' Closed today.' : 'Closed today.'}</strong>}
            </>
          ) : undefined
        }
        openLabel={`Open ${name}`}
        onOpen={() => setOpened({ key: p.key, inside: [] })}
        control={<EyeToggle label={`Shown to players: ${name}`} shown={entryOf(place.town, p).shown} onChange={() => void toggleShown(p)} />}
      />
    );
  };

  // The find field (TW12) past twenty places: by name or map number; with words in it, every match shows.
  const query = list.length >= TOWN_FIND_FROM ? find.trim().toLowerCase() : '';
  const matches = query ? list.filter((p) => townPlaceName(p).toLowerCase().includes(query)) : list;
  const cap = phone ? TOWN_ROWS_PHONE : TOWN_ROWS;
  const rows = all || query || matches.length <= cap ? matches : matches.slice(0, cap);
  const more = matches.length - rows.length;
  const openedPlace = opened ? [...list, ...leftovers].find((p) => p.key === opened.key) : undefined;
  const sheetPath: SheetPlace[] = openedPlace && opened ? [{ kind: 'town', place: openedPlace }, ...opened.inside.map((place): SheetPlace => ({ kind: 'inside', place }))] : [];

  return (
    <>
      <div className="place-page__section gm-town" role="group" aria-label="Places in town">
        <div className="gm-town__head">
          <h3 className="place-page__heading">Places in town</h3>
          {/* No "N of M shown" count: each row's eye says it (#1133 B, G3; Francis, 2026-12-17, the town too). */}
          {read && read !== 'failed' && total > 0 && shown.length > 0 && (
            <span className="place-page__foot-end">
              <StackedButton icon="eye-shut" label="Hide all" aria-label="Hide all places in town" onClick={() => void hideAll()} />
            </span>
          )}
        </div>
        {read === null ? (
          <SkeletonRows rows={3} label="Reading the town's places" />
        ) : read === 'failed' ? (
          <div className="place-page__adds">
            <p className="place-page__hint">Couldn't read the town's places. Check your connection and try again.</p>
            <button type="button" className="button-secondary button-secondary--small" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : total === 0 ? (
          <p className="place-page__hint">The setting lists no shops or lodgings. An adventure's town adds its own.</p>
        ) : (
          <>
            {list.length >= TOWN_FIND_FROM && (
              <input className="field__input gm-town__find" type="search" aria-label="Find a place" placeholder="Find a place" value={find} onChange={(event) => setFind(event.target.value)} />
            )}
            {rows.length > 0 && <RowList dotted>{rows.map(row)}</RowList>}
            {query && matches.length === 0 && <p className="place-page__hint">{`No place in town matches “${find.trim()}”.`}</p>}
            {more > 0 && (
              <p className="place-page__hint gm-town__more">
                {`${more === 1 ? '1 more place' : `${more} more places`}. `}
                <button type="button" className="button-quiet button-quiet--inline" onClick={() => setAll(true)}>
                  {`Show all ${matches.length}`}
                </button>
              </p>
            )}
            {leftovers.length > 0 && (
              <div className="gm-town__before" role="group" aria-label="Still shown from before">
                <h4 className="label">Still shown from before</h4>
                <RowList dotted>{leftovers.map(row)}</RowList>
              </div>
            )}
          </>
        )}
      </div>

      {todo.length > 0 && (
        <div className="place-page__section gm-town" role="group" aria-label="Things to do">
          <h3 className="place-page__heading">Things to do</h3>
          <ul className="gm-town__todo">
            {todo.map((t) => (
              <li key={t.id} className="gm-town__todo-row">
                {t.note ? (
                  <details>
                    <summary className="gm-town__todo-name">
                      <span>{t.name}</span>
                      <span className="gm-town__chevron" aria-hidden="true">
                        <Icon name="chevron" size={20} />
                      </span>
                    </summary>
                    <p className="place-page__hint gm-town__todo-note">{t.note}</p>
                  </details>
                ) : (
                  <p className="gm-town__todo-name">{t.name}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <SafetyAndEncounters db={db} user={user} campaign={campaign} place={place} checks={checks} switches={switches} offerSwitches={offerSwitches} underWay={underWay} onChanged={onChanged} />

      {openedPlace && opened && (
        <TownPlaceSheet
          db={db}
          campaignId={campaign.id}
          townName={place.name}
          packId={packId}
          packPlaces={read && read !== 'failed' ? read.pack : []}
          path={sheetPath}
          open={entryOf(place.town, openedPlace).open}
          onOpenToday={(open) => void setOpen(openedPlace, open)}
          inn={innOf(openedPlace)}
          onInside={(inner) => setOpened({ ...opened, inside: [...opened.inside, inner] })}
          stock={stockOf(openedPlace)}
          eyes={eyesOf(openedPlace)}
          onBack={() => setOpened({ ...opened, inside: opened.inside.slice(0, -1) })}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}

/**
 * Safety and encounters (mc-15; December piece 2c), as built: one fact that opens its sheet, with the current mode's
 * checks and the two town switches (sw-2: a second way in to the strip's ⋯ state), each change logged with Undo. Drawn
 * on the GM's place card.
 */
function SafetyAndEncounters({
  db,
  user,
  campaign,
  place,
  checks,
  switches,
  offerSwitches,
  underWay,
  onChanged,
}: Pick<GmTownPartsProps, 'db' | 'user' | 'campaign' | 'place' | 'checks' | 'switches' | 'offerSwitches' | 'underWay' | 'onChanged'>) {
  const show = useToast();
  const [sheet, setSheet] = useState(false);
  const uses = (which: 'outDay' | 'activeNight') => checks.some((c) => c.onlyWhen === which);
  const offered = (['outDay', 'activeNight'] as const).filter((w) => offerSwitches && (uses(w) || switches?.[w]));
  if (checks.length === 0 && offered.length === 0) return null;

  async function flip(which: keyof TownSwitches, on: boolean) {
    const command = which === 'outDay' ? setOutDay : setActiveNight;
    const done = await runCommand(registry, db, user, command, { campaignId: campaign.id, on });
    onChanged();
    if (!done.ok) return show({ text: done.message, error: true });
    show({
      text: flipToastWords(switches, which, on),
      onUndo: () =>
        // The campaign's own row, as the flip answered it (FX3-15, #938): its two switches are fields of it.
        void (done.target ? undoLatest(registry, db, user, campaign.id, command.name, done.target) : Promise.resolve({ kind: 'nothing' as const })).then((result) => {
          onChanged();
          const notUndone = whyNotUndone(result);
          if (notUndone) show({ text: notUndone, error: true });
        }),
    });
  }

  const words = safetyWords(place, offered, switches);
  return (
    <>
      <OpenCard title="Safety and encounters" summary={words} label={`Safety and encounters: ${words}`} onOpen={() => setSheet(true)} />
      {sheet && (
        <Dialog wide label="Safety and encounters" onClose={() => setSheet(false)}>
          <div className="gm-town__sheet">
            <h4 className="label">Encounters</h4>
            {checks.length > 0 && (
              <ul className="gm-town__checks">
                {checks.map((c) => (
                  <li key={c.id}>{`${c.name}, ${c.byTerrain ? 'by terrain' : chanceWords(c.chance)}${c.onlyWhen === 'outDay' ? `, only while ${OUT_DAY}` : c.onlyWhen === 'activeNight' ? `, only while ${ACTIVE_NIGHT}` : ''}`}</li>
                ))}
              </ul>
            )}
            {!underWay && checks.length > 0 && <p className="place-page__hint">They come due only during an expedition.</p>}
            {offered.map((w) => (
              <div key={w} className="gm-town__switch">
                <span className="gm-town__switch-name">{w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}</span>
                <ButtonRow<'off' | 'on'>
                  label={w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'on', label: 'On' },
                  ]}
                  value={switches?.[w] ? 'on' : 'off'}
                  onChange={(v) => {
                    if ((v === 'on') !== !!switches?.[w]) void flip(w, v === 'on');
                  }}
                />
              </div>
            ))}
            <p className="place-page__hint">Each change is logged, with Undo.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** The Safety and encounters fact's line (mc-15): Safe or Hostile when the GM set it, then each switch offered, On or Off. */
function safetyWords(place: Place, offered: readonly (keyof TownSwitches)[], switches: TownSwitches | null): string {
  const safety = place.safety === 'hostile' ? 'Hostile' : place.safety === 'safe' ? 'Safe' : '';
  const flips = offered.map((w) => `${w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}: ${switches?.[w] ? 'On' : 'Off'}`);
  return [safety, ...flips].filter(Boolean).join('. ') || 'The checks in town';
}
