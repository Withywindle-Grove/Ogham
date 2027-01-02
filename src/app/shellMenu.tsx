import { createContext, useContext, useState, type ReactNode } from 'react';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { DeviceMenuSection, MenuItem, MenuItems } from '../ui/MoreMenu.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import type { NavTab } from '../ui/SectionNav.tsx';
import { AppVersionSection } from './AppUpdate.tsx';
import './shellMenu.css';

// What every ⋯ menu ends with (2026-10-23, the single top row): inside a campaign, the campaign's own items (one ⋯
// menu everywhere in a campaign, ruled 2026-10-28, N17); then This device; then the account items Root fills in
// once someone is signed in (Rules library, About this app, Sign out); and at the foot, the version on this device with
// Check for a new version (F55, au-1). Each screen's own options go above, before a divider.
// The drawer (final drafts A11, slice E) shows the same items, grouped (`ShellDrawer`, below): build once. The Rules
// library row is given apart (`LibraryItem`): first of the account's items in the ⋯, in Elsewhere in the drawer (F-037).
const AccountItems = createContext<ReactNode>(null);
/** The Rules library row, kept apart from the account's other items: the drawer shows it in Elsewhere (F-037, #1296). */
const LibraryItem = createContext<ReactNode>(null);
const CampaignItems = createContext<CampaignMenu | null>(null);
/** Messages' row, on a screen whose top row has no button for it (the new Player tab, #1844): the drawer's first of This campaign. */
export const DrawerMessages = createContext<ReactNode>(null);
const Person = createContext<string | null>(null);

/**
 * The campaign's items, in the drawer's groups. The ⋯ shows them in one list, in this order: `characters`, `items`,
 * `gm`. `characterRows` are the drawer's alone: one row per character, the current one marked.
 */
export type CampaignMenu = {
  items?: ReactNode;
  characters?: ReactNode;
  characterRows?: ReactNode;
  gm?: ReactNode;
  /** The GM's campaign settings (Rules for this campaign): the gear at the drawer's top (Design on #549). A player has none. */
  settings?: () => void;
  /** This device's rows of the screen's own, after the theme and the text size (the GM's idle fold switch, FB-14). */
  device?: ReactNode;
};

/**
 * The account's items (About this app, Sign out) and `library`, the Rules library row. The ⋯ shows the library first
 * among the account's items; the drawer shows it in Elsewhere, under Your campaigns, and not in the foot (F-037, #1296).
 */
export function ShellMenuProvider({ account, library = null, children }: { account: ReactNode; library?: ReactNode; children: ReactNode }) {
  return (
    <AccountItems.Provider value={account}>
      <LibraryItem.Provider value={library}>{children}</LibraryItem.Provider>
    </AccountItems.Provider>
  );
}

/** Who is signed in, by their table name: the drawer's foot (slice E). */
export function PersonProvider({ name, children }: { name: string; children: ReactNode }) {
  return <Person.Provider value={name}>{children}</Person.Provider>;
}

/**
 * The campaign's ⋯ items, on every screen inside it: `items` the campaign's own ("This campaign" in the drawer: a
 * player's Full character sheet, Company, Setting rules), `characters` the way to Your characters, `gm` the GM's
 * (Companies). `characterRows` show in the phone's drawer only.
 */
export function CampaignMenuProvider({ items, characters, characterRows, gm, settings, device, children }: CampaignMenu & { children: ReactNode }) {
  return <CampaignItems.Provider value={{ items, characters, characterRows, gm, settings, device }}>{children}</CampaignItems.Provider>;
}

/** The campaign's items (inside a campaign), the This device section (theme, text size) and the account section, for inside a MoreMenu. */
export function ShellMenuItems() {
  const account = useContext(AccountItems);
  const library = useContext(LibraryItem);
  const campaign = useContext(CampaignItems);
  const any = campaign && (campaign.characters || campaign.items || campaign.gm);
  return (
    <>
      {any && (
        <MenuItems>
          {campaign.characters}
          {campaign.items}
          {campaign.gm}
        </MenuItems>
      )}
      {/* The device rows a screen adds (the GM's idle fold switch, FB-14) show in the drawer's foot only, as approved. */}
      <DeviceMenuSection />
      {(library || account) && (
        <MenuItems>
          {library}
          {account}
        </MenuItems>
      )}
      <AppVersionSection />
    </>
  );
}

/**
 * One of the drawer's groups: a red section heading (#2527) over its rows. Left out when it has nothing in it.
 */
function DrawerGroup({ title, children }: { title: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <section className="nav-drawer__group" aria-label={title}>
      <div className="nav-drawer__heading">
        <SectionHeading level={3}>{title}</SectionHeading>
      </div>
      <MenuItems>{children}</MenuItems>
    </section>
  );
}

/**
 * A Sections row's words (mpd-2): the tab's name, with what waits on it kept in words, as the tablet's tab said it:
 * "Players, 1 waiting" (a count and its word), "Pack, 2 new" (a badge and its label, "99+" past 99).
 */
export function sectionWords(tab: NavTab<string>): string {
  if (tab.count && tab.countWord) return `${tab.name}, ${tab.count} ${tab.countWord}`;
  if (tab.badge) return `${tab.name}, ${tab.badge > 99 ? '99+' : tab.badge}${tab.badgeLabel ? ` ${tab.badgeLabel}` : ''}`;
  return tab.name;
}

