#!/usr/bin/env bash
# Collects the logs of this run's failed jobs for the CI triage (.github/workflows/check.yml, job triage): the last
# 400 lines of each, colour codes and timestamps stripped, into <folder>/failed.log; their ids and names into
# <folder>/jobs.tsv.
# Usage: bash .github/scripts/triage-collect.sh [folder, default triage]
# Needs GH_TOKEN (actions: read), GITHUB_REPOSITORY, GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT, all set on a runner.
set -euo pipefail
out="${1:-triage}"
mkdir -p "$out"

# A job's log is coloured, and gh 2.102 and later refuse to print a response that holds terminal escape sequences
# unless told to (until 2 December 2026 every log came back empty for that). An older gh has no such flag and no such
# refusal, so the flag is passed only when this gh knows it.
escape=()
if gh api --help 2>/dev/null | grep -q -- '--allow-escape-sequences'; then
  escape=(--allow-escape-sequences)
fi

# The run is still going (the triage job is part of it), so each failed job's log is fetched on its own.
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs" --paginate \
  --jq '.jobs[] | select(.conclusion == "failure") | "\(.id)\t\(.name)"' > "$out/jobs.tsv"

: > "$out/failed.log"
while IFS=$'\t' read -r id name; do
  echo "===== Job: $name =====" >> "$out/failed.log"
  lines=""
  if log=$(gh api ${escape[@]+"${escape[@]}"} "repos/$GITHUB_REPOSITORY/actions/jobs/$id/logs"); then
    # The last 400 lines hold the error.
    lines=$(printf '%s\n' "$log" | sed -E 's/\x1b\[[0-9;]*m//g; s/^[0-9T:.-]+Z //' | tail -n 400)
  fi
  if [ -n "$lines" ]; then
    printf '%s\n' "$lines" >> "$out/failed.log"
  else
    # Say so, in the file Claude reads and on the run's page, rather than leave the job's section empty.
    echo "(No log could be fetched for this job.)" >> "$out/failed.log"
    echo "::warning title=CI triage::No log could be fetched for the job \"$name\"."
  fi
done < "$out/jobs.tsv"

echo "Failed jobs:"
cut -f2 "$out/jobs.tsv"
echo "Log lines collected: $(wc -l < "$out/failed.log")"
