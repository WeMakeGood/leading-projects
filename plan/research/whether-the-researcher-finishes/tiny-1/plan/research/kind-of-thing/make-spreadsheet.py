"""Writes coffee-pairs-spreadsheet.xlsx: formulas only, no macros. Standard library only."""
import pathlib
import zipfile
from xml.sax.saxutils import escape

ROWS = 16          # most names the sheet takes
TRIES = 40         # shuffles the sheet compares
FIRST = 4          # first row of names on the Monday sheet
END = FIRST + ROWS - 1


def col(n):
    s = ""
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


monday, work = {}, {}

monday["A1"] = "Coffee pairs (rough version). Start each Monday: copy column C, then Paste Special > Values onto column E."
monday["A3"] = "1. Paste names here"
monday["C3"] = "2. This week's groups (copy these)"
monday["E3"] = "Last week's groups"
monday["G3"] = "Problems"
# Made-up names, so that there is something to see on opening; paste over them
for i, name in enumerate("Ada Ben Cleo Dev Eli Fay Gus Hana Ivo Jo Kit Lena".split()):
    monday[f"A{FIRST + i}"] = name

# Work sheet columns A (name), B (in use), C (last week's group number), D (last week's lines)
work["F1"] = f"=COUNTIF(B{FIRST}:B{END},1)"                        # how many names
for i in range(1, ROWS + 1):
    r = FIRST + i - 1
    work[f"A{r}"] = f'=TRIM(Monday!A{r})'
    work[f"B{r}"] = f'=IF(A{r}="",0,1)'
    work[f"D{r}"] = f'=IF(TRIM(Monday!E{r})="","","|"&SUBSTITUTE(TRIM(Monday!E{r})," & ","|")&"|")'
    work[f"C{r}"] = f'=IF(A{r}="","",IFERROR(MATCH("*|"&A{r}&"|*",$D${FIRST}:$D${END},0),""))'

# Forty tries, each four columns from H: a random-looking key (the same every time the file is
# reopened), the place that key gives the name, the group, and whether that repeats last week
for t in range(1, TRIES + 1):
    k, p, g, f = (col(7 + (t - 1) * 4 + j) for j in range(1, 5))
    for i in range(1, ROWS + 1):
        r = FIRST + i - 1
        work[f"{k}{r}"] = (f"=IF(B{r}=1,MOD(SIN({i}*12.9898+{t}*78.233+$F$1*37.719)*43758.5453,1),"
                           f"{1 + i})")
        work[f"{p}{r}"] = f"=RANK({k}{r},{k}${FIRST}:{k}${END},1)"
        work[f"{g}{r}"] = f'=IF(B{r}=1,MIN(INT(({p}{r}+1)/2),MAX(1,INT($F$1/2))),"")'
        work[f"{f}{r}"] = (f'=IF(C{r}="",0,COUNTIFS({g}${FIRST}:{g}${END},{g}{r},'
                           f"$C${FIRST}:$C${END},C{r})-1)")
    work[f"D{29 + t}"] = f"=SUM({f}{FIRST}:{f}{END})/2"           # repeats in this try

work["F2"] = f"=MIN(D30:D{29 + TRIES})"                            # fewest repeats found
work["F3"] = f"=MATCH(F2,D30:D{29 + TRIES},0)"                     # first try with that few

# The chosen try: names in place order (E) and each one's group from last week (G)
for place in range(1, ROWS + 1):
    r = FIRST + place - 1
    places = f"OFFSET($I${FIRST},0,($F$3-1)*4,{ROWS},1)"            # column I: the first try's place
    work[f"E{r}"] = f'=IF({place}>$F$1,"",INDEX($A${FIRST}:$A${END},MATCH({place},{places},0)))'
    work[f"G{r}"] = f'=IF(E{r}="","",INDEX($C${FIRST}:$C${END},MATCH(E{r},$A${FIRST}:$A${END},0)))'


def repeat(x, y):
    a, b = FIRST + x, FIRST + y
    return (f'IF(AND(Work!G{a}<>"",Work!G{a}=Work!G{b}),'
            f'"Repeat: "&Work!E{a}&" & "&Work!E{b}&"  ","")')


# One group per line; the last takes the spare person when the number is odd
for n in range(1, ROWS // 2 + 1):
    r = FIRST + n - 1
    x, y, z = 2 * n - 2, 2 * n - 1, 2 * n
    three = f"AND(MOD(Work!$F$1,2)=1,{n}=INT(Work!$F$1/2))"
    monday[f"C{r}"] = (f'=IF({n}>INT(Work!$F$1/2),"",Work!E{FIRST + x}&" & "&Work!E{FIRST + y}'
                       f'&IF({three}," & "&Work!E{FIRST + z},""))')
    monday[f"G{r}"] = (f'=IF({n}>INT(Work!$F$1/2),"",{repeat(x, y)}'
                       f'&IF({three},{repeat(x, z)}&{repeat(y, z)},""))')


def sheet(cells, widths=""):
    rows = {}
    for ref, v in cells.items():
        letters = ref.rstrip("0123456789")
        num = int(ref[len(letters):])
        order = (len(letters), letters)
        if v.startswith("="):
            xml = f'<c r="{ref}"><f>{escape(v[1:])}</f></c>'
        else:
            xml = f'<c r="{ref}" t="inlineStr"><is><t>{escape(v)}</t></is></c>'
        rows.setdefault(num, []).append((order, xml))
    body = "".join(f'<row r="{n}">{"".join(x for _, x in sorted(rows[n]))}</row>' for n in sorted(rows))
    return ('<?xml version="1.0" encoding="UTF-8"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"{widths}<sheetData>{body}</sheetData></worksheet>")


widths = "<cols>" + "".join(
    f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>'
    for i, w in enumerate([24, 3, 34, 3, 34, 3, 50], 1)) + "</cols>"

PKG = "http://schemas.openxmlformats.org/package/2006"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
CT = "application/vnd.openxmlformats-officedocument.spreadsheetml"
files = {
    "[Content_Types].xml":
        f'<Types xmlns="{PKG}/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        f'<Override PartName="/xl/workbook.xml" ContentType="{CT}.sheet.main+xml"/>'
        f'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="{CT}.worksheet+xml"/>'
        f'<Override PartName="/xl/worksheets/sheet2.xml" ContentType="{CT}.worksheet+xml"/></Types>',
    "_rels/.rels":
        f'<Relationships xmlns="{PKG}/relationships">'
        f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
        f'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{REL}">'
        '<sheets><sheet name="Monday" sheetId="1" r:id="rId1"/>'
        '<sheet name="Work" sheetId="2" state="hidden" r:id="rId2"/></sheets>'
        '<calcPr fullCalcOnLoad="1"/></workbook>',
    "xl/_rels/workbook.xml.rels":
        f'<Relationships xmlns="{PKG}/relationships">'
        f'<Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/>'
        f'<Relationship Id="rId2" Type="{REL}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": sheet(monday, widths),
    "xl/worksheets/sheet2.xml": sheet(work),
}

out = pathlib.Path(__file__).with_name("coffee-pairs-spreadsheet.xlsx")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name, data in files.items():
        z.writestr(name, data)
print(out)