/**
 * The drawer's Sections rows on a tablet and a PC (mpd-2; frames 89-D2, 89-D6): the screen's tabs, icon and words, the
 * open one in the Selected wash (`aria-current="page"`, the MenuItem's own). Given to `ShellDrawer` as
 * `sections`; changing tab is ≡, then the tab.
 */
export function DrawerSections<T extends string>({ tabs, current, onSelect }: { tabs: NavTab<T>[]; current: T; onSelect: (id: T) => void }) {
  return (
    <>
      {tabs.map((tab) => (
        <MenuItem key={tab.id} icon={tab.icon} current={tab.id === current} onClick={() => onSelect(tab.id)}>
          {sectionWords(tab)}
        </MenuItem>
      ))}
    </>
  );
}

/**
 * The phone's drawer (final drafts A11, slice E; mockup creation/17), opened by ≡ at the top left of a campaign's
 * screen: the campaign's name (with the GM's gear, which opens Rules for this campaign; Design on #549), then **This campaign**, **Your characters**, **As the GM** (the GM's items) and
 * **Elsewhere** (Your campaigns, then Rules library: F-037, #1296), each left out when empty; the person at the foot,
 * whose row unfolds This device and the account's items (About this app, Sign out). Every item is the ⋯'s own (`CampaignMenuProvider`,
 * `ShellMenuProvider`), never a copy. Choosing an item closes it; a setting (theme, text size, a switch) or the foot's fold
 * doesn't. On a tablet and a PC (the Menu bar, mpd-2) it opens from ≡ too, and takes a first group, **Sections**:
 * `sections` (`DrawerSections`), then **Log** (`onLog`); and `reference`, the GM's Reference, first in As the GM.
 */
export function ShellDrawer({
  title,
  onYourCampaigns,
  onClose,
  preview = false,
  sections,
  onLog,
  reference,
}: {
  title: string;
  onYourCampaigns: () => void;
  onClose: () => void;
  preview?: boolean;
  /** The screen's tabs (`DrawerSections`): the Sections group's first rows (mpd-2). */
  sections?: ReactNode;
  /** The Sections group's Log row, after the tabs: opens the log sheet (mpd-2). */
  onLog?: () => void;
  /** The GM's Reference row, first in As the GM (mpd-2). */
  reference?: ReactNode;
}) {
  const account = useContext(AccountItems);
  const library = useContext(LibraryItem);
  const campaign = useContext(CampaignItems);
  const messages = useContext(DrawerMessages);
  const person = useContext(Person);
  const [footOpen, setFootOpen] = useState(false);
  const settings = campaign?.settings;
  const gear = settings ? (
    <button
      type="button"
      className="nav-drawer__gear"
      aria-label="Campaign settings"
      onClick={() => {
        settings();
        onClose();
      }}
    >
      <Icon name="gear" />
    </button>
  ) : null;
  const characters = campaign?.characterRows || campaign?.characters ? (
    <>
      {campaign.characterRows}
      {campaign.characters}
    </>
  ) : null;
  const fromCampaign = messages || campaign?.items ? (
    <>
      {messages}
      {campaign?.items}
    </>
  ) : null;
  const gm = reference || campaign?.gm ? (
    <>
      {reference}
      {campaign?.gm}
    </>
  ) : null;
  const sectionRows = sections || onLog ? (
    <>
      {sections}
      {onLog && (
        <MenuItem icon="open-book" onClick={onLog}>
          Log
        </MenuItem>
      )}
    </>
  ) : null;
  return (
    // The book's faces on every page that opens it, its title too (#2527).
    <BookFacesScope.Provider value>
      <Dialog label={title} onClose={onClose} drawer preview={preview} headAction={gear}>
        <nav
          className="nav-drawer"
          aria-label="Menu"
          onClick={(event) => {
            const chosen = (event.target as HTMLElement).closest('button');
            if (chosen && !chosen.hasAttribute('aria-pressed') && !chosen.hasAttribute('aria-checked') && !chosen.hasAttribute('aria-expanded')) onClose();
          }}
        >
          <DrawerGroup title="Sections">
            {sectionRows}
          </DrawerGroup>
          <DrawerGroup title="This campaign">{fromCampaign}</DrawerGroup>
          <DrawerGroup title="Your characters">{characters}</DrawerGroup>
          <DrawerGroup title="As the GM">{gm}</DrawerGroup>
          <DrawerGroup title="Elsewhere">
            <MenuItem icon="banners" onClick={onYourCampaigns}>
              Your campaigns
            </MenuItem>
            {library}
          </DrawerGroup>
          <div className="nav-drawer__foot">
            <button type="button" className="more-menu__item nav-drawer__person" aria-expanded={footOpen} onClick={() => setFootOpen((open) => !open)}>
              <span className="more-menu__avatar" aria-hidden="true">
                {(person ?? 'You').trim().charAt(0).toUpperCase() || '?'}
              </span>
              <span className="more-menu__words">
                <span>{person ?? 'You'}</span>
                <span className="more-menu__sub">App settings, sign out</span>
              </span>
            </button>
            {footOpen && (
              <div className="nav-drawer__settings">
                <DeviceMenuSection extra={campaign?.device} />
                {account && <MenuItems>{account}</MenuItems>}
                <AppVersionSection />
              </div>
            )}
          </div>
        </nav>
      </Dialog>
    </BookFacesScope.Provider>
  );
}
