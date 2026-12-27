{Guidance, take this line out once the page is filled in. This page is `plan/components/<component>/README.md`, beside its `TASKS.md`. Give each line of the list a section, in the list's order. Feature files go in `checks/` beside the page, and a verifier writes them afterwards. A `Rests on` link is the one on that statement's list line; for another component only its page changes: `../<component>/README.md#<anchor>`. A `Design` link goes to the page in `plan/design/` that says how that part works. A feature's or component's definition may leave the line out. Several `Rests on` or `Design` links go on one line, with commas. A runner that replaces Cucumber in a `Check:` must also fail when no scenario ran.}

# {the component's statement, word for word as its line in plan/TASKS.md: its name, what it is and what it does}

- Code: {each folder this component is built from, from the project's top, in backticks}
- Design: [{title of a design page the whole component rests on; with none, take this line out}](../../design/{page}.md)
- Check: `out=$(npx --no-install cucumber-js --strict {the feature file in checks/ that runs the whole unit as it ships, from the project's top}); s=$?; printf '%s\n' "$out"; [ $s = 0 ] && printf '%s\n' "$out" | grep -q '^[1-9][0-9]* scenario'`

## What it does
{what the component does, and for whom}

## Inputs and outputs
{what it is given, and by whom or what; what it gives back, shows or leaves behind}

## How it is built and released
{how it is built into what is released, and how a release goes out}

## {a feature's statement, word for word as its line in TASKS.md}

- Design: [{title of a design page the whole feature rests on; with none, take this line out}](../../design/{page}.md)
- Rests on: [{a statement elsewhere that this one needs and the code can't show, word for word; with none, take this line out}](README.md#{anchor})
- Check: `out=$(npx --no-install cucumber-js --strict {the feature file in checks/ that runs this feature from end to end, from the project's top}); s=$?; printf '%s\n' "$out"; [ $s = 0 ] && printf '%s\n' "$out" | grep -q '^[1-9][0-9]* scenario'`
- Try: {only what no check can judge: what a person does, what they judge, and why a check can't; never for a check that is hard to write; with none, take this line out}

## {a task's statement, word for word as its line in TASKS.md}

- Where: {each file or folder to make or change, inside the Code: folders, from the project's top, in backticks}
- In: {what it acts on: what it is given or what happens, with any exact values}
- Out: {what it gives back, shows or leaves behind, exactly enough to check, and what happens when it can't}
- Design: [{title of the design page that says how this part works}](../../design/{page}.md), or none, {why this task has no design}
- Rests on: [{a statement elsewhere that this one needs and the code can't show, word for word; with none, take this line out}](README.md#{anchor})
- Check: `out=$(npx --no-install cucumber-js --strict {the feature file in checks/ that tests this one statement, from the project's top}); s=$?; printf '%s\n' "$out"; [ $s = 0 ] && printf '%s\n' "$out" | grep -q '^[1-9][0-9]* scenario'`
- Try: {only what no check can judge: what a person does, what they judge, and why a check can't; never for a check that is hard to write; with none, take this line out}
