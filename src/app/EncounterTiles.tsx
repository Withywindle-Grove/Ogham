// The waiting encounter as a tile on the GM's place page (F-059, Francis 17 Dec 2026; spec docs/specs/notices-for-the-gm.md,
// "The waiting encounter tile"; #1362; frames 92-12, 92-12b, 92-13, 92-14, 92-P6, approved 2026-12-18). While an
// encounter waits, its whole card (the same card as the Urgent pop-up's, drawn by its source) is an outlined tile the
// place card's full width, right under the title row; two waiting are two tiles, oldest first (⚑ 15). It stays behind
// the "!": one card in one place (nfg-b1), so while the Urgent pop-up is open it holds the card and no tile is drawn,
// and closed unanswered the card comes back. With nothing waiting there is no tile and the place text moves up (92-14).
// A split party's second place page draws none (the one page that hosts, as the panel did).
import { urgencyOf } from '../modules/expedition/waitingModel.ts';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { CardHost, useWaitingPanel } from './sceneWaiting.tsx';
import './WaitingForYou.css';
import './EncounterTiles.css';

/**
 * The ids the tiles draw, in order (oldest first): the live encounters (no stub), none while the pop-up of their
 * urgency (the "!") is open, since it holds their cards then. The sources list their cards newest first.
 */
export function tileIds(all: readonly { id: string; kind: string; stub?: boolean }[], popup: 'notices' | 'urgent' | null): string[] {
  if (popup === urgencyOf('encounter')) return [];
  return all
    .filter((i) => i.kind === 'encounter' && !i.stub)
    .map((i) => i.id)
    .reverse();
}

/** The place page's encounter tiles: nothing without a provider, on a page that doesn't host, or with none waiting. */
export function EncounterTiles() {
  const panel = useWaitingPanel();
  if (!panel?.hosting) return null;
  const ids = tileIds(panel.all, panel.popup);
  if (ids.length === 0) return null;
  return (
    <TileGrid className="encounter-tiles">
      {ids.map((id) => (
        <Tile key={id} look="outlined" cols={4} phone="full" className="encounter-tile">
          <CardHost id={id} />
        </Tile>
      ))}
    </TileGrid>
  );
}
