---
name: to-tickets
description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
disable-model-invocation: true
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

The issue tracker and triage label vocabulary should have been provided to you. If not, read `docs/agents/issue-tracker.md` (this repo configures the tracker there by hand; the setup skill is not installed).

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use the project's domain glossary vocabulary, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first

</vertical-slice-rules>

Give each ticket its **blocking edges**: the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Every frame of the mockup has a home.** List each frame of the spec's approved mockups by its name (`64-A1`). Beside each, write the ticket that builds it, or "as built" when the screen already matches it. A frame with neither stops the breakdown: add a ticket, or ask. Show this list with the breakdown in step 4. (Retro of the player-pack loop, finding 8: the chip group, frames 64-A1, A4 and A5, had no ticket, and became ⚑ at sitting C.)

**Every line of the "What goes" list has a home.** This is the other direction: the frame list finds a new drawing with no ticket, and this list finds an old thing with no place. When the spec redraws or removes a built screen, or a part of one, take each line of its "What goes" list (the rule: `docs/06-screens-and-design.md`, The standard look, Before a redraw). Beside each, write the ticket that builds or moves it, "as built" when it stays untouched, or Francis's yes to its going, with the ticket that removes it. A line with none of these stops the breakdown, and so does a redraw or a removal whose spec has no list: ask. Each ticket that removes an old part gets this acceptance criterion: "Before anything is removed, each thing the old part shows or does is checked against the spec's What goes list; a thing that is not on the list goes to the driver, not out of the app." Show the list with the breakdown in step 4. (Retro of the Magic, Player and Pack tabs, finding 1: Point to point, an item's power, Value and Cost, and weapon skills were dropped, and nobody told Francis.)

**A spec that adds pack fields gets a Pack Creator ticket.** When the spec adds or changes pack fields (`docs/07-content-packs.md`), list each private pack that needs them, by neutral pack id only (no book or pack title). Ask the user in step 4 which packs need them; the Pack Creator confirms. If none does, add no ticket and say so. Otherwise add one Pack Creator ticket (a seat on the PC, `.claude/skills/pack-creation/`), blocked by the pack-fields ticket and done before sitting C, so the sitting uses a real pack. Show the pack list and the ticket with the breakdown in step 4. (Retro of the dungeon maps loop, finding 4: PR 972 added `vtt`, `door`, `fromSquare` and `toSquare`, no step asked which packs need them, and the big map showed unfound secret doors to players as ordinary doors.) **The invented test pack copies each shape** that the spec names from the packs in use (`to-spec`, the pack field rule): the ticket that reads the field has this as an acceptance criterion. **When the pack tickets are left for later,** the first try of the real packs on the new app is a ticket of its own, on the PC, done before the review. (#2293; retro of the Magic, Player and Pack tabs: every test used an invented pack written to fit the app.)

**A loop that feeds a character from a pack gets a walk.** When the spec changes creation, level up, or a rule that a pack feeds, add a ticket "walk the real packs", done before the loop's review: `npm run pack:walk -- <pack files>` on the PC, with and without `--options on` (`docs/testing.md`). Each fault is compared with the open tickets before a new one is filed. (Retro of 2 Jan 2027, finding 2; #2867.)

**More than 25 tickets is said out loud.** Count the tickets. Above 25, write the count at the top of the breakdown, say that the loop then gets a second review, at its middle (`.claude/README.md`, Review before a merge), and offer a split in two parts that go live one after the other, where the screens allow it. Name the ticket where the first part ends, and what a person at the table sees between the two. When no split works, say why in one line. (#2234; retro of the Scene build: 143 tickets in one loop, and 20 must-fix faults found at its middle.)

**No ticket for a guess.** A ticket, or a line of one, for a field or a rule that no real pack has is left out, unless Francis himself asked for it (`docs/11-modelling-gaps.md`, its first rule). An example invented for a test is not a need.

**Count "every" and "each".** A ticket whose acceptance criteria say "every" or "each" over a kind of thing (command, screen, reader, field) is counted on the base before the draft is shown: run a `grep` for that kind of thing and write the result in the ticket's text, "N call sites in M files, found by `<grep>`". Over 15 files, split it in the draft (by module or folder, each piece its own ticket, as a wide refactor's batches are), not after a builder starts. (Retro of fixes loop 3, finding 4: #866, "each undoable command answers its `ChangeTarget`", was split into six after its builder stopped to ask about its size.) **A ticket that moves or removes things** counts, on the base, the ones that will move or go beside the ones that are there: "5 of 105 cases move". When few move (under about one in ten), the work joins the ticket it is blocked by, or the one before it in the list. (Retro of Scene advance, finding 5: a ticket named 105 test cases; its builder moved 3 and split 2.) **A split count adds up:** when one count is split across tickets, the breakdown lists each file the grep finds in exactly one ticket, or on one "kept as is" line, and the tickets' numbers and that line add up to the count, before the breakdown is shown in step 4. Check it with the grep's file list, not by reading the tickets. (Retro of the Notices loop, finding 3: each toast ticket wrote "95 files" and its own list; together they missed 8 files, and one kept a toast the spec drops.)

**A tool from another loop is a blocker.** An acceptance line that needs a tool, script or kit from another loop's unmerged ticket (a timing kit, a harness) gets that ticket as a blocker, or moves to a follow-up ticket that the user sees in step 4. (Second retro of the device copy loop, finding 4a: every timed step of a speed loop was "not run", because the kit sat on another loop's branch with no blocker link.)

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 4. Quiz the user

Present the proposed breakdown as a numbered list. For each ticket, show:

- **Title**: short descriptive name
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work

Then the frame list from step 3: each frame and its ticket, or "as built". Then the "What goes" list from step 3, the lines that go or move first: each line and its home (#2290).

Ask the user:

- Does the granularity feel right? (too coarse / too fine)
- Are the blocking edges correct: does each ticket only depend on tickets that genuinely gate it?
- Should any tickets be merged or split further?

Iterate until the user approves the breakdown.

### 5. Publish the tickets to the configured tracker

Publish the approved tickets. **How** depends on the tracker `docs/agents/issue-tracker.md` configures; the tickets are the same either way, only the shape of the blocking edges changes:

- **Local files** → write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first). Each file's "Blocked by" lists the numbers/titles it depends on. Use the per-ticket file template below: one ticket per file, never a single combined file.
- **A real issue tracker (GitHub, Linear, …)** → publish one issue per ticket in dependency order (blockers first) so each ticket's blocking edges can reference real identifiers. Use the platform's native blocking relationship where it has one; otherwise set each ticket's "Blocked by" to the blocking issues. Name each blocker by its issue number (`#357`): a draft's file name or title is rewritten to the number once that blocker is filed, which is why blockers are published first. If the source was an existing issue, make each ticket its sub-issue (tracker doc's operation). Apply the `ready-for-agent` triage label unless instructed otherwise; the tickets are agent-grabbable by construction.

Work the **frontier**: any ticket whose blockers are all done. For a purely linear chain that means top to bottom.

Do NOT close or modify any parent issue.

<local-ticket-template>

# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Status:** ready-for-agent

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

</local-ticket-template>

<issue-template>

## Parent

A reference to the parent issue on the tracker (if the source was an existing issue, otherwise omit this section).

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)". Omit this section when blockers were set as native edges.

</issue-template>

In either form, avoid specific file paths or code snippets: they go stale fast. The "every"/"each" count above is kept: its `grep` line, not a file list. One exception: a ticket that removes or hides a field from a copy lists every reader of that field (a search result, file and line), each marked holder or GM. Another exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.
