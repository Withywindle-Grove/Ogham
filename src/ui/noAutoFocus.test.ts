// Never open the keyboard automatically (ruled 2026-11-01, M5 gate A4; docs/06 "Conventions"): no screen or pop-up
// puts the cursor in a text field when it opens. A read of every screen's source, so a new `autoFocus` or `.focus()`
// is caught the day it's added. Pop-ups (Dialog) are checked in Dialog.test.tsx.
import { describe, expect, it } from 'vitest';

// Node's file reader, loaded by name so the app's type settings needn't include Node (as designSystem.test.ts does).
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const sources = Object.fromEntries(
  Object.keys(import.meta.glob(['/src/**/*.tsx', '/src/**/*.ts', '!/src/**/*.test.tsx', '!/src/**/*.test.ts', '!/src/testing/**'])).map((p) => [p, fs.readFileSync(`.${p}`, 'utf8')]),
);

/** The JSX tag an attribute at `at` belongs to: the last `<Name` before it. */
function tagAt(source: string, at: number): string {
  const before = source.slice(Math.max(0, at - 2000), at);
  const tags = [...before.matchAll(/<([A-Za-z][\w.]*)/g)];
  return tags.at(-1)?.[1] ?? '';
}

/**
 * Calls to `.focus()` that move focus on purpose, none of them into a text field: a heading or panel for screen
 * readers, a menu's button, a pop-up's card or first button. A new one fails here: check it never focuses a text field
 * on open, then add it.
 */
