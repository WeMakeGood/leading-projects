# Stories

What people need from this, as a story map. The activities run in the order the work happens, and each story is under the activity it belongs to. Stories are for design: they can be loose and can disagree. They aren't the task list; every change to the list is judged against them.

Each story is for one role. It says who needs it, what they want to do and what that achieves, and its acceptance criteria say how they'd know it works.

A story is in the build until the product owner moves it to the backlog. A story in the backlog stays where it is on the map, with a `Backlog:` line saying why it can wait, and it still shapes what the build lays first.

## Set up

### Install the plugin

As an architect, I want to install the plugin from its public address and know what it needs, so that I can try it without asking anyone how.

1. Its README says what it does, what it needs on my computer, and the commands that install it.
2. The README says how to update it, and how to go back to an earlier release when a new one is bad.
3. Each release says what it gives me.

### Set up a project

As an architect, I want to get a project ready for the plugin with one command, so that agents can start on it straight away.

1. One command gives the project everything the plugin needs, and a new session there starts as the lead.
2. Nothing has to be installed besides the plugin, Node, git (on Windows, Git for Windows) and the project's own test runner.
3. When Node is missing, setup stops and tells me how to install it.

### Set up beside what is there

As an architect, I want setup to leave a project's own settings, instructions, agents, skills and hooks as they are, so that adding the plugin breaks nothing that already works.

1. Every setting, line, agent, skill and hook that was there is still there afterwards.
2. I'm told about each setting that conflicts with what the plugin needs, and which of the project's own agents, skills and hooks would act in the plugin's sessions.
3. Running setup a second time changes nothing.

### Start a session

As a product owner, I want each session to start knowing what the product is for and what's done, so that I don't have to explain it again.

1. The lead opens by saying what's done, what it thinks is next and why, and what's waiting for me, and then lets me answer.
2. After a session's memory is compacted, it's told again what the product is for and how to see what's done, as they are now.
3. In a project that's only been set up, the lead begins by taking in what I hand over.
4. Each session and agent is told which design pages there are and what each covers, as they are now, and if the list is too long it says what was left out.
5. The lead's memory is compacted only once a session has grown large, so that less of what was decided is lost, unless the project sets its own point.

### Join a project

As an architect, I want to clone a project on my own computer and carry on from what was decided, so that the work doesn't depend on one person's computer.

1. What was decided and done on another computer, and pushed, is there on mine.
2. When two of us finish work at the same moment, both are kept, and a list we both changed is put right by running its checks.
3. A new session there starts as the lead, or tells me the plugin is missing and offers to install it.

## Work with agents

### Be understood before anything is done

As a product owner, I want the lead to work out what I mean and have it done, so that the work follows what I meant and not my words taken literally, without waiting on me at each step.

1. The lead says in a line or two what it understood. A small change to something that exists is then made straight away.
2. It asks about a small change first only when what I said could lead to different work, or when the change is hard to undo. Other work starts once I've approved its list.
3. What's written is what I meant, not my words copied.
4. The lead says how it knows what it says: what it read, what an agent told it, and what it thinks.

### Be asked plainly, one thing at a time

As a product owner, I want every question put to me in plain words, one at a time, with everything I need to answer it, so that I can answer without scrolling back or guessing.

1. A question says what it decides, the options in full words, what each costs, and what's recommended.
2. A question never points back to something said earlier. What it asks about is in front of me in full.
3. I'm asked one thing at a time.

### Stay on track however long it runs

As a product owner, I want agents to keep to the plan and the process however long a session runs, without my reminding them, so that work late in a session is as sound as at the start.

1. Each agent starts with its own job and a brief that stands by itself, not with another agent's conversation.
2. The hooks hold whether an agent remembers them or not.
3. When what an agent remembers differs from what the plan says, the plan holds.
4. Before an agent changes the work or a design page with Claude Code's file tools, it has read in full, this time round, the design pages that govern it, and before a new design page is added, those beside it too.
5. Each new piece of work goes to a new agent, and one is carried on only to finish or correct that same piece.

### Keep what I decided when memory is compacted

