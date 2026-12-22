# 01 — Product Brief

**Name:** the app (**Tome**, ruled 2026-11-07; earlier Nemeton, and Grimoire as the working title). Kept easy to change: the name never goes into database names, ids, code identifiers, the repo name or the pack format. The repository is `Ogham`; the pack format ID stays `tabletop-pack`.

## Vision

One shared, always-current record of the party (who they are, what they carry, what they own, who works for them, what happened) so the table spends its time **playing and talking, not doing paperwork**. Tabletop games are about people, not tablets.

**Three phases (Francis, 2026-12-22).** Phase 1, now: full narrative play, built on rules and mechanics. Phase 2: a GM toolkit and random generation that support narrative play. Phase 3 and later is optional and not expected in 2028: automated play, almost a parallel project built on the app's skeleton. The releases (R1 to R4) are in `08-roadmap.md`.

## Prime directive

Limit paperwork and distraction to maximize in-person play and conversation. Every screen, feature and notification is judged by: fewer taps, less reading, eyes back on the table.

**What the app is for (ruled 2026-11-01, M5 gate R3):** it speeds up bookkeeping, record-keeping and rules lookup so players get off their screens and into the narration. Pop-ups and reminders earn their place when someone might miss something or must act quickly. The app doesn't aid narration, except by revealing room descriptions and visual aids (maps, pictures, handouts). During play a player's screen is a live view of the table (clock, light, place, marching order), and players are prompted when they must act rather than left to look for things to do.

## Who it's for (R1)

- **Your group only:** 3–6 players plus one GM, OSR-style play with hirelings, domain play and downtime.
- **Devices:** tablets primarily (iPads), for the GM and the players (ruled 2026-11-01, R2); second, laptops for downtime (widescreen: the layout scales with the window; how is a design question, `10-open-questions.md`); last, phones, fully supported but used mainly for character creation and the Player, Pack and Magic tabs (2026-11-24: a ranking of care, not a limit); an optional shared screen (TV or spare tablet).
- **Play pattern:** sessions mostly in person; occasional remote play with players on a voice chat; downtime often remote and asynchronous.
- Everyone has their own login. Each campaign is fully separate.

## Design principles

1. **Glance, don't read.** The most-used info is visible without tapping.
2. **One-tap common actions.** HP, XP, coins, light and time are big +/− controls, not forms.
3. **Calm screens.** Large type, few elements, no clutter, no tiny text.
4. **Rules-agnostic and IP-clean.** The app ships with no game system's rules, tables or numbers. The GM defines or imports them as private content packs. The app ships with almost no rules of its own; rules come from setting rules and homebrew. Where the app still has a default (containers add capacity, side initiative and so on), it's a fallback, used only when no attached pack says otherwise.
5. **Logged and reversible.** Every change is recorded with who and when, and can be rolled back. Simple log by default, verbose on request.
6. **The GM has final say.** Fiat can overrule any rule, result or vote, and is logged.
7. **The party governs itself.** Titles, charter and votes are the players' tools, and the app requires a vote only for charter changes, joining the company, and creating or assigning titles.
8. **No AI required.** The finished app runs without any LLM. AI features are optional add-ons, off by default.
9. **Built for modules.** R1 is a small core designed so later modules plug in without rework.
10. **Your data is yours.** Export everything as JSON at any time.
11. **Downtime is narrative.** Players propose what they want to do in their own words; the GM explains how it would work; the player accepts, asks for a change, or declines. The app records and carries that conversation; it does not reduce downtime to a menu.
12. **Homebrew is first-class.** A GM can make a homebrew pack (rules, setting, adventure or anything else) and load it alongside other setting rules. Where they conflict, homebrew wins by default; the GM can change which one wins, entry by entry, in the setting-rules browser.

## R1 (MVP) focus: player tracking and adventuring

The full release plan is `08-roadmap.md`; how each part behaves is `05-features.md`.

**Built**
- Accounts, campaigns, GM and players, parties (optional), invites
- Characters with GM-defined fields and portraits; creation **guided** from the rules pack or **freeform**; XP, the party's XP, level-up and training
- Inventory with containers, encumbrance (none, armour, coin **or** slot, chosen per campaign), personal purses, the Party Stash and dividing its coin
- Magic: spells, memorising and praying, casting, patrons
- Adventure mode and Downtime mode; expeditions: turns and days, reminders, light, weather, travel, camp and rest, marching order
- Places, towns and dungeon maps, shown to the players as the GM reveals them; the Scene tab on every player's device (a spare tablet or small monitor can show it for the table)
- Encounters up to the fight: surprise, distance, initiative, reaction; statuses
- The campaign log with notes (simple and verbose), Undo, fiat
- The Rules library: packs by upload, homebrew in the in-app editor
- Messages, requests, and Notices for what waits on someone
- Rules and the last-seen campaign readable offline

**Planned in R1, not built**
- Fights on a screen (the engine is built): tracker, damage, death, morale, escape
- Party fund ledger, Split Loot, the party charter
- Voting, and titles (hats; Treasurer and Archivist carry powers)
- Hirelings, holdings, organizations and long-term projects with their full working, after one full design session
- In-app alerts; changing things offline; dictation for quick text; exporting everything as JSON

## Out of scope for R1

- Any built-in rules, tables or numbers from a published system
- In-app PDF parsing (conversion happens outside the app; see `07-content-packs.md`)
- AI features of any kind (planned for R4, with room left in the architecture)
- Email/SMS notifications (email R3, SMS later)
- Public sign-up, multiple groups (later, if ever)
- Native iOS/Android apps
- Dice rolling (dice stay physical, results are entered quickly)

## Success criteria for R1

- A player updates HP, coins or a torch in ≤2 taps.
- The GM advances time in 1 tap; nobody tracks light on paper.
- Entering initiative for a combat takes under 15 seconds.
- End of session wrap-up (XP, loot, log) takes under 3 minutes.
- After two real sessions, the group prefers it to their current method.
