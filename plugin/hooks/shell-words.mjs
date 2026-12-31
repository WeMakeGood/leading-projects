// Reads a shell command into the simple commands it would run, far enough for the hooks to tell what runs and what is only text.
//
// It reads: words in quotes or not, a backslash that escapes a character or joins two lines, ; & && | || and new lines between
// commands, ( ) { } and if/then/do and the like around them, comments, redirections, heredocs and here-strings, $( ) and backticks,
// commands run by others (env, sudo, xargs, find -exec and the like), and text that a shell is given to run: sh -c, eval,
// or a heredoc, here-string or pipe straight into a shell.
// It doesn't read: aliases, functions, scripts and other files, variables' values, case patterns, arrays, escapes in text
// piped into a shell, or a shell's text passed through a variable. A word whose value is known only when it runs is marked dynamic.
//
// readCommand(text) gives { ok, commands }. Each command is { words: [{ text, dynamic }], cds }, where cds are the
// words of each cd before it in the same script. ok is false where the text can't be read to its end, as with a quotation left open.

const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const keywords = new Set(['!', '{', '}', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', 'time']);
// Commands that run the command after their own options, with the options among them that take a value.
const wrappers = { env: ['-u', '-C'], command: [], exec: [], nohup: [], sudo: ['-u', '-g', '-C', '-D', '-p', '-r', '-t', '-U', '-h'],
  nice: ['-n'], timeout: ['-s', '-k', '--signal', '--kill-after'], xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a'],
  watch: ['-n', '-d', '--interval'], stdbuf: ['-i', '-o', '-e'], caffeinate: ['-t', '-w'] };

export const base = (w) => w.slice(w.lastIndexOf('/') + 1);

export function readCommand(text) {
  const state = { ok: true, commands: [] };
  readScript(text, [], state, 0);
  return state;
}

function readScript(src, cds, state, depth) {
  if (depth > 10) { state.ok = false; return; }
  const read = split(src);
  if (!read.ok) state.ok = false;
  let here = cds;
  read.commands.forEach((c, i) => {
    for (const s of c.subs) readScript(s, here, state, depth + 1);
    const words = strip(c.words);
    if (!words.length) return;
    state.commands.push({ words, cds: here });
    const name = base(words[0].text);
    if (name === 'cd' && words[1]) here = [...here, words[1]];
    if (name === 'eval') readScript(words.slice(1).map((w) => w.text).join(' '), here, state, depth + 1);
    if (name === 'find') { // each -exec and -execdir runs the words after it, up to ; or +
      for (let k = 1; k < words.length; k++) {
        if (!['-exec', '-execdir', '-ok', '-okdir'].includes(words[k].text)) continue;
        const end = words.findIndex((w, e) => e > k && (w.text === ';' || w.text === '+'));
        const run = strip(words.slice(k + 1, end < 0 ? words.length : end));
        if (run.length) state.commands.push({ words: run, cds: here });
        k = end < 0 ? words.length : end;
      }
    }
    if (shells.has(name)) {
      const given = shellText(words);
      if (given !== null) readScript(given.text, here, state, depth + 1);
      else if (words.slice(1).every((w) => w.text.startsWith('-'))) {
        // A shell with no script reads what it is given on its input.
        for (const h of c.input) readScript(h, here, state, depth + 1);
        const before = read.commands[i - 1];
        if (before?.pipe) for (const t of [...strip(before.words).slice(1).map((w) => w.text), ...before.input]) readScript(t, here, state, depth + 1);
      }
    }
  });
}

// The script of sh -c, bash -lc and the like: the first word after the options, once one of them holds c.
function shellText(words) {
  let c = false;
  for (let k = 1; k < words.length; k++) {
    const t = words[k].text;
    if (/^[-+]o$/.test(t)) { k++; continue; }
    if (/^-[A-Za-z]+$/.test(t)) { if (t.includes('c')) c = true; continue; }
    if (t.startsWith('-')) continue;
    return c ? words[k] : null;
  }
  return null;
}

// Leaves out what comes before the command itself: assignments, keywords, and commands that run the one after them.
function strip(words) {
  let i = 0;
  for (;;) {
    while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i].text) || keywords.has(words[i].text))) i++;
    const values = words[i] && wrappers[base(words[i].text)];
    if (!values) return words.slice(i);
    const name = base(words[i].text);
    for (i++; i < words.length && (words[i].text.startsWith('-') || (name === 'env' && /^[A-Za-z_]\w*=/.test(words[i].text))); i++) {
      if (values.includes(words[i].text)) i++;
    }
    if (name === 'timeout') i++; // its duration
  }
}

