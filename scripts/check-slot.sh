#!/bin/bash
# Runs a command (a full check, or a commit whose hook runs it) in a check slot, so a cloud container runs at most
# OGHAM_CHECK_SLOTS of them at once (default 1). Logs each run's slot, start, end and seconds to /tmp/ogham-check-times.log.
# Usage: scripts/check-slot.sh git commit -m "..."   or   scripts/check-slot.sh git merge --no-ff <branch>
#        or   scripts/check-slot.sh npm run check
#        or   scripts/check-slot.sh git merge --no-ff --fixes-red <fix branch>   (the one merge allowed onto a red tip)
#        or   scripts/check-slot.sh git merge --no-ff origin/main   (after git fetch origin main; also allowed onto a tip
#             whose only fault is that its pull request conflicts with main)
# A docs-only commit skips the slot (the docs fast lane, below).
# Why one: four at once on four cores made tests time out; two at once (Francis's trial, 24 Nov) still timed out the
# Scene UI tests, so back to one (docs/09-decisions-log.md, [process], 24 Nov). OGHAM_CHECK_SLOTS=2 allows a second.
# Where `flock` is missing (Windows Git Bash), a slot is a lock directory (`<lock>.d`, made with an atomic mkdir and
# holding the owner's PID), removed on exit; one whose owner has gone (a hard kill) is cleared by the next run
# (docs/09-decisions-log.md, [process], 27 Nov). OGHAM_CHECK_TMP moves the locks, the log and the outputs (for testing only).
# Each run's full output is kept in /tmp/ogham-check-out/<worktree folder>-<HHMMSS>.log, named on an `out` line right
# after its `end` line, so a builder resumed after a failed commit reads the real cause (retro of loop 7b, change 2).
# The output goes to that file while the run lasts and is printed when it ends (no colour, as with any file).
# The `end` line still ends with the worktree path: the builder brief's wait matches on that.
TMPD=${OGHAM_CHECK_TMP:-/tmp}
LOG=$TMPD/ogham-check-times.log
OUTD=$TMPD/ogham-check-out
SLOTS=("$TMPD/ogham-check.lock" "$TMPD/ogham-check-2.lock")
[ "${OGHAM_CHECK_SLOTS:-1}" = "1" ] && SLOTS=("$TMPD/ogham-check.lock")

# A node_modules copied with `cp -al` can hold a link back to itself (node_modules/node_modules), which breaks the UI
# tests locally. Only a symlink is removed, never a real folder (docs/09-decisions-log.md, [process], 27 Nov).
if [ -L node_modules/node_modules ]; then
  rm node_modules/node_modules && echo "$(date -u +%T) removed link node_modules/node_modules $PWD" >>"$LOG"
fi

# Free disk on this folder's filesystem, printed at the start of each run; under OGHAM_CHECK_MIN_FREE_GB (default 5)
# the run stops at once, before the lock, with an end line so a waiting builder sees it (retro of the creation loop,
# finding 2: a full disk failed a commit after 275 s). Where `df` can't say, the run goes ahead.
free_kb=$(df -Pk . 2>/dev/null | awk 'NR == 2 { print $4 }')
if [ -n "$free_kb" ] && [ "$free_kb" -eq "$free_kb" ] 2>/dev/null; then
  free_gb=$((free_kb / 1048576))
  echo "check-slot: $free_gb GB free on this folder's disk."
  if [ "$free_gb" -lt "${OGHAM_CHECK_MIN_FREE_GB:-5}" ]; then
    # The message also goes to an out file named on an `out disk` line, as a real run's does, so a builder reading the
    # newest out line after this end line reads this stop, not an older run's log (review of #681, finding 2).
    mkdir -p "$OUTD"
    out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
    {
      echo "check-slot: stopped: the disk is nearly full ($free_gb GB free; a check needs ${OGHAM_CHECK_MIN_FREE_GB:-5} GB)."
      echo "Free space first: remove each finished worktree (git worktree remove <folder>), then run this again."
    } >"$out" 2>/dev/null
    cat "$out" 2>/dev/null || echo "check-slot: stopped: the disk is nearly full ($free_gb GB free)."
    now=$(date -u +%T)
    printf '%s\n%s\n' "$now end disk rc=1 secs=0 $PWD" "$now out disk $out" >>"$LOG"
    exit 1
  fi
