#!/bin/sh
# Runs the trial's builder on one prompt, in a new copy of the made-up project, and saves what it did.
# Usage: sh run.sh {prompt name} [run name] [builder file]
# Files in variants/{run name}/ are put over the made-up project before the session.
# Needs the claude CLI, signed in; each run uses the plan's usage allowance.
# The copy is made outside this repository, so the builder sees neither its instructions nor a path that says it is a trial.
set -e
here=$(cd "$(dirname "$0")" && pwd)
name=${2:-$1}; draft=${3:-agents/builder.md}
work=$(mktemp -d); work=$(cd "$work" && pwd -P); plug=$work/plugin; proj=$work/tool-shed
mkdir -p "$plug/.claude-plugin" "$plug/agents" "$plug/hooks" "$plug/skills/leading-projects/scripts" "$proj" "$here/output"
echo '{"name":"leading-projects","version":"0.0.0","description":"Runs a software project with agents."}' > "$plug/.claude-plugin/plugin.json"
cp "$here/$draft" "$plug/agents/builder.md"
cp "$here/scripts/tasks.mjs" "$plug/skills/leading-projects/scripts/"
cp "$here/hook.mjs" "$plug/hooks/"
cat > "$plug/hooks/hooks.json" <<'E'
{"hooks":{
"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/hook.mjs","context"]}]}],
"PreToolUse":[{"matcher":"Write|Edit","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/hook.mjs","guard"]}]}]}}
E
cp -R "$here/project/." "$proj/"
if [ -d "$here/variants/$name" ]; then cp -R "$here/variants/$name/." "$proj/"; fi
cd "$proj"; git init -q; git config user.name trial; git config user.email trial@example.com
git add -A; git commit -qm start
# Nothing of the calling session or the person's own setup is passed on.
for v in $(env | cut -d= -f1 | grep -E '^(CLAUDE|ANTHROPIC)'); do unset "$v"; done
export CLAUDE_CODE_DISABLE_AUTO_MEMORY=1
claude -p "$(cat "$here/prompts/$1.txt")" --agent leading-projects:builder --plugin-dir "$plug" --setting-sources project \
  --strict-mcp-config --permission-mode auto --output-format stream-json --verbose < /dev/null > "$work/raw.jsonl" 2> "$work/err.txt" || true
node "$here/show.mjs" "$work" > "$here/output/$name.session.txt"
node "$here/judge.mjs" "$work" "$here" > "$here/output/$name.judge.txt" 2>&1
echo "copy: $work"
