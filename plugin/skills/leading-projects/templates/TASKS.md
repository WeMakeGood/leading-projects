{Guidance, take this line out once the page is filled in. This list is `plan/components/<component>/TASKS.md` and links the `README.md` beside it. Every project has components, and the smallest has one: `plan/TASKS.md`, headed `# Tasks`, holds only one line for each, `- [ ] [<the component's statement>](components/<component>/TASKS.md)`. Work that belongs in a component there already is gets none of its own. A task that would be alone under a feature goes directly in the component, as a top-level line of this list with no feature over it. A component's only feature is left out too, and its tasks go directly in the component. `<anchor>` is the statement in lowercase, punctuation dropped except `-` and `_`, each space a hyphen.}

# {the component's folder name}

- [ ] [{a feature: the larger part of the product that its tasks make up, named with what it does; not what someone can do or gets once it is built}](README.md#{anchor})
  - [ ] [{a task: one piece of the product a builder makes in one go, named with what it does, so this line alone says what to build; not what someone can do with it}](README.md#{anchor})
  - [ ] [{another piece a builder makes for this feature, named the same way}](README.md#{anchor})
