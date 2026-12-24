# Runs inside the container the Dockerfile builds. Prints what a machine with
# only Claude Code's native install has, then starts a session with a probe
# plugin whose SessionStart hooks try each runtime.
echo "== claude"
claude --version
ls -l ~/.local/bin/claude
file -L ~/.local/bin/claude
du -h -L ~/.local/bin/claude

echo "== runtimes on PATH"
for c in sh bash dash node nodejs python3 python perl bun deno jq git; do
  printf '%-8s ' "$c"; command -v "$c" || echo "(none)"
done

echo "== what the binary is built with (markers of a Bun single-file executable)"
grep -a -o -E 'Bun v[0-9]+\.[0-9]+\.[0-9]+|BUN_BE_BUN|/\$bunfs/root' "$(readlink -f ~/.local/bin/claude)" | sort | uniq -c

echo "== can the binary run a plain JavaScript file? (BUN_BE_BUN=1)"
printf 'console.log("ran under", typeof Bun === "undefined" ? "not bun" : "bun " + Bun.version, process.platform)\n' > /tmp/plain.mjs
BUN_BE_BUN=1 claude /tmp/plain.mjs; echo "exit $?"

echo "== a session with the probe plugin, no sign-in"
mkdir -p /tmp/proj && cd /tmp/proj && git init -q 2>/dev/null
rm -f /tmp/hook-*.txt
timeout 60 claude -p "say hi" --plugin-dir /home/user/probe-plugin --debug-file /tmp/debug.log >/tmp/session.out 2>&1
echo "session exit $?"; head -5 /tmp/session.out
for f in /tmp/hook-*.txt; do [ -e "$f" ] && { echo "-- $f"; cat "$f"; }; done
[ -e /tmp/hook-sh.txt ] || echo "no hook ran"
echo "== what the debug log says about the node and python3 hooks"
grep -i -E 'probe\.(mjs|py)|ENOENT|not found|spawn' /tmp/debug.log | grep -v -i token | cut -c1-300 | head -12
