// "Whose pack": the GM's row over the packs (Players, Inventory), the Party Stash first, then each character (ruled
// 2026-10-24). The one shown is pressed.
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import './PackScreen.css';

/** `showing` and `onShow`: a character's id, or null for the Party Stash. */
export function WhoseRow({ carriers, showing, onShow }: { carriers: readonly NamedCarrier[]; showing: string | null; onShow: (actorId: string | null) => void }) {
  return (
    <div className="pack__actions pack__whose" role="group" aria-label="Whose pack">
      {[...carriers.filter((c) => c.locationId !== null), ...carriers.filter((c) => c.locationId === null)].map((c) => (
        <button key={c.actorId ?? c.locationId} type="button" className="button-secondary" aria-pressed={(c.actorId ?? null) === showing} onClick={() => onShow(c.actorId)}>
          {c.name}
        </button>
      ))}
    </div>
  );
}
