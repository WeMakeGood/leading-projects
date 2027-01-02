// start {task}: makes the task's folder, with a branch folder of each repository it touches, marks
// it running on its page, and opens its session at the top folder; or resumes the session of a
// task that was stopped. It says the session is opened or resumed only once it has seen it take
// up its task. Interrupted at any step, running it again finishes the job and makes
// nothing twice: each step first looks for what it would make.
import fs from 'node:fs';
import path from 'node:path';
import {
  agentFor, lockTask, readTask, refuse, refusing, stopping, changed, folders, makeFolder, writePage, setField,
  claude, sessionsOfTask, screenOf,
} from '../task-work.mjs';
import { tookUpSince, startWould, listSessions, runFrom } from '../sessions.mjs';
import { recordLead } from '../waits.mjs';

// What stops a task being started: that the person hasn't approved it, or its approved time is past.
// Whatever else is worth knowing first is said, and start goes on: the lead weighs it.
function check(root, pages, task) {
  const f = task.fields;
  const n = task.name;
  if (task.faults.length && ['status', 'components'].some((k) => !(k in f))) {
    refuse(`${task.file} can't be read as it should:\n${task.faults.map((x) => `  line ${x.line}: ${x.message}`).join('\n')}`,
      'put the page right, and run start again.');
  }
  if (f.status === 'proposed') refuse(`task ${n} is proposed, not approved.`, 'have the person approve it first.');
  if (f.status === 'merged' || f.status === 'done') refuse(`task ${n} is ${f.status} already.`, 'nothing; to change it further, write a new task.');
  if (f.status === 'dropped') refuse(`task ${n} was dropped.`, 'if it is wanted after all, have the person approve it again.');
  const open = pages.iterations.filter((it) => it.fields.status === 'open' && it.fields.ends && (it.fields.tasks || []).includes(task.number));
  if (open.length && !open.some((it) => Date.parse(it.fields.ends) > Date.now())) {
    refuse(`task ${n} is out of time: ${open.map((it) => `${it.file} ended ${it.fields.ends}`).join('; ')}.`,
      'ask the person for more time.');
  }

  const notes = pages.iterations.filter((it) => it.fields.status === 'open' && !it.fields.ends && (it.fields.tasks || []).includes(task.number))
    .map((it) => `${it.file} has no end that can be read, so nothing limits its time`);
  for (const id of f['rests-on'] || []) {
    const other = pages.tasks.find((t) => t.number === id);
    if (!['merged', 'done'].includes(other?.fields.status)) notes.push(`it rests on task ${other ? other.name : id}, which is ${other?.fields.status || 'not there'}`);
  }
  if (f.type !== 'research') {
    const component = (c) => pages.components.find((p) => p.name === c);
    for (const c of f.components || []) {
      const page = component(c);
      if (page?.fields.status !== 'approved') notes.push(`${c}'s design page is ${page?.fields.status || 'not there'}`);
      if (page?.fields['existing-code'] === 'not-run') notes.push(`${c} has existing code that nobody has run`);
      if (page?.fields.unanswered?.length) notes.push(`${c} has capabilities to come, and nobody has said what they need now: ${page.fields.unanswered.join(', ')}`);
    }
    for (const d of f.delivers || []) {
      for (const x of pages.decisions) if (x.fields.status === 'open' && (x.fields.affects || []).includes(d)) notes.push(`${d} is affected by ${x.file}, which is still open`);
    }
  }
  if (notes.length) console.log(`Worth knowing about task ${n}, which is started all the same:\n${notes.map((x) => `- ${x}`).join('\n')}`);
}

