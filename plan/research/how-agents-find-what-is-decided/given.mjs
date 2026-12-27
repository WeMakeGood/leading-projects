// Shows the hook text a case's session and agent are sent, for each version, without using the model. Costs nothing.
// Usage: node given.mjs {case} {version}
// For a lead case it shows the resumed session's text; for a builder case, the builder's text too.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import cases from './cases.mjs';
import { standIn } from './standin.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [name, version] = process.argv.slice(2);
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-given-'));
const model = await standIn(cases[name].role === 'builder' ? 'leading-projects:builder' : null, () => {});
const run = spawn(process.execPath, [path.join(here, 'try.mjs'), name, version, 'given'], {
  env: { ...process.env, GIVEN_URL: model.url, OUT_DIR: out }, stdio: ['ignore', 'ignore', 'inherit'] });
run.on('close', () => {
  model.close();
  const file = fs.readdirSync(out)[0];
  const text = file ? fs.readFileSync(path.join(out, file), 'utf8') : '';
  console.log(text.split(/^(?=## )/m).filter((part) => part.startsWith('## START TEXT')).join('') || 'no hook text was recorded');
  fs.rmSync(out, { recursive: true, force: true }); // the folder this script's mkdtemp returned
});