fi

# A commit or a merge is typed `git commit` or `git merge`, with none of git's own options before it (#1713): the checks
# below read the word after `git`, `-c` can turn the hooks off, and `-C` points at another repository. Refused before
# the lock, with an end line.
git_subcommand() { # "$@" = the words after `git`; prints the first that is no option or option's value
  while [ $# -gt 0 ]; do
    case $1 in
    -C | -c | --git-dir | --work-tree | --namespace | --config-env | --attr-source) shift ;;
    -*) ;;
    *)
      echo "$1"
      return
      ;;
    esac
    [ $# -gt 0 ] && shift
  done
}
if [ "$1" = "git" ] && [ "${2#-}" != "$2" ]; then
  sub=$(git_subcommand "${@:2}")
  if [ "$sub" = "commit" ] || [ "$sub" = "merge" ]; then
    mkdir -p "$OUTD"
    out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
    {
      echo "check-slot: git's own options before $sub ($2) skip the slot's checks, so this $sub is refused."
      echo "Type it as scripts/check-slot.sh git $sub …, from the folder it is for."
    } >"$out" 2>/dev/null
    cat "$out"
    now=$(date -u +%T)
    printf '%s\n%s\n' "$now end args rc=1 secs=0 $PWD" "$now out args $out" >>"$LOG"
    exit 1
  fi
fi

# Under Claude Code a commit or merge runs only in a background call: a foreground one is stopped at 10 minutes, inside
# the hook. A command's text can hide the slot's words from the hook that reads it, so the slot asks here which call it
# runs in (scripts/guard-slot-background.mjs caller, #1397). Exit 2 = a foreground call; any other answer goes on.
parent_lines() { # the command lines of this script's parents, one on a line; none where there is no /proc
  local pid=$PPID
  while [ "${pid:-0}" -gt 1 ] 2>/dev/null && [ -r "/proc/$pid/cmdline" ]; do
    tr '\0\n' '  ' <"/proc/$pid/cmdline"
    echo
    pid=$(sed 's/.*) //' "/proc/$pid/stat" | tail -n 1 | cut -d ' ' -f 2)
  done
}
if [ -n "$CLAUDECODE" ] && [ "$1" = "git" ] && { [ "$2" = "commit" ] || [ "$2" = "merge" ]; }; then
  said=$(parent_lines 2>/dev/null | node "$(dirname "$0")/guard-slot-background.mjs" caller 2>/dev/null)
  if [ $? = 2 ]; then
    mkdir -p "$OUTD"
    out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
    echo "check-slot: $said" >"$out"
    cat "$out"
    now=$(date -u +%T)
    printf '%s\n%s\n' "$now end args rc=1 secs=0 $PWD" "$now out args $out" >>"$LOG"
    exit 1
  fi
fi

# A commit runs the check only through the pre-commit hook, and a merge through pre-merge-commit (retro of the kindred
# abilities line, finding 1): with the hooks off either would run none, so refuse it.
if [ "$1" = "git" ] && { [ "$2" = "commit" ] || [ "$2" = "merge" ]; }; then
  hooks=$(git rev-parse --git-path hooks 2>/dev/null)
  hook=pre-commit
  [ "$2" = "merge" ] && hook=pre-merge-commit
  if [ -z "$(git config core.hooksPath)" ] || [ ! -f "$hooks/$hook" ]; then
    echo "check-slot: the git hooks are off in this worktree, so this $2 would run no check."
    echo "The rule: npm run check passes before every commit (CLAUDE.md, Testing; docs/testing.md, Git hooks)."
    echo "Turn them on with: npm run hooks:install"
    exit 1
  fi