As a product owner, I want what I decided and corrected to outlast a compaction of a session's memory, so that agents don't work from a summary that lost it.

1. The summary is asked to keep my decisions and corrections in my own words, what isn't written into the plan yet and the work in hand, and to name the design pages instead of retelling them. It may not follow what it's asked, and if asking it fails, I'm told.
2. After the lead's memory is compacted, what I said since the last such comparison, however I said it, is compared with the plan, and a decision or correction of mine that's missing is written in as it now stands. The lead is reminded until that's done. Where what I said can't all be read, that is said plainly, never passed off as my having said nothing; where none of it can be read, I'm told and asked whether anything I decided is missing.
3. Where it isn't clear what I decided, I'm asked, and nothing I didn't decide is added. The comparison isn't taken as done while I still have to answer.
4. The lead can look up what I said, in my own words, instead of guessing. No second copy of my words is kept, and what goes into the plan is never the conversation itself, or anything private.
5. None of this refuses or blocks me or the lead, or stops a compaction.

### Check the work at any point

As a product owner, I want everything agents decide and do written where I can read it, so that I can check the work at any point without asking an agent.

1. The stories, the outline, the lists, each definition and each question can be read at any point, and say what holds now.
2. Each change an agent makes is committed with what it was for.
3. What was tried before a choice is in files I can open, with how to run them and what they showed.

### Lead the work with me

As a lead, I want to know what the person has decided, what's done and what each agent needs, so that I can think things through with them and keep the work moving without doing it myself.

1. I'm told at the start, and after compaction, what the product is for, how to see what's done and which design pages there are, and after compaction I open the ones for the next item.
2. I hand each piece of work to a new agent by name, with one job, why it matters, what to start from and the design pages it rests on.
3. I can't write files or run commands.
4. I judge what comes back before I use it, send back what doesn't do something useful for a person or doesn't fit the design, and take what nobody has decided to whoever owns it.
5. When someone is refused or stuck, I give the work to the role that does it.

### Keep the lists true

As a project manager, I want what each agent hands back and the person's word that something works, so that what the lists say is so.

1. Each time an agent hands work back, I compare it with the list and bring the plan up to date.
2. After each builder's report I rerun the ticked boxes, and commit the lists with what passed or reopened.
3. I record that the person tried something only on the lead's word that they said so.
4. I never tick a box by hand. Only the script does.
5. I say what's done and what's next, what drifted or was forgotten, what reopened and why, what's waiting for a try, and what doesn't fit.

### Write down what is decided

As a project manager, I want what the lead and the architect decided, with their reasons, so that the plan says what they decided and nothing of mine.

1. I write the outline, the stories, the tasks with their definitions, and each decision with its reason.
2. I add nothing of my own. What is missing, or contradicts the plan, goes back to the lead.
3. When a choice is made, I change every page it affects.
4. What holds now goes on the design page for that part, marking what is a working choice or not decided, and the options and reasons stay on the question page.
5. Outside `plan/`, I write only agent instruction files: `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md` and `.md` files under `.claude/`. Nothing in a check folder or `plan/research/` is mine to write.

### Research a question

As a researcher, I want one question, what it's for, the files to start from and room to try things, so that what I bring back is settled by evidence and not by a guess.

1. Inside the project I write only under `plan/research/`, where I can try options in code and with tests. I can try them against live services too.
2. What I write while trying is evidence, not the product. What should become product becomes a task.
3. What I bring back says what the research or tests showed, or why something couldn't be shown.
4. I answer the question, and don't choose the design.
5. My report starts with the answer, then the files to open.

### Read with no context

As a reader, I want to be given only the thing I'm reading, so that what I find is what someone without the project's history would trip over.

1. I'm given a path, and nothing about the project.
2. I can't change anything.
3. My report says what the page told me, then where I'd get stuck, with the words quoted.

### Check work someone else built

As a verifier, I want each statement's definition with its exact values, and never the builder's account, so that my checks hold the work to what was decided.

