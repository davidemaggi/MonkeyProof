---
title: "I Broke Software for a Living. Now I Design It."
description: "What years in QA, from software tester to running a QA department, taught me about software architecture: designing for testability, failure modes as first-class requirements, observability, and why every architect should spend time on the receiving end of the design."
pubDatetime: 2026-12-23T06:00:00Z
tags:
  - software-architecture
  - testing
  - career
featured: false
draft: false
mainImage: ../../assets/images/from-tester-to-architect.webp
mainImageAlt: "A split scene: on the left, under a QA sign, a monkey hits a sparking computer with a mallet; on the right, under an ARCHITECT sign, the same monkey draws a blueprint while the mallet hangs on the wall."
mainImageCaption: "Same monkey, same mallet. It just comes out earlier in the project now."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

In 2015 I joined SpecTec as a software tester, then led test automation, then ran the QA department. Today I design systems for a living. People treat that as a career change; to me it feels like the same job seen from the other side. Testing taught me to read a design by asking how it fails, that testability is an architectural property you can't bolt on later, that "it works on my machine" is a design smell, and that the people downstream of a decision see its cost first. If you want to become a better architect, spend some time on the receiving end of other people's architecture.

---

## The Mallet Years

On my [About page](/about/) there's a treasure map of my career, and at the "Tester" stop there's a monkey hitting a computer with a mallet. It's a joke, but it's also a pretty accurate job description. A tester's job is to make software fail on purpose, as early as possible, and in front of the right people.

Why would a developer move to QA on purpose? Because programming has always been both my job and my hobby, and freelancing turns that into a trap. If you have time to code, you have time to work. Every evening on a side project felt like an evening stolen from a customer, so the hobby slowly turned into overtime with better music. After eight years of that, I was cooked. QA looked like a way to stay in software and give my evenings back to the hobby. I expected an easier job. I got a different one.

I thought I knew how software breaks. I knew how *my* software broke, in front of *my* customers. Testing someone else's product, full time, every release, was different. You stop seeing features and start seeing seams.

---

## Lesson One: Read a Design by How It Fails

Developers read a design by asking "how does this work?". Testers ask "how does this break?", and it's a much faster way to understand a system.

When I review an architecture now, the first questions are still tester questions:

- What happens when this dependency is slow? Not down, *slow*. Down is easy; slow is where the timeouts, retries and thread pools fight.
- What happens when this message arrives twice? Or out of order? Or three days late?
- What happens when two users do this at the same time?
- What does the user see when it fails, and what does the person on call see?

The one I remember best looked tiny: a report that, for some users, showed yesterday's activity as today's. The developers fixed it, it came back. Fixed again, back again, in a slightly different screen. The real cause wasn't in any of those screens. Months earlier, someone had decided to store dates as local time, because "all our users are in the same time zone". They weren't anymore. Every fix was a patch on top of that decision, and the bug kept finding new places to live. That's when I learned that a root cause can be an assumption, and you can't unit-test an assumption nobody wrote down.

If a design document has a happy-path diagram and no section on failure, it's half a design. Failure modes are requirements. They just don't come from the business, so nobody writes them down unless someone insists. As an architect, I insist. I learned that from being the person who found out about them last.

---

## Lesson Two: Testability Is Architecture

When I led test automation, the hardest part was rarely the test framework. It was the product. Some parts of it were easy to automate and some were nearly impossible, and the difference almost never came from the code inside a function. It came from structure.

The parts that were hard to test had the same symptoms:

- No seams: business logic tangled with UI, database calls, and the system clock, so you couldn't run a rule without running the whole application.
- Hidden state: results depended on what had happened before, in an order nobody had documented.
- No way to set up a scenario: to test "invoice overdue by 30 days" you had to wait 30 days, or poke the database by hand and pray.
- No way to observe the result except through the UI.

My personal nemesis was anything with a deadline. Tasks that become overdue after N days, reminders that fire a week before something expires. To test them, we either waited (not a strategy) or edited dates in the database by hand, which broke every time the schema changed. The fix came from the developers: they made the application ask a single component for "now", which test environments could move forward. Hundreds of lines of fragile setup scripts became one line: travel to next Tuesday. It felt like cheating.

Every one of those is an architectural decision, usually made by accident. And every one of them is cheap to avoid at the start and expensive to fix later. Today, when I design a system, "how will we test this?" is a question I ask at the same time as "how will we deploy this?", not after. Concretely:

- Business rules live in code that doesn't know about HTTP, databases, or `DateTime.Now`. Time is injected (`TimeProvider` in modern .NET makes this painless).
- Every external dependency sits behind an interface we own, so tests can replace it, and so can the next vendor.
- There's a supported way to put the system in a given state, for tests and demos: seed data, builders, test endpoints that only exist in test environments.
- Important outcomes are observable without the UI: an API, an event, a log line with a correlation ID.

