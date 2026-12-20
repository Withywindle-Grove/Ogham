// The player's and the GM's sections, with the phone's tab bars (final drafts A11, slice E; Design on #549).
import type { NavTab } from '../ui/SectionNav.tsx';

export type PlayerTab = 'player' | 'scene' | 'settlement' | 'pack' | 'magic' | 'log';

/**
 * The Settlement tab (STL5, SM3; ts-2, ts-3): a character in a settlement sees it in the Scene's place, never both, so
 * the phone keeps its five. Its icon is a banner on its pole (the frames draw no tab bar; ⚑ in #1143's pr-text).
 */
const SETTLEMENT_TAB: NavTab<PlayerTab> = { id: 'settlement', name: 'Settlement', icon: 'knight-banner' };
const SCENE_TAB: NavTab<PlayerTab> = { id: 'scene', name: 'Scene', icon: 'scene' };

/** Magic (mp-20, mm-2; dec-8 B): a crescent moon with a spark, after Pack, for a character with spells. */
const MAGIC_TAB: NavTab<PlayerTab> = { id: 'magic', name: 'Magic', icon: 'magic' };

// The player's sections, the same on every device (ruled 2026-10-23), with the same icons on every device (06; Design
// on #549, 2026-11-07: Francis's crown, campfire and tied sack, no fork by width).
const PACK_TAB: NavTab<PlayerTab> = { id: 'pack', name: 'Pack', icon: 'sack' };
export const TABS: NavTab<PlayerTab>[] = [{ id: 'player', name: 'Player', icon: 'crown' }, SCENE_TAB, PACK_TAB];

/**
 * The Pack's tab, with what is new for the character as its badge (K19b, p45-10; page 45's FD7): none at 0, "99+" past
 * 99 (the nav's own), read aloud "Pack, 12 new". Only the character's own player is given a count (#158 ⚑ 4).
 */
const packTab = (packNew: number): NavTab<PlayerTab> => (packNew > 0 ? { ...PACK_TAB, badge: packNew, badgeLabel: 'new' } : PACK_TAB);

/**
 * The player's sections on a tablet: Player, Scene (or Settlement, while the character is in a settlement: STL5), Pack
 * (with its count), and Magic for a character with spells (mp-20).
 */
export const playerTabs = (magic: boolean, packNew = 0, settlement = false): NavTab<PlayerTab>[] => {
  const tabs = TABS.map((tab) => (tab.id === 'pack' && packNew > 0 ? packTab(packNew) : tab.id === 'scene' && settlement ? SETTLEMENT_TAB : tab));
  return magic ? [...tabs, MAGIC_TAB] : tabs;
};

/**
 * The phone's tab bar (final drafts A11, slice E; mockup creation/17): Player, Scene, Pack and Log, with Francis's
 * icons (a crown, a campfire, a tied sack, an open book); a character with spells has Magic before Log (mm-2). Scene's badge counts what waits there that the app knows
 * of: the GM's unread messages (their card is on Scene); Pack's, what is new for the character (K19b). A tablet keeps its three sections and the top row's Log.
 */
export function phoneTabs(waiting: number, magic = false, packNew = 0, settlement = false): NavTab<PlayerTab>[] {
  return [
    { id: 'player', name: 'Player', icon: 'crown' },
    // In a settlement, Settlement holds Scene's place (STL5, SM3), with its badge: never both, so five still hold.
    { ...(settlement ? SETTLEMENT_TAB : SCENE_TAB), badge: waiting, badgeLabel: waiting === 1 ? 'message waiting' : 'messages waiting' },
    packTab(packNew),
    // A caster's bar is five (mm-2): Magic before Log. Five is the limit; a sixth tab needs a new answer first.
    ...(magic ? [MAGIC_TAB] : []),
    { id: 'log', name: 'Log', icon: 'open-book' },
  ];
}

export type GmSection = 'scene' | 'settlement' | 'players' | 'rules' | 'log';

/** The GM's play tab (STL5, SM3): Scene while an expedition is open, Settlement while the party is in a settlement. */
export type PlayTab = 'scene' | 'settlement';
const GM_PLAY_TABS: Record<PlayTab, NavTab<GmSection>> = {
  scene: { id: 'scene', name: 'Scene', icon: 'scene' },
  settlement: { id: 'settlement', name: 'Settlement', icon: 'knight-banner' },
};

/**
 * What waits for the GM, by kind (plan m5b-sheet-revised PR 2, steps 9–11; mockup gm/01-rail-attention, A2). Each tab
 * lights while its own list isn't empty and goes out when it empties, never on a visit:
 *   Players: characters waiting for approval, sheet changes waiting (#567), players' one-offs and worn armour's base
 *   to pick (Waiting for you), and players' requests (Waiting for you lists them on Players today).
 *   Scene and Rules: nothing in the app feeds them yet (a yield to accept, a vote to call; a homebrew suggestion from
 *   a player's Other…): see the plan's Departures.
 */
export interface GmWaiting {
  /** New characters and sheet changes waiting for approval, and players' one-off items. */
  toApprove: number;
  /** Players' requests waiting for an answer. */
  toAnswer: number;
  /** Worn magic armour whose base the GM hasn't picked yet. */
  toPick: number;
}

export const NOTHING_WAITING: GmWaiting = { toApprove: 0, toAnswer: 0, toPick: 0 };

/** Everything waiting on Players, as one figure (the tablet's "3 waiting", the phone's badge). */
export const waitingTotal = (w: GmWaiting) => w.toApprove + w.toAnswer + w.toPick;

/** What waits on Players, in words for its name ("1 to approve, 2 to answer"); empty when nothing does. */
export function playersWaitWords(w: GmWaiting): string {
  return [
    w.toApprove ? `${w.toApprove} to approve` : '',
    w.toAnswer ? `${w.toAnswer} to answer` : '',
    w.toPick ? `${w.toPick} ${w.toPick === 1 ? 'base' : 'bases'} to pick` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The GM's sections off a phone: Scene (or Settlement), Players with its count in words (and its glow), Rules. A tablet
 * and a PC show them as the drawer's Sections rows ("Players, 1 waiting"; mpd-2, #1169); a phone on its side as its tab row.
 */
export function gmTabs(waiting: GmWaiting, play: PlayTab = 'scene'): NavTab<GmSection>[] {
  const n = waitingTotal(waiting);
  return [
    GM_PLAY_TABS[play],
    { id: 'players', name: 'Players', icon: 'players', count: n, countLabel: 'waiting for you', countWord: 'waiting', waits: playersWaitWords(waiting) },
    { id: 'rules', name: 'Rules', icon: 'scales' },
  ];
}

/**
 * The GM's phone tab bar (Design on #549): Scene, Players, Rules and Log. What waits for the GM is a badge on Players
 * (and its glow), in words in the tab's name for screen readers. Rules is the scales and Log the open book on every
 * device (Design on #549).
 */
export function gmPhoneTabs(waiting: GmWaiting, play: PlayTab = 'scene'): NavTab<GmSection>[] {
  const n = waitingTotal(waiting);
  return [
    GM_PLAY_TABS[play],
    { id: 'players', name: 'Players', icon: 'players', badge: n, badgeLabel: 'waiting for you', waits: playersWaitWords(waiting) },
    { id: 'rules', name: 'Rules', icon: 'scales' },
    { id: 'log', name: 'Log', icon: 'open-book' },
  ];
}
