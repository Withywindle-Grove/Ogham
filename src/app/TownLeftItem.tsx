// An item that is ready at a service, as its owner's player opens it (#2265; docs/specs/town.md, TWN9; mockup M133,
// approved 2026-12-27): the GM's answer, if there is one, and Collect. Nothing opens before the ready day, and nothing
// says that an answer is there or is not (L8, twn-40).
import type { LeftItem } from '../modules/requests/townLeftItems.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import './LeftItem.css';

export function TownLeftItem({ item, busy, onCollect, onClose }: { item: LeftItem; busy: boolean; onCollect: () => void; onClose: () => void }) {
  return (
    <Dialog label={item.item} onClose={onClose}>
      {item.answer && <p className="left-item__answer">{item.answer}</p>}
      <div className="dialog__actions">
        <span className="left-item__paid">Paid</span>
        <button type="button" className="button-primary" aria-busy={busy || undefined} onClick={onCollect}>
          <Icon name="sack" size={24} />
          Collect
        </button>
      </div>
    </Dialog>
  );
}
