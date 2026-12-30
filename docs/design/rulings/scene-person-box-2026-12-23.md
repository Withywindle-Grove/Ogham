---
status: pending
milestone: the Scene build (the place card)
absorbed-into: (none yet; docs/specs/scene-build.md SB3, "Migration M1: what was shown", and SB14 are to take it)
supersedes: the traits in a person's box on the players' place card (frame 97-P2, and 97-Q10 on a phone, of docs/design/mockups/december/97-scene-sitting-a.html)
---

# What a person's box shows players (2026-12-23)

Asked in the project chat at 18:48 UTC, beside frame 97-P2 and one person of a private pack: should players get only the name and the safe description? Francis, 18:49 UTC: "Yes".

## Ruling

- **spb-1** When the GM shows a person's box, players get only the person's **name** and the **description the pack wrote for players**. What the person wants, how they act, what they carry and every other line stay with the GM. The GM's own box does not change.
- **spb-2** (the coordinator, 23 Dec, 18:59 UTC, following spb-1) A pack may give a person a **name for players** (`playerView.name`), for one whose printed name is itself a secret. Players read it wherever the app names that person; the GM's pages read `name`. From 19:34 UTC a stat block may have one too, for a creature that is one secret being. In a fight, once one is stored, the order is the name the GM gave the foe, the pack's name for players, then `name`.

## Readings (Claude's)

1. The name is the person's entry's name, never the box's title: a title may hold a rank or a class.
2. The description is `playerView.description`, never the box's first line: it may hold a secret.
3. A person with no description for players gives the name alone, and `pack:check` says so.
4. It is about the box. A row of the place's text about a person ("Ferryman." on 97-P2, with its list) is a row of its own with its own eye, and reads as written, as approved.
5. A creature's box stays as approved: its name and words, never its stat line or what it does.
6. pn-1 (a players' name the GM gave) is about places. A person has no such name in the app, so there is none to keep in force.
7. spb-2 is the database's rule: the shown box, a sent hook's giver, a mentor shown to players, an encounter's other side, and the party's XP line for foes (so lu-35's words name such a creature by its name for players). A name for players that can't be read never falls back on the printed name.
8. The log line and the stored row of a mentor, an encounter or the party's XP keep one name for the GM and the players, so the GM reads the name for players there.
