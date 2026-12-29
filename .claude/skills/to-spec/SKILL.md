---
name: to-spec
description: "Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed."
disable-model-invocation: true
---

This skill takes the current conversation context and codebase understanding and produces a spec. Do NOT interview the user; just synthesize what you already know.

The issue tracker and triage label vocabulary should have been provided to you. If not, read `docs/agents/issue-tracker.md` (this repo configures the tracker there by hand; the setup skill is not installed).

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use the project's domain glossary vocabulary throughout the spec, and respect any ADRs in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

Check with the user that these seams match their expectations.

Rules for the spec's lines (the first from the retro of the fixes loop, 6 Dec):

- A line that says something is built, or "as built", names the file that holds it (a path, a function); unbuilt behaviour is written as a requirement, never as built.
- Where a frame redraws a built part, the spec line says what the frame draws. "As built" is only for what the frame leaves unchanged, with the property kept named (for example, "the accent colour") (retro of the encounter steps loop, finding 1c: "Done keeps the accent as built" while frame 78-4 redrew the button).
- A row that changes how a kind of entry reads (its words, its rows), or that changes a rule, a count, a clock or a unit, lists every reader of it (each screen, line or toast that prints it), found by searching its callers (retro of encounter loop B, finding 4: a step count that starts again at 1 had three unlisted printers).
- A spec that redraws or removes a built screen, or a part of one, copies the "What goes" list from the ruling file, every line, in its own section (the rule: `docs/06-screens-and-design.md`, The standard look, Before a redraw). If the ruling file has no list, or a line that goes or moves has no answer from Francis, stop and say so: the list belongs to the design sitting, and is not made up here (#2290).
- No line for a field or a rule that no real pack has, unless Francis himself asked for it (`docs/11-modelling-gaps.md`, its first rule).
- A spec that reads or adds a pack field starts from what the packs in use hold there. First, a session on the PC lists the field names, the ids and the shapes of the values, by neutral pack id only, with no words of a book (hard rule 2). The list stays in the private notes. The spec names each shape that the app must read, with invented examples. With no list, stop and ask for it (#2293; retro of the Magic, Player and Pack tabs: the app looked for the choices `standard` and `advanced`, the pack in use says `on` and `off`, and the rule did nothing until the day before go-live).

3. Write the spec using the template below, then publish it to the project issue tracker. Apply the `ready-for-agent` triage label - no need for additional triage.

<spec-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should be extremely extensive and cover all aspects of the feature.

## Implementation Decisions

A list of implementation decisions that were made. This can include:

- The modules that will be built/modified
- The interfaces of those modules that will be modified
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts
- Specific interactions

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.

## What goes

Only for a spec that redraws or removes a built screen, or a part of one (#2290). The "What goes" list, copied from the ruling file: each thing on the screen of today, and "stays", "moves to" (where) or "goes", with Francis's answer beside each line that goes or moves. A list of the parts that stay is not enough.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Which modules will be tested
- Prior art for the tests (i.e. similar types of tests in the codebase)

## Out of Scope

A description of the things that are out of scope for this spec.

## Further Notes

Any further notes about the feature.

</spec-template>
