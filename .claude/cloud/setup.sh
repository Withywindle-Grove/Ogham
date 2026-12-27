#!/bin/bash
# Tome: Ogham's safety rules for cloud sessions (rec 3, 7 Dec 2026). v6.
# v6 (27 Dec 2026, #2294): adds guard-stop-slot.mjs, a Stop hook: a turn does not end while a run it started is in the check slot.
# v5 (19 Dec 2026, retro of the takeover, 11 Dec 2026, finding 1): the checks of the script below, now on top of v4.
# v4 (16 Dec 2026, retro of Magic 9a, finding 2): adds guard-slot-background.mjs, which blocks a commit or merge through
# scripts/check-slot.sh in a foreground Bash call.
# v3 (16 Dec 2026, retro of device copy two, finding 2): adds guard-test-shell.mjs, which blocks a shell write to a test file.
# v2 (16 Dec 2026, tu-1): adds the context warning (scripts/context-warn.mjs), which the project's own
# .claude/settings.json holds but a cloud thread started outside Ogham never loads.
# Writes the user-level settings: the deny list and the guard hooks, each run
# through a wrapper that allows the call when no Ogham checkout is found.
# v5 detail (retro of the takeover, 11 Dec 2026, finding 1): a pasted copy of v1 held
# non-breaking spaces, so settings.json was not JSON and the guards did not load,
# while `ls` of the two files still passed. Now it turns non-breaking spaces into
# spaces, refuses any other byte outside printable ASCII, parses settings.json,
# and exits non-zero when any of that fails. Type this script, or copy it from
# the raw file; never from a page that may swap spaces.
set -e
H="${HOME:-/root}"
O="$(pwd)/Ogham"
mkdir -p "$H/.claude"
cat > "$H/.claude/ogham-guard.sh" <<EOF
#!/bin/bash
# Runs Ogham's scripts/\$1 when an Ogham checkout is found; else allows.
s="\$1"; shift
r="\$(git rev-parse --show-toplevel 2>/dev/null)"
[ -f "\$r/scripts/\$s" ] || r="$O"
[ -f "\$r/scripts/\$s" ] || exit 0
exec node "\$r/scripts/\$s" "\$@"
EOF
chmod +x "$H/.claude/ogham-guard.sh"
G="$H/.claude/ogham-guard.sh"
cat > "$H/.claude/settings.json" <<EOF
{
  "permissions": {
    "deny": [
      "Bash(npx supabase* db push*)", "Bash(supabase* db push*)",
      "Bash(rm -rf*)",
      "Bash(git push --force*)", "Bash(git push -f*)",
      "Bash(git push * --force*)", "Bash(git push * -f*)"
    ]
  },
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "[ -f \$CLAUDE_PROJECT_DIR/scripts/context-warn.mjs ] || $G context-warn.mjs" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "[ -f \$CLAUDE_PROJECT_DIR/scripts/guard-stop-slot.mjs ] || $G guard-stop-slot.mjs", "timeout": 10 }] }
    ],
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "$G guard-db-push.mjs" }] },
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "$G guard-test-shell.mjs" }] },
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "$G guard-slot-background.mjs" }] },
      { "matcher": "Edit|Write|MultiEdit|NotebookEdit", "hooks": [{ "type": "command", "command": "$G guard-migrations.mjs" }] },
      { "matcher": "Write|Edit|MultiEdit", "hooks": [{ "type": "command", "command": "$G check-names.mjs --hook" }] },
      { "matcher": "Write|Edit|MultiEdit", "hooks": [{ "type": "command", "command": "$G guard-tests.mjs" }] },
      { "matcher": "Agent", "hooks": [{ "type": "command", "command": "$G guard-briefs.mjs" }] }
    ]
  }
}
EOF
# Checks (v5). Any failure exits 1, so the environment shows the setup failed.
for f in "$H/.claude/settings.json" "$G"; do
  LC_ALL=C sed -i 's/\xC2\xA0/ /g' "$f"
  if LC_ALL=C grep -n '[^[:print:][:space:]]' "$f" >/dev/null; then
    echo "ogham-guard: $f holds a byte outside printable ASCII; retype the setup script." >&2
    exit 1
  fi
done
if [ ! -x "$G" ] || ! bash -n "$G"; then
  echo "ogham-guard: $G is not an executable bash script; the guards are off." >&2
  exit 1
fi
if command -v node >/dev/null 2>&1; then
  node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))" "$H/.claude/settings.json" || {
    echo "ogham-guard: $H/.claude/settings.json is not valid JSON; the guards are off." >&2
    exit 1
  }
elif command -v python3 >/dev/null 2>&1; then
  python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$H/.claude/settings.json" || {
    echo "ogham-guard: $H/.claude/settings.json is not valid JSON; the guards are off." >&2
    exit 1
  }
else
  echo "ogham-guard: neither node nor python3 found, so settings.json could not be checked." >&2
  exit 1
fi
echo "ogham-guard: settings written and parsed for $O"