// The steps of start, each of which finishes or finds done what it does. Checking makes nothing.
export async function steps(args, { root }) {
  const { pages, task } = readTask(root, args[0], 'start');
  check(root, pages, task);
  const all = folders(root, pages, task, task.fields.components || [],
    (task.fields.contracts || []).length > 0 || task.fields.type === 'research');
  return [
    ...all.map((f) => ({
      name: `branch folder ${f.folder}`, run: () => makeFolder(root, task, f),
      may: `A branch task/${task.name} or the folder ${f.folder} may have been made in ${path.relative(root, f.repository) || 'the top repository'}; running start again uses or remakes them.`,
      did: `The branch folder ${f.folder} is made.`,
    })),
    {
      name: 'open its session', run: () => openSession(root, task, all),
      may: `Its session may have been opened; status shows it, and start ${task.name} again resumes it.`,
      did: 'Its session is open.',
    },
    {
      name: 'mark it running',
      may: `${task.file} may have been marked running and committed.`,
      did: `${task.file} is marked running.`,
      run: () => writePage(root, task, (text) => setField(text, 'status', 'running'),
        `Start task ${task.name}\n\nThe runner marked it running, with branch folders of ${all.map((f) => f.names.join(' and ')).join(', ')}.`, { withEdits: true }),
    },
  ];
}

// How long start waits to see a session take up its task, from when Claude Code opened it.
const beginWithin = 15000;

async function openSession(root, task, all) {
  const sessions = await sessionsOfTask(root, task);
  const newest = sessions[0];
  if (newest?.running && newest.began !== false) {
    console.log(`Task ${task.name}'s session is running already, as ${newest.id}. Nothing else was opened.`);
    return;
  }
  // One that never began holds no conversation, and is waiting at a question or has ended. Each
  // still waiting is stopped, losing nothing, so that only the one opened now can go on; then the
  // newest that began is resumed.
  for (const stuck of sessions.filter((s) => s.running && s.began === false)) {
    const r = claude(root, ['stop', stuck.id]);
    if (r.code !== 0) {
      refuse(`task ${task.name}'s session ${stuck.id} never began, and Claude Code didn't stop it: ${r.err || r.out}`,
        `run \`claude stop ${stuck.id}\` to see why, and run start again.`);
    }
    console.log(`Task ${task.name}'s session ${stuck.id} never began, and was stopped.`);
  }
  const session = sessions.find((s) => s.began !== false) || null;
  const settings = JSON.stringify({ env: { LEADING_TASK: task.name } });
  // Its lead is the session start is run from, which the task's session asks and reports to, by its
  // address or its name. A list that can't be read gives no name, and the address still holds.
  const { address, name } = runFrom((await listSessions(root)).list);
  // Which session that is, for the lead's watch, which tells it when the task's session waits at a prompt.
  // Run from a plain terminal, none is known, and each lead open in the project is told instead.
  recordLead(root, task.name, { sessionId: process.env.CLAUDE_CODE_SESSION_ID || null, address, name });
  const at = [address && `at \`${address}\``, name && `named "${name}"`].filter(Boolean).join(', ');
  const leadIs = at ? `Your lead is the session ${at}.` : 'No lead is known: start wasn\'t run from a session whose address or name it could read.';
  const leadShort = at ? `Its lead: ${[address, name && `"${name}"`].filter(Boolean).join(', ')}.` : 'No lead is known to it.';
  const prompt = `Do the task in ${task.file}. Your folder is worktrees/${task.name}/, with a branch folder of ` +
    `${all.map((f) => `${f.names.join(' and ')} in ${f.folder.split('/').pop()}/`).join(', ')}. ${leadIs}`;
  const since = Date.now();
  const r = claude(root, session
    ? ['--bg', '--resume', session.sessionId || session.id, '--name', task.name, '--agent', agentFor(root, task), '--settings', settings,
      `You were stopped. Carry on with the task in ${task.file} from where you left off, in the same folders. ${leadIs}`]
    : ['--bg', '--name', task.name, '--agent', agentFor(root, task), '--settings', settings, prompt]);
  const id = (r.out.match(/backgrounded\s*·\s*(\S+)/) || [])[1];
  if (/no agent named/.test(r.err)) {
    // A new session is also taken off the list, so that it isn't resumed; a resumed one is the task's, and is kept.
    const stopped = id && claude(root, ['stop', id]);
    if (id && !session) claude(root, ['rm', id]);
    refuse(`Claude Code has no agent named "${agentFor(root, task)}" here, so the session would run without its instructions. ` +
      (id ? `It was stopped at once${session ? '' : ', and taken off the list of sessions'}${stopped.code === 0 ? '' : ' (stopping failed: stop it by hand)'}.` : 'Its id couldn\'t be read, so stop it by hand: `claude agents` lists it.'),
      `make the agent ${agentFor(root, task)} available to background sessions: install the plugin that carries it ` +
      '(one loaded with --plugin-dir isn\'t found), or add it in .claude/agents/. Then run start again; the folders are kept.');
  }
  if (r.code !== 0 || !id) {
    refuse(`Claude Code didn't open the session:\n${r.err || r.out || 'it said nothing'}`,
      'do what Claude Code says, and run start again. The folders are made, and are kept.');
  }
  const seen = await waitToBegin(root, task, id, since);
  const opened = `${session ? 'resumed' : 'opened'} task ${task.name}'s session, ${id}`;
  if (seen.began) {
    console.log(`${session ? 'Resumed' : 'Opened'} task ${task.name}'s session, ${id}, and saw it take up its task, at the top folder. ` +
      `Its folders: ${all.map((f) => f.folder).join(', ')}. ${leadShort}`);
    return;
  }
  const screen = screenOf(root, id);
  const shows = screen.length ? `\nIt shows:\n${screen.map((l) => `  ${l}`).join('\n')}` : '\nClaude Code shows nothing of it.';
  const again = `run start ${task.name} again, which ${startWould(sessions, task.name)}. The folders are made, and are kept.`;
  if (seen.ended) {
    refuse(`Claude Code ${opened}, and it ${seen.state} before it began.${shows}`,
      `put right what stopped it (\`claude logs ${id}\` shows what Claude Code kept of it), and ${again}`);
  }
  refuse(`Claude Code ${opened}, but it didn't take up its task: ${seen.state === 'blocked'
    ? 'it waits at a question Claude Code asked before it began'
    : `within ${beginWithin / 1000} seconds it hadn't begun (Claude Code calls it ${seen.state || 'nothing'}), and may be waiting at a question`}.${shows}`,
    `answer it in the session, with \`claude attach ${id}\`; it then takes up its task, and running start ${task.name} again ` +
    'marks the task running. Or settle the question for ' +
    'every session, as setup should (a tool server in the project\'s .mcp.json is settled in .claude/settings.json, by naming ' +
    `it in enabledMcpjsonServers or disabledMcpjsonServers), and ${again}`);
}

