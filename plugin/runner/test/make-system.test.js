// The throwaway system: made the same every time, its tests pass, and with the
// format broken each component's own test passes while the system test fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');

const maker = path.join(__dirname, 'make-system');

// Git as this test reads it, cut off from any repository the test itself runs inside, such as from a hook.
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' });

function make(folder, args = [], env = process.env) {
  const run = spawnSync(process.execPath, [maker, folder, ...args], { encoding: 'utf8', env });
  assert.strictEqual(run.status, 0, run.stderr);
}

// Runs a command from system.json the way the runner will: through the shell, in the given folder.
// NODE_TEST_CONTEXT is what `node --test` gives the files it runs. Passed on, it makes the
// system's own `node --test` report to this one and exit 0 even when its tests fail.
function run(command, cwd) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(command, { cwd, shell: true, encoding: 'utf8', env });
}

// A test command passes only if it ran at least one test: `node --test` with none exits 0.
function assertPassed(result, what) {
  const output = result.stdout + result.stderr;
  assert.strictEqual(result.status, 0, `${what}: ${output}`);
  const count = output.match(/tests (\d+)/);
  assert.ok(count && Number(count[1]) > 0, `${what} ran no tests: ${output}`);
}

// Every file in the folder, repositories' contents included, with a hash of each,
// and the commit each repository's main is on.
function fingerprint(root) {
  const files = {};
  const heads = {};
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full);
      if (entry.name === '.git') {
        heads[rel] = git(dir, 'rev-parse', 'main').trim();
        files[`${rel} status`] = git(dir, 'status', '--porcelain', '--ignored');
      } else if (entry.isDirectory()) {
        walk(full);
      } else {
        files[rel] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      }
    }
  })(root);
  return { files, heads };
}

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'throwaway-'));

