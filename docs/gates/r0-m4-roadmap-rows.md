# R0 and M1 to M4: the roadmap's rows as they stood

History. Cut unchanged from `docs/08-roadmap.md` on 2026-12-07 (docs clean-up, step 2.7), when each passed milestone became one row there. The gate lists themselves are in `docs/testing.md` (Manual checklist). Never a rule: `08` and the specs say what is true now.

## R0 — Foundations (Oct 19 → Nov 8, 2026) — gate passed and done Oct 18, 2026

- ✅ PC set up: Git, Node, Claude Code, editor
- ✅ GitHub repo created; these docs committed
- ✅ Supabase project created (free tier; URL configuration, email sign-in only, account two-factor on); Vercel account, live at https://grimoire-orpin.vercel.app
- ✅ App skeleton: React + TypeScript + Vite + PWA, runs locally and installs on the iPad
- ✅ Design tokens for the Folio look (light and dark)
- ✅ **Clickable mockups** of Player, Pack, Events, GM console and combat tracker, made as design mockups in the claude.ai Project (no code), reviewed on phone and tablet — done 2026-10-18: R1 design approved (the "Grimoire R1 Final Review" canvas, 26 screens; source files in `docs/design/r1/`)
- ✅ After every mockup has its initial approval, all approved boards are assembled into a fresh design canvas for Francis's final review; only then are they approved for the R1 build.
- ✅ React app shell with design tokens only, matching the approved mockups (no real screens until M1)
- ✅ Regression testing foundation (npm run check, GitHub check on every push, docs/testing.md)

## R1: M1 to M4

| # | Milestone | Due | Gate check |
|---|---|---|---|
| M1 | Command layer (commands and `can()`, no events yet), accounts (email-code sign-in), campaigns (name and sigil), companies data model, members, GM-defined fields, characters with portraits (race and class list in the model), freeform character creation, invites with creation on join, character switching, Player screen, tablet and phone layouts; Resend and Supabase custom SMTP on mail.withywindlegrove.com with the 6-digit code (done Oct 19, 2026); click-through smoke tests and access-rule tests | Nov 29, 2026 — gate passed and done Oct 20, 2026 | Two test logins can see one party ✅ |
| M2 | Event log inside every command (simple/verbose), notes, rollback, fiat | Dec 13, 2026 — gate passed and done Oct 21, 2026 | Change HP, undo it, see both in the log ✅ |
| M3 | Account content library, pack import (JSON v1 and v2, Markdown v1), rules options at campaign creation (all five steps), the Campaign screen's setting-rules section and a Rules library, homebrew stacking, formula evaluator (hooks shown as text; the hook runner is in M4b), in-app editor for every kind (brought forward from R2); `content-pack-converter` skill tested on one real source; the private test pack imports cleanly | Jan 24, 2027 — gate passed and done Oct 23, 2026 | Import the private test pack, pick options, see classes, items and stat blocks ✅ |
| M4 | Brand settings file and the app shown as Nemeton (step 1); inventory, add and equip, Party stash, the shared roll prompt, containers (add or hold-only), none/armour/coin/slot encumbrance (modes offered only when the setting rules supply their data; per-section byOption), tier tracking, item charges (visible or hidden per pack), GM-only item fields; text size setting, At hand pins, Arrange this screen, Urgent strip (framework), page references in rules popups, campaign sheet fields shown in the homebrew section, designed with the sheet and sheet layouts; Ogham's sayings on empty screens (step 6; taken out of R1 at the gate, 2026-10-24). **Done: gate passed 2026-10-24.** Plan approved 2026-10-23: 7 steps, about 16½ days. Fallback only if it runs long, and only on Francis's say-so: pins, Arrange and the Urgent strip move to the start of M5 | Feb 7, 2027 | Load bar changes correctly in every mode, checked against a set of test characters with hand-worked numbers for each mode, using the test pack's real tiers (slot mode from a small invented homebrew test pack) |