// Waits until the session has taken up its task, has ended, or waits at a question, or for
// beginWithin at most. It has taken up its task once it has written a message since it was
// opened; a resumed copy holds the old conversation already. One whose conversation can't be
// looked for isn't taken to have begun. Gives { began, ended, state }.
async function waitToBegin(root, task, id, since) {
  const until = Date.now() + beginWithin;
  for (;;) {
    const s = (await sessionsOfTask(root, task)).find((x) => x.id === id);
    if (s && tookUpSince(s, since)) return { began: true, state: s.state };
    if (s && ['failed', 'stopped', 'done'].includes(s.state)) return { began: false, ended: true, state: s.state };
    if (s?.state === 'blocked' || Date.now() >= until) return { began: false, state: s?.state ?? null };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

// start {task} [{task}...]: each task on its own, in the order given; one refused doesn't stop the others.
export default async (args, context) => {
  let code = 0;
  for (const ref of args.length ? args : [undefined]) {
    code = Math.max(code, await refusing('start', async () => {
      changed('Nothing has changed.');
      const { task } = readTask(context.root, ref, 'start');
      stopping(`task ${task.name} was not started`);
      const release = lockTask(context.root, task, 'start');
      try {
        // Before a step that can change something, what it may change; after it, what it did.
        const done = [];
        for (const step of await steps([ref], context)) {
          changed([...done, step.may].join(' '));
          await step.run();
          done.push(step.did);
          changed(done.join(' '));
        }
      } finally { release(); }
      return 0;
    }, { stopped: ref ? `task ${ref} was not started` : 'nothing was started' }));
  }
  return code;
};
