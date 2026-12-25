// The players' Scene's "Light which?" (scene-build SB17 "Light"; #1692; page 97, 97-P9, approved 2026-12-21): what the
// Light tile opens while the player's own light isn't lit. Each source is a box of its own with what it takes under its
// name; a light spell ready now shows its castings. The Player tab and the "!" keep page 91's pop-up (`LightRingHost`):
// `LightPopUp` draws the one the light was asked from.
import { useEffect } from 'react';
import { Dialog } from '../../ui/Dialog.tsx';
import { Embers } from '../../ui/Embers.tsx';
import { Icon, StatusIcon } from '../../ui/icons.tsx';
import { ListRow, RowList, SkeletonRows } from '../../ui/parts.tsx';
import { castWays, LightRingHost, ringGoneWords, ringSheetOf, type CharacterLightView, type LightCast, type LightWay } from '../LightSection.tsx';
import './SceneLightSheet.css';

/** What a way takes, under its name: "At will", or nothing, for a spell, whose castings stand at the row's right. */
const costOf = (way: LightWay): string => (way.cast ? (way.cast.castings ? '' : 'At will') : way.refill ? `Uses one refill (${way.refill.left} left)` : (way.cost ?? ''));

/** The sheet. A row closes it and acts at once; the act's toast carries its Undo. */
export function SceneLightSheet({ view, casts, onClose }: { view: CharacterLightView; casts: readonly LightCast[]; onClose: () => void }) {
  const sheet = ringSheetOf(view, casts);
  // Lit meanwhile, from another device: there is nothing left to choose.
  const lit = !!sheet && sheet.lit !== null;
  useEffect(() => {
    if (lit) onClose();
  }, [lit, onClose]);
  if (lit) return null;
  if (view.light === undefined || view.light === 'error') {
    return (
      <Dialog label="Light which?" largeTitle onClose={onClose}>
        {view.light === undefined ? (
          <SkeletonRows rows={3} label="Loading your lights" />
        ) : (
          <>
            <p className="form-error" role="alert">
              {ringGoneWords(view)}
            </p>
            <button type="button" className="button-secondary scene-light__retry" onClick={view.reload}>
              Try again
            </button>
          </>
        )}
      </Dialog>
    );
  }
  // With no light in the pack the light has no block, and a spell is still a way.
  const ways = sheet?.ways ?? castWays(casts);
  if (ways.length === 0) {
    return (
      <Dialog label="Nothing to light" largeTitle onClose={onClose}>
        <p className="scene-light__none">{sheet ? 'No refills, and nothing else to light.' : 'No light in your pack.'}</p>
      </Dialog>
    );
  }
  return (
    <Dialog label="Light which?" largeTitle onClose={onClose}>
      <div className="scene-light">
        <RowList label="Ways to light">
          {ways.map((way) => {
            const words = `${way.cast ? 'Cast' : 'Light'} ${way.name}`;
            const castings = way.cast?.castings;
            return (
              <ListRow
                key={way.key}
                icon={way.cast ? <Icon name="heraldic-sun" size={24} /> : <StatusIcon name="flame" size={24} />}
                title={words}
                sub={costOf(way) || undefined}
                value={castings ? <Embers {...castings} size="large" /> : undefined}
                {...(castings ? { openLabel: `${words}, ${castings.left} of ${castings.left + castings.spent} left` } : {})}
                chevron={false}
                onOpen={() => {
                  onClose();
                  void way.run();
                }}
              />
            );
          })}
        </RowList>
      </div>
    </Dialog>
  );
}

/** The light's pop-up where the Player screen reads its light, in the form of the place it was asked from. */
export function LightPopUp({ view, casts = [] }: { view: CharacterLightView; casts?: readonly LightCast[] }) {
  const ring = view.ring;
  if (ring?.open && ring.from === 'scene') return <SceneLightSheet view={view} casts={casts} onClose={ring.close} />;
  return <LightRingHost view={view} casts={casts} />;
}
