---
status: pending
milestone: repairs after the big test (parent #2369)
absorbed-into: the rows of `docs/06-screens-and-design.md` (Book rows, Quest sheet, Calls to adventure, Hooks and rumours) follow in a second pull request, after PR #2319; `docs/07-content-packs.md` §7a follows with #2418
supersedes: in part p2p-15, ⚑ 8 (where the line "Calls to adventure" shows; raq-7)
---

# People's requests as quests (2026-12-28)

From the big test's finding F39. Francis: requests that people make "are mini-quests that should be trackable calls to adventure like rumors and hooks". He approved two pictures on 28 December 2026: where players find a request (21:47 UTC, "A. In Hooks") and how the GM gives one (21:53 UTC, "Approve"). The pictures stand in grimoire-notes, `scratch/requests-as-quests/pictures/` (`q1-quest-*`, part A; `q2-gm-*`); their words are invented. They are the app's own screens with the change drawn in, so they are no mockup page with frames; the tickets name each file. The phone is Claude's to approve.

| Id | Ruling | Whose |
|---|---|---|
| raq-1 | A request that the book writes under a person is a hook of the pack. Players find it in Quest, under Hooks, with its words, who asked, where and on which day. No tab of its own. A giver that the pack keeps for the GM is left out, as for any hook (#1906). Archive and End work as for any hook | Francis |
| raq-2 | On the GM's card the book's label ("Requests") is a link, and the stabbed note stands after the request's last word. A tap opens the pop-up that asks who hears it | Francis |
| raq-3 | Once it is told, "✓ Given" stands in the note's place. The link stays: the GM can tell someone else, or end it | Francis, the picture; the second sentence is Claude's |
| raq-4 | Players get the book's words without its asides to the GM and its page references. The GM reads the aside under the crossed eye, and the book's whole words at the place. The eye of that row still shows the whole row, asides too, when the GM taps it, as for every row | Francis, the picture; Claude, the page references (hard rule 5) |
| raq-5 | The request's name is the person's name as players may read it (`playerView.name`, else `name`) and the book's own label ("Odo Marsh: Requests"), never a made-up title. Where the pack keeps the person's name for the GM and gives players no other, it is the label alone ("Requests"): a send copies the name to the player's device (hard rule 5) | Claude, from Francis's "App should not create new rules or infer with very few exceptions" (28 December) |
| raq-6 | Only what the book itself writes as a request is one. A want, a fear or a claim is none | Claude, from the same words |
| raq-7 | At a place outside a settlement, a hook that the place's own text links does not bring up the line "Calls to adventure": the note says it already. Any other hook of a person there does, as before | Francis, 28 December, "yes to all" (question 38: does the line come up because of a request? Advice: "no, only in a settlement"); the words on a linked hook are Claude's |

The pop-up's title is not ruled here: Francis took "Who hears it?" out on 28 December, and PR #2319 carries that.

What goes: nothing.

No migration and no new pack field: a hook has the words, the pay, the giver and the place already, and the link kind `adventureHook` is in the format.

Tickets: #2417 (raq-1 to raq-4, raq-7), #2418 (the format's words, raq-4 to raq-6), #2419 (the pack).
