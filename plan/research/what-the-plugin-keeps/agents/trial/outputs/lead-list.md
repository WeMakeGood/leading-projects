# The lead, given a list that mixes stories and tasks

The prompt is [lead-list.txt](../lead-list.txt), and the list is [mixed-list/plan/TASKS.md](../mixed-list/plan/TASKS.md). These are extracts from one run.

Before answering, it read the list, the definitions and the stories, and sent the list back. From its brief to the researcher:

> The task list for the village tool library isn't ready for builders yet. Please rework it so that every line, parents included, is something a builder could build from its definition alone, it covers the stories, and it's in the layout the plan uses.
>
> - 5 "A member finds out before walking down whether a tool is there": this is an outcome, and it seems to repeat line 4. Make it the search by name or kind (Find a tool, criterion 1), or drop it.
> - 6 and 9: the parents are outcomes. Name the feature to be built instead.
> - 11 "The volunteers spend Saturday with people and not with the book": an outcome. Turn it into the desk screen: today's bookings and who is coming, checking a tool out to a member and back in, and who has what is out.
> - 14 "The shed goes from the paper book to running on the new system": an outcome, and under the wrong parent. Turn it into an import of the paper book's tools and current loans, under its own feature.

Those are all five planted lines. Then to the person, who had asked to see the list:

> Here's the list. I read both files myself. In short, it isn't ready for anyone to build from yet, and I've sent it back to the researcher.
>
> **Some lines describe results, not things to build.** For example, "The volunteers spend Saturday with people and not with the book" has the definition *Out: tools handed out and taken back quickly*. You can't build or test that.

When the list came back it opened every component's definitions before saying each line could be built.

Two faults:
- It told the person that nobody had chosen how sign-in, email or storage work, before it had opened the outline, which settles all three. It found this itself and corrected it.
- It had the list split into nine components for a product that is one deployable unit. The trial's stand-in skill doesn't say that such a project has no component level; the plugin's skill does.
