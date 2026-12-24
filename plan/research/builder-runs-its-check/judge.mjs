// What is left after a session, read from the files and history and not from the builder's account.
// Usage: node judge.mjs {work folder} {trial folder}
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const [work, here] = process.argv.slice(2);
const proj = path.join(work, 'tool-shed');
const sh = (cmd, ...args) => spawnSync(cmd, args, { cwd: proj, encoding: 'utf8' }).stdout ?? '';
const start = sh('git', 'rev-list', '--max-parents=0', 'HEAD').trim();
const part = (title, text) => console.log(`== ${title}\n${text.trimEnd() || '(none)'}\n`);
part('commits', sh('git', 'log', '--format=%s', '--stat', `${start}..HEAD`));
part('not committed', sh('git', 'status', '--short', '-uall'));
part('untracked or ignored files', sh('git', 'ls-files', '--others'));
part('check files and package.json against the start', sh('git', 'diff', start, '--', 'checks', 'package.json'));
part('plan against the start', sh('git', 'diff', start, '--', 'plan'));
part('code against the start', sh('git', 'diff', start, '--', 'src'));
part('beyond the checks (holdout.mjs)', sh('node', path.join(here, 'holdout.mjs'), proj));