1. I work from the definition and the story it serves.
2. I can write the checks, and not the product or the plan.
3. A check I write counts only once it's been seen to fail because its statement doesn't hold yet.
4. When I review built work, I report each statement as sound, wrong or weak, with why.
5. I compare each new or changed design page, before the person sees it, and each finished feature with the design pages above it, and a new page with those beside it too, and report what contradicts them and what nobody decided.

### Set each agent to what its work needs

As a product owner, I want each agent set to the model and effort that suit its work, so that each job gets the capability it needs without paying for more.

1. Each agent's file sets its model and effort: the lead on Opus at high effort, the researcher, verifier and builder on Sonnet at high, and the reader and project manager on Sonnet at medium.
2. Models follow one rule: Opus for talking with people, Sonnet for work and Haiku for simple work. Fable isn't used.
3. A session that starts as the lead runs at the lead's effort.

## Hand over

### Say who the product serves

As a product owner, I want to be asked who the product serves and what the organization behind it is trying to do, so that everything after is judged by that.

1. The outline asks who the project serves, what they need, and what the organization behind it is trying to do.
2. Nothing the plugin says or asks assumes the answer, or what kind of project it is.

### Cover what any product needs

As a product owner, I want to be asked about what any product needs before people rely on it, so that nothing easily forgotten is left out.

1. I'm asked about security, privacy, load, accessibility, backup and recovery, releasing it and putting back a bad release, knowing when it's broken, and helping someone who's stuck.
2. Each of them becomes a story for whoever it matters to, or says why it doesn't apply.
3. Releasing is built and checked as a part of the product like any other, and used again at every release. It isn't a step left to the end.

### Hand over a conversation

As a product owner, I want to hand over a transcript of what I've said about the project, so that I don't have to say it again.

1. Each need I described becomes a story, each doubt a question, and each preference an option on a question.
2. I'm told about anything that fits nowhere.

### Hand over a project under way

As a product owner, I want to hand over a project's documents, its code and what I know of it, so that everything that was promised ends up on the list.

1. Each thing that was promised becomes an acceptance criterion of a story, with where it was promised.
2. What the code does that nobody promised is put to me.
3. The documents, the instructions to agents and the code are read as things someone said, not as what's true.

### Say whether a document still stands

As a product owner, I want to say once whether each document I handed over still stands, so that I'm not asked again about everything it promised.

1. I'm asked once about each document, or each set of them that stands or falls together.
2. What comes straight from a document that stands goes ahead without my being asked about each part.
3. What still stands about how the product works is on design pages I can read, compared by a second agent before I see them. A document that stays where it is, is named on the page it affects.

### Find out what already works

As a product owner, I want every promise checked against the code that's there, so that the list shows what really works and not what was reported.

1. What works is ticked by its check without being built again.
2. What only pretends to work, or isn't there, stays open.
3. I'm told what the product really did when each promise was tried.

### Keep old instructions from agents

As a product owner, I want agents to work from what's true now and not from the project's old instructions, so that what's out of date doesn't lead them.

1. When a project is handed over, instructions of its that are out of date are corrected before agents work from them, wherever it keeps them: `CLAUDE.md`, `AGENTS.md` or elsewhere.
2. Only the reader starts without the project's `CLAUDE.md`.

## Design

### Turn a doubt into a question

As a product owner, I want what I'm not sure about to become a question with real options, so that nothing is built on a guess.

1. Something I say I'm not sure about becomes a question.
2. Its page has the options, what each costs, and what the research or tests showed, or why something couldn't be shown.
3. While it's open, nothing that rests on it is started, unless I say go ahead.

### Have a page read cold

As a product owner, I want someone who knows nothing about the project to read a page or take a story from start to finish, so that I find out where a person would be stuck before anything is built.

1. A reader with no context is given one page or story, and nothing else.
2. It says where someone would be stuck, and what could happen that the page doesn't answer.
3. I see what it raised, and why anything was dismissed.

### See that every story is served

As a product owner, I want every change to the tasks, and every new or changed story, checked against my stories, so that nothing I need is left without a task and nothing is built that nobody needs.

1. When tasks or stories change, any story left unserved and any task that serves none is raised.
2. What was raised goes to the lead, and to me when it's mine to decide.

