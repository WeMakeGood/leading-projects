// Reads the tree of design pages and the tasks that link into it. Copied into the trial's copy of the plugin, where
// tasks.mjs and lock.mjs import it. It runs nothing when imported.
import fs from 'node:fs';
import path from 'node:path';

const TREE = 'plan/design';
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(e.code)) return null; throw e; } };
const slashed = (p) => p.split(path.sep).join('/');
export const hasTree = (root) => fs.existsSync(path.join(root, TREE));

// Every page of the tree, from the project's top, each followed by its own parts.
export function pages(root) {
  const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => (
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.md') ? [slashed(path.relative(root, path.join(dir, e.name)))] : []));
  const parts = (p) => p.slice(TREE.length + 1, -3).split('/');
  return walk(path.join(root, TREE)).sort((a, b) => {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return x.length - y.length;
  });
}
export const depth = (page) => page.slice(TREE.length + 1).split('/').length;
export const title = (root, page) => /^#[ \t]+(.+)$/m.exec((read(path.join(root, page)) ?? '').replace(/^---\n[\s\S]*?\n---\n/, ''))?.[1].trim() ?? '';

// A page and every page above it: plan/design/a.md is above plan/design/a/b.md. The top one comes first.
export function chain(root, page) {
  const parts = page.slice(TREE.length + 1, -3).split('/');
  return parts.map((_, i) => `${TREE}/${parts.slice(0, i + 1).join('/')}.md`).filter((p) => fs.existsSync(path.join(root, p)));
}

// What a definition's Design: lines say: the pages of the tree they link, or none. `missing` when they say neither.
export function designOf(root, values, pageDir) {
  const linked = values.flatMap((v) => [...v.matchAll(/\]\(([^()\s#]+)(?:#[^()\s]*)?\)/g)].map((m) => slashed(path.relative(root, path.resolve(pageDir, m[1])))))
    .filter((p) => p.startsWith(`${TREE}/`) && p.endsWith('.md') && fs.existsSync(path.join(root, p)));
  const none = values.some((v) => /^none\b/i.test(v));
  return { pages: linked, none, missing: !linked.length && !none };
}

// ---- the tasks: the boxes of a component's list with no box under them, each with its definition
const BOX = /^(\s*)(?:[-*+]|\d+[.)])\s*\[[ xX]?\](?!\()\s*(?:\[(.*)\]\(([^()\s]*)\)|.*?)\s*$/;
const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');
const unfenced = (text) => text.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '');
function fields(text, anchor) {
  const seen = new Map();
  let found = null;
  for (const line of unfenced(text).split('\n')) {
    const h = /^(#{1,6})\s+(.*?)\s*#*\r?$/.exec(line);
    if (h) {
      if (found) return found;
      const s = slug(h[2]), n = seen.get(s) ?? 0;
      seen.set(s, n + 1);
      if ((n ? `${s}-${n}` : s) === anchor) found = {};
    } else if (found) {
      const f = /^\s*[-*] ([A-Z][\w ]*?):\s*(.*?)\s*$/.exec(line);
      if (f && f[2]) (found[f[1]] ??= []).push(f[2]);
    }
  }
  return found;
}
const paths = (values = []) => values.flatMap((v) => (v.includes('`') ? [...v.matchAll(/`([^`]+)`/g)].map((m) => m[1]) : v.split(',')))
  .map((p) => path.posix.normalize(p.trim()).replace(/\/$/, '')).filter((p) => p !== '.' && p !== '');

export function tasks(root) {
  const lists = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => (
    e.isDirectory() ? lists(path.join(dir, e.name)) : e.name === 'TASKS.md' ? [path.join(dir, e.name)] : []));
  return lists(path.join(root, 'plan/components')).flatMap((list) => {
    const boxes = unfenced(read(list) ?? '').split('\n').map((l) => BOX.exec(l)).filter(Boolean);
    return boxes.flatMap((m, i) => {
      if (boxes[i + 1] && boxes[i + 1][1].length > m[1].length) return []; // a feature: boxes under it
      const [to, anchor = ''] = (m[3] ?? '').split('#');
      if (to.endsWith('TASKS.md')) return [];
      const page = to ? path.resolve(path.dirname(list), to) : list;
      const def = fields(read(page) ?? '', decodeURIComponent(anchor));
      if (!def) return [];
      const words = (def.Check ?? []).join(' ').split(/[\s'"();&|<>=$`]+/).filter((w) => w && !w.startsWith('-'));
      return [{ statement: m[2], page: slashed(path.relative(root, page)), where: paths(def.Where), checks: paths(words),
        design: designOf(root, def.Design ?? [], path.dirname(page)) }];
    });
  });
}

// A file belongs to a task when it is under the task's Where or named in its Check.
export function belongsTo(rel, task) {
  const under = (p) => (p.includes('*')
    ? new RegExp(`^${p.split('**').map((s) => s.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}(/|$)`).test(rel)
    : rel === p || rel.startsWith(`${p}/`));
  return task.where.some(under) || task.checks.some(under);
}
