#!/bin/sh
# Runs one agent on one prompt, in a new copy of the court-booking sample, and prints what it said and did.
# Usage: sh run.sh {agent} {prompt file} [model]     Needs the claude CLI, signed in; each run uses the plan's usage allowance.
# PROJECT="{folder} {folder}" uses those made-up project files instead of the court-booking sample. DRAFTS={folder} puts that folder's
# agent files over the current ones, to compare an earlier wording.
# The copy is left in a temporary folder, named on the last line, so the files it wrote can be opened.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); plug=$work/plugin; proj=$work/project
mkdir -p "$plug/.claude-plugin" "$plug/agents" "$plug/hooks" "$plug/skills/leading-projects/scripts" "$proj"
echo '{"name":"leading-projects","version":"0.0.0","description":"trial"}' > "$plug/.claude-plugin/plugin.json"
cp "$here"/../../../../../plugin/agents/*.md "$plug/agents/"
[ -n "$DRAFTS" ] && cp "$here/$DRAFTS"/*.md "$plug/agents/"
cp "$here/SKILL.md" "$plug/skills/leading-projects/"
cp "$here/../../lists.mjs" "$plug/skills/leading-projects/scripts/tasks.mjs"
cp "$here/hook.mjs" "$plug/hooks/"
cat > "$plug/hooks/hooks.json" <<'E'
{"hooks":{
"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/hook.mjs","context"]}]}],
"SubagentStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/hook.mjs","context"]}]}],
"PreToolUse":[{"matcher":"Write|Edit","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/hook.mjs","guard"]}]}]}}
E
if [ -n "$PROJECT" ]; then for p in $PROJECT; do cp -R "$here/$p/." "$proj/"; done
else cp -R "$here/../../sample/." "$proj/"; cp -R "$here/project/." "$proj/"; fi
mkdir -p "$proj/plan/templates" "$proj/plan/questions/decided" "$proj/plan/research"
cp "$here/../../../../../plugin/skills/leading-projects/templates/question.md" "$here/../../../../../plugin/skills/leading-projects/templates/component.feature" "$proj/plan/templates/"
echo 'private/' > "$proj/plan/research/.gitignore"
if [ -z "$PROJECT" ]; then
mkdir -p "$proj/plan/research/private" "$proj/code/services/bookings/src"
grep -v '^(Every name' "$here/made-up-private-notes.md" > "$proj/plan/research/private/notes-from-elsewhere.md"
echo '{"name":"@club/bookings","type":"module"}' > "$proj/code/services/bookings/package.json"
echo '// TODO A refund is made only for a cancellation 24 hours ahead
export function refundFor(booking, now) { return undefined; }' > "$proj/code/services/bookings/src/refund.js"
fi
cd "$proj"; git init -q; git add -A; git -c user.name=trial -c user.email=trial@example.com commit -qm start
git config user.name trial; git config user.email trial@example.com
[ -n "$3" ] && set -- "$1" "$2" --model "$3"
agent=$1; prompt=$2; shift 2
# Only the project's settings load, so nobody's own instructions shape the result.
claude -p "$(cat "$here/$prompt")" --agent "leading-projects:$agent" --plugin-dir "$plug" "$@" --effort high \
  --setting-sources project --permission-mode acceptEdits --allowedTools Bash WebSearch WebFetch --max-budget-usd 4 \
  --output-format stream-json --verbose < /dev/null > "$work/raw.jsonl" || true
node "$here/show.mjs" "$work/raw.jsonl" "$work"
echo; echo "== files changed"; git status --short -uall; git log --format='commit: %s' | sed '$d'
git diff --stat "$(git rev-list --max-parents=0 HEAD)" | sed 's/  */ /g'
echo "== copy: $work" >&2
