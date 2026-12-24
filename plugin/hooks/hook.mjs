#!/usr/bin/env node
// Hooks for leading-projects. They guide; they never wall anyone off.
// Letting something through is exit 0 with no output, never an "allow", which could skip the person's own prompt.
// Nothing is imported from tasks.mjs, because importing it runs its command line.
// Usage: hook.mjs context | guard     (event JSON on stdin)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Printed with forward slashes, on Windows too, as tasks.mjs prints it.
const tasks = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'leading-projects', 'scripts', 'tasks.mjs').split(path.sep).join('/');
const PFX = 'leading-projects:';
// Only a missing file reads as null; one that can't be read is an error.
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; } };
const out = (o) => console.log(JSON.stringify(o));

function context(root, input) {
  if (input.agent_type === `${PFX}reader` || read(path.join(root, 'plan', 'TASKS.md')) === null) return;
  const purpose = read(path.join(root, 'plan', 'outline.md'))?.split(/^##[ \t].*$/m)[1]?.trim();
  const lines = purpose ? ['leading-projects: this project is for:', purpose, ''] : [];
  lines.push(`To see what is done and what is open: node "${tasks}" report`);
  out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: lines.join('\n') } });
}

// The boxes of a list, read as loosely as tasks.mjs reads them: any list marker. A closed code fence holds none.
const boxes = (text) => text.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').split('\n').flatMap((line) => {
  const m = /^\s*(?:[-*+]|\d+[.)])\s*\[([ xX]?)\](?!\()\s*(?:\[(.*)\]\([^()\s]*\)|(.*?))\s*$/.exec(line);
  return m ? [{ ticked: /x/i.test(m[1]), statement: m[2] ?? m[3] }] : [];
});

// The statement an edit would tick, or undefined when it ticks none.
function newTick(file, tool, input) {
  const before = (read(file) ?? '').replace(/\r\n/g, '\n');
  const { content, old_string: from, new_string: to, replace_all: every } = input;
  const after = tool === 'Write' ? content : every ? before.split(from).join(to) : before.replace(from, () => to);
  const was = boxes(before), is = boxes(after);
  const ticks = (list, s) => list.filter((b) => b.ticked && (s === undefined || b.statement === s)).length;
  const gained = is.filter((b) => b.ticked && ticks(is, b.statement) > ticks(was, b.statement));
  const opened = gained.find((b) => was.some((w) => !w.ticked && w.statement === b.statement));
  // A reworded ticked line replaces one that has gone. Any other new tick is refused, even if another box is unticked to match.
  const gone = was.filter((b) => b.ticked && !is.some((i) => i.statement === b.statement));
  return (opened ?? (gained.length > gone.length ? gained[0] : undefined))?.statement;
}

// A check file sits in a folder of checks or tests, or its name says it is a feature or a test.
// tasks.mjs has a copy (isCheckFile).
const isCheckFile = (rel) => /(^|\/)(checks|tests?|__tests__)\/|\.feature$|\.(test|spec)\.|_test\./.test(rel);

// A file that instructs agents. The builder writes one outside plan/, and so does the project manager.
const isInstructionFile = (rel) => /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS)\.md$|(^|\/)\.claude\/.+\.md$/.test(rel);

// The real file: symlinks followed, and the case as the disk has it. What isn't there yet goes by its nearest folder.
function real(p) {
  try { return fs.realpathSync.native(p); } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
    return path.join(real(path.dirname(p)), path.basename(p));
  }
}

// The project's folder in each working copy of its repository: this one, every worktree git lists and the main
// checkout. Read from git's own files, so that no write waits for a git command.
function copies(root) {
  let top = root;
  while (!fs.existsSync(path.join(top, '.git'))) {
    if (top === path.dirname(top)) return [root];
    top = path.dirname(top);
  }
  let git = path.join(top, '.git');
  // In a linked worktree .git is a file that names the worktree's record, and the record names the shared folder.
  if (fs.statSync(git).isFile()) {
    const record = path.resolve(top, read(git).replace(/^gitdir:/, '').trim());
    git = path.resolve(record, read(path.join(record, 'commondir'))?.trim() ?? '.');
  }
  const listed = path.join(git, 'worktrees');
  // Each record names its worktree's .git file, by a full path or one from the record.
  const tops = (fs.existsSync(listed) ? fs.readdirSync(listed) : []).flatMap((name) => {
    const link = read(path.join(listed, name, 'gitdir'));
    return link ? [path.dirname(path.resolve(listed, name, link.trim()))] : [];
  });
  if (path.basename(git) === '.git') tops.push(path.dirname(git)); // the main checkout
  const under = path.relative(top, root);
  // One that can't be reached, on a drive that has gone or in a folder this user may not read, is skipped by itself.
  return [root, ...tops.flatMap((t) => { try { return [real(path.join(t, under))]; } catch { return []; } })];
}

// A file's path from the nearest of those folders that holds it, by any symlink; undefined when none does.
function place(file, folders) {
  for (let d = path.dirname(file); ; d = path.dirname(d)) {
    if (folders.includes(real(d))) return path.relative(d, file).split(path.sep).join('/');
    if (d === path.dirname(d)) return;
  }
}

function guard(root, input) {
  // The person and the main session have no agent_id and are never refused; nor is another plugin's agent.
  if (!input.agent_id || !input.agent_type?.startsWith(PFX)) return;
  const role = input.agent_type.slice(PFX.length);
  // NotebookEdit names its file by another key.
  const given = path.resolve(root, input.tool_input.file_path ?? input.tool_input.notebook_path), file = real(given);
  // The rules go by the path as given and by the real one, either being enough to refuse, so that a symlink
  // can't turn them off in either direction. A file is left alone only when neither is in a working copy.
  const folders = copies(real(root));
  const rels = [place(given, folders), place(file, folders)].filter((rel) => rel !== undefined);
  const deny = (why) => out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } });

  const list = rels.find((rel) => /^plan\/(components\/.+\/)?TASKS\.md$/.test(rel));
  if (list) {
    const statement = newTick(file, input.tool_name, input.tool_input);
    if (statement !== undefined) {
      // As tasks.mjs prints it, for sh and PowerShell alike: without backticks, the rest passed on as it is.
      const quoted = statement.replaceAll('`', '').replace(/["\\$]/g, '\\$&');
      return deny(`A check ticks a box, not an edit, and this one would tick "${statement}" in ${list}. Way through: run node "${tasks}" check "${quoted}"`);
    }
  }

  for (const rel of rels) {
    const check = isCheckFile(rel);
    // What is under plan/research/ is the researcher's, its check files included.
    const owner = rel.startsWith('plan/research/') ? 'researcher' : check ? 'verifier' : rel.startsWith('plan/') ? 'project-manager' : 'builder';
    const may = {
      builder: owner === 'builder',
      researcher: owner === 'researcher',
      verifier: check,
      'project-manager': owner === 'project-manager' || (owner === 'builder' && isInstructionFile(rel)),
    }[role];
    if (may === false) return deny(`The ${role} doesn't write ${rel}: that is the ${owner}'s work. Way through: report what needs changing there, so that the ${owner} does it.`);
  }
}

try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const run = { context, guard }[process.argv[2]];
  if (!run) throw new Error(`unknown hook "${process.argv[2]}"`);
  run(root, input);
} catch (e) {
  out({ systemMessage: `leading-projects: hook "${process.argv[2]}" failed (${e.message}) and let the action through.` });
}