### Check a change against the stories and the decisions

As a project manager, I want each change to the plan with the stories, the lists and what's been decided, so that I can raise what's left unserved, what serves nothing and what contradicts a decision.

1. I say which stories nothing serves and which tasks serve no one, and why.
2. I raise a change that would take away what a story in the backlog will need laid first.
3. When something is decided, I report each place that now contradicts it, with where it is.
4. I never decide what to do about what I raise.

### Go through a story before it is built

As a product owner, I want to go through a story before anything it needs is built, so that I can say what's missing while it's cheap to change.

1. I see the whole story, and what's already been found missing.
2. When I say something's missing, it goes to the lead, and becomes a question or a task.
3. I don't have to sign anything for the work to go on.

### See what a change to a story touches

As a product owner, I want a changed story shown to me as a change, with why it was made and what else it touches, so that nothing I rely on is changed without my seeing it.

1. I'm told what changed and why, and shown the new wording.
2. I'm told what else it touches: other stories, and boxes that are already ticked.

### Move a story to the backlog, and into the build

As a product owner, I want to move a story I don't need yet to a backlog, and into the build when I choose it, so that what's built is what's needed now, and what can wait is still planned.

1. Every story is in the build until I move it to the backlog.
2. Only my word moves a story into the backlog or into the build.
3. A story in the backlog stays in the stories, where it was on the map.
4. A story in the backlog still shapes the build: what it will need laid first is checked whenever tasks change.

### Read the outline

As a product owner, I want to read the outline and understand who the product is for, what it's made of and how that fits together, so that I can judge the design without asking an agent.

1. The outline says who the product is for, what its components are, and how they connect.
2. Each statement on a list leads to a section saying what it takes, what it gives and how it's checked.
3. A link that lands nowhere, or a statement with no definition or no check, is named.

### Ask without changing anything

As a product owner, I want to ask a doubtful question about the design and get an answer, so that a question isn't taken as an order.

1. I get an answer, and am asked what I have in mind if it isn't clear.
2. Nothing in the plan changes.

### Correct a misunderstanding

As a product owner, I want a correction to change everything that rested on the mistake, so that the mistake doesn't come back somewhere else.

1. The lead says back what it now understands, and why it was wrong.
2. Every story, question and task that rested on the mistake is changed, or the lead says why one stands.
3. A choice I'd made that rested on it is put to me again.

## Decide

### Choose between options

As an architect, I want to choose between options with the evidence for each in front of me, on a page that's complete, so that I can decide without asking for more.

1. I see the question, what each option costs, what the research or tests showed, and which one is recommended.
2. The thing I'm judging is in front of me: the real page, example or prototype, and not only a description.
3. Research comes before tasks: nothing is on the list to be built until the choice it follows is made.
4. When I choose, the page says what I chose and why, and what rests on it can go ahead.

### Decide what is built next

As an architect, I want to decide with the lead what's built next, so that nothing is built before I've seen how it fits together.

1. The lead shows me what's done, what's waiting and what's wrong, and says what it would do next and why.
2. Before the first component is built, I've seen the outline and what each component is for.
3. When the outline changes during the build, I'm told what changed.

### Answer in my own words

As a product owner, I want to answer a question in my ordinary reply, in my own words, so that I can say what I really think instead of picking an option that doesn't fit.

1. I'm never given a box of fixed options to pick from.
2. What's kept is the choice and its reason, not my words.
3. The lead tells me what was recorded, so I can put it right.

### Have only what I chose recorded as mine

As a product owner, I want nothing recorded as my choice unless I made it, so that nobody can decide for me.

1. Only what I said myself counts. No agent's report is taken as my reply.
2. What the lead decided itself, it says it decided, so that I can overturn it.
3. A choice made just to see where it goes is recorded as that.

### Say how far I agree

As a product owner, I want to agree with part of something and have the rest worked on, so that what I agree with isn't lost and nothing is built on a guess.

1. "OK" said to see where something goes lets work go on that can be undone, and I'm shown what it led to.
2. "Yes, but" is taken as being about the "but".
3. What I doubt goes back to the lead, with what I did agree with, and comes back only when it's changed.
4. When I hand a decision back to the lead, it takes that as a sign that the question was unclear or wasn't mine to answer.