None of this is novel. It's in every book on clean or hexagonal architecture. The difference is that I didn't learn it from the books. I learned it from trying to automate a product that didn't have it.

---

## Lesson Three: "Works on My Machine" Is a Design Smell

Testers hear "works on my machine" so often it becomes background noise. Eventually you notice it's always true, and always irrelevant. The developer's machine has the right config, the right data, the right version of everything, and none of the load. The test environment has none of that, and production has even less.

From the architecture side, that phrase points at real problems: configuration that lives in someone's head, environments that differ in ways nobody listed, dependencies that are installed rather than declared. Containers, infrastructure as code, and configuration as code are, among other things, the architectural answer to a tester's oldest complaint. When I push for them, I'm partly settling old scores.

---

## Lesson Four: The People Downstream Pay First

The deepest thing QA taught me isn't technical. Testers sit at the end of the pipeline. Every shortcut taken upstream (a skipped design discussion, an untestable module, a requirement nobody clarified) arrives at QA as extra work, usually right before a release date, usually with someone asking why testing is "taking so long".

A pattern I saw more than once when I ran the department: a feature merged on the last day before the code freeze, "small, low risk", with no notes on what had changed. The testing window didn't move, so QA had the same days for more work and less information. Arguing about it after the fact never helped. What helped was moving the conversation earlier: testers in refinement, and a feature not counted as done until it came with a few lines on what to test and what could break. It cost developers ten minutes per feature and saved us days per release.

As an architect I'm now upstream of a lot of people: developers, testers, operations, support, the users of the quality management platform my team builds. Every decision I make lands on someone. I try to remember what it felt like to be the one it landed on. In practice that means involving QA and operations early, in design reviews, not handing them a finished architecture and asking them to "validate" it.

It also means that when I manage the team, I don't treat testing as a phase at the end. A feature isn't done when the code compiles, it's done when we know it works, and "we know" includes the people whose job is to doubt.

---

## Lesson Five: Automation Is a Product

Leading test automation taught me something I see teams relearn all the time: automated tests are software. They need design, reviews, refactoring, and an owner. A test suite nobody maintains rots faster than production code, because nobody gets paged when a test is flaky. They just learn to ignore red builds, which is worse than having no tests at all.

That lesson transfers directly to architecture. Pipelines, infrastructure code, fitness functions, internal tooling: if something is critical to delivering the product, it deserves the same engineering as the product. The architecture diagram should include the boring parts.

---

## Should Every Architect Do a Stint in QA?

My honest opinion: it's the best training I had, and I'd recommend it, but I know it's not realistic to send every senior developer to QA for a year. The cheaper versions still work:

- **Pair with a tester** on the next feature, from refinement to release. Watch what they look for.
- **Do a bug bash on your own design.** Before building, spend an hour with the team listing ways it could fail. Then design for the top five.
- **Read the bug tracker.** The bugs that keep coming back in the same area are an architecture review written by your users.
- **Go on call.** Operations is the other receiving end. Nothing teaches you about observability like a 3 AM alert with no useful logs.

---

## Lessons Learned

- Read a design by asking how it fails. Failure modes are requirements, even when nobody writes them down.
- Testability is decided by structure: seams, injected dependencies (time included), controllable state, observable results. Design for it from day one.
- "Works on my machine" points to undeclared configuration and environment drift, which are architecture problems.
- Every upstream shortcut lands on someone downstream. Bring QA and operations into design, not just validation.
- Test automation and tooling are products. Give them design, ownership, and maintenance.

---

## Conclusion

I still break software, just earlier. Instead of finding the problem in a test environment a week before release, I try to find it on a whiteboard before anyone writes a line. The mallet got replaced by a marker, and the marker, I'm told, hurts less.

The open question I keep coming back to: with AI agents writing more of the code, the skill of doubting it systematically, the tester's skill, might become the most important one on the team. I wrote about that from the review side in [Reviewing a PR When Half of It Was Written by an Agent](/posts/reviewing-prs-written-by-agents/). The tester's view is next on my list.

---

## Further Reading

- [About me](/about/), with the full long-way-round map
- [Test Pyramid](https://martinfowler.com/bliki/TestPyramid.html), Martin Fowler
- [Hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/), Alistair Cockburn
- [TimeProvider in .NET](https://learn.microsoft.com/dotnet/standard/datetime/timeprovider-overview), Microsoft Learn

## Practical Next Steps

1. In your next design review, add a section called "How does this fail?" and fill it before discussing anything else.
2. Find the part of your system that's hardest to test and write down which structural decision makes it hard.
3. Invite a tester to the next architecture discussion, at the start, not at the end.
4. Replace one `DateTime.Now` in business logic with an injected `TimeProvider`.
