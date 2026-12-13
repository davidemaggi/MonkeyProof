---
title: "From Vibecode to Cuckcode: When You Stop Coding and Start Watching"
description: "Vibe coding made developers faster. Agentic coding is turning many of them into spectators who approve tool calls and merge diffs they never thought through. What that costs the product, what it costs the developer, and how to get back in the game."
pubDatetime: 2027-01-15T06:00:00Z
tags:
  - ai-assisted-development
  - code-review
  - software-architecture
featured: false
draft: false
mainImage: ../../assets/images/from-vibecode-to-cuckcode.webp
mainImageAlt: "A cartoon monkey slouches on a wooden chair at the foot of a bed, arms crossed, while a robot kneels on the bed typing furiously on a laptop with code and sparks flying off the screen; an empty pill bottle labelled AI sits on the nightstand."
mainImageCaption: Front-row seat to your own pull request.
mainImageCredit: MonkeyProof internal artwork
---


## TL;DR

Vibe coding was the AI giving you a boost: you were still the one doing the work, just with more stamina. With long-running agents, a growing number of developers have slid into something else, which I'll rudely call *cuckcode*: you're in the room, you approve the tool calls, you merge the PR, but you didn't take part. The product pays because nobody holds a mental model of the system anymore, reviews turn into rubber stamps, and small bad decisions pile up. The developer pays because skills you don't use fade, and the research so far says we're bad at noticing. The fix is not to ditch agents. Keep the thinking for yourself, delegate the typing, and stay able to take over.

---

## A Short History of the Bedroom

