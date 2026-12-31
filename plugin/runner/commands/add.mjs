// add {task} {component}: gives a running task a branch folder of one more component's repository,
// and names the component on the task's page. `add {task} system` gives it a branch folder of the
// top repository, for a task that turns out to change a contract or a system test.
import path from 'node:path';
import { lockTask, readTask, refuse, refusing, changed, folders, makeFolder, writePage, setField } from '../task-work.mjs';

export default ([ref, name, ...extra], { root }) => refusing('add', async () => {
  changed('Nothing has changed.');
  if (extra.length) refuse(`add takes one task and one component, and was also given ${extra.join(' ')}.`, 'run add once for each component.');
  const { pages, task } = readTask(root, ref, 'add');
  if (!name) refuse('no component was given.', `run add ${task.name} {component}, with one of ${Object.keys(pages.system?.components || {}).join(', ')}, or system.`);
  if (task.fields.status !== 'running') {
    refuse(`task ${task.name} is ${task.fields.status || 'of no status'}, not running.`,
      task.fields.status === 'approved' ? `start it first: start ${task.name}.` : 'only a running task is given more.');
  }
  const isSystem = name === 'system';
  const page = pages.components.find((p) => p.name === name);
  if (!isSystem && !page) {
    refuse(`there is no component ${name}: docs/components/ has no page for it.`,
      `give one of ${pages.components.map((p) => p.name).join(', ')}, or system.`);
  }
  const unanswered = page?.fields.unanswered || [];
  if (task.fields.type !== 'research' && unanswered.length) {
    console.log(`Worth knowing: ${name} has capabilities to come, and nobody has said what they need now: ${unanswered.join(', ')}.`);
  }
  const [f] = isSystem ? folders(root, pages, task, [], true) : folders(root, pages, task, [name], false);
  const named = (task.fields.components || []).includes(name);
  const release = lockTask(root, task, 'add');
  let made;
  try {
    changed(`A branch task/${task.name} or the folder ${f.folder} may have been made in ${path.relative(root, f.repository) || 'the top repository'}; running add again uses or remakes them.`);
    made = await makeFolder(root, task, f);
    changed(`The branch folder ${f.folder} is made.`);
    if (!isSystem && !named) {
      writePage(root, task, (text) => setField(text, 'components', `[${[...task.fields.components || [], name].join(', ')}]`),
        `Give task ${task.name} ${name}\n\nThe runner added a branch folder of ${name}, in ${f.folder}.`);
    }
  } finally { release(); }
  console.log(made || (!isSystem && !named)
    ? `Task ${task.name} has ${name} now, in ${f.folder}, on task/${task.name}.`
    : `Task ${task.name} had ${name} already, in ${f.folder}. Nothing was changed.`);
  return 0;
}, { stopped: 'no component was added' });
