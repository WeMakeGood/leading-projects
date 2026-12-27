// Just enough of a terminal to say what is on the screen: cursor moves, erasing, scrolling. No colours.
export function terminal(cols, rows) {
  const blank = () => Array(cols).fill(' ');
  let grid = Array.from({ length: rows }, blank), x = 0, y = 0, rest = '';
  const past = []; // lines that scrolled off the top
  const down = () => { if (++y >= rows) { past.push(grid.shift().join('')); grid.push(blank()); y = rows - 1; } };
  const clamp = (v, top) => Math.max(0, Math.min(v, top - 1));
  const csi = (params, final) => {
    const [a, b] = params.replace(/^[?<>=]/, '').split(';').map((n) => parseInt(n, 10) || 0);
    if (final === 'H' || final === 'f') { y = clamp((a || 1) - 1, rows); x = clamp((b || 1) - 1, cols); }
    else if (final === 'A') y = clamp(y - (a || 1), rows);
    else if (final === 'B') y = clamp(y + (a || 1), rows);
    else if (final === 'C') x = clamp(x + (a || 1), cols);
    else if (final === 'D') x = clamp(x - (a || 1), cols);
    else if (final === 'E') { y = clamp(y + (a || 1), rows); x = 0; }
    else if (final === 'F') { y = clamp(y - (a || 1), rows); x = 0; }
    else if (final === 'G') x = clamp((a || 1) - 1, cols);
    else if (final === 'd') y = clamp((a || 1) - 1, rows);
    else if (final === 'J') {
      if (a >= 2) { grid = Array.from({ length: rows }, blank); if (a === 3) past.length = 0; }
      else if (a === 0) { grid[y].fill(' ', x); for (let i = y + 1; i < rows; i++) grid[i] = blank(); }
      else { grid[y].fill(' ', 0, x + 1); for (let i = 0; i < y; i++) grid[i] = blank(); }
    } else if (final === 'K') grid[y].fill(' ', a === 0 ? x : 0, a === 1 ? x + 1 : cols);
    else if (final === 'h' && params === '?1049') { grid = Array.from({ length: rows }, blank); x = y = 0; }
  };
  return {
    write(text) {
      const s = rest + text; rest = '';
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === '\x1b') {
          const m = /^\x1b(?:\[([0-9;?<>=]*)[ -/]*([@-~])|\][^\x07\x1b]*(?:\x07|\x1b\\)|[P_^X][^\x1b]*\x1b\\|[()][A-Z0-9]|[=>78DEMc])/.exec(s.slice(i));
          if (!m) { if (s.length - i < 200) { rest = s.slice(i); return; } continue; }
          if (m[2]) csi(m[1], m[2]);
          i += m[0].length - 1;
        } else if (c === '\n') down();
        else if (c === '\r') x = 0;
        else if (c === '\b') x = clamp(x - 1, cols);
        else if (c === '\t') x = clamp((Math.floor(x / 8) + 1) * 8, cols);
        else if (c >= ' ') { if (x >= cols) { x = 0; down(); } grid[y][x++] = c; }
      }
    },
    screen: () => grid.map((l) => l.join('').trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n'),
    history: () => [...past.map((l) => l.trimEnd()), ...grid.map((l) => l.join('').trimEnd())].join('\n').replace(/\n{3,}/g, '\n\n'),
  };
}
