#!/usr/bin/env python3
# Runs an interactive program in a pseudo-terminal, types into it, and prints what its screen shows.
# Usage: python3 screen.py '{steps}' command args...   where {steps} is JSON:
#   ["wait", "regex", seconds]  until the screen matches   ["for", seconds]   ["send", "keys"]   ["show", "label"]
# Only as much of a terminal is emulated as Claude Code's screen needs.
import os, pty, sys, time, select, json, re, struct, fcntl, termios, signal

W, H = 200, 60
screen = [[' '] * W for _ in range(H)]
cur = [0, 0]
CSI = re.compile(r'\x1b\[([?>=<]?)([0-9;]*)[ !]?([@-~])')
OSC = re.compile(r'\x1b\][^\x07\x1b]*(\x07|\x1b\\)')
pending = ''


def newline():
    if cur[0] == H - 1:
        screen.pop(0)
        screen.append([' '] * W)
    else:
        cur[0] += 1


def feed(data):
    global pending
    s = pending + data
    pending = ''
    i = 0
    while i < len(s):
        c = s[i]
        if c == '\x1b':
            m = CSI.match(s, i) or OSC.match(s, i)
            if not m:
                if len(s) - i < 40:
                    pending = s[i:]
                    return
                i += 2
                continue
            i = m.end()
            if m.re is OSC or m.group(1):
                continue
            a = [int(x) if x else 0 for x in m.group(2).split(';')]
            n, k = a[0] or 1, m.group(3)
            if k == 'A':
                cur[0] = max(0, cur[0] - n)
            elif k == 'B':
                cur[0] = min(H - 1, cur[0] + n)
            elif k == 'C':
                cur[1] = min(W - 1, cur[1] + n)
            elif k == 'D':
                cur[1] = max(0, cur[1] - n)
            elif k == 'G':
                cur[1] = min(W - 1, n - 1)
            elif k in 'Hf':
                cur[0], cur[1] = min(H - 1, n - 1), min(W - 1, (a[1] if len(a) > 1 and a[1] else 1) - 1)
            elif k == 'J':
                if a[0] >= 2:
                    for r in screen:
                        r[:] = [' '] * W
                else:
                    screen[cur[0]][cur[1]:] = [' '] * (W - cur[1])
                    for r in screen[cur[0] + 1:]:
                        r[:] = [' '] * W
            elif k == 'K':
                if a[0] == 2:
                    screen[cur[0]][:] = [' '] * W
                elif a[0] == 0:
                    screen[cur[0]][cur[1]:] = [' '] * (W - cur[1])
            continue
        i += 1
        if c == '\r':
            cur[1] = 0
        elif c == '\n':
            newline()
        elif c >= ' ':
            if cur[1] >= W:
                cur[1] = 0
                newline()
            screen[cur[0]][cur[1]] = c
            cur[1] += 1


def text():
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(''.join(r).rstrip() for r in screen)).strip('\n')


steps = json.loads(sys.argv[1])
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[2], sys.argv[2:])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', H, W, 0, 0))


def pump(seconds, pattern=None):
    end = time.time() + seconds
    while time.time() < end:
        if pattern and re.search(pattern, text()):
            return True
        if select.select([fd], [], [], 0.1)[0]:
            try:
                d = os.read(fd, 65536)
            except OSError:
                return False
            if not d:
                return False
            feed(d.decode('utf-8', 'replace'))
    return False


for step in steps:
    if step[0] == 'wait':
        if not pump(step[2], step[1]):
            print(f'-- did not see /{step[1]}/ within {step[2]}s')
        pump(1)
    elif step[0] == 'for':
        pump(step[1])
    elif step[0] == 'send':
        os.write(fd, step[1].encode())
        pump(0.7)
    elif step[0] == 'show':
        print(f'-- screen: {step[1]}')
        print(text())
os.kill(pid, signal.SIGKILL)
