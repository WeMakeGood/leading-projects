// Reads a system's pages and system.json, in the forms the architecture gives, and says what
// is wrong with them: each fault by page and line. A page with a fault is still read; the
// field at fault is left out of its fields, and the rest are there.
import fs from 'node:fs';
import path from 'node:path';

// The fields of each kind of page. A field is a list of anything ([]), one of the values
// given (['a', 'b']), or one value of anything (null). Every field is required, but those in `optional`.
export const kinds = {
  component: { status: ['proposed', 'approved'], capabilities: [], 'not-built': [], unanswered: [],
    takes: [], sends: [], 'existing-code': ['none', 'not-run', 'run'] },
  task: { id: null, type: ['task', 'research'], status: ['proposed', 'approved', 'running', 'merged', 'done', 'dropped'],
    components: [], delivers: [], contracts: [], 'rests-on': [], result: null },
  iteration: { status: ['proposed', 'open', 'closed'], tasks: [], ends: null },
  decision: { status: ['open', 'decided'], affects: [] },
};
const optional = { task: ['result'] };
// A proposed iteration has no time limit yet: it is given one when it is approved.
const optionalWhen = { iteration: { ends: (fields) => fields.status === 'proposed' } };

// Front matter: `key: value` lines and `[a, b]` lists, one level deep, between two `---` lines
// at the top. Lines are counted from 1, as in the file.
export function frontMatter(text, kind) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const fields = {};
  const at = {};
  const faults = [];
  const fault = (line, message) => faults.push({ line, message });
  if (lines[0].trimEnd() !== '---') {
    fault(1, 'has no front matter: the page should open with a line of ---');
    return { fields, at, faults, title: title(lines, 0) };
  }
  const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (end < 0) {
    fault(1, 'its front matter has no closing line of ---');
    return { fields, at, faults, title: null };
  }
  const form = kinds[kind];
  const seen = new Set();
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const n = i + 1;
    if (line.trim() === '') continue;
    const m = line.match(/^([a-z][a-z-]*):(?: (.*))?$/);
    if (!m) { fault(n, `"${line}" isn't key: value`); continue; }
    const [, key, raw = ''] = m;
    const value = raw.trim();
    if (!Object.hasOwn(form, key)) { fault(n, `${key} isn't a field of a ${kind} page; its fields are ${Object.keys(form).join(', ')}`); continue; }
    if (seen.has(key)) { fault(n, `${key} is given twice`); continue; }
    seen.add(key);
    const isList = value.startsWith('[') && value.endsWith(']');
    const wantsList = Array.isArray(form[key]) && form[key].length === 0;
    if (wantsList !== isList) { fault(n, `${key} should be ${wantsList ? 'a list, [a, b]' : 'one value, not a list'}`); continue; }
    if (isList) {
      const inner = value.slice(1, -1);
      if (/[[\]]/.test(inner)) { fault(n, `${key} has a list in a list`); continue; }
      fields[key] = inner.split(',').map((s) => s.trim()).filter(Boolean);
    } else {
      if (form[key]?.length && !form[key].includes(value)) {
        fault(n, `${key} is "${value}", which isn't one of ${form[key].join(', ')}`);
        continue;
      }
      fields[key] = value;
    }
    at[key] = n;
  }
  for (const key of Object.keys(form)) {
    if (!seen.has(key) && !(optional[kind] || []).includes(key) && !optionalWhen[kind]?.[key]?.(fields)) {
      fault(end + 1, `has no ${key}`);
    }
  }
  return { fields, at, faults, title: title(lines, end + 1) };
}

function title(lines, from) {
  for (let i = from; i < lines.length; i++) if (lines[i].startsWith('# ')) return lines[i].slice(2).trim();
  return null;
}

const listMd = (dir) => {
  // A README.md is for people, and isn't one of the pages.
  try { return fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort(); } catch { return []; }
};

