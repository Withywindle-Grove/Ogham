// Another character's summary (scene-build SB17 "Summary"; #1692; page 97, 97-P18 and 97-Q9, approved 2026-12-21; the
// phone by Claude): what a player's tap on a circle of the marching order opens. Portrait, name, level and class, the
// caller's banner, hit points where the campaign shows them, the one speed that counts now, and the status rings. All of it
// is already open to a player (03): hit points follow `showHp`, statuses come from the reader's own book. The GM's own
// Scene keeps the overview (`CharacterOverview`), which holds + Status.
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { bonusWords } from '../modules/characters/hp.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { loadSpeed } from '../modules/inventory/encumbrance.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { Portrait } from './Portrait.tsx';
import { CharacterStatuses, type StatusBook } from './Statuses.tsx';
import { useCarriedLoad } from './useCarriedLoad.ts';
import './CharacterSummary.css';

export function CharacterSummary({
  db,
  user,
  character,
  initials,
  isCaller,
  setting,
  showHp,
  bonus,
  book,
  refresh,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: Marcher;
  /** The letters its circle shows with no portrait. */
  initials: string;
  isCaller: boolean;
  setting: CampaignSetting | null;
  /** Whether this viewer may see the character's hit points. */
  showHp: boolean;
  /** Bonus hit points held now. */
  bonus: number;
  book: StatusBook | null | 'error';
  refresh: number;
  onChanged: () => void;
  onClose: () => void;
}) {
  const carried = useCarriedLoad(db, character.campaignId, character.id, setting?.encumbrance ?? null, refresh);
  const speed = carried && carried !== 'error' ? loadSpeed(carried.load) : null;
  const className = character.classRef ? (entryByRef(setting?.all, 'class', character.classRef)?.name ?? null) : null;
  const hp = showHp && (character.hpCurrent !== null || character.hpMax !== null);
  const hasStatuses = book !== null && book !== 'error' && book.statuses.some((s) => s.actorId === character.id);
  const head = (
    <div className="summary__head">
      <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId ?? null} name={character.name} initials={initials} size="head" />
      <div className="summary__who">
        <h2 className="summary__name">{character.name}</h2>
        <p className="summary__class">{['Level', character.level, className].filter((part) => part !== null).join(' ')}</p>
      </div>
      {isCaller && (
        <span className="summary__caller" role="img" aria-label="Caller">
          <Icon name="knight-banner" size={48} />
        </span>
      )}
    </div>
  );
  return (
    <SheetScope.Provider value>
      <Dialog label={character.name} headRow={head} onClose={onClose}>
        <div className="summary">
          {(hp || speed) && (
            <div className="summary__figures">
              {hp && (
                <p className="summary__box">
                  <span className="summary__label">Hit points</span>
                  <span className="summary__value">
                    <b className="summary__figure">{character.hpCurrent ?? '—'}</b>
                    {character.hpMax !== null && ` of ${character.hpMax}`}
                  </span>
                  {bonus > 0 && <span className="summary__more">{bonusWords(bonus)}</span>}
                </p>
              )}
              {speed && (
                <p className="summary__box">
                  <span className="summary__label">Movement</span>
                  {speed.speed === null ? (
                    <span className="summary__more">{speed.why}</span>
                  ) : (
                    <span className="summary__value">
                      <b className="summary__figure">{speed.unit === 'ft' ? `${speed.speed}′` : speed.speed}</b>
                      {speed.unit && speed.unit !== 'ft' && ` ${speed.unit}`}
                    </span>
                  )}
                </p>
              )}
            </div>
          )}
          {book === 'error' && (
            <p className="form-error" role="alert">
              Couldn't load the statuses. Check your connection and try again.
            </p>
          )}
          {hasStatuses && (
            <div className="summary__box">
              {/* A ring's sheet opens over this one and keeps its own form, the card, on a phone too. */}
              <SheetScope.Provider value={false}>
                <CharacterStatuses db={db} user={user} book={book} character={character} onChanged={onChanged} rings inView={Infinity} crowded="big" />
              </SheetScope.Provider>
            </div>
          )}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
