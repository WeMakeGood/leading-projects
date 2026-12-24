"""Drives the spreadsheet in Microsoft Excel (macOS) with invented names. Run: python3 check-spreadsheet.py

Opens a temporary copy, plays several Mondays, quitting Excel between them, and fails if anyone
is missing, grouped twice, or given last week's partner when that could have been avoided.
"""
import itertools
import pathlib
import shutil
import subprocess
import sys
import tempfile

SHEET = pathlib.Path(__file__).with_name("coffee-pairs-spreadsheet.xlsx")
NAMES = "Ada Ben Cleo Dev Eli Fay Gus Hana Ivo Jo Kit Lena Max".split()
copy = pathlib.Path(tempfile.mkdtemp()) / "coffee-pairs-check.xlsx"
shutil.copy(SHEET, copy)


def excel(body):
    script = f'tell application "Microsoft Excel"\n{body}\nend tell'
    done = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=90)
    if done.returncode:
        sys.exit("AppleScript failed: " + done.stderr.strip())
    return done.stdout.strip()


def column(values, rows=16):
    values = list(values) + [""] * (rows - len(values))
    return "{" + ", ".join('{"%s"}' % v for v in values) + "}"


def monday(names, last):
    """One Monday: open, put last week in E, paste names in A, read C and G, save, quit."""
    out = excel(f'''
open POSIX file "{copy}"
set s to worksheet "Monday" of active workbook
set value of range "E4:E19" of s to {column(last)}
set value of range "A4:A19" of s to {column(names)}
calculate
set t to ""
repeat with r from 4 to 12
  set t to t & (string value of cell ("C" & r) of s) & (character id 9) & (string value of cell ("G" & r) of s) & linefeed
end repeat
save active workbook
close active workbook saving no
quit
return t''')
    rows = [(line.split("\t") + [""])[:2] for line in out.splitlines()]
    return [r[0] for r in rows if r[0]], [r[1].strip() for r in rows if r[1].strip()]


def pairs(groups):
    return {frozenset(p) for g in groups for p in itertools.combinations(g.split(" & "), 2)}


def check(names, groups, last, problems):
    seen = [n for g in groups for n in g.split(" & ")]
    assert sorted(seen) == sorted(names), f"wrong people: {groups}"
    sizes = sorted(len(g.split(" & ")) for g in groups)
    assert sizes == [2] * (len(groups) - len(names) % 2) + [3] * (len(names) % 2), sizes
    repeats = pairs(groups) & pairs(last)
    if len(names) > 3:
        assert not repeats, f"repeat: {repeats}"
        assert not problems, problems
    else:
        assert problems, "repeat not reported"


last = []
for week, names in enumerate([NAMES[:12], NAMES[:12], NAMES[:11], NAMES[2:13], NAMES[:4], NAMES[:4], NAMES[:3], NAMES[:3]], 1):
    groups, problems = monday(names, last)
    print(f"week {week}, {len(names)} names: {groups} {problems}")
    check(names, groups, last, problems) if last or len(names) > 3 else None
    last = groups
print("all weeks passed")