// Everything a script reads in the system at `root`:
//   system      system.json, parsed, or null if it can't be read
//   components  docs/components/{name}.md
//   tasks       tasks/{n}-{name}.md
//   iterations  tasks/iterations/{name}.md
//   decisions   docs/decisions/{n}-{name}.md and docs/research/{n}-{name}/README.md
//   faults      every fault, as { file, line, message }, by file and line
// Each page is { kind, file, name, title, fields, at, faults }: `file` is relative to root, with /;
// `name` is the file's name without .md (a research question's folder); `at` gives the line of
// each field. A task also has `number`, from its file's name. A task's id and rests-on, and an
// iteration's tasks, are numbers.
export function readPages(root) {
  const faults = [];
  const page = (kind, file, name) => {
    let text;
    try {
      text = fs.readFileSync(path.join(root, file), 'utf8');
    } catch (error) {
      const p = { kind, file, name, fields: {}, at: {}, title: null, faults: [{ line: 1, message: `can't be opened (${error.code || error.message})` }] };
      faults.push({ file, ...p.faults[0] });
      return p;
    }
    const p = { kind, file, name, ...frontMatter(text, kind) };
    for (const f of p.faults) faults.push({ file, ...f });
    return p;
  };
  const fault = (p, key, message) => {
    const f = { line: p.at[key] || 1, message };
    p.faults.push(f);
    faults.push({ file: p.file, ...f });
  };
  const numbers = (p, key) => {
    if (!(key in p.fields)) return;
    const value = p.fields[key];
    const all = Array.isArray(value) ? value : [value];
    const bad = all.filter((v) => !/^\d+$/.test(v));
    if (bad.length) {
      fault(p, key, `${key} should be task numbers, and has ${bad.join(', ')}`);
      delete p.fields[key];
    } else {
      p.fields[key] = Array.isArray(value) ? value.map(Number) : Number(value);
    }
  };

  // system.json
  let system = null;
  const systemFile = path.join(root, 'system.json');
  if (!fs.existsSync(systemFile)) {
    faults.push({ file: 'system.json', line: 1, message: 'isn\'t there' });
  } else {
    const text = fs.readFileSync(systemFile, 'utf8');
    try {
      system = JSON.parse(text);
    } catch (error) {
      const pos = Number((error.message.match(/position (\d+)/) || [])[1]);
      const lineOf = (error.message.match(/line (\d+)/) || [])[1];
      const line = lineOf ? Number(lineOf) : Number.isNaN(pos) ? 1 : text.slice(0, pos).split('\n').length;
      faults.push({ file: 'system.json', line, message: `isn't JSON: ${error.message}` });
    }
    if (system !== null && (typeof system !== 'object' || Array.isArray(system))) {
      faults.push({ file: 'system.json', line: 1, message: 'isn\'t a JSON object' });
      system = null;
    } else if (system === null && !faults.some((f) => f.file === 'system.json')) {
      faults.push({ file: 'system.json', line: 1, message: 'is null, not a JSON object' });
    }
    if (system && (typeof system.components !== 'object' || system.components === null || Array.isArray(system.components))) {
      faults.push({ file: 'system.json', line: 1, message: 'has no components' });
      system.components = {};
    }
  }

  const components = listMd(path.join(root, 'docs/components'))
    .map((f) => page('component', `docs/components/${f}`, f.slice(0, -3)));
  // OVERVIEW.md and LOG.md in tasks/ are written by the runner, and aren't task pages.
  const tasks = listMd(path.join(root, 'tasks')).filter((f) => f !== 'OVERVIEW.md' && f !== 'LOG.md').map((f) => {
    const p = page('task', `tasks/${f}`, f.slice(0, -3));
    const m = f.match(/^(\d+)-/);
    p.number = m ? Number(m[1]) : null;
    if (!m) fault(p, 'id', 'its file\'s name should be {number}-{name}.md');
    return p;
  });
  const iterations = listMd(path.join(root, 'tasks/iterations'))
    .map((f) => page('iteration', `tasks/iterations/${f}`, f.slice(0, -3)));
  const decisions = [
    ...listMd(path.join(root, 'docs/decisions')).map((f) => page('decision', `docs/decisions/${f}`, f.slice(0, -3))),
    ...(() => {
      try {
        return fs.readdirSync(path.join(root, 'docs/research'), { withFileTypes: true })
          .filter((d) => d.isDirectory() && fs.existsSync(path.join(root, 'docs/research', d.name, 'README.md')))
          .map((d) => d.name).sort()
          .map((d) => page('decision', `docs/research/${d}/README.md`, d));
      } catch { return []; }
    })(),
  ];

  // What the pages name exists.
  const byName = Object.fromEntries(components.map((c) => [c.name, c]));
  const capabilitiesOf = (name) => byName[name] && [...(byName[name].fields.capabilities || []), ...(byName[name].fields['not-built'] || [])];
  // A component in system.json with no page yet isn't designed yet. What names it can't be checked, and isn't a fault.
  const undesigned = (name) => !byName[name] && Boolean(system?.components && name in system.components);
  for (const c of components) {
    for (const u of c.fields.unanswered || []) {
      if (!(c.fields['not-built'] || []).includes(u)) fault(c, 'unanswered', `${u} is unanswered, but isn't in not-built`);
    }
    if (system && !(c.name in system.components)) fault(c, 'status', `system.json has no component ${c.name}, so its repository isn't known`);
  }
  if (system) {
    for (const [name, entry] of Object.entries(system.components)) {
      if (!entry || typeof entry.repository !== 'string') faults.push({ file: 'system.json', line: 1, message: `component ${name} has no repository` });
    }
    for (const message of branchFaults(system)) faults.push({ file: 'system.json', line: 1, message });
  }
  for (const t of tasks) {
    numbers(t, 'id');
    numbers(t, 'rests-on');
    if (typeof t.fields.id === 'number' && t.number !== null && t.fields.id !== t.number) {
      fault(t, 'id', `id is ${t.fields.id}, but the file's name says ${t.number}`);
    }
  }
  const ids = new Map();
  for (const t of tasks) {
    if (t.number === null) continue;
    if (ids.has(t.number)) fault(t, 'id', `task ${t.number} is also ${ids.get(t.number).file}`);
    else ids.set(t.number, t);
  }
  for (const t of tasks) {
    for (const c of t.fields.components || []) {
      if (!byName[c] && !undesigned(c)) fault(t, 'components', `${c} isn't a component: it has no page in docs/components/ and isn't in system.json`);
    }
    for (const d of t.fields.delivers || []) {
      const [component, capability] = d.split('/');
      if (d.split('/').length !== 2 || !component || !capability) {
        fault(t, 'delivers', `delivers ${d}, which isn't {component}/{capability}`);
      } else if (t.fields.type === 'research') {
        if (component !== 'research' || !fs.existsSync(path.join(root, 'docs', d, 'README.md'))) {
          fault(t, 'delivers', `delivers ${d}, which isn't a research question in docs/research/`);
        }
      } else if (!undesigned(component) && !capabilitiesOf(component)?.includes(capability)) {
        fault(t, 'delivers', `delivers ${d}, which isn't a capability on ${component}'s page`);
      } else if (!(t.fields.components || []).includes(component)) {
        fault(t, 'delivers', `delivers ${d}, but ${component} isn't in its components`);
      }
    }
    for (const id of t.fields['rests-on'] || []) {
      if (!ids.has(id)) fault(t, 'rests-on', `rests on ${id}, which isn't a task`);
      else if (id === t.number) fault(t, 'rests-on', 'rests on itself');
    }
  }
  for (const it of iterations) {
    numbers(it, 'tasks');
    for (const id of it.fields.tasks || []) if (!ids.has(id)) fault(it, 'tasks', `has task ${id}, which isn't a task`);
    if ('ends' in it.fields && !(/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(it.fields.ends) && !Number.isNaN(Date.parse(it.fields.ends)))) {
      fault(it, 'ends', `ends is "${it.fields.ends}", which isn't a time in ISO 8601 with its time zone`);
      delete it.fields.ends;
    }
  }
  for (const d of decisions) {
    for (const a of d.fields.affects || []) {
      const [component, capability] = a.split('/');
      if (a.split('/').length !== 2) fault(d, 'affects', `affects ${a}, which isn't {component}/{capability}`);
      else if (!undesigned(component) && !capabilitiesOf(component)?.includes(capability)) fault(d, 'affects', `affects ${a}, which isn't a capability on a component's page`);
    }
  }

  faults.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { root, system, components, tasks, iterations, decisions, faults };
}