In February 2025 Andrej Karpathy [posted](https://x.com/karpathy/status/1886192184808149383) about "a new kind of coding I call 'vibe coding', where you fully give in to the vibes, embrace exponentials, and forget that the code even exists." He was talking about throwaway weekend projects. Nine months later Collins Dictionary [named "vibe coding" its Word of the Year](https://www.collinsdictionary.com/woty), and by then it meant roughly "any code an AI touched".

Here's the metaphor I can't get out of my head, and I apologise in advance to my mother, who reads this blog. In vibe coding, the AI was Viagra. You were still the one in bed. You asked, it generated, you ran it, it broke, you poked it, you pasted the error back. Sloppy, sure, but *you* were doing it, just with a little pharmaceutical help and much better endurance.

Then the agents arrived. They read the repo, run the tests, open the PR, fix the lint, and keep going for forty minutes while you look at your phone. And somewhere along the way a lot of us got up, pulled a chair to the foot of the bed, and sat down to watch.

That's cuckcode. You're present. You're technically involved, since it's your repo, your ticket, your name on the merge. But the action is happening without you, and your contribution is the occasional "yes, go on".

<figure>
  <img
    src="/images/vibecode-vs-cuckcode.webp"
    alt="Two panels. Left, labelled Vibecode 2025: a monkey typing furiously at a keyboard with a pill bottle labelled AI next to the mouse. Right, labelled Cuckcode 2026: the same monkey slouched on a chair holding a remote with a single green Approve button while a robot types at the desk."
  />
  <figcaption>Same monkey, same desk. Different amount of monkey involved.</figcaption>
</figure>

---

## What Actually Changed

The tools changed shape, and our habits followed without asking us.

Autocomplete finished your line, so you still wrote the function. Chat wrote the function, but you had to paste it in, run it, and figure out why it didn't compile, which kept you in the loop whether you liked it or not. The friction was annoying, and it was also doing you a favour: every copy-paste was a tiny moment where your brain had to look at the code.

Agents removed the friction. That's their whole selling point, and it's a real one. But the friction was where the understanding happened. Now the loop can close without you: the agent writes the code, runs the tests, reads the failures, fixes them, and hands you a green checkmark. Your options shrink to three buttons: approve, reject, or ask for changes you'd have to understand the code to request.

Here's what a cuckcode afternoon looks like. If you recognise it, welcome, pull up a chair:

1. Paste the ticket into the agent. Maybe add "follow the existing patterns".
2. Approve `npm test`. Approve `git diff`. Approve `sed -i` on a file you've never opened. Approve, approve, approve.
3. Scroll through a 600-line diff at the speed of someone looking for a specific photo in their camera roll.
4. "LGTM." Merge.
5. Feel productive.

Step 5 is the dangerous one, and we'll get to why.

I'm not against agents. I use them every day, I've written about [making their reviews survivable](/posts/reviewing-prs-written-by-agents/) and about [the fixes they get wrong](/posts/overfix-ai-agents-right-diagnosis-wrong-fix/). The problem is the posture: what happens to you when your only job is to watch.

---

## What It Costs the Product

### Nobody Holds the Theory Anymore

In 1985 Peter Naur wrote [Programming as Theory Building](https://pages.cs.wisc.edu/~remzi/Naur.pdf), and it has aged better than most of us. His argument: the real product of programming isn't the source code, it's the theory in the programmers' heads. Why things are the way they are, which parts are load-bearing, what you can change safely. The code is a lossy export of that theory. When the people who hold it leave, the program is effectively dead even if it still compiles.

Cuckcode produces code without producing the theory. The agent had a model of the system for the length of its context window, then it was gone. You never built one, because you were on the chair. So you end up with a codebase that works and that nobody, human or machine, actually understands. It's a haunted house with excellent test coverage.

### Review Becomes a Rubber Stamp

Reviewing code you didn't design is hard. Reviewing a lot of code you didn't design, every day, is exhausting, and exhausted people take shortcuts. The tests pass, the agent says it's done, the diff looks like the rest of the codebase (because it copied the rest of the codebase). Click.

The author didn't think about it because the agent wrote it. The reviewer didn't think about it because the author must have. Two humans signed off on code that zero humans reasoned about. Call it a relay race where everyone hands the baton to nobody.

### Small Bad Decisions Pile Up

Agents make reasonable-looking local decisions all the time: a new helper instead of the existing one, a retry loop to make a flaky test pass, a config flag to swallow an error, a [40-line regex to avoid deleting a comma](/posts/overfix-ai-agents-right-diagnosis-wrong-fix/). Each one is fine on its own. When a human is in the loop, a good chunk of them get caught because someone goes "wait, why?". When the human is on the chair, they all land, and six months later you have three date-parsing utilities and a test suite that passes because it was taught to.

### The 3 a.m. Problem

Production goes down. The pager goes off. You open the code that's failing and realise you're reading it for the first time, even though the commit has your name on it. You can ask the agent, of course, assuming the agent is up, the context is right, and the problem is the kind it can see. Incident response is exactly the moment when you need a human who knows the system, and cuckcode is very good at making sure there isn't one.

---

## What It Costs the Developer

### Skills You Don't Use Fade

This is not a vibe (sorry). In January 2026 Anthropic published [a randomised trial on AI assistance and skill formation](https://www.anthropic.com/research/AI-assistance-coding-skills): 52 developers who knew Python but not the Trio async library had to build two features with it, half with an AI assistant and half without. Afterwards everyone took a quiz on what they'd used. The AI group scored 50% on average, the hand-coding group 67%. The biggest gap was in debugging, the exact skill you need to notice when generated code is wrong. And the AI group wasn't even significantly faster.

The detail I find most useful: how people used the assistant mattered a lot. The low scorers delegated everything, or started on their own and gradually handed over more, or used the AI to debug for them. The high scorers asked conceptual questions, asked for explanations along with the code, or used the AI to check their own understanding. Same tool. One group was in bed, the other was on the chair.

Worth noting: that study used a chat assistant, not an agent. An agent makes "delegate everything" the default path, not a choice you have to make on purpose.

### You Can't Tell It's Happening

In July 2025 METR ran [a randomised trial with 16 experienced open-source developers](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/) working on their own large, mature repositories. Before starting they expected AI to make them 24% faster. With AI, they were actually 19% slower. Afterwards, they *still* believed AI had sped them up by about 20%. The time went into prompting, waiting, reviewing output, and being idle.

It's one study, with early-2025 tools, in one specific setting, and newer agents may well change the numbers. But the perception gap is the part that worries me. If experienced developers can't feel a 19% slowdown, I wouldn't bet on anyone feeling their debugging skills slowly evaporate. Remember step 5 of the cuckcode afternoon: *feel productive*. That's the step the data disagrees with.

### The Ironies of Automation, Again

None of this is new. In 1983 Lisanne Bainbridge published [Ironies of Automation](https://ckrybus.com/static/papers/Bainbridge_1983_Automatica.pdf), about industrial process control. Her point: when you automate a system and leave a human to monitor it and take over when things go wrong, you've given that human the hardest job possible. They need to be highly skilled to step in during a failure, but monitoring an automated process is exactly what erodes those skills. And humans are famously terrible at staying alert while watching something that works fine 99% of the time.

Replace "process control" with "coding agent" and the paper reads like it was written last Tuesday. The plan is always "the agent does the work and the developer intervenes when needed". The irony is that the developer gets worse at intervening every day the agent does the work.

### Your Job Description Gets Thinner

If your contribution to a ticket is a pasted description and an Approve click, that's a very easy job to describe, and anything easy to describe is easy to automate or hand to someone cheaper. The parts of this job that are hard to replace are design judgment, knowing the system, debugging the weird stuff, and saying "no, we shouldn't build this". Those are exactly the muscles you stop training on the chair.

<figure>
  <img
    src="/images/cuckcode-skill-atrophy.webp"
    alt="A monkey sits on a gym bench scrolling a phone that shows an agent notification saying 47 files changed, next to a cobweb-covered barbell labelled Debugging."
  />
  <figcaption>Leg day? The agent did leg day.</figcaption>
</figure>

---

## Getting Back in the Bed

I promised myself I'd stop the metaphor here. I lied. These are the habits that keep me off the chair. None of them requires giving up agents, and most of them make the agents more useful.

### Think Before You Delegate

Write down the approach before the agent starts: which module changes, what the data looks like, what you expect the diff to touch. Three lines are enough. Now you have something to compare the result against, and when the agent goes somewhere else, you notice.

### Keep the Hard Part

Delegate the boilerplate, the migrations, the test scaffolding, the "rename this everywhere". Write the core logic yourself, or at least the first version of it. If the interesting part of the ticket was done by the agent, you didn't do the ticket, you supervised it.

### Use the Agent Like the High Scorers Did

Ask why. Ask for the explanation together with the code. Ask it to review *your* approach instead of replacing it. The Anthropic study found the same tool producing very different outcomes depending on exactly this.

### Explain the Diff Before You Merge It

If you can't explain to a colleague why each file in the PR changed, what you did was look at it. Small PRs help a lot here; asking the agent for smaller steps is free.

### Slow Down the Approvals on Purpose

Auto-approving every tool call is convenient, and that's the problem. Leave a few checkpoints where the agent has to stop and show you the plan or the intermediate state, so you stay inside the decision instead of after it.

### Code Without It Sometimes

Debug one production issue a week by hand. Write a small feature with the agent off. It feels slow, and the slowness is the training. Pilots still fly manually so they can when it matters, and their autopilot is more reliable than any agent I've used.

---

## Conclusion

Vibe coding was a performance enhancer: same developer, more stamina, occasional embarrassing side effects. Cuckcode is a change of role, and it happens gradually, one auto-approved tool call at a time, until you notice you're on the chair and can't quite remember the last time you weren't.

The agents will keep getting better, and that makes this worse. A better agent means fewer reasons to get involved, and every reason you skip is a bit of the theory you don't build. So here's the question I've started asking myself at the end of each ticket: *if the agent disappeared tomorrow, could I maintain what I merged today?* When the answer is no, I wasn't programming. I was watching.

---

## Further Reading

- Andrej Karpathy, [the original "vibe coding" post](https://x.com/karpathy/status/1886192184808149383) (February 2025)
- Anthropic, [How AI assistance impacts the formation of coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) (January 2026)
- METR, [Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/) (July 2025)
- Lisanne Bainbridge, [Ironies of Automation](https://ckrybus.com/static/papers/Bainbridge_1983_Automatica.pdf) (Automatica, 1983)
- Peter Naur, [Programming as Theory Building](https://pages.cs.wisc.edu/~remzi/Naur.pdf) (1985)

## Related Topics

- [Reviewing PRs Written by Agents](/posts/reviewing-prs-written-by-agents/), on keeping review honest when the author is a model
- [Overfix](/posts/overfix-ai-agents-right-diagnosis-wrong-fix/), on what agents do when nobody asks "why?"

## Practical Next Steps

- Pick your next ticket and write the three-line plan before you open the agent.
- Turn off auto-approve for one week and count how many tool calls you would have stopped.
- After your next merge, try to explain every changed file out loud. Note the ones you can't.
- Schedule one hour a week of agent-free debugging. Put it in the calendar, or it won't happen.
