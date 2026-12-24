# What sort of thing makes the pairs: rough versions

These are for [the question](../../questions/open/kind-of-thing.md). They are rough and are not the product. Use made-up names.

## To try them
Double-click the file in this folder. Nothing to install or type.

| Try | Open | What it showed |
| --- | --- | --- |
| A page of our own | `coffee-pairs-page.html` | Remembered last week through browser restarts in Chrome |
| A spreadsheet | `coffee-pairs-spreadsheet.xlsx` (tried in Excel only) | Remembered through restarts of Excel, once last week is pasted across by hand |
| A ready-made website | [Classeem group generator](https://classeem.com/classroom/random-group-generator) | Remembered, but the repeat setting has to be ticked on every visit and there is no copy button |

Names to paste:

```
Ada
Ben
Cleo
Dev
Eli
Fay
Gus
Hana
Ivo
Jo
Kit
Lena
```

## The checks behind those results
For whoever wants to repeat them, on a Mac with Node 22 or later, Python 3, Chrome and Excel. They use made-up names only.

| Command | What it does |
| --- | --- |
| `node check-page.mjs` | Nine weeks on the page, restarting Chrome between them; a real click on Copy; a copy of the file in another folder |
| `python3 check-spreadsheet.py` | Eight weeks in Excel, saving and quitting between them |
| `node check-ready-made.mjs` | Nine weeks on Classeem, restarting Chrome between them (needs the internet) |
| `node check-ready-made-2.mjs` | [ETmantra's group maker](https://etmantra.com/tools/group-maker): after a restart only the names were still stored, not past groups |

`make-spreadsheet.py` writes the spreadsheet. `headless-chrome.mjs` is what the Chrome checks share.