fi

# A merge waits for a green tip (retro of fixes loop 3, finding 2): the branch merged into must have its pushed tip's
# `check` and `database` green on CI (scripts/tip-green.mjs), or 6 merges land on a red tip unread. The one merge
# allowed onto a red or running tip is the fix for it: `git merge --no-ff --fixes-red <fix branch>` (the flag is taken
# out before git runs; the branch stays). Refused before the lock, with an end line, so a waiting builder sees it.
# A plain merge of origin/main also passes when the tip's only fault is that its pull request conflicts with main:
# tip-green judges that, asked with --merging-main (retro of the visual reworks, finding 6a; #1577).
plain_main_merge() { # "$@" = the whole command; true only for `git merge [-q] [--no-ff] [--no-edit] [-m <msg>] origin/main`
  local mains=0 main
  shift 2
  while [ $# -gt 0 ]; do
    case $1 in
    -q | --quiet | --no-ff | --no-edit) ;;
    -m)
      [ $# -ge 2 ] || return 1
      shift
      ;;
    origin/main) mains=$((mains + 1)) ;;
    *) return 1 ;; # another branch, a strategy, --no-verify: not a plain merge of main
    esac
    shift
  done
  [ "$mains" = 1 ] || return 1
  # A local branch or a tag named origin/main would win over the fetched one, so it must be the same commit.
  main=$(git rev-parse --verify --quiet 'refs/remotes/origin/main^{commit}') || return 1
  [ "$(git rev-parse --verify --quiet 'origin/main^{commit}' 2>/dev/null)" = "$main" ]
}
if [ "$1" = "git" ] && [ "$2" = "merge" ]; then
  fixes_red=
  saw_fix=
  args=()
  next_is_fix=
  for a in "$@"; do
    if [ -n "$next_is_fix" ]; then fixes_red=$a; next_is_fix=; args+=("$a"); continue; fi
    if [ "$a" = "--fixes-red" ]; then saw_fix=1; next_is_fix=1; continue; fi
    args+=("$a")
  done
  set -- "${args[@]}"
  # The word after --fixes-red must name a commit (retro of light, speed and charge, finding 2: `--fixes-red -m "…"`
  # took -m as the fix, and the merge ran on a bogus fix). Refused before the lock, with the usage line.
  # An empty word after it (`--fixes-red ""`) is refused too: `saw_fix` holds that the flag was given at all.
  if [ -n "$saw_fix" ] && { [ -n "$next_is_fix" ] || ! git rev-parse --verify --quiet "$fixes_red^{commit}" >/dev/null 2>&1; }; then
    mkdir -p "$OUTD"
    out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
    {
      echo "check-slot: --fixes-red must be followed by the fix branch, a ref git knows${fixes_red:+ (\"$fixes_red\" is not one)}."
      echo "Usage: scripts/check-slot.sh git merge --no-ff [-m \"<message>\"] --fixes-red <fix branch>"
    } >"$out" 2>/dev/null
    cat "$out"
    now=$(date -u +%T)
    printf '%s\n%s\n' "$now end args rc=1 secs=0 $PWD" "$now out args $out" >>"$LOG"
    exit 1
  fi
  # Only the bare command ends or continues a merge; the same word in a message does not (#1713).
  case "$#:$3" in
  3:--abort | 3:--continue | 3:--quit) ;;
  *)
    into=$(git symbolic-ref -q --short HEAD || git rev-parse HEAD)
    merging_main=()
    if [ -z "$saw_fix" ] && plain_main_merge "$@"; then merging_main=(--merging-main); fi
    # A fast-forward runs no hook. In the cloud a ticket's commits had the quick check only, and its merges may still owe
    # their repeat runs (scripts/github-check.mjs, scripts/github-repeats.mjs).
    no_ff=
    for a in "$@"; do case $a in --no-ff) no_ff=1 ;; --ff*) no_ff= ;; esac; done
    if [ -z "$no_ff" ] && node "$(dirname "$0")/github-check.mjs" covers; then
      mkdir -p "$OUTD"
      out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
      echo "check-slot: a merge into $into needs --no-ff: a fast-forward runs no check (docs/testing.md, A ticket's check on GitHub and The five runs on GitHub)." >"$out"
      cat "$out"
      now=$(date -u +%T)
      printf '%s\n%s\n' "$now end args rc=1 secs=0 $PWD" "$now out args $out" >>"$LOG"
      exit 1
    fi
    tip_out=$(node "$(dirname "$0")/tip-green.mjs" "$into" "${merging_main[@]}" 2>&1)
    tip_rc=$?
    echo "$tip_out"
    if [ "$tip_rc" != 0 ]; then
      if [ -n "$fixes_red" ] && { [ "$tip_rc" = 1 ] || [ "$tip_rc" = 2 ]; }; then
        echo "check-slot: $into is not green, and --fixes-red names $fixes_red as its fix: merging it."
      else
        mkdir -p "$OUTD"
        out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
        {
          echo "$tip_out"
          echo "check-slot: stopped: this merge goes onto a tip of $into that is not green (tip-green exit $tip_rc)."
          echo "Only the fix of a red tip merges onto it: scripts/check-slot.sh git merge --no-ff --fixes-red <fix branch>. When a conflict with main is the only fault, main does too: scripts/check-slot.sh git merge --no-ff origin/main."
        } >"$out" 2>/dev/null
        tail -n 2 "$out"
        now=$(date -u +%T)
        printf '%s\n%s\n' "$now end tip rc=1 secs=0 $PWD" "$now out tip $out" >>"$LOG"
        exit 1
      fi
    fi
    ;;
  esac
