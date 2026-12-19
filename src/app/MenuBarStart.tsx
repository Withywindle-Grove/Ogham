import { useRef, useState, type ReactNode } from 'react';
import { Icon } from '../ui/icons.tsx';
import { LogSheet } from './campaignLog.tsx';
import { useReferenceMenuItem } from './GmReference.tsx';
import { ShellDrawer } from './shellMenu.tsx';

/**
 * The Menu bar's left group (mpd-1, mpd-2): ≡, then Notices and a retired campaign's mark. ≡ opens the drawer with the
 * Sections group; its Log row opens the log sheet and the GM's Reference row the reference, each over the page once
 * the drawer has closed. Closing the drawer, or the log, brings focus back to ≡.
 */
export function MenuBarStart({
  drawerTitle,
  onYourCampaigns,
  sections,
  notices,
  mark,
}: {
  drawerTitle: string;
  onYourCampaigns: () => void;
  sections: ReactNode;
  notices?: ReactNode;
  mark?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const reference = useReferenceMenuItem();
  return (
    <div className="top-row__group">
      <button ref={menu} type="button" className="top-row__menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Icon name="menu" />
      </button>
      {notices}
      {mark}
      {open && (
        <ShellDrawer
          title={drawerTitle}
          onYourCampaigns={onYourCampaigns}
          onClose={() => setOpen(false)}
          sections={sections}
          onLog={() => setLogOpen(true)}
          reference={reference.item}
        />
      )}
      {logOpen && (
        <LogSheet
          onClose={() => {
            setLogOpen(false);
            menu.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {reference.panel}
    </div>
  );
}
