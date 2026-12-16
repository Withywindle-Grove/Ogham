// ≡ and the campaign's name at the top left of a campaign's screen: moved from TopRow.tsx to keep that file under 400
// lines (cs-10), when main's Menu bar and the speed loop's Catching up pill met there.
import { useState } from 'react';
import { Icon } from '../ui/icons.tsx';
import { ShellDrawer } from './shellMenu.tsx';

/**
 * ≡ and the campaign's name, at the top left of a campaign's screen on a phone (final drafts A11, slice E): ≡ opens
 * the drawer (`ShellDrawer`); closing it brings focus back to ≡.
 */
export function DrawerStart({ title, drawerTitle = title, onYourCampaigns, bare = false }: { title: string; drawerTitle?: string; onYourCampaigns: () => void; bare?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="top-row__start">
      <button type="button" className="top-row__menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Icon name="menu" />
      </button>
      {/* The standard bar (A1) puts the title in its own centred column instead (`bare`). */}
      {!bare && <span className="top-row__title">{title}</span>}
      {open && (
        <ShellDrawer
          title={drawerTitle}
          onYourCampaigns={onYourCampaigns}
          // Focus goes back to ≡ as it closes, without scrolling: the Dialog's own rule.
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
