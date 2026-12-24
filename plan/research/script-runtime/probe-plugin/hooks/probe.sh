# Runs as a SessionStart hook. Records the hook's environment, then tries to run
# probe.mjs with the Claude Code binary itself as the JavaScript runtime.
{
  echo "sh hook ran"
  echo "PATH=$PATH"
  env | grep -E '^(CLAUDE|BUN|NODE)' | grep -v TOKEN | sort
  for c in node python3 bun; do printf '%s: ' "$c"; command -v "$c" || echo "(none)"; done
  exe=$(command -v claude)
  echo "claude on PATH: $exe"
  BUN_BE_BUN=1 "$exe" "$CLAUDE_PLUGIN_ROOT/hooks/probe.mjs" claude-binary
  echo "claude binary as runtime: exit $?"
} > /tmp/hook-sh.txt 2>&1
