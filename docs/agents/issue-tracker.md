# Issue tracker: a spec file and GitHub issues

Read by the loop's skills (`to-spec`, `to-tickets`, `implement-spec`, `code-review`). Ruled 2026-11-27 (lp-4, `docs/design/rulings/process-loop-2026-11-27.md`).

## The split

- **A spec is a file:** `docs/specs/<name>.md`, committed on the spec's branch. Francis reads its plain-language part at sitting B.
- **A ticket is a GitHub issue** in `Withywindle-Grove/Ogham`. Its merge into the spec's integration branch closes it (Close, below).

## When a skill says "publish to the issue tracker"

- **For a spec:** write `docs/specs/<name>.md` and commit it. Then create one parent issue titled `Spec: <name>` whose body is the path of the file and nothing else.
- **For a ticket:** create one issue, as a sub-issue of the spec's parent issue.

## Conventions

- **Tools.** In a cloud session use `gh api` (REST) only: `gh issue …` and `gh pr …` fail there. On the PC, `gh issue …` works too. The calls (`<path>` is `repos/Withywindle-Grove/Ogham`):
  - read: `gh api <path>/issues/<n>`; create: `gh api <path>/issues -f title=… -F body=@<file>` (a ticket ready to build adds `-f 'labels[]=ready-for-agent'`); comment: `gh api <path>/issues/<n>/comments -F body=@<file>`; close: `gh api -X PATCH <path>/issues/<n> -f state=closed`
  - sub-issue: `gh api <path>/issues/<parent n>/sub_issues -F sub_issue_id=<id>`; blocked by: `gh api <path>/issues/<n>/dependencies/blocked_by -F issue_id=<id>`. Here `<id>` is the issue's `id` field, not its number.
- **Label.** A ticket ready to build carries `ready-for-agent`. No other triage label is used.
- **Blocking.** Use GitHub's native "blocked by" link where the tool offers it. If it does not, the first line of the ticket's body is `Blocked by: #<n>, #<n>`. A ticket is startable when every blocker is closed.
- **Close.** A ticket closes when its work merges into the spec's integration branch: comment with the commit, then close. The parent issue closes when the spec's pull request merges.
- **Never** file an issue in another repository.

## A ticket's size (lp-6; the number since 22 Dec 2026)

A ticket must fit one fresh worker: about 100,000 tokens of its own reading and work, on top of what a thread holds before its first action (about 81,500 on 22 Dec 2026, so about 180,000 in all). Split a larger one. So every ticket:

- names the sections of the spec it implements, by heading;
- names the parts of `docs/` it needs by file and heading, never a whole file (`docs/05`, `06`, `09` and `testing.md` are each too large to read whole);
- names its mockup's file and approval date, or says "none: data and logic only" (mockups first);
- carries `Row: <issue number>` as the first line of its worker's brief.

## What a ticket never does

A ticket does not change approved behaviour or a screen without a mockup Francis has approved. If it would, the worker stops and writes a scope check (`docs/08-roadmap.md`, "Scope checks").
