#!/bin/bash
# Tome: Ogham's safety rules for cloud sessions (rec 3, 7 Dec 2026). v4.
# v4 (16 Dec 2026, retro of Magic 9a, finding 2): adds guard-slot-background.mjs, which blocks a commit or merge through
# scripts/check-slot.sh in a foreground Bash call.
# v3 (16 Dec 2026, retro of device copy two, finding 2): adds guard-test-shell.mjs, which blocks a shell write to a test file.
# v2 (16 Dec 2026, tu-1): adds the context warning (scripts/context-warn.mjs), which the project's own
# .claude/settings.json holds but a cloud thread started outside Ogham never loads.
# Writes the user-level settings: the deny list and the guard hooks, each run
# through a wrapper that allows the call when no Ogham checkout is found.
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
echo "ogham-guard: settings written for $O"
