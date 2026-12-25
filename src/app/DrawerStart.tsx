// ≡ and the campaign's name at the top left of a campaign's screen: moved from TopRow.tsx to keep that file under 400
// lines (cs-10), when main's Menu bar and the speed loop's Catching up pill met there.
import { type ReactNode, useState } from 'react';
import { Icon } from '../ui/icons.tsx';
import { useReferenceMenuItem } from './GmReference.tsx';
import { ShellDrawer } from './shellMenu.tsx';

/**
 * ≡ and the campaign's name, at the top left of a campaign's screen on a phone (final drafts A11, slice E): ≡ opens
 * the drawer (`ShellDrawer`); closing it brings focus back to ≡. `after` stands between ≡ and the name (the GM's
 * Notices, #1336, frame 92-P5). The GM's Reference is the first row of the drawer's As the GM, as on a tablet
 * (92-P5r), and opens over the page once the drawer has closed; nothing for anyone else.
 */
export function DrawerStart({
  title,
  drawerTitle = title,
  onYourCampaigns,
  bare = false,
  after,
  named,
  grouped = false,
}: {
  title: string;
  drawerTitle?: string;
  onYourCampaigns: () => void;
  bare?: boolean;
  after?: ReactNode;
  /** In the title's place (FB-6, 94-P2): the folded strip's turn, the campaign's name kept for screen readers. */
  named?: ReactNode;
  /** The Scene's header on a phone (#1670; 97-H1): ≡ and what follows it in one rounded group, as the Menu bar's. */
  grouped?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const reference = useReferenceMenuItem();
  return (
    <div className="top-row__start">
      <span className={grouped ? 'top-row__group' : 'top-row__start-pair'}>
        <button type="button" className="top-row__menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" />
        </button>
        {after}
      </span>
      {/* The standard bar (A1) puts the title in its own centred column instead (`bare`). */}
      {!bare && <span className="top-row__title">{named ?? title}</span>}
      {open && (
        <ShellDrawer
          title={drawerTitle}
          onYourCampaigns={onYourCampaigns}
          // Focus goes back to ≡ as it closes, without scrolling: the Dialog's own rule.
          onClose={() => setOpen(false)}
          reference={reference.item}
        />
      )}
      {reference.panel}
    </div>
  );
}