fi

made_commit() { # $1 = HEAD before the command (empty in a new repository); true when the command made HEAD
  [ "$(git rev-parse -q --verify HEAD 2>/dev/null)" != "$1" ] || return 1
  case $(git log -g -1 --format=%gs 2>/dev/null) in "merge "*": Fast-forward") return 1 ;; esac
}

docs_only_commit() { # true when the files HEAD changes (against its first parent) are all docs
  local base
  base=$(git rev-parse -q --verify HEAD^1 || git hash-object -t tree /dev/null)
  [ "$(git diff --name-only --no-renames "$base" HEAD | node "$(dirname "$0")/docs-only.mjs" 2>/dev/null)" = "docs" ]
}

run() { # $1 = the slot; runs the rest, keeps its output, logs it, exits with its code
  local s=$1 out
  shift
  start=$(date +%s)
  mkdir -p "$OUTD"
  out=$OUTD/$(basename "$PWD")-$(date -u +%H%M%S).log
  echo "$(date -u +%T) start ${s##*/} $PWD $*" >>"$LOG"
  echo "check-slot: the output goes to $out (tail -f it to follow); it is printed here when the run ends."
  # Straight to the file, no pipe: a leftover child holding the output open (a test worker, a watcher) would keep a
  # pipe's reader from ending, so the end line would wait and the lock stay held. The lock's fd 9 is closed for the
  # command, so such a child cannot hold the lock either.
  local before
  before=$(git rev-parse -q --verify HEAD 2>/dev/null)
  "$@" >"$out" 2>&1 9>&-
  rc=$?
  cat "$out"
  local now
  now=$(date -u +%T)
  printf '%s\n%s\n' "$now end ${s##*/} rc=$rc secs=$(($(date +%s) - start)) $PWD" "$now out ${s##*/} $out" >>"$LOG"
  # A commit or merge that landed with no Checked-tree trailer says so at the start of a long run, where no builder
  # reads it (log words, the rest retro, finding 2): say it again as the last line, and on a `note` line after the
  # `out` line. The `end` and `out` lines keep their form: builders wait on them. Only a commit this run made counts
  # (HEAD moved, and not by a fast-forward): `--abort`, "Already up to date" and a fast-forward make none. A docs-only
  # commit, by its own files, never gets a trailer, so it gets no note. Whether the trailer is lost is read from the
  # new commit itself: the full check's own tests print the same sentence from their throwaway repositories. The reason
  # is the output's first such line, which the hook prints before the check starts.
  if [ "$rc" = 0 ] && [ "$1" = "git" ] && { [ "$2" = "commit" ] || [ "$2" = "merge" ]; } && made_commit "$before" &&
    ! docs_only_commit &&
    [ "$(git log -1 --format='%(trailers:key=Checked-tree,valueonly)' HEAD 2>/dev/null | tr -d '[:space:]')" != "$(git rev-parse HEAD^{tree} 2>/dev/null)" ]; then
    local lost
    lost=$(grep -m1 -o 'No Checked-tree trailer.*' "$out" 2>/dev/null)
    [ -n "$lost" ] || lost="No Checked-tree trailer for this commit. A merge of it will run the full check."
    echo "check-slot: $lost"
    echo "$now note ${s##*/} $lost $PWD" >>"$LOG"
  fi
  # A cloud commit whose branch name is no ticket branch's says so before its long run (scripts/github-check.mjs, #2233):
  # say it again last, where a builder reads it.
  if [ "$1" = "git" ] && [ "$2" = "commit" ]; then
    local named
    named=$(grep -m1 '^github-check: ".*" is not the name of a ticket branch' "$out" 2>/dev/null)
    if [ -n "$named" ]; then
      echo "check-slot: $named"
      echo "$now note ${s##*/} $named $PWD" >>"$LOG"
    fi
  fi
  exit $rc
}