const FOCUS_CALLS: Record<string, number> = {
  '/src/app/campaignLog.tsx': 1,
  '/src/app/LogPanel.tsx': 4,
  // A broken tab (#2694): Try again goes with its line when the fault comes back, so the place moves to Reload, a
  // button, only after the tap and only when focus has fallen to the page.
  '/src/app/TabGuard.tsx': 1,
  // The GM's view's heading, the character's name (a span, tabindex -1), as the view opens from a door (audit fix 3b
  // on #85): never a field. (Back to ≡ as the drawer closes is the Dialog's own rule now.)
  '/src/app/TopRow.tsx': 1,
  // Back to the phone's Log tab when the log closes (slice E): a button.
  '/src/app/PlayerScreen.tsx': 1,
  // Load's list (#1885): the list itself, when a dropped thing's row went with the focus in it; only after the minus's
  // tap, never on open and never a field (the pop-up holds none).
  '/src/app/packPage/LoadSheet.tsx': 1,
  // The emptied screen's line, "You can no longer see this." (pst-11, perf P8): a paragraph (tabindex -1), the one
  // announcement; never a field.
  '/src/app/player/PlayerStates.tsx': 1,
  // The Print pop-up's Try again goes away with its tap (#1979): the pop-up's own card, never a field.
  '/src/app/PrintSheet.tsx': 1,
  // Back to the GM's Log tab when the log closes (Design on #549): a button.
  '/src/app/GmCampaign.tsx': 1,
  // Back to the Reference button on close; a phone's panel heading on open (never the search field).
  '/src/app/GmReference.tsx': 2,
  // A bundle's import over (B14 audits 1 and 3): the new pack's Browse, a button; else Import a file's file input. Never a
  // text field.
  '/src/app/LibraryScreen.tsx': 1,
  // Go to number (M5b step g3; in "Roll…"'s pop-up, sf-5; and on an encounter table's page, sf-14): the row found, a
  // button or a row's radio, never a field.
  '/src/app/EncounterTables.tsx': 3,
  '/src/app/NewCampaign.tsx': 1,
  // Back to the Menu bar's ≡ when the log opened from the drawer closes (mpd-2, #1167): a button.
  '/src/app/MenuBarStart.tsx': 1,
  '/src/app/RulesBrowser.tsx': 1,
  '/src/app/RulesForCampaign.tsx': 1,
  // A row of "Waiting for you" opened by a tap (S8a, #857's review): its card's first button or link, or its heading,
  // never a text field.
  '/src/app/sceneWaiting.tsx': 1,
  // The GM's place page (#785): focus given back to where it already was, inside a waiting card whose node just moved
  // between the strip, the page and a pop-up; never a field the GM hadn't tapped (moved out of sceneWaiting.tsx, #1333).
  '/src/app/waitingCardMoves.ts': 1,
  // The GM's folded header (FB-6, #1372): the band folding away with the focus in it hands the focus to the strip's
  // Next turn, else ≡; both buttons, never a field.
  '/src/app/headerFold.tsx': 1,
  // Its first control or the card on open (never a field), Tab's two wraps round its controls, and (fix-dialog-focus-on-
  // close) back to the control that opened it on every close where focus fell to the page: a control the person had
  // tapped or tabbed to, so never a field the cursor wasn't in already.
  '/src/ui/Dialog.tsx': 4,
  // The open book on a phone (#2135): a section opens in the contents' place, so the button tapped has gone: on to the
  // way back, and from there to the section that was read; both buttons, only after the tap. And its pages with words on
  // both sides (#2136): the page's own box, as the chevron tapped may have gone; never a field.
  '/src/ui/OpenBook.tsx': 2,
  // ⋯ back to its button as its small panel closes on Escape: a button (the Sheet's is the Dialog's own rule now). And
  // (audit fix 3c on #85) the panel's first item when ⋯ is opened from the keyboard: a menu button or link, never a field.
  '/src/ui/MoreMenu.tsx': 2,
  // Help me choose (final drafts A6): the ✕ on open, the button on close; both buttons. And the stock toggle's arrow
  // keys (TC9): from one half to the other, both buttons, only on a key press, never on open. And the use dots (#750): when
  // the last use is marked or given back, its button goes, so the place moves to the other one, a button, after the tap.
  '/src/ui/parts.tsx': 3,
  // The stepper from a plus (#1883): its − goes with the last one, so the place moves to its +, a button, after the tap.
  '/src/ui/Stepper.tsx': 1,
  // The Light pop-up's pick step (P10 audit 2–3): the first light's button as the pick opens, and Light again on Back;
  // both buttons.
  '/src/app/LightSection.tsx': 2,
  // Back to the Scene's Light fact once a light is lit (P10 audit 1): the fact, a button, never a field. And after
  // "Got it" puts a players' revealed card away (sf-7b): the next revealed card's "Got it", a button, never a field.
  '/src/app/SceneTime.tsx': 2,
  // The next eye of the list, after a row left it (#2083): a switch.
  '/src/app/StillShown.tsx': 1,
  // Back to the players' Light tile as "Light which?" shuts (#1692, #1228): the tile, a button, only when focus has fallen
  // to the page; never on open and never a field.
  '/src/app/PlayersSceneTiles.tsx': 1,
  // After a notice is put away (#1689): the next tile's "Got it" or ✕, else the bar's Notices; buttons, never a field.
  // And after a row of the menu is put away (#2372): the first row left, else the menu's words; never on open.
  '/src/app/PlayersNotices.tsx': 2,
  // The same for a GM's notice (#1670): the next one's ✕, else the page's first tile; buttons, never a field.
  '/src/app/gmNotices.tsx': 1,
  // After Quiet night asks who failed (#1805): the first sleeper's circle, a button, only after the tap (the button tapped
  // has gone), never on open and never a field.
  '/src/app/GmNight.tsx': 1,
  // After a hook is archived (#1691): the next hook's box, else the fold; buttons, never a field.
  '/src/app/QuestSheet.tsx': 1,
  // The GM's timer tile (#1687): as the time is up its pause and stop go; the page's first tile, a button, never a field.
  '/src/app/gmTimers.tsx': 1,
  // After a give that leaves things (Francis picked A, 24 Nov; #1672), the hand that took the given row's place, a
  // button, never a field. (Back to the hoard's box as its sheet closes is the Dialog's own rule now.)
  '/src/app/TreasureHere.tsx': 1,
  // After a person's coin leaves her list (EB4, #801; page 74, finding 11): the row after it, else "Edit the piece's
  // words"; both buttons, never a field.
  '/src/app/PersonSheetView.tsx': 1,
  // After the find card's "Got it" in the prompt slot (K18d), where focus fell to the page: the first notice tile's "Got
  // it" (#1689), a button, never a field.
  '/src/app/CallCard.tsx': 1,
  // After a pick is added or removed, or Add one opens the list (#2571), where the tapped button goes: Add one, a
  // button, or the list to choose from; never a text field, and only after a tap.
  '/src/app/CampaignFields.tsx': 1,
  // The marching order's list (97-P4, #1656): the arrow just tapped keeps the focus as its row moves, a button, only
  // after the tap, never on open and never a field.
  '/src/app/MarchingOrderList.tsx': 1,
  // An inn's rooms (#2269): the row's Taken, a button, as the button that took the room has gone; only after the tap,
  // never on open and never a field (the pop-up holds none).
  '/src/app/InnPopUp.tsx': 1,
  // The rule reader on a phone (#1742): the pop-up's card itself as the list turns to a page or back, since the button
  // tapped has gone; only after the tap, never on open and never a field (the reader holds none).
  '/src/app/RuleReader.tsx': 1,
  // The encounter over the place's card (#1679): the panel or the card itself (both tabindex -1) after a swap's tap,
  // whose button has gone; and the panel when an encounter puts the place's card, with the focus in it, out of reach.
  // Never a field.
  '/src/app/EncounterStage.tsx': 2,
  // The trap's pop-up (#1697): as it opens, the state the trap is in, a button, so the first focus is not the eye that
  // shows the row to the players; its card while the state is read. It holds no field.
  '/src/app/TrapPopUp.tsx': 1,
  // Hooks and rumours (#1685): back from a step, the row it came from; only after a tap, a button, never a field (the
  // sheet holds none).
  '/src/app/HooksAndRumours.tsx': 1,
  // Its "Who hears it?": the list of who has it, when the End just tapped (or "Ended") has gone and the focus fell to the
  // page; never on open and never a field.
  '/src/app/HooksWhoHears.tsx': 1,
  // A door's pop-up (#1793): the card itself as it opens, never a field: an Enter still held from the map's door would
  // else tap its first button.
  '/src/ui/DoorPopUp.tsx': 1,
  // The question from the button (#1876): its card as it opens, and Tab's wraps round its buttons; it holds no field.
  '/src/ui/ButtonAsk.tsx': 2,
  // The pop-up from the button where a screen hands it the focus (#2547): its card once it is placed, and the tapped
  // button again when it closes; it holds no field.
  '/src/ui/ButtonTip.tsx': 2,
  // After the GM marks a spell book (#1000): the book's name, a button, since the mark tapped goes with the change; only
  // after the tap, never on open and never a field (the pop-up holds none).
  '/src/app/SpellBookSheet.tsx': 1,
  // A door tapped on the GM's map (#1793): that door's button, so that its pop-up gives the focus back there.
  '/src/ui/GmDungeonMap.tsx': 1,
  // Memorise and Pray (#2138): the row's plus, as the minus that took the last copy out goes; a button, only after the
  // tap, never on open and never the search.
  '/src/app/SpellLevelsSheet.tsx': 1,
  // The arrival in a town (#2252): itself (a dialog, tabindex -1) as it comes, and again when something under it takes the
  // focus; Tab's step between its buttons; and its End button, as the pop-up that asks (twn-87) closes. It holds no field.
  '/src/app/TownArrival.tsx': 4,
  // The tree of places (#2496): the level that a tapped name or row opened (a section, tabindex -1), as what was tapped
  // has gone; never on open.
  '/src/app/PlaceTree.tsx': 1,
  // The one field here: End expedition's New place (#2496), only as the GM's own tap turns that button into the field
  // (06, "a field takes focus on a tap"); never on open, also where the pop-up opens with the field
  // (`endExpeditionPlaces.test.tsx` checks both).
  '/src/app/EndExpedition.tsx': 1,
  // A request's note tapped (#2417): its link, so that the pop-up gives the focus back there; only after the tap, never on
  // open and never a field.
  '/src/ui/RequestNotes.tsx': 1,
  // One file of several (#507): its preview's title (a heading, tabindex -1) as the next file takes the last one's place,
  // so a screen reader hears it; only after the tap on Start or Update, never a field.
  '/src/app/PackPreview.tsx': 1,
};

describe('no keyboard on open (A4)', () => {
  // A text field never has autoFocus, unless a spec allows it and the line above says "A4 allows it".
  it('no input or text area has autoFocus', () => {
    const found: string[] = [];
    for (const [path, source] of Object.entries(sources)) {
      for (const m of source.matchAll(/\bautoFocus\b/g)) {
        const tag = tagAt(source, m.index);
        const allowed = source.slice(Math.max(0, m.index - 200), m.index).includes('A4 allows it');
        if (tag !== 'button' && !allowed) found.push(`${path}: autoFocus on <${tag}>`);
      }
    }
    expect(found).toEqual([]);
  });

  // Every .focus() call is one of those checked: none puts the cursor in a text field.
  it('every .focus() call is a known one that never focuses a text field', () => {
    const counts = Object.fromEntries(
      Object.entries(sources)
        .map(([path, source]) => [path, [...source.matchAll(/\.focus\(/g)].length] as const)
        .filter(([, n]) => n > 0),
    );
    expect(counts).toEqual(FOCUS_CALLS);
  });
});
