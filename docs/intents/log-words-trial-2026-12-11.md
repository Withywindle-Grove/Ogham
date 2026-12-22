# Intent: log words with their module, the trial

Author: Francis · Date: 2026-12-11 · Status: done (pull request 1102); accepted (Francis, 11 Dec 2026, 04:16 UTC)
Source: the architecture review of 11 Dec 2026 (notes repository `scratch/architecture-review-2026-12-11/architecture-review.html`, candidate 4; card 4 of 9 Dec). Ogham `main` at a94227b0. Rulings already in force: arch1-5, arch1-6 and arch1-7 (`docs/design/rulings/arch-pass-1-2026-11-28.md`, 28 Nov 2026), never specced until now.

Spec: `docs/specs/log-words-trial.md`. The technical line below is in `docs/09-new/claude-project-thread-ulj6km.md`.

## Francis's words

- Candidate 4: "Yes, now, with a free module" (decision card, 11 Dec 04:16 UTC). Build the trial ruled on 28 Nov now, with a trial module that no running loop edits, not requests.

## Problem

`describeEntry` in core (`src/core/events.ts:650` to the end, about 215 cases in 2,114 lines) knows every module's row shapes and words. Every new command edits this one shared file, so every loop in flight touches it. The `Command` definition (`src/core/commands.ts:60-104`) has no slot for its sentence.

## Outcome (as ruled, arch1-6 and arch1-7)

One small spec, three tickets:
1. A safety net: a test that records the sentence of every case today, before any sentence moves. Later tickets leave the record unchanged.
2. The registry's new slot on the command definition (`src/core/commands.ts`); core asks the registry first and keeps `describeEntry` as the fallback.
3. One small module moves its sentences to the slot, word for word.

From its merge, a new command writes its sentence in its own module. The other modules follow as a second spec, on Francis's word.

## Technical (Claude's, to log in 09-new with the spec)

- **Trial module: messages, not requests.** arch1-7 named requests (7 cases). The scene loop edits `src/modules/requests` now; no open branch edits `src/modules/messages` (checked 11 Dec). Messages has three cases (`message.send`, `message.close`, `message.read`; `events.ts:1659-1680`), small enough for a trial and with a sentence that reads a row's shape (`message.send`), so it tests the slot's shape.
- Nothing visible: every sentence word for word the same; mockup none ("data and logic only").
- No migration, no stored data change.

## Clashes

`src/core/events.ts` and `src/core/commands.ts` are shared by every loop that adds a command. The tickets add, not rewrite: the fallback keeps each in-flight loop's new cases working. A merge of main into a loop branch may meet a small conflict at the slot's lines.