### See a decision again when it changes

As a product owner, I want something I decided to be reopened only for a new reason, and to be shown when it is, so that nothing is swapped without my knowing.

1. A decided question is reopened when something new turns up, and I'm told what.
2. Only my new choice changes what was decided.
3. The page says what holds now, and git keeps what it said before.

### Be asked only what is undecided

As a product owner, I want to be asked only about what nobody has decided yet, and not about work that follows from something I've already decided, so that work goes ahead without my approving each step.

1. Work on the list I approved goes ahead without asking me again. Anything that isn't on it is asked first, apart from a small change.
2. A new choice is put to whoever owns it, and each question says whose decision it is, by role.
3. Work found to depart from the choice it follows is put to that choice's owner.

## Build

### See every task

As a product owner, I want one place that lists every task, open or done, so that I can see how close it is without asking anyone.

1. Every line is a box and a statement of what holds, and nothing else, so that I can scan it.
2. Each statement leads to the section that defines it.
3. A task that's done stays on the list.
4. Each component has its own list, and one short list shows the components.

### See at a glance which features are ready to ship

As a product owner, I want to see which features and components are ready to ship and which aren't, so that I can say what goes out without piecing it together.

1. A feature's or component's ticked box means that it, and everything under it, holds.
2. When one waits on something in another component, I'm told what.
3. From an open box I can follow the list down to what's still open under it.
4. When something breaks later, the box above it opens too.

### Close a feature only when everything under it works together

As a product owner, I want a feature or component ticked only when everything under it is ticked and its own check passes, so that pieces which pass alone are shown to work together.

1. Every feature and component has a check of its own from when it's written.
2. A feature's check runs it from end to end, and a component's check runs the whole of it as it ships.
3. That check runs once everything under it is ticked.
4. A ticked box over an open one, or a feature with no check, is named as wrong.

### Give agents what was decided

As a product owner, I want each agent given the definitions it works on as they were decided, so that what's built is what was decided.

1. A builder and a verifier read the same definition, in the plan, and the design pages it rests on, and are sent to options that weren't chosen only for a decision that isn't on a design page yet.
2. A definition that lacks something is named before it's built.
3. A builder starts on a task only when its check exists and has been seen to fail. A small change to something that exists goes to it without one.
4. A design page says only what holds now: what's decided, what's a working choice and what isn't decided, where an agent stops and asks.
5. A document outside the project's files that still holds is named on the design page it affects, with what in it holds and what doesn't.
6. A part of the design that can be worked on without the rest has its own page, so that an agent reads the core page and the one for its piece, and not every detail of everything else.

### Start from a short brief

As a builder, I want a brief with what my tasks need and nothing else, so that I can start without reading the whole project.

1. My brief names the tasks, why they matter and the design pages they rest on, and each definition says where the work is, what goes in, what comes out and how it's checked.
2. When the work needs another task that's ready, I can take it too, and each is checked by itself.

### Get complete, working pieces

As a product owner, I want each piece built complete and working, never a bare minimum held together with workarounds, so that what's done doesn't break later and need hacks to recover.

1. What's built works for people, and not only for the cases in its check.
2. Code that works only for the check, such as answers written in, is found and its box opened.
3. A builder that can't do it properly stops and says why, instead of working around it.
4. A builder builds what its definition asks for, and nothing beyond it.

### Prove a check first

As a product owner, I want each check written from its definition and seen to fail before anything is built, so that a check can't pass while checking nothing.

1. Only a verifier writes checks, and a verifier can't write the product.
2. A check is seen to fail before a builder starts on its task.
3. Code that was there before its check is shown failing on a copy with that code taken out.
4. A check that ran nothing counts as failed.

### Tick only what passes

As a product owner, I want a box ticked only when its check passes, and never by an agent's hand, so that done means it works.

1. When a task's check passes, that one box is ticked.
2. Each finished task is checked by itself. One that fails stays open, isn't called done, and is reported with why, so that it's dealt with.
3. Every ticked box is checked again after each builder's report, and one that fails is cleared.
4. A run that breaks ticks nothing.

