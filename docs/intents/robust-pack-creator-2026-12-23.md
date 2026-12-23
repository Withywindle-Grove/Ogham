# Intent: a pack creator that is robust, and publishable

Author: Francis · Date: 2026-12-23 · Status: accepted (his card answer "Measure first", 23 December 2026: stage 1 first); his messages of 23 December 2026 in the project chat; compiled by Claude

## Problem
A change to the pack format becomes hand work on each private pack: about 35 pack tickets wait. A review reads every room of every dungeon again. Nothing measures the pack-creation skill, so a fault shows at the table or in a review. A book also holds things that the format or the app has no place for yet, and nothing marks them in a pack, so a new app function means a new read of the books.

## Outcome
A format change reaches the packs by script, or with a short work list. Francis looks at a short fixed list (maps, pictures that players see, open readings, misprints) and at what a check marked, not at every room. What the app cannot play yet is found early, kept as the book's text with a mark, and counted. The skill is publishable at every stage, with no date to publish.

## What Francis said (his words)
1. "Fix it now and give me a concrete plan for how we can turn this into a real robust skill. I don't want to have to manually update packs and go line by line in every room, in every dungeon. And I also want this to eventually be publicly available alongside of the app itself so that users can create their own packs reliably without a host of gaps and issues and misreads, etc., that we see on a regular basis."
2. "It's a good plan - but how does it account for gaps before publishing? I know it offers a solution to end users who find gaps, but I'm talking gaps while it's still being developed before we release it publicly." He named two of his books as examples: a book of generators, and a setting explored by hexes.
3. "There will be a lot of functionally added to the app which is not yet modeled"
4. "To be clear I am in no rush to publish but I do want my end product to be publishable if I do choose"
5. "I also like the idea that gaps by other users are shared with us the developers for the roadmap similar to what you state above"
6. On the order, by card: "Measure first" (an invented test book with a score for the skill comes first).

## Touches
`.claude/skills/pack-creation/` (the skill, its roles and tools), `scripts/` (the pack checker, new tools), `docs/07-content-packs.md` (one mark for an entry that waits for an app function), `docs/11-modelling-gaps.md` (a count per row), `docs/pack-checker.md`, `docs/testing.md`. The public kit's parts that a person sees (an import report, a way to send a gap) need a design sitting and a mockup.

## Constraints
Hard rule 1 (no AI in the app: the skill runs in the user's own AI tool). Hard rule 2 (no game IP: the test book is invented; no real name or book text in the skill, its tools or its tests). Hard rule 5 (a mark never names what is hidden). Packs stay private and are never committed. No step of the skill may need Francis's PC. The rights question is answered by Francis before any release. The waiting pack tickets and the new Scene do not wait for this work.

## Out of scope
Sharing packs between accounts. Making a pack by hand without an AI (parked in `08-roadmap.md`). Generators and hex play themselves: this intent only finds, marks and counts what waits for them.

## Open questions
- ⚑ The rights question before a release: is legal advice needed?
- ⚑ How a user's gap is sent to us, and where a book's title is kept (the public register holds neutral ids only).
- ⚑ The spend for one run of the test book, once its first run has measured it.

## Links (filled in later)
Plan: grimoire-notes `scratch/pack-creator/PLAN.md` (stages 1 to 6, the faults met and the check for each) · Ruling: — · Mockup: none for stages 1 to 4 (data and logic only) · Spec: `docs/specs/pack-creator-test-book.md` (stage 1) · Pull request: —