// One script into its simple commands. Each is { words, subs, input, pipe }: subs are scripts in $( ), backticks and <( ),
// input is the text of its heredocs and here-strings, and pipe says its output goes to the next.
function split(src) {
  const commands = [];
  const blank = () => ({ words: [], subs: [], input: [], pipe: false });
  let cur = blank(), word = null, redirect = null, ok = true;
  const waiting = []; // heredocs whose text starts on the next line
  const start = () => { if (!word) word = { text: '', dynamic: false, quoted: false }; };
  const endWord = () => {
    if (!word) return;
    if (!redirect) cur.words.push({ text: word.text, dynamic: word.dynamic });
    else if (redirect === 'here') waiting.push({ end: word.text, tabs: false, to: cur });
    else if (redirect === 'here-tabs') waiting.push({ end: word.text, tabs: true, to: cur });
    else if (redirect === 'string') cur.input.push(word.text);
    redirect = null;
    word = null;
  };
  const endCommand = (pipe = false) => {
    endWord();
    redirect = null;
    cur.pipe = pipe;
    if (cur.words.length || cur.subs.length || cur.input.length) commands.push(cur);
    cur = blank();
  };
  // Where a quotation, backticks or parentheses that open before i close; -1 where they don't.
  const close = (i, end) => {
    const bodies = []; // heredocs inside, whose text is skipped, since a quotation mark in it opens nothing
    for (let depth = 1; i < src.length; i++) {
      const ch = src[i];
      if (end === "'") { if (ch === "'") return i; continue; }
      if (ch === '\\') { i++; continue; }
      if (end === '`') { if (ch === '`') return i; continue; }
      if (end === '"') { // inside "...", only $( ) and backticks open anything
        if (ch === '"') return i;
        const j = ch === '`' ? close(i + 1, '`') : ch === '$' && src[i + 1] === '(' ? close(i + 2, ')') : i;
        if (j < 0) return -1;
        i = j;
        continue;
      }
      if (ch === '<' && src[i + 1] === '<' && src[i + 2] !== '<') {
        const m = src.slice(i + 2).match(/^(-?)[ \t]*(['"]?)([\w.-]+)\2/);
        if (m) { bodies.push({ end: m[3], tabs: m[1] === '-' }); i += 1 + m[0].length; continue; }
      }
      if (ch === '\n' && bodies.length) {
        for (const b of bodies.splice(0)) {
          for (;;) {
            const j = src.indexOf('\n', i + 1);
            const line = src.slice(i + 1, j < 0 ? src.length : j);
            if (j < 0) return -1;
            i = j;
            if ((b.tabs ? line.replace(/^\t+/, '') : line) === b.end) break;
          }
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') { const j = close(i + 1, ch); if (j < 0) return -1; i = j; continue; }
      if (ch === '(') depth++;
      if (ch === ')' && --depth === 0) return i;
    }
    return -1;
  };
  const closeQuote = (i, q) => { // inside "..." a backslash escapes; inside '...' nothing does
    for (; i < src.length; i++) { if (q === '"' && src[i] === '\\') i++; else if (src[i] === q) return i; }
    return -1;
  };
  const dollar = (i) => { // at a $: what it opens, read into the word; gives where reading goes on
    start();
    const n = src[i + 1];
    if (n === '(') { const j = close(i + 2, ')'); if (j < 0) return -1; cur.subs.push(src.slice(i + 2, j)); word.text += src.slice(i, j + 1); word.dynamic = true; return j + 1; }
    if (n === '{') { const j = src.indexOf('}', i + 2); if (j < 0) return -1; word.text += src.slice(i, j + 1); word.dynamic = true; return j + 1; }
    if (n === "'") { // $'...', where a backslash escapes
      let j = i + 2;
      for (; j < src.length && src[j] !== "'"; j++) if (src[j] === '\\') j++;
      if (j >= src.length) return -1;
      word.text += src.slice(i + 2, j); return j + 1;
    }
    const name = src.slice(i + 1).match(/^(?:[A-Za-z_]\w*|[0-9@*#?$!-])/)?.[0];
    if (!name) { word.text += '$'; return i + 1; }
    word.text += `$${name}`; word.dynamic = true; return i + 1 + name.length;
  };
  const backticks = (i) => {
    const j = close(i + 1, '`'); if (j < 0) return -1;
    start(); cur.subs.push(src.slice(i + 1, j).replace(/\\`/g, '`')); word.text += src.slice(i, j + 1); word.dynamic = true; return j + 1;
  };
  const heredocs = (i) => { // the text of each heredoc waiting, from the line at i; gives where the next command starts
    while (waiting.length) {
      const h = waiting.shift();
      const lines = [];
      for (;;) {
        if (i >= src.length) { ok = false; return i; }
        const j = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i);
        const line = h.tabs ? src.slice(i, j).replace(/^\t+/, '') : src.slice(i, j);
        i = j + 1;
        if (line === h.end) break;
        lines.push(line);
      }
      h.to.input.push(lines.join('\n'));
    }
    return i;
  };

  let i = 0;
  while (ok && i < src.length) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === '\\') { if (next === '\n') i += 2; else { start(); word.text += next ?? ''; i += 2; } continue; }
    if (ch === '\n') { endCommand(); i = heredocs(i + 1); continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { endWord(); i++; continue; }
    if (ch === '#' && !word) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === "'") { const j = closeQuote(i + 1, "'"); if (j < 0) { ok = false; break; } start(); word.quoted = true; word.text += src.slice(i + 1, j); i = j + 1; continue; }
    if (ch === '"') {
      start(); word.quoted = true;
      for (i++; ; ) {
        if (i >= src.length) { ok = false; break; }
        const c = src[i];
        if (c === '"') { i++; break; }
        if (c === '\\') { const e = src[i + 1]; if (e === '\n') i += 2; else if ('"\\$`'.includes(e)) { word.text += e; i += 2; } else { word.text += c; i++; } continue; }
        if (c === '$') { i = dollar(i); if (i < 0) { ok = false; break; } continue; }
        if (c === '`') { i = backticks(i); if (i < 0) { ok = false; break; } continue; }
        word.text += c; i++;
      }
      continue;
    }
    if (ch === '`') { i = backticks(i); if (i < 0) ok = false; continue; }
    if (ch === '$') { i = dollar(i); if (i < 0) ok = false; continue; }
    if (ch === ';') { endCommand(); i += next === ';' ? 2 : 1; continue; }
    if (ch === '&' && next !== '>') { endCommand(); i += next === '&' ? 2 : 1; continue; }
    if (ch === '|') { if (next === '|') { endCommand(); i += 2; } else { endCommand(true); i += next === '&' ? 2 : 1; } continue; }
    if (ch === '(' || ch === ')') { endCommand(); i++; continue; }
    if (ch === '<' || ch === '>' || ch === '&') {
      if (word && !word.quoted && /^\d+$/.test(word.text)) word = null; else endWord(); // 2> names a file descriptor
      if (next === '(') { const j = close(i + 2, ')'); if (j < 0) { ok = false; break; } cur.subs.push(src.slice(i + 2, j)); i = j + 1; continue; }
      if (src.startsWith('<<<', i)) { redirect = 'string'; i += 3; continue; }
      if (src.startsWith('<<-', i)) { redirect = 'here-tabs'; i += 3; continue; }
      if (src.startsWith('<<', i)) { redirect = 'here'; i += 2; continue; }
      i++;
      while ('>&|'.includes(src[i]) && i < src.length) i++;
      redirect = 'file';
      continue;
    }
    start();
    word.text += ch;
    if (ch === '*' || ch === '?') word.dynamic = true;
    i++;
  }
  if (ok) endCommand();
  if (waiting.length) ok = false;
  return { ok, commands };
}
