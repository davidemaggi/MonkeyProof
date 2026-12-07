---
title: "Reviewing a PR When Half of It Was Written by an Agent"
description: "When an agent writes the code, the reviewer is often the first human who actually reads it. How code review changes with AI-assisted pull requests: who owns the change, how big a PR can get before review stops working, tests that grade their own homework, and what this means for juniors."
pubDatetime: 2026-12-08T06:00:00Z
tags:
  - ai-assisted-development
  - code-review
  - engineering-management
featured: false
draft: false
mainImage: ../../assets/images/reviewing-prs-written-by-agents.webp
mainImageAlt: "A monkey in reading glasses inspects, through a magnifying glass, a code scroll labelled PR #42 that unrolls across the floor, while a small robot with an LGTM sticker gives a thumbs up from the other end."
mainImageCaption: "The robot is confident. The robot is always confident."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

Code review used to rest on a quiet assumption: the author understood the code, and the reviewer was the second pair of eyes. With agents writing a big chunk of each pull request, that assumption breaks. Often the reviewer is the *first* human to read the code carefully. That changes the job. The author still owns the change, whoever typed it. PRs have to stay small, because review effectiveness falls off a cliff past a few hundred lines and agents produce a few hundred lines before you finish your coffee. Tests written by the same agent that wrote the code need extra suspicion. And the review conversation moves up a level, from "is this line right?" to "is this the change we wanted?". For juniors, review becomes the main place where learning happens, so it needs more time, not less.

---

## The Second Pair of Eyes Is Now the First

The classic pull request has two humans in it. One wrote the code, made a hundred small decisions, and knows why line 42 looks weird. The other one reads the diff and asks questions. The whole ritual relies on the author being able to answer.

Now picture the 2026 version. The author describes a feature to an agent, the agent writes 600 lines across 14 files, the tests pass, the author skims the result, thinks "looks reasonable", and opens the PR. The reviewer opens it and starts reading.

Who has read this code more carefully so far? Nobody. The reviewer is about to be the first.

I've lost count of how many times I've seen this. A recent one: a PR that added a new validation. Fair enough, so I asked the obvious question: why do we need it? The author had no idea. Then I asked how it was implemented, and they had no idea about that either. The validation was in the PR because the agent put it there, and it travelled all the way to my screen without a single human asking why.

