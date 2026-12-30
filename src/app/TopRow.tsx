import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { MenuItem, MenuItems, MoreMenu, MoreSheet } from '../ui/MoreMenu.tsx';
import { LogButton } from './campaignLog.tsx';
import { ReferenceButton, useReferenceMenuItem } from './GmReference.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { MenuBarStart } from './MenuBarStart.tsx';
import { MenuBarTitle } from './MenuBarTitle.tsx';
import { MessagesButton, useMessaging } from './Messages.tsx';
import { usePlayerView } from './playerView.ts';
import { CampaignBack, type StoredHeading } from './CampaignBack.tsx';
import { ShellMenuItems } from './shellMenu.tsx';
import { DrawerStart } from './DrawerStart.tsx';
import { BookFacesScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { OfflinePill } from '../ui/parts.tsx';
import './TopRow.css';
import { usePhone } from './useWide.ts';
import { useTitleCut } from './useTitleCut.ts';
import type { FoldParts } from './headerFold.tsx';
import { ScenePlace, type SceneHeader } from './sceneHeader.tsx';
import { useWaitingPopUps } from './sceneWaiting.tsx';
import { useTopRowAway } from './topRowAway.ts';
import { useTopRowHeight } from './topRowHeight.ts';

// The one row at the top of every screen but sign-in and Your campaigns (2026-10-23): a back link on the left, the GM's
// Reference (open book, M5 gate B4), Log and ⋯ on the right (Log inside a campaign only). At a campaign screen's top
// level the back link shows the campaign's sigil and name ("‹ The Ash Barrows"); sub-screens name where they go back to
// ("‹ Players"). The ⋯ holds the screen's own options, then This device, Rules library and Sign out. It stays at the top
// as you scroll (2026-10-23). Below it, on every screen inside a provider: what the screen's owner puts there (the GM's
// Compact time strip during an adventure, DG2), so it stays in view as you scroll too.
const BelowTopRow = createContext<ReactNode>(null);

/** What shows under the top row on every screen below this (DG2: the GM's Compact time strip). */
export function BelowTopRowProvider({ below, children }: { below: ReactNode; children: ReactNode }) {
  return <BelowTopRow.Provider value={below}>{children}</BelowTopRow.Provider>;
}
export { DrawerStart };
export type { StoredHeading };

/** The "Catching up…" pill's sentence, tapped (pst-6, reworded by dc-4). */
export const CATCHING_UP_SAY = 'Showing what this device saw last time. Fresh values are on the way.';

/** Over a page in the standard look the row, its drawer and its menus take that page's typeface (#2455): the page says it, or a `BookFaces` round the row. */
export function TopRow({ newLook = false, ...props }: Parameters<typeof TopRowNow>[0]) {
  const on = useContext(BookFacesScope) || newLook || props.scene !== undefined;
  return (
    <BookFacesScope.Provider value={on}>
      <TopRowNow {...props} newLook={on} />
    </BookFacesScope.Provider>
  );
}

function TopRowNow({
  back,
  backShort,
  campaign,
  onBack,
  menuLabel = 'Account and device options',
  actions,
  drawer,
  title,
  logTab = false,
  standard = false,
  named = false,
  worded = false,
  children,
  catchingUp,
  bare = false,
  menuBar,
  phoneRow,
  fold,
  scrollAway = true,
  alerts,
  scene,
  newLook = false,
}: {
  /** Where the back link goes, in words: "Your campaigns", "Players". */
  back?: string;
  /** `back` on a phone, so it never truncates: "Campaigns" for "Your campaigns" (gate walk, Francis 2026-11-05). */
  backShort?: string;
  /**
   * Instead of `back`: the campaign whose sigil and name the back link shows. `version` reloads them after a rename.
   * `heading`: they come from the campaign store (a player's own screen, perf P3b) and are not read here.
   */
  campaign?: { db: Db; campaign: OpenCampaign; version?: number; heading?: StoredHeading };
  onBack: () => void;
  /** The ⋯ button's name for screen readers. */
  menuLabel?: string;
  /** Buttons beside the ⋯ (the full sheet's Edit). */
  actions?: ReactNode;
  /**
   * A campaign's top level (final drafts A11, slice E): the campaign's name. On a phone the back link gives way to ≡,
   * which opens the drawer under this name, and the drawer's Your campaigns does what the back link did; the ⋯ keeps
   * only the screen's own options (and hides with none), as the drawer holds the rest (Design on #549). A tablet keeps
   * the back link and its whole ⋯.
   */
  drawer?: string;
  /** Beside ≡, when not the campaign's name: the Player tab's character (Design on #549, mockup 17). */
  title?: string;
  /** Log is one of this screen's tabs on a phone (the player's tab bar, slice E), so the row leaves its Log out there. */
  logTab?: boolean;
  /**
   * Creation's standard (plan m5b-players-screens-standard A1; the Player screen, the Pack, the full sheet): the
   * title centred between the start (≡ on a phone, the back link or ← elsewhere) and the end, and ⋯ opens as a Sheet:
   * the screen's own options first, then, where there is no drawer, a divider and the app's menu. A sub-screen
   * (`back` without `campaign`) shows ← as an icon named "Back to <back>", never "‹".
   */
  standard?: boolean;
  /**
   * With `standard` and `back`: the back link in words, "‹ Players", instead of ←, on a phone too, where it takes ≡'s
   * place (the GM's view as the player: page 32, M3c, M3j; pg32-2).
   */
  named?: boolean;
  /**
   * With `standard` and `back`: the back link in words, the Pack tab's own part ("‹ Wren’s pack", `.top-row__back`),
   * at the start on a phone too, in ≡'s place; a long name ends in "…" on screen, and its spoken name is whole,
   * "Back to Wren’s pack" (the Party stash, fx3-8, frame 77-F1). The ⋯ stays as `drawer` trims it.
   */
  worded?: boolean;
  /** The screen's own ⋯ options, shown first. */
  children?: ReactNode;
  /**
   * The campaign store's "Catching up…" pill (pst-3, pst-12; page 71, C1, C2, P3, P3t), shown while `catchingUp` is
   * given: before the icons on a tablet, with its sentence as a pop-up under it while `open`; in the title's place on a
   * phone, where the screen puts the sentence in its page's flow (`CatchingUpSay`).
   * The GM's top row (not `standard`, ST3a): before the icons at every width, its sentence under it but on a phone.
   */
  catchingUp?: { open: boolean; onToggle: () => void };
  /**
   * Variant **"Bare"** (pst-5; page 71, E2, P6): a screen that can no longer be read names nothing: no way back, no
   * title, no Log, Messages or Reference; only ⋯, with the app's menu.
   */
  bare?: boolean;
  /**
   * Variant **"Menu bar"** (mpd-1; frames 89-D1, 89-D3, 89-D5): a campaign's top level on a tablet and a PC. On the left
   * one rounded group, ≡ (the drawer, with `sections` as its first group, then Log; mpd-2), `notices` (the
   * `NoticesButton`) and `mark` (a retired campaign's, mpd-7); in the middle the title (`title`, else `drawer`), cut
   * with "…"; on the right the urgent "!" (`urgent`, notices-for-the-gm) and Messages. No Log, Reference or ⋯ in the bar. The owner gives it off a phone only: the
   * phone keeps ≡ beside the title and its tab bar.
   */
  menuBar?: {
    sections: ReactNode;
    notices?: ReactNode;
    /** The urgent "!" (notices-for-the-gm; 92-1): in the right group, left of Messages. */
    urgent?: ReactNode;
    mark?: ReactNode;
    /** Before the title (mpd-7): the GM's campaign sigil, when it has a picture. */
    sigil?: ReactNode;
    /** The title as a tap (mpd-7): the GM's "Rename <campaign> and change its sigil". */
    titleTap?: { label: string; onOpen: () => void };
  };
  /** The GM's phone row (#1336; 92-P5, 92-P5s): ≡, `notices`, the name, `urgent`, ✉; Reference in the drawer. Given on a phone and on its side (≡ there too). With `standard` (the player's Scene, #1689; 97-Q4): `notices` alone, beside ≡. */
  phoneRow?: { notices: ReactNode; urgent?: ReactNode };
  /** The GM's Scene's header past its first tiles (FB-6): the strip's title (94-4, 94-P2) and, there and in the header that comes back, Next turn. With `scene`. */
  fold?: FoldParts;
  /** Slides away on a scroll down and comes back on a scroll up (#1461; topRowAway.ts); false where the screen folds its own way (the GM's Scene). */
  scrollAway?: boolean;
  /** The ids of what waits (urgent and notice items): a new one brings the row back. The GM's come from what waits above the row. */
  alerts?: readonly string[];
  /**
   * Variant **"Scene"** (scene-build SB2; #1670; 97-G2, 97-H1, 97-P3): the Scene's header, over any of the others. No title
   * and no Messages: the session after the left group, the time diagram in the middle, the date and ⋯ before the "!", in the
   * places the Scene fills (sceneHeader.tsx). Under 768 px the session and the date take a line of their own (97-H1).
   * The "Catching up…" pill stands in the diagram's place, so it hides no word.
   */
  scene?: SceneHeader;
  /** Over a page in the standard look (#2455), as any page with `scene` is: a toast reads it too (ToastHost.tsx). */
  newLook?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const withDrawer = (phone || Boolean(phoneRow)) && drawer !== undefined;
  const below = useContext(BelowTopRow);
  // The GM's view as the player on a phone (page 32, M3j; pg32-match): the bar carries only ⋯ at the right, and ✉ and
  // Reference are its first rows ("Messages", "Reference": the driver's words, ⋯ open not being drawn).
  const inMore = usePlayerView() !== null && standard && phone && !campaign && drawer === undefined;
  const messaging = useMessaging();
  const reference = useReferenceMenuItem();
  const messagesRow = inMore && messaging && (
    <MenuItem icon="messages" onClick={() => messaging.open()} {...(messaging.unread > 0 ? { sub: `${messaging.unread > 99 ? '99+' : messaging.unread} unread` } : {})}>
      Messages
    </MenuItem>
  );
  // The GM's view as the player (`named`): opened from a door on the Players row, the door is gone, so focus goes to the
  // view's heading, the character's name, not to the page (audit fix 3b). Only when nothing holds focus: a tab tapped
  // in the view keeps it.
  const heading = useRef<HTMLSpanElement>(null);
  const inBar = Boolean(menuBar);
  useEffect(() => {
    if (!named || typeof document === 'undefined') return;
    const at = document.activeElement;
    if (at === null || at === document.body) heading.current?.focus({ preventScroll: true });
    // Again when the view's row turns into the Menu bar once the screen has opened (a new title element).
  }, [named, inBar]);
  // Whether the standard bar's title is cut (useTitleCut): a screen whose head can carry the name (the Player tab on a
  // tablet held upright, PlayerScreen.css) then takes it out of the bar, so the name shows once. Not in the GM's view.
  const shownTitle = scene ? undefined : menuBar ? (title ?? drawer) : standard ? (title ?? (withDrawer ? drawer : undefined)) : undefined;
  const cut = useTitleCut(heading, !named && Boolean(shownTitle), shownTitle);
  const waiting = useWaitingPopUps();
  const waitingIds = alerts ?? (waiting?.all ?? []).map((item) => item.id);
  const away = useTopRowAway(row, scrollAway && !bare, waitingIds);
  const strip = Boolean(fold?.title);
  useTopRowHeight(row, away, strip);
  const awayClass = `${away ? ' top-row--away' : ''}${newLook ? ' book-faces' : ''}`;
  if (bare) {
    return (
      <div ref={row} className="top-row top-row--standard">
        <span />
        <span />
        <div className="top-row__end">
          <MoreSheet label={menuLabel}>
            <ShellMenuItems />
          </MoreSheet>
        </div>
      </div>
    );
  }
  const pill = catchingUp && <OfflinePill kind="catching-up" onOpen={catchingUp.onToggle} />;
  const pillAtEnd = pill && (
    <span className="top-row__pill">
      {pill}
      {!phone && catchingUp.open && (
        <span className="catching-up-say" role="status">
          {CATCHING_UP_SAY}
        </span>
      )}
    </span>
  );
  if (menuBar || scene) {
    // The Scene's header, except while the GM's is folded to its strip (FB-6).
    const header = strip ? undefined : scene;
    return (
      <div ref={row} className={`top-row top-row--standard${menuBar ? ' top-row--menu-bar' : ''}${header ? ' top-row--scene' : ''}${awayClass}`}>
        <div className="top-row__lead top-row__lead--menu-bar">
          {menuBar ? (
            <MenuBarStart drawerTitle={drawer ?? shownTitle ?? ''} onYourCampaigns={onBack} {...menuBar} />
          ) : named ? (
            <button type="button" className="button-quiet top-row__back" onClick={onBack}>
              ‹ {back}
            </button>
          ) : (
            // A phone: ≡ and Notices; folded, the turn beside ≡ (94-P2).
            <DrawerStart title={title ?? drawer ?? ''} drawerTitle={drawer} onYourCampaigns={onBack} after={strip ? undefined : phoneRow?.notices} bare={!strip} grouped={Boolean(header)} named={fold?.title} />
          )}
          {header && <ScenePlace key={header.id} fill={header.setSession} className="top-row__words top-row__words--session" />}
          {/* The GM's view opened on the Scene: its heading takes the focus (audit fix 3) though no title is drawn. */}
          {header && named && (
            <span ref={heading} className="visually-hidden" tabIndex={-1}>
              {title ?? drawer}
            </span>
          )}
        </div>
        {header ? (
          pillAtEnd ? (
            <span className="top-row__diagram top-row__diagram--pill">{pillAtEnd}</span>
          ) : (
            <ScenePlace key={header.id} fill={header.setDiagram} className="top-row__diagram" />
          )
        ) : strip && menuBar ? (
          <span className="top-row__title top-row__title--centred">{fold?.title}</span>
        ) : menuBar && shownTitle ? (
          <MenuBarTitle sigil={menuBar.sigil} tap={menuBar.titleTap}>
            {/* The GM's view (`named`) puts focus on the title as it opens (audit fix 3), on the Menu bar too. */}
            <span ref={heading} className={`top-row__title top-row__title--centred${cut ? ' top-row__title--cut' : ''}`} {...(named ? { tabIndex: -1 } : {})}>
              {shownTitle}
            </span>
          </MenuBarTitle>
        ) : (
          <span />
        )}
        <div className="top-row__end">
          {header ? <ScenePlace key={header.id} fill={header.setDate} className="top-row__words top-row__words--date" /> : pillAtEnd}
          <span className="top-row__group top-row__group--end">
            {header && <ScenePlace key={header.id} fill={header.setMenu} className="top-row__scene-menu" />}
            {fold?.next}
            {menuBar ? menuBar.urgent : phoneRow?.urgent}
            {!scene && <MessagesButton />}
          </span>
        </div>
        {below && <div className="top-row__below">{below}</div>}
      </div>
    );
  }
  if (standard) {
    const own = children ? <MenuItems>{children}</MenuItems> : null;
    const moved = inMore && (messagesRow || reference.item) ? (
      <MenuItems>
        {messagesRow}
        {reference.item}
      </MenuItems>
    ) : null;
    return (
      <div ref={row} className={`top-row top-row--standard${awayClass}`}>
        <div className={`top-row__lead${named && !withDrawer && !campaign ? ' top-row__lead--named' : ''}${(campaign && !withDrawer) || (worded && back) ? ' top-row__lead--worded' : ''}`}>
          {worded && back ? (
            <button type="button" className="button-quiet top-row__back" aria-label={`Back to ${back}`} onClick={onBack}>
              ‹ {back}
            </button>
          ) : withDrawer ? (
            <DrawerStart title={title ?? drawer} drawerTitle={drawer} onYourCampaigns={onBack} after={phoneRow?.notices} bare />
          ) : campaign ? (
            <button type="button" className="button-quiet top-row__back" onClick={onBack}>
              <CampaignBack {...campaign} />
            </button>
          ) : named ? (
            <button type="button" className="button-quiet top-row__back" onClick={onBack}>
              ‹ {back}
            </button>
          ) : (
            <button type="button" className="top-row__menu top-row__arrow" aria-label={back ? `Back to ${back}` : 'Back'} onClick={onBack}>
              <Icon name="back" />
            </button>
          )}
        </div>
        {phone && pill ? (
          <span className="top-row__pill-title">{pill}</span>
        ) : shownTitle ? (
          <span ref={heading} className={`top-row__title top-row__title--centred${cut ? ' top-row__title--cut' : ''}`} {...(named ? { tabIndex: -1 } : {})}>
            {shownTitle}
          </span>
        ) : (
          <span />
        )}
        <div className="top-row__end">
          {!phone && pillAtEnd}
          {actions}
          {/* The Log (the open book) before Messages, as frame P1 of december/14 draws the bar (Francis's fix 4, 19 Nov 2026). */}
          {!(phone && logTab) && <LogButton />}
          {!inMore && <MessagesButton />}
          {!inMore && !withDrawer && <ReferenceButton />}
          {withDrawer ? (
            own && <MoreSheet label={menuLabel}>{own}</MoreSheet>
          ) : (
            <MoreSheet label={menuLabel}>
              {moved}
              {own}
              <ShellMenuItems />
            </MoreSheet>
          )}
          {inMore && reference.panel}
        </div>
        {below && <div className="top-row__below">{below}</div>}
      </div>
    );
  }

  return (
    <div ref={row} className={`top-row${awayClass}`}>
      {withDrawer ? (
        <DrawerStart title={title ?? drawer} drawerTitle={drawer} onYourCampaigns={onBack} after={phoneRow?.notices} />
      ) : (
        <button type="button" className="button-quiet top-row__back" onClick={onBack}>
          {campaign ? <CampaignBack {...campaign} /> : `‹ ${phone && backShort ? backShort : back}`}
        </button>
      )}
      <div className="top-row__end">
        {/* The GM's Scene's pill (ST3a, #1200; page 71, pst-3): before the icons, as the standard bar's; its sentence
            opens under it, on a phone as the page's first line instead (pst-12, GmCampaign.tsx). */}
        {pill && (
          <span className="top-row__pill">
            {pill}
            {!phone && catchingUp.open && (
              <span className="catching-up-say" role="status">
                {CATCHING_UP_SAY}
              </span>
            )}
          </span>
        )}
        {actions}
        {phoneRow?.urgent}
        {/* ✉ Messages (M5 gate B3): the GM and players, with the unread count. */}
        <MessagesButton />
        {!withDrawer && <ReferenceButton />}
        {!(phone && logTab) && <LogButton />}
        {withDrawer ? (
          children && (
            <MoreMenu label={menuLabel}>
              <MenuItems>{children}</MenuItems>
            </MoreMenu>
          )
        ) : (
          <MoreMenu label={menuLabel}>
            {children && <MenuItems>{children}</MenuItems>}
            <ShellMenuItems />
          </MoreMenu>
        )}
      </div>
      {below && <div className="top-row__below">{below}</div>}
    </div>
  );
}
