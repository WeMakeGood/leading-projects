// The proposed logic, with a stand-in check: a task named "fail..." fails, "crash..." makes the hook throw, any other passes.
// It keeps no state and reads no file of Claude Code's.
const check = (id) => {
  if (id.startsWith('crash')) throw new Error('TRIAL crash');
  return id.startsWith('fail') ? { ok: false, output: 'expected 2, got 1' } : { ok: true };
};

export function proto(input) {
  const handback = input.hook_event_name === 'PreToolUse';
  const report = (handback ? input.tool_input.message : input.last_assistant_message) || '';
  const failed = [...report.matchAll(/^DONE\s+(.+?)\s*$/gm)].map((m) => ({ id: m[1], ...check(m[1]) })).filter((r) => !r.ok);
  if (!failed.length) return null;
  const text = failed.map((r) => `"${r.id}": the check failed, so the box stays open.\n${r.output}`).join('\n');
  // A hand-back is never refused: the failure goes to the caller with the report.
  if (handback) return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: { ...input.tool_input,
    message: `${report}\n\nAdded by the leading-projects DONE hook, not by the agent:\n${text}` } } };
  if (input.stop_hook_active) return { systemMessage: `leading-projects: report taken.\n${text}` };
  return { decision: 'block', reason: `The project's DONE hook ran the reported checks.\n${text}\nFix what you can, then report again with the same DONE lines.` };
}