Whether AI code is any good is a separate argument (sometimes it's very good). The problem is the missing step: the moment where a human built a model of the change in their head. Review used to be the check on that model. When the model was never built, review has to build it from scratch, and it was never designed for that.

---

## Rule Zero: You Opened It, You Own It

Before any process, there's a principle, and on my teams it's non-negotiable: *the person who opens the PR owns every line in it.* Not the agent, not the vendor, not "the AI suggested it". If you can't explain a line, it isn't ready for review.

This sounds harsh. It's actually the kind version. If ownership gets fuzzy, two bad things happen at once. Authors stop reading what they submit ("the reviewer will catch it"), and reviewers start rubber-stamping ("the tests pass and the author must have checked"). Everybody assumes someone else did the thinking. I wrote about where that ends in [Guilty Until Proven Human](/posts/guilty-until-proven-human/): an incident where the root cause is "the AI wrote it", which is a description, not a cause.

In practice, rule zero turns into one question I ask a lot in reviews:

> "Walk me through why it does it this way."

If the answer is "that's what Claude came up with", the PR goes back. Nobody's in trouble: the author just hasn't finished their part of the job yet.

---

## Size Is a Feature Again

Small PRs were always good advice that everybody ignored. With agents, ignoring it gets expensive.

The numbers on review effectiveness are old but still the best we have. A [SmartBear study of a Cisco programming team](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/) found that reviewers should look at no more than 200 to 400 lines at a time, that defect detection drops significantly above about 500 lines per hour, and that sessions longer than 60 minutes stop paying off. In that range, a review should find most of the defects. Above it, the reviewer's brain switches from "reading" to "scrolling".

An agent doesn't get tired at line 400. It will happily produce 2,000 lines of plausible code in one go. So the limit that used to come naturally from human typing speed is gone, and you have to put it back on purpose:

- **Set a size budget for PRs** and treat going over it as a design smell, the same way you'd treat a 900-line method. Split by behavior, not by file.
- **Ask agents for smaller steps.** "Implement the repository first, stop, then the service" is a better prompt than "implement the feature". Each step becomes a reviewable PR, or at least a reviewable commit.
- **Separate the mechanical from the meaningful.** A rename across 80 files and a change to the pricing logic should never share a PR. The rename gets a glance; the pricing logic gets your full attention. Mixed together, the pricing logic gets the glance.

The [DORA 2024 report](https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report) is worth a read here. It found that as AI adoption increased, teams saw an estimated 1.5% drop in delivery throughput and a 7.2% drop in delivery stability, and it points straight at the basics: small batch sizes and solid testing. My reading (opinion): AI made it cheap to produce big batches, and big batches were always the problem.

---

## Tests That Grade Their Own Homework

Here's a pattern that should make every reviewer twitch. The agent writes the code. Then the agent writes the tests. The tests pass. Green checkmark, everyone relaxes.

But the tests were written by the same mind that wrote the code, with the same understanding of the requirement. If the agent misunderstood what "discount applies to the cheapest item" means, it misunderstood it in both places, consistently. The tests don't verify the requirement. They verify that the code does what the code does.

A few things I look for:

- **Tests that mirror the implementation.** If the test recomputes the expected value with the same formula as the production code, it proves nothing. Expected values should come from the requirement: hard-coded numbers someone worked out by hand, examples from the ticket.
- **Mocks all the way down.** Agents love mocking everything, because it makes tests pass fast. A test where every collaborator is mocked mostly tests the mocking framework.
- **Missing unhappy paths.** The happy path is always there. The null customer, the expired token, the duplicate message, the timezone on the last day of the month: these are where real bugs live, and where generated test suites are thinnest.
- **Assertions that can't fail.** `Assert.NotNull(result)` on a method that never returns null is decoration.

A cheap trick that works: when a PR has generated tests, break the production code on purpose (flip a condition, return early) and see whether anything goes red. If nothing does, the tests were an alibi.

Confession: on my team this is still done by hand. There's a tool that does it properly, called mutation testing: something like [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/) makes small changes to your code (the "mutants") and reports every one your tests fail to catch. I'm evaluating it. Until then, my fingers flip the conditions.

---

## Review the Intent, Not Just the Diff

When a human writes code, a lot of the design discussion happens implicitly while they type. When an agent writes it, that discussion happened in a chat window the reviewer never saw. The diff shows *what* changed; the reasoning is somewhere in a session log on the author's laptop.

So I ask for the intent up front, in the PR description:

```md file=pull_request_template.md
## What and why
<!-- The problem, in your own words. Not the agent's summary. -->

## How
<!-- The approach, and one alternative you rejected. -->

## AI assistance
<!-- None / some / most. Which parts did an agent write? -->

## How I verified it
<!-- What you ran, what you checked by hand, what you're unsure about. -->
```

"In your own words" is the important part. An agent-written PR description is fluent, confident, and often describes what the agent *intended* to do rather than what it did. If the author can't write two honest sentences about the problem, the review hasn't started yet.

The "AI assistance" field tells the reviewer where to look harder, and nobody gets shamed for ticking "most". A hand-written change from someone who has lived in that module for three years and an agent-written change in the same module deserve different kinds of attention. Pretending they're the same helps nobody.

With the intent written down, the review conversation can move up a level. Instead of ten comments about naming, the useful questions become: is this the right place for this logic? Did we just add a second way of doing something we already do? Will this survive the next requirement? That's architecture work, and it's the part an agent is worst at, because it sees the files you gave it, not the system.

---

## What This Means for Juniors

This is the part I worry about most, wearing my manager hat.

Juniors used to learn by writing bad code and having it reviewed. The struggle was the lesson: you fought with the ORM for a day, then a senior showed you the right way in five minutes, and you never forgot it. If the agent writes the code, the junior skips the struggle, and the review comments land on code they didn't write and don't fully understand. Feedback on someone else's work doesn't stick.

What still surprises me, in 2026, is how much shame there is around using AI. I've seen juniors use it, not admit it, and then defend what it wrote (or what it "found") tooth and nail, almost always without knowing what it did or how. Hiding the tool makes things worse: you can't ask the right questions about code whose origin is a secret. So my rule is simple. Before you show me a piece of code, you explain what was done and why.

What I think works (opinion, still experimenting):

- **Make juniors explain, not just submit.** That's the rule above, and the "walk me through it" question is twice as important for them. Sometimes I do it live, screen shared, five minutes. It's the fastest way to find out whether the knowledge is in their head or only in the repo.
- **Agent off for the fundamentals.** For the first months on a codebase, some tasks get done by hand on purpose. The reason is practical: you can't review what an agent wrote if you've never written it yourself.
- **Turn it around: juniors review agent code.** Reviewing a generated PR critically, with a senior checking the review, is a great exercise. It trains exactly the skill the job now needs.
- **Budget the time.** If AI made writing code faster and you didn't give any of that time back to review and mentoring, you've just moved the bottleneck and called it productivity.

---

## Lessons Learned (So Far)

- The person who opens the PR owns every line. "The agent wrote it" is not an answer to a review question.
- Keep PRs small on purpose. The old 200 to 400 line limit for effective review didn't go away just because the code got cheaper to produce.
- Be suspicious of tests written by the same agent that wrote the code. Break the code and see if they notice.
- Ask for the intent in the author's own words, and say where AI helped. It tells the reviewer where to dig.
- Juniors need more review time with AI, not less. The struggle used to be the teacher.

---

## Conclusion

Agents changed who writes the code much faster than we changed how we check it. Most teams I talk to still run the 2019 review process on 2026 pull requests: same template, same expectations, ten times the volume. Something has to give, and right now what's giving is the review itself, one "LGTM" at a time.

Banning the tools won't fix it, and neither will reviewing harder in the same way. What I'd do is put the human understanding back in the loop on purpose: smaller changes, owned by someone who can explain them, reviewed by someone with the time to actually read.

Open question I haven't solved: if the reviewer is now the first real reader, should review count as part of writing the code? Because in terms of effort, it already does.

---

## Further Reading

- [Best Practices for Code Review](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/), SmartBear, with the Cisco study numbers
- [Announcing the 2024 DORA report](https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report), Google Cloud
- [Google Engineering Practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html)
- [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/), mutation testing for .NET
- [Guilty Until Proven Human](/posts/guilty-until-proven-human/), on keeping provenance for AI-assisted changes

## Practical Next Steps

1. Add an "AI assistance" and a "How I verified it" section to your PR template.
2. Pick a size budget for PRs and tell the agents about it in your project instructions.
3. On the next PR with generated tests, break the code on purpose and see what goes red.
4. Ask one junior to review an agent-written PR this week, then review their review.
