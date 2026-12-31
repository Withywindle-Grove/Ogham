import { useEffect, useId, useState, type ChangeEvent, type CSSProperties } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Icon } from '../ui/icons.tsx';
import { assetPath, fileLinks, largePath } from '../core/files.ts';
import { sigilLetter } from '../core/myCampaigns.ts';
import type { Db } from '../core/supabase.ts';
import { PhotoError, shrinkImage, shrinkPortrait } from './image.ts';
import './Portrait.css';
import { useErrorToast } from '../ui/ToastHost.tsx';

/** `head`: the Player screen's head, 64 px (dec-13 C2, frame P1: "a larger portrait"). */
export type Size = 'small' | 'medium' | 'head' | 'large';

/** A round picture (a character's portrait or a campaign's sigil), or the name's first letter when there's none (or while it loads). */
export function Portrait({
  db,
  campaignId,
  assetId,
  name,
  size = 'medium',
  previewUrl,
  initials,
  opensLarge = false,
}: {
  db: Db;
  campaignId: string;
  assetId: string | null;
  name: string;
  size?: Size;
  /** A picture chosen on this device but not uploaded yet. */
  previewUrl?: string | null;
  /** The letters shown with no picture, in place of the name's first letter (the party circle's clashing initials, mc-5). */
  initials?: string;
  /** The Portrait pop-up's: the picture's larger copy, where it has one; and the circle is told that picture's own size,
   *  which the pop-up never draws it larger than. */
  opensLarge?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  // The picture's small file, for a larger copy whose link no longer opens (removed on another device).
  const [small, setSmall] = useState<string | null>(null);
  // The shorter side of the picture itself, for `opensLarge` (Portrait.css).
  const [own, setOwn] = useState<number | null>(null);
  const path = assetId ? assetPath(campaignId, assetId) : null;
  const large = assetId && opensLarge ? largePath(campaignId, assetId) : null;

  useEffect(() => {
    if (!path) return;
    let current = true;
    // A portrait set before the larger copy was kept, or from a small picture, has none: the picture itself stands.
    fileLinks(db, large ? [large, path] : [path]).then(
      (links) => {
        if (!current) return;
        setUrl((large && links.get(large)) ?? links.get(path) ?? null);
        setSmall(links.get(path) ?? null);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, path, large]);

  const shown = previewUrl ?? (path ? url : null);
  return (
    <span className={`portrait portrait--${size}`} style={shown && own ? ({ '--portrait-own': `${own}px` } as CSSProperties) : undefined} aria-hidden="true">
      {shown ? <img className="portrait__img" src={shown} alt="" draggable={false} onLoad={opensLarge ? ({ currentTarget: { naturalWidth, naturalHeight } }) => setOwn(Math.min(naturalWidth, naturalHeight)) : undefined} onError={opensLarge && !previewUrl && small && small !== url ? () => setUrl(small) : undefined} /> : (initials ?? sigilLetter(name))}
    </span>
  );
}

/** A picture chosen for upload: the shrunk file, its larger copy where the picture is larger, and a preview link (or a
 *  request to remove the current one). A campaign's sigil keeps the shrunk file alone. */
export type PortraitChoice = { blob: Blob; large: Blob | null; previewUrl: string } | 'remove' | null;

// "Add a portrait (optional)": the design's dashed box; once chosen, a preview with Change and Remove.
// Also used for the campaign's sigil.
export function PortraitPicker({
  db,
  campaignId,
  name,
  currentAssetId,
  choice,
  onChoice,
  noun = 'portrait',
  asButton = false,
  opensLarge = false,
}: {
  db: Db;
  campaignId: string;
  name: string;
  currentAssetId: string | null;
  choice: PortraitChoice;
  onChoice: (choice: PortraitChoice) => void;
  noun?: 'portrait' | 'sigil';
  /** Creation's Who they are (106-3): with no picture, a round button beside Roll for a name, in place of the dashed box. */
  asButton?: boolean;
  /** The Portrait pop-up's: it shows the larger copy. */
  opensLarge?: boolean;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const setError = useErrorToast();
  const blocked = useBlockedSheet();

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { image, large } = noun === 'portrait' ? await shrinkPortrait(file) : { image: await shrinkImage(file), large: null };
      onChoice({ blob: image, large, previewUrl: URL.createObjectURL(large ?? image) });
    } catch (problem) {
      setError(problem instanceof PhotoError ? problem.message : "Couldn't read that picture. Try a JPEG or PNG.");
    } finally {
      setBusy(false);
    }
  }

  const hasPicture = choice !== 'remove' && (choice !== null || currentAssetId !== null);
  const input = (
    <input id={id} className="portrait-picker__file" type="file" accept="image/*" onChange={(e) => (busy ? blocked.explain('Still preparing', 'The last picture is still being prepared. Pick this one again in a moment.') : void choose(e))} />
  );

  return (
    <div className="portrait-picker">
      {blocked.sheet}
      {hasPicture ? (
        <div className="portrait-picker__chosen">
          <Portrait
            db={db}
            campaignId={campaignId}
            assetId={choice === null ? currentAssetId : null}
            name={name || '?'}
            size="large"
            opensLarge={opensLarge}
            previewUrl={choice ? choice.previewUrl : null}
          />
          {/* Change and Remove side by side: one height and one size of words (p2p-16, 2026-11-18), both the small
              secondary button, as neither is the screen's main action (fl-1). */}
          <span className="portrait-picker__actions">
            <label htmlFor={id} className="button-secondary button-secondary--small portrait-picker__change">
              {busy ? 'Preparing…' : `Change ${noun}`}
            </label>
            {input}
            <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={() => onChoice('remove')}>
              Remove {noun}
            </button>
          </span>
        </div>
      ) : (
        <>
          <label htmlFor={id} className={asButton ? 'button-secondary name-roll__button portrait-picker__button' : 'portrait-picker__add'}>
            {asButton && <Icon name="plus" size={20} />}
            {busy ? 'Preparing the picture…' : `Add a ${noun}${asButton ? '' : ' (optional)'}`}
          </label>
          {input}
        </>
      )}
    </div>
  );
}