// A task, known by its number, its file's name or the name after the number: 2, 0002, 0002-status or status.
export function findTask(pages, ref) {
  const s = String(ref);
  if (/^\d+$/.test(s)) return pages.tasks.find((t) => t.number === Number(s)) || null;
  return pages.tasks.find((t) => t.name === s || t.name.replace(/^\d+-/, '') === s) || null;
}

// ---- Main branches ----
//
// Each repository's main branch is in system.json: a component's `branch`, and for the system's own
// repository the `branch` at the top level. Components that share a repository have one main branch
// between them: one of them naming it is enough, and two naming different ones is a fault. Where
// none names it, it is main.

const isBranch = (b) => typeof b === 'string' && b.trim() !== '' && b === b.trim();
export const normalRepo = (p) => path.posix.normalize(String(p).replace(/\\/g, '/')).replace(/\/+$/, '') || '.';

// The main branch of a repository, given as system.json gives it (relative to the top folder), or of the
// system's own repository when it is null. Gives { branch } or { error }, which says what is wrong in system.json.
export function mainBranch(system, repository = null) {
  const repo = repository === null ? '.' : normalRepo(repository);
  // The system's own repository is named at the top level, and by any component kept in it.
  const naming = [
    ...(repo === '.' && system && Object.hasOwn(system, 'branch') ? [['the top level', system.branch]] : []),
    ...Object.entries(system?.components || {})
      .filter(([, e]) => e && typeof e.repository === 'string' && normalRepo(e.repository) === repo && Object.hasOwn(e, 'branch'))
      .map(([n, e]) => [n, e.branch]),
  ];
  const bad = naming.filter(([, b]) => !isBranch(b));
  if (bad.length) return { error: `in system.json, ${bad.map(([n, b]) => `${n === 'the top level' ? 'the branch at the top level' : `${n}'s branch`} is ${JSON.stringify(b)}`).join(', and ')}, which isn't a branch's name` };
  const given = [...new Set(naming.map(([, b]) => b))];
  if (given.length > 1) {
    return { error: `${repo === '.' ? 'the system\'s own repository is given' : `components that share ${repo} name`} different main branches ${repo === '.' ? '' : 'for it '}in system.json: ` +
      `${naming.map(([n, b]) => `${n} ${b}`).join(', ')}` };
  }
  return { branch: given[0] || 'main' };
}

// What is wrong with the main branches system.json gives, once for each repository.
function branchFaults(system) {
  const out = [];
  const repositories = new Set(['.', ...Object.values(system.components)
    .filter((e) => e && typeof e.repository === 'string').map((e) => normalRepo(e.repository))]);
  for (const r of repositories) {
    const m = mainBranch(system, r);
    if (m.error) out.push(m.error);
  }
  return out;
}

// A component's test command in system.json, or null where it names none: one not given, null, or empty.
export function testOf(system, name) {
  const t = system?.components?.[name]?.test;
  return typeof t === 'string' && t.trim() ? t : null;
}
