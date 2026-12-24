// The shape of the plugin's write guard as a mod: a subagent's write to the
// list is refused with the reason and the way through; the person's and the
// main session's writes go on. If this hook throws, Claude Code skips it.
export function register(on) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    if (e.agentId && /(^|\/)plan\/TASKS\.md$/.test(e.file_path || '')) {
      return { deny: 'plan/TASKS.md is written by the tasks script, not by agents. Way through: the person adds it to plan/go-ahead.txt.' }
    }
    return next(e)
  })
}