# The docs fast lane (retro of loop 2, 28 Nov): a commit whose staged files are docs only (scripts/docs-only.mjs, the
# hook's own rule) runs only the docs check in its hook, a second or two, so it doesn't wait for the slot. The tracked
# files changed but not staged must be docs only too, so `git commit -a` or a commit naming a code file still waits.
# Anything unsure (the script fails, nothing staged) takes the slot. Logged as slot "docs-only".
if [ "$1" = "git" ] && [ "$2" = "commit" ]; then
  docs_only=$(dirname "$0")/docs-only.mjs
  staged=$(node "$docs_only" --staged 2>/dev/null)
  unstaged=$(git diff --name-only --no-renames 2>/dev/null)
  if [ "$staged" = "docs" ] && { [ -z "$unstaged" ] || [ "$(printf '%s\n' "$unstaged" | node "$docs_only" 2>/dev/null)" = "docs" ]; }; then
    run docs-only "$@"
  fi
fi

if command -v flock >/dev/null 2>&1; then
  while :; do
    for s in "${SLOTS[@]}"; do
      exec 9>>"$s"
      if flock -n 9; then run "$s" "$@"; fi
      exec 9>&-
    done
    sleep 5
  done
fi

# No flock: one lock directory per slot.
clear_stale() { # $1 = a lock directory; removes it only if the PID inside names a process that has gone
  local d=$1 pid
  pid=$(cat "$d/pid" 2>/dev/null) || return
  [ -n "$pid" ] || return # being taken this moment: leave it
  kill -0 "$pid" 2>/dev/null && return
  [ "$(cat "$d/pid" 2>/dev/null)" = "$pid" ] || return # retaken since we looked
  rm -rf "$d"
  echo "$(date -u +%T) cleared stale ${d##*/} pid=$pid" >>"$LOG"
}
while :; do
  for s in "${SLOTS[@]}"; do
    d=$s.d
    if mkdir "$d" 2>/dev/null; then
      trap 'rm -rf "$d"' EXIT
      trap 'exit 130' INT
      trap 'exit 143' TERM
      trap 'exit 129' HUP
      echo $$ >"$d/pid"
      run "$s" "$@"
    fi
    clear_stale "$d"
  done
  sleep 5
done