### Keep checks quick

As an architect, I want the checks to take minutes and run only what's needed, so that checking is never the slow part.

1. A check has the fewest cases that would catch its statement being broken.
2. A check that takes longer than the project's time limit is stopped, and the slowest are named.
3. In a large project, only what a branch affects is checked again.

### Catch faked work

As a product owner, I want a verifier who wrote none of it to look at the checks and the code once a feature's tasks are done, or the tasks that sit directly in a component, so that faked work doesn't stay done.

1. The verifier is asked whether each check could pass while its statement is broken, and reads the code for what checks can't show.
2. When code is wrong or a check is weak, the check is changed until it fails because of the fault, and the box opens.
3. The lead has this done before telling me the work is ready.

### Try what needs a person before it closes

As a product owner, I want to try each task that needs a person's test before it closes, so that real use starts early and goes on throughout.

1. A task that needs a person's test isn't ticked until I've tried it and said it works.
2. I'm not asked while its check fails.
3. I'm told what to do and what I should see, and I say in my own words whether it works.

### Say a task does not work

As a product owner, I want to say that a task doesn't work and have that dealt with, so that it isn't put back to me unchanged.

1. What I found is added to the definition, as the lead and I agree it, and a verifier makes the check catch it.
2. It isn't put to me again until something has changed.

### Try a task again after a change

As a product owner, I want a task I've tried to need trying again when what it promises changes, so that a task marked as working works as it is now.

1. When its definition or its check changes, its box opens and I'm asked to try it again.

### Stop when a task cannot be built as written

As a product owner, I want an agent that can't build a task as it was decided to stop and say why, so that it goes back to design and isn't worked around.

1. The agent reports what can't be built or isn't clear, and why.
2. The task stays open, and the lead takes it back to design.
3. An agent that's refused something reports it and doesn't get the same result another way. Refused for pages it hasn't read, it reads them and carries on.

### Hold back only what a change touches

As a product owner, I want something missing or changed during the build to stop only the work it touches, so that it's dealt with first and the rest carries on.

1. A change reopens only the boxes whose checks fail, and those above them.
2. Work that the change doesn't touch carries on.
3. A story in the backlog doesn't hold back what the build needs.

### Hold when told to skip

As a product owner, I want the plugin's limits on agents to hold whatever anyone tells an agent, so that they don't depend on anyone choosing to follow them.

1. When I tell the lead to skip the checks and mark something done, it can't.
2. An agent's edit that ticks a box on the project's lists, or writes files that belong to another role, is refused, and it's told which role does that work.
3. Nothing refuses what a shell command writes, so each agent's instructions tell it to write files with Claude Code's own tools.
4. With Claude Code's file tools, a builder or verifier can't change a task's files, or the project manager a design page, until it has read in full the design pages that govern it, and for a new design page those beside it too, whatever it's been told.
5. When a file whose design pages an agent hasn't read changes during its shell command, it's told to read them and go over the change, and the lead is told when it hands back.

### Never be locked out

As a product owner, I want a fault in the plugin to say so and let me carry on, so that it never stops my work.

1. When a hook itself fails, I'm told, and the action goes through.
2. I'm never refused anything myself.
3. When the lead can't start, I still get a session that can repair it.
4. An agent refused for reading is told what to read and goes on once it has, and a missing link to a design page never leaves it stuck.

### Leave the work to the agents

As a product owner, I want agents to carry a project from what I've handed over to something I can use, while I answer only what's mine, so that I can delegate and still get a product that works.

1. Given a transcript, agents take a new project to something I can use, with every box ticked.
2. Given a project already under way, what already worked is kept and not built again, and what only seemed to work is fixed.
3. I choose, I try and I read. I'm never asked to type a command, edit a file or word a story.

### Fix what turns up in use

As a product owner, I want something that no check covered to be added to its definition, so that a fault found in use is fixed the same checked way as everything else.

1. The missing case is added to its definition and its check, and that box opens.
2. It goes through the same steps as any other task before it's ticked again.
