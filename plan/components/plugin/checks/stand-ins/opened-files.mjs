// Loaded ahead of each hook with `node --import`, to see from outside which files a hook opens. Each path it opens
// is a line of the file LP_OPENED names, after one line saying that this was loaded.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const log = process.env.LP_OPENED;
if (log) {
  const add = fs.appendFileSync.bind(fs);
  let busy = false;
  const note = (file) => {
    if (busy || String(file) === log) return;
    busy = true; // noting a path opens the log, which is not noted
    try { add(log, `${String(file)}\n`); } finally { busy = false; }
  };
  const watch = (on, name) => {
    const real = on[name];
    on[name] = function (file, ...rest) { note(file); return real.call(this, file, ...rest); };
  };
  note('(loaded)');
  for (const name of ['readFileSync', 'openSync', 'open', 'readFile', 'createReadStream']) watch(fs, name);
  for (const name of ['readFile', 'open']) watch(fs.promises, name);
  syncBuiltinESMExports();
}
