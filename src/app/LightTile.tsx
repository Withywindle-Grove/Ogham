// The Light tile (GP5 #1389; pp93-1, gpp-12; frames 93-21, 93-21b, 93-21d, 93-21bd, 93-21p, 93-21pb and 93-22,
// approved by Francis 2026-12-18; phone 93-P8 by Claude): beside the Caller on the GM's place page, a flame centred in
// a ring with no words. Lit (anyone in the page's group carries a lit light): the amber glow, `--light-glow`. Dark (no
// one does, in the dark by the Scene's rule): the no-light colours (`--info`, `--info-1`, `--info-2`) with an outline
// flame. Quiet (nothing lit in daylight; gpp-18): the plain tile, the ring and an outline flame muted. Its spoken name says the
// state. A tap opens a centred pop-up, "Lights in the party" or "No light in the party", a row per light: its name, its
// carrier, and its turns left in the Pack tab's small ring, "Last turn" with the warning sign, or out, burnt out. Under the rows, the old
// Light pop-up's facts (gpp-12): what the dark means, and the light types' rules. While the move's read is out, the
// dashed waiting tag. Its words and rows: `lightTileOf` (sceneTop.ts, seam 4), from what the time strip offers.
import { useState } from 'react';
import { lightTileOf } from '../modules/expedition/sceneTop.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { StatusIcon } from '../ui/icons.tsx';
import { SyncTag, WarningSign } from '../ui/parts.tsx';
import { StatusRingMark } from '../ui/StatusRing.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import { useSceneLight } from './sceneLight.tsx';
import './LightTile.css';

/** The flame inside the tile's ring, as the frame draws it (the drawing about 40 px tall in the 96 px ring). */
const FLAME = 64;

export function LightTile({ group }: { group: number }) {
  const light = useSceneLight();
  const [open, setOpen] = useState(false);
  const shown = light?.groups.find((g) => g.group === group);
  if (!light || !shown) return null;
  const tile = lightTileOf(shown, light.stepWord);
  return (
    <>
      <Tile cols={2} phone="full" flush className={`light-tile light-tile--${tile.state}`}>
        <button type="button" className="light-tile__button" aria-label={tile.label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <span className="light-tile__ring" aria-hidden="true">
            <StatusIcon name="flame" size={FLAME} />
          </span>
        </button>
        {light.waiting && (
          <span className="light-tile__waiting">
            <SyncTag waiting />
          </span>
        )}
      </Tile>
      {open && (
        <Dialog label={tile.title} onClose={() => setOpen(false)}>
          {tile.rows.length > 0 && (
            <ul className="light-tile__rows">
              {tile.rows.map((row, at) => (
                <li key={`${row.carrier}-${at}`} className={row.lit ? 'light-tile__row' : 'light-tile__row light-tile__row--out'}>
                  <StatusRingMark name={row.name} icon="flame" tone={row.lit ? 'light' : undefined} fraction={row.fraction} endless={row.endless} />
                  <span className="light-tile__words">
                    <span className="light-tile__name">{row.name}</span>
                    <span className="light-tile__line">
                      {row.carrier ? `${row.carrier}, ` : ''}
                      {row.last ? (
                        <span className="light-tile__last">
                          <WarningSign /> {row.words}
                        </span>
                      ) : (
                        row.words
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {tile.dark && (
            <p className="book-line">
              <span className="book-label">No light.</span> {tile.dark}
            </p>
          )}
          {light.rules.map((r) => (
            <p key={r.label} className="book-line">
              <span className="book-label">{r.label}</span>
              <LinkedNote text={r.text} home={r.home} links={light.links} />
            </p>
          ))}
        </Dialog>
      )}
    </>
  );
}
