// stop {task}: stops the task's session, and keeps its work: its folders, branches and page are
// left as they are, and `start` resumes the session in the same folders.
import { readTask, refusing, changed, claude, sessionsOfTask, refuse } from '../task-work.mjs';
import { startWould } from '../sessions.mjs';

// stop {task} [{task}...]: each task on its own; one refused doesn't stop the others.
export default async (args, context) => {
  let code = 0;
  for (const ref of args.length ? args : [undefined]) {
    code = Math.max(code, await refusing('stop', () => stopOne(ref, context), { stopped: ref ? `task ${ref}'s session was not stopped` : 'nothing was stopped' }));
  }
  return code;
};

async function stopOne(ref, { root }) {
  changed('Nothing has changed.');
  const { task } = readTask(root, ref, 'stop');
  const sessions = await sessionsOfTask(root, task);
  const session = sessions[0] || null;
  // One that never began has no work and no conversation of its own: start resumes an earlier one that began, or opens a new one.
  const never = session?.began === false
    ? `It never took up its task, so it has no conversation of its own to keep; start ${task.name} ${startWould(sessions, task.name)}, ` +
      'once what stopped it is settled (for a question it met, start shows it and how to answer it).'
    : '';
  if (!session?.running) {
    if (never) {
      console.log(`Task ${task.name}'s session ${session.id} isn't running: it is ${session.state || 'not running'}, and never began. ` +
        `Nothing was stopped. ${never}`);
    } else {
      console.log(`Task ${task.name} has no session running${session ? ` (${session.id} is ${session.state || 'not running'})` : ''}. Nothing was stopped.`);
    }
    return 0;
  }
  const r = claude(root, ['stop', session.id]);
  if (r.code !== 0) refuse(`Claude Code didn't stop ${session.id}: ${r.err || r.out}`, `run \`claude stop ${session.id}\` to see why.`);
  if (never) {
    console.log(`Stopped task ${task.name}'s session, ${session.id}, which was ${session.state || 'running'} and had never begun. ${never}`);
  } else {
    console.log(`Stopped task ${task.name}'s session, ${session.id}. Its work is kept in worktrees/${task.name}/; start ${task.name} resumes it.`);
  }
  return 0;
}