test('made twice in two folders, it is the same, whoever makes it and when', () => {
  const first = path.join(scratch(), 'one');
  const second = path.join(scratch(), 'two');
  make(first);

  // The second is made by someone else, at another time and place, whose git would change
  // the commits if it reached them: a hook of theirs rewrites every commit message.
  const home = scratch();
  fs.mkdirSync(path.join(home, 'hooks'));
  fs.writeFileSync(path.join(home, 'hooks', 'commit-msg'), '#!/bin/sh\necho "their hook ran" >> "$1"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(home, '.gitconfig'), `[core]\n\thooksPath = ${path.join(home, 'hooks')}\n`);
  make(second, [], {
    ...process.env, HOME: home, XDG_CONFIG_HOME: home, TZ: 'Asia/Kolkata',
    GIT_AUTHOR_NAME: 'Someone Else', GIT_COMMITTER_DATE: '2030-06-01T12:00:00+05:30',
  });

  const a = fingerprint(first);
  const b = fingerprint(second);
  assert.deepStrictEqual(Object.keys(a.heads).sort(), ['.git', 'components/core/.git', 'components/store/.git']);
  // Each repository has committed everything in it; the top one leaves out only the components' repositories.
  assert.deepStrictEqual(Object.entries(a.files).filter(([k]) => k.endsWith(' status')),
    [['.git status', '!! components/\n'], ['components/core/.git status', ''], ['components/store/.git status', '']]);
  assert.deepStrictEqual(b, a);
});

test('its tests pass: each component\'s, and the system test', () => {
  const root = path.join(scratch(), 'system');
  make(root);
  const system = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  for (const [name, c] of Object.entries(system.components)) {
    assertPassed(run(c.test, path.join(root, c.repository, c.folder || '')), name);
  }
  assertPassed(run(system.systemTest, root), 'the system test');
});

test('with the format broken, each component\'s own test passes and the system test fails on the order', () => {
  const root = path.join(scratch(), 'broken');
  make(root, ['--break-format']);
  const system = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  for (const [name, c] of Object.entries(system.components)) {
    assertPassed(run(c.test, path.join(root, c.repository, c.folder || '')), name);
  }
  const result = run(system.systemTest, root);
  assert.notStrictEqual(result.status, 0, 'the system test passed with the format broken');
  assert.match(result.stdout + result.stderr, /core didn't read the order store sent/);
});

// Front matter as the architecture gives it: `key: value` lines and `[a, b]` lists, one level deep.
function frontMatter(file) {
  const text = fs.readFileSync(file, 'utf8');
  const block = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(block, `${file} has no front matter`);
  const fields = {};
  for (const line of block[1].split('\n')) {
    const at = line.indexOf(': ');
    const key = at < 0 ? line.replace(/:$/, '') : line.slice(0, at);
    const value = at < 0 ? '' : line.slice(at + 2);
    assert.match(key, /^[a-z-]+$/, `${file}: "${line}" isn't key: value`);
    if (/^\[.*\]$/.test(value)) {
      assert.ok(!/[[\]]/.test(value.slice(1, -1)), `${file}: ${key} is a list in a list`);
      fields[key] = value.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
    } else {
      fields[key] = value;
    }
  }
  return fields;
}

test('it has every kind of page, committed, and those a script reads are in the form the architecture gives', () => {
  const root = path.join(scratch(), 'forms');
  make(root);

  // Every kind of page in the architecture's list of folders, but those only the script writes.
  const committed = git(root, 'ls-files').split('\n');
  const kindsOfPage = [/^CLAUDE\.md$/, /^system\.json$/, /^\.claude\/settings\.json$/, /^docs\/architecture\.md$/,
    /^docs\/components\/[^/]+\.md$/, /^docs\/research\/\d+-[^/]+\/README\.md$/, /^docs\/research\/\d+-[^/]+\/spikes\/./,
    /^docs\/decisions\/\d+-[^/]+\.md$/, /^docs\/proposals\/\d+-[^/]+\.md$/, /^docs\/stories\.md$/,
    /^contracts\/[^/]+\/\d+\.\d+\.\d+\/./, /^tasks\/iterations\/\d+-[^/]+\.md$/, /^tasks\/\d{4}-[^/]+\.md$/,
    /^system-tests\/./, /^tools\/README\.md$/];
  for (const kind of kindsOfPage) assert.ok(committed.some((f) => kind.test(f)), `no page committed matches ${kind}`);
  for (const c of ['store', 'core']) assert.ok(git(path.join(root, 'components', c), 'ls-files').split('\n').includes('CLAUDE.md'), `${c} has no CLAUDE.md`);
  // A field is a list of anything ([]), one of the values given (['a', 'b']), or one value of anything (null).
  const kinds = {
    component: { status: ['proposed', 'approved'], capabilities: [], 'not-built': [], unanswered: [],
      takes: [], sends: [], 'existing-code': ['none', 'not-run', 'run'] },
    task: { id: null, type: ['task', 'research'], status: ['proposed', 'approved', 'running', 'merged', 'done', 'dropped'],
      components: [], delivers: [], contracts: [], 'rests-on': [], result: null },
    iteration: { status: ['proposed', 'open', 'closed'], tasks: [], ends: null },
    decision: { status: ['open', 'decided'], affects: [] },
  };
  const pages = { component: [], task: [], iteration: [], decision: [] };
  const read = (kind, rel) => {
    const fields = frontMatter(path.join(root, rel));
    for (const [key, value] of Object.entries(fields)) {
      assert.ok(key in kinds[kind], `${rel}: ${key} isn't a field of a ${kind} page`);
      const form = kinds[kind][key];
      if (Array.isArray(form) && form.length === 0) assert.ok(Array.isArray(value), `${rel}: ${key} isn't a list`);
      else assert.ok(!Array.isArray(value), `${rel}: ${key} is a list`);
      if (form?.length) assert.ok(form.includes(value), `${rel}: ${key} is "${value}"`);
    }
    for (const key of Object.keys(kinds[kind])) {
      if (key !== 'result') assert.ok(key in fields, `${rel} has no ${key}`);
    }
    pages[kind].push({ rel, fields });
  };
  const list = (dir) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.md'));
  for (const f of list('docs/components')) read('component', `docs/components/${f}`);
  for (const f of list('tasks')) read('task', `tasks/${f}`);
  for (const f of list('tasks/iterations')) read('iteration', `tasks/iterations/${f}`);
  for (const f of list('docs/decisions')) read('decision', `docs/decisions/${f}`);
  for (const d of fs.readdirSync(path.join(root, 'docs/research'))) read('decision', `docs/research/${d}/README.md`);

  // What the pages name exists.
  const capabilities = Object.fromEntries(pages.component.map(({ rel, fields }) =>
    [path.basename(rel, '.md'), [...fields.capabilities, ...fields['not-built']]]));
  const ids = pages.task.map(({ fields }) => fields.id);
  for (const { rel, fields } of pages.task) {
    for (const d of fields.delivers) {
      const [component, capability] = d.split('/');
      if (fields.type === 'research') {
        assert.ok(component === 'research' && fs.existsSync(path.join(root, 'docs', d, 'README.md')), `${rel} delivers ${d}, which isn't a research question`);
      } else {
        assert.ok(fields.components.includes(component) && capabilities[component]?.includes(capability), `${rel} delivers ${d}, which none of its components has`);
      }
    }
    for (const id of fields['rests-on']) assert.ok(ids.includes(id), `${rel} rests on ${id}, which isn't a task`);
    assert.strictEqual(fields.status === 'done' || fields.status === 'merged', Boolean(fields.result), `${rel}: result is written at the merge`);
  }
  for (const { rel, fields } of pages.iteration) {
    for (const id of fields.tasks) assert.ok(ids.includes(id), `${rel} has task ${id}, which isn't a task`);
    assert.ok(/(Z|[+-]\d\d:\d\d)$/.test(fields.ends) && !Number.isNaN(Date.parse(fields.ends)), `${rel}: ends is ${fields.ends}`);
  }
  for (const { rel, fields } of pages.decision) {
    for (const a of fields.affects) {
      const [component, capability] = a.split('/');
      assert.ok(capabilities[component]?.includes(capability), `${rel} affects ${a}, which isn't a capability`);
    }
  }
  for (const { rel, fields } of pages.component) {
    for (const u of fields.unanswered) assert.ok(fields['not-built'].includes(u), `${rel}: ${u} is unanswered but not in not-built`);
  }
});

test('it refuses a folder that isn\'t empty, and says why', () => {
  const root = scratch();
  fs.writeFileSync(path.join(root, 'keep.txt'), 'mine');
  const result = spawnSync(process.execPath, [maker, root], { encoding: 'utf8' });
  assert.notStrictEqual(result.status, 0);
  assert.match(result.stderr, /isn't empty/);
  assert.deepStrictEqual(fs.readdirSync(root), ['keep.txt']);
});
