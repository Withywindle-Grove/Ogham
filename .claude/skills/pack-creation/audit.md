# The audit of a book

The owner's notes on a book, section by section, for the Pack Creator to build from (7c-5 A, 7c-6 A). Optional, preferred. Copy this file beside the pack as `<source-slug>-audit.md` ([`SKILL.md`](SKILL.md) §1; how it gets there: the private pack runbook) and fill one block per section. With no audit, the Pack Creator writes its survey in this same template and the owner corrects it before the build. How the skill reads it: [`SKILL.md`](SKILL.md), §2.

## The template

One block per section of the book, in the book's order:

```
### <the section's heading as printed> (pp. <first>–<last>)
- Part: <rules | toolkit | adventure>
- Tags: <words from 07's closed list, as listed, no brackets>
- Stat-block kinds: <words from 07's closed list, only where the section has stat blocks>
- <free lines of guidance, as many as help>
```

The words come from 07's closed lists, never restated here, so an audit needs no second pass to fix its words:
- **Part:** a part's `kind` ([`parts`](../../../docs/07-content-packs.md#format-additions-from-the-zine-compendium-survey-ruled-2026-11-01)).
- **Tags:** the 19 words of [`tags`](../../../docs/07-content-packs.md#format-additions-from-the-zine-compendium-survey-ruled-2026-11-01), spelled and cased as listed.
- **Stat-block kinds:** the closed list under [statBlocks](../../../docs/07-content-packs.md#statblocks), `kinds`.

A section that fits no word on a list says so in a free line; the Pack Creator asks rather than guesses ([`SKILL.md`](SKILL.md), §5).

## Auditing well

Your time helps the build most where the book is unclear to someone who has not played it:
1. **Read the section before you tag it**, never tag from its heading alone.
2. **Say where a section belongs in play** when it isn't obvious: what the GM uses it for, and when.
3. **Name what is not what it looks like:** a table that is really a list to choose from, a sidebar that is a rule, two sections that are one rule printed twice, a rule the book later changes.
4. **Say who may see it** when the book doesn't: players, the GM, or a part of each.
5. **Name what to leave out,** and why (flavour, a rule for another game, an example of play).
6. **Point at the errata** you know of, by page.
7. **For an adventure, say what the new Scene can't tell from the page:** a row the players must never be shown, two traps described in one paragraph, which of two printed encounter rules holds where, a magic thing's plain face name when the book gives only its true one. The rows, boxes, stacks and pictures themselves need no list: the roles build them from the book ([`SKILL.md`](SKILL.md), §6).
8. **For a setting, say which sections are rules on characters,** and their order in the chapter where the contents page does not give it; and which of them the players must not read.
9. Skip what the book says plainly: the build reads every word anyway.

## An invented example

```
### Crossing the mire (pp. 12–15)
- Part: rules
- Tags: Expedition Mode, Encounter Tables
- The fog table is rolled at each crossing, not each turn.
- The sidebar "Lantern lore" is a rule, not flavour.

### The Bog lurker and kin (pp. 16–17)
- Part: toolkit
- Tags: Bestiary
- Stat-block kinds: animal
- The "kin" are the same creature at three sizes; one block each.
```
