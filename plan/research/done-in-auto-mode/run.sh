#!/bin/bash
# usage: run.sh NAME PERMISSION_MODE HOOK_MODE "PROMPT"   (runs on the signed-in plan; set no API key)
here=$(cd "$(dirname "$0")" && pwd); work=$(mktemp -d); git -C "$work" init -q
cd "$work" || exit 1
env -u ANTHROPIC_API_KEY -u CLAUDECODE -u CLAUDE_CODE_CHILD_SESSION -u CLAUDE_CODE_SESSION_ID -u CLAUDE_CODE_MESSAGING_SOCKET \
    -u CLAUDE_CODE_MESSAGING_TOKEN -u CLAUDE_CODE_ENTRYPOINT -u CLAUDE_EFFORT -u CLAUDE_PID -u CLAUDE_CODE_SESSION_ATTENDED \
    TRIAL_LOG="$work/hooks.jsonl" TRIAL_MODE="$3" \
  claude -p "$4" --model haiku --permission-mode "$2" --plugin-dir "$here/plugin" --setting-sources project \
    --strict-mcp-config --output-format stream-json --verbose > "$work/stream.jsonl" 2> "$work/stderr.txt"
echo "exit $?"
node "$here/scrub.mjs" "$work" "$here/output/$1"
echo "raw: $work"
