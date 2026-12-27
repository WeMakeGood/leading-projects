// Loaded ahead of a hook with --import: every look at what is under LP_FAILS_UNDER throws, as a disk fault would,
// however the hook looks. Everything else is read and written as usual.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const under = process.env.LP_FAILS_UNDER;
const broken = (p) => {
  if (!under || typeof p === 'number') return;
  const file = path.resolve(String(p instanceof URL ? p.pathname : p));
  if (file === under || file.startsWith(under + path.sep)) throw Object.assign(new Error(`EIO: made to fail, ${file}`), { code: 'EIO' });
};
const guard = (object, name) => {
  const real = object[name];
  object[name] = Object.assign((p, ...rest) => { broken(p); return real.call(object, p, ...rest); }, real);
};
for (const name of ['existsSync', 'statSync', 'lstatSync', 'accessSync', 'openSync', 'readFileSync', 'readdirSync', 'opendirSync', 'realpathSync']) guard(fs, name);
guard(fs.realpathSync, 'native');
for (const name of ['stat', 'lstat', 'access', 'open', 'readFile', 'readdir', 'opendir', 'realpath']) guard(fs.promises, name);
syncBuiltinESMExports();
