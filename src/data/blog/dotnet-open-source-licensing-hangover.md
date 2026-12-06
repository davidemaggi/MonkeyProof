---
title: "The .NET Open Source Licensing Hangover"
description: "MediatR, AutoMapper, MassTransit and FluentAssertions all went commercial between 2025 and 2026. What actually changed, which versions are still free, what MassTransit v8 reaching end of support means in January 2027, and how to decide between paying, pinning, forking or removing a .NET dependency."
pubDatetime: 2027-01-05T06:00:00Z
tags:
  - dotnet
  - open-source
  - software-architecture
featured: false
draft: false
mainImage: ../../assets/images/dotnet-open-source-licensing-hangover.webp
mainImageAlt: "A hungover monkey wakes up on a sofa with an INVOICE taped to its forehead, surrounded by empty package-shaped bottles labelled MediatR, AutoMapper and MassTransit."
mainImageCaption: "Ten years of free drinks, and the bill arrived all at once."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

Between January 2025 and early 2026, four of the most popular libraries in .NET went commercial: FluentAssertions (v8), AutoMapper (v15), MediatR (v13) and MassTransit (v9). The old versions are still open source, but the clock is running: official support for MassTransit v8 ended on December 31, 2026, a few days ago. None of this is a scandal. Maintainers are allowed to want to be paid, and most of the new licenses have generous free tiers. The real lesson is architectural: a dependency you can't remove is a business decision you didn't know you made. For each library the options are the same (pay, pin, switch to a fork, or remove it) and the right answer depends far more on how deeply it's wired into your code than on the price.

---

## The Party

For about a decade, a typical .NET backend started the same way. `dotnet new webapi`, then install MediatR for the handlers, AutoMapper for the DTOs, FluentAssertions for the tests, and MassTransit if there was a message bus anywhere in the building. Free, excellent, maintained by people you'd never met and never paid. It felt like a utility, like electricity. Nobody budgets for electricity in the sprint.

<!-- TODO anecdote (Davide): how many of these four were in your team's stack (or in projects you've seen) when the announcements came, and what the first reaction was in the team chat. Keep it anonymous. -->

Then, in about fifteen months, the bill arrived for all of them at once.

---

## What Actually Changed

Precise facts first, because this topic attracts a lot of half-remembered outrage. Check the official pages before you act: licenses change, and this is a snapshot.

<!-- TODO verify: re-check every row of this table against the official pages the week before publishing. -->

| Library | Went commercial in | Last free version | Free tier for the new version | Old version |
| --- | --- | --- | --- | --- |
| FluentAssertions | v8, January 2025 | 7.x (Apache 2.0) | Non-commercial use | v7 gets critical fixes |
| AutoMapper | v15, July 2025 | 14.0.0 | Community license under $5M revenue | Stays open source |
| MediatR | v13, July 2025 | 12.5.0 | Community license under $5M revenue | Stays open source |
| MassTransit | v9, Q1 2026 | 8.x (Apache 2.0) | Free for local development and evaluation | Official support ended Dec 31, 2026 |

A bit more detail on each:

**FluentAssertions.** In January 2025 the project [partnered with Xceed](https://www.infoq.com/news/2025/01/fluent-assertions-v8-license/) and v8 moved to the Xceed Community License: free for non-commercial and open source use, paid per developer for commercial use. The maintainer said v7 stays under Apache 2.0 and keeps receiving critical fixes. The community forked v7 as [AwesomeAssertions](https://github.com/AwesomeAssertions/AwesomeAssertions), with the explicit promise that its Apache license won't change.

**AutoMapper and MediatR.** Jimmy Bogard [announced in April 2025](https://github.com/LuckyPennySoftware/AutoMapper/discussions/4536) that both would go commercial, and they shipped in July 2025 under his company, Lucky Penny Software, with a dual license (Reciprocal Public License 1.5 or commercial). There's a free Community license for companies under $5M in annual revenue (with a cap on outside funding), non-profits, education and non-production use. Paid licenses are sized by the number of developers who write code against the libraries. Without a license key, the libraries log a warning; they don't stop working.

**MassTransit.** Announced in April 2025: v9 would be commercial, sold through [Massient](https://massient.com/), with v8 remaining open source and supported until the end of 2026. v9 shipped in early 2026. As of this week, v8 is still usable under its Apache license, but it no longer gets official bug fixes or security patches.

---

## This Isn't New, We Just Forgot

The .NET world has been here before. IdentityServer became Duende IdentityServer, a commercial product, in 2020. ImageSharp moved to the Six Labors split license. Moq's SponsorLink episode in 2023 was a different problem (a privacy one) with the same root: a critical, free library maintained by very few people, and an ecosystem that assumed that would last forever.

<!-- TODO verify: years and details for Duende IdentityServer (2020), ImageSharp / Six Labors Split License, and the Moq SponsorLink incident (August 2023) before publishing. -->

My opinion, for what it's worth: the maintainers aren't the villains here. Building and supporting MassTransit is a full-time job for more than one person. Expecting it for free, forever, from companies that make millions on top of it, was never a plan. It was a habit. What's uncomfortable is that most of us had no idea how deep these dependencies went until someone sent an invoice.

---

## The Real Problem Is Coupling

Here's the architect's angle. The cost of a license change isn't the license. It's the cost of the alternatives, and that depends on how much of your code knows the library exists.

The four libraries are very different on this scale:

- **FluentAssertions** lives only in tests. Annoying to replace (thousands of `.Should()` calls), but zero production risk, and the fork is nearly a drop-in replacement. Low coupling, high volume.
- **AutoMapper** is usually spread across mapping profiles, plus the occasional `ProjectTo` in a query. Replacing it means writing mappings by hand or with a source generator. Tedious, but local and very testable.
- **MediatR** depends on how it was used. If handlers are just classes behind `IRequest`, replacing it is mostly mechanical. If business logic leans on pipeline behaviors, notifications, and `IMediator` injected everywhere, it's part of your architecture.
- **MassTransit** is the deepest. It's not a helper, it's your messaging infrastructure: transport configuration, retry policies, sagas, the outbox, topology conventions. Replacing it is a project, not a refactoring.

So when a team asks "should we pay for X?", the first question I ask back isn't about price. It's: *how many files would change if X disappeared tomorrow?* That number tells you whether you're negotiating or hostage.

---

## The Four Options

For every affected library, the choices are the same.

### 1. Pay

Often the right answer, and less painful than the outrage suggested. Many teams qualify for a free tier. For those that don't, compare the license with the cost of a developer spending weeks replacing and re-testing the library, and the license usually wins. Paying also gets you something you didn't have before: support, and a maintainer with a reason to keep going.

The hidden cost is procurement. For some companies, adding a new vendor takes longer than rewriting the code. That's not a technical argument, but it's a real one.

### 2. Pin the Last Free Version

Stay on FluentAssertions 7, AutoMapper 14, MediatR 12, MassTransit 8. Perfectly legal, and fine for a while.

The catch: pinning is a decision with an expiry date. You'll stop getting fixes (MassTransit v8 just stopped), and eventually a new .NET version or a transitive dependency will refuse to cooperate. If you pin, write it down: which version, why, and when you'll revisit it. An undocumented pin is how you end up running a 2024 library in 2030 without anyone knowing why.

Mechanically, use central package management and an upper bound, so nobody upgrades by accident:

```xml file=Directory.Packages.props
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
  </PropertyGroup>
  <ItemGroup>
    <!-- Last Apache-licensed line. Revisit: see ADR-0042. -->
    <PackageVersion Include="MassTransit" Version="[8.*, 9.0)" />
    <PackageVersion Include="FluentAssertions" Version="[7.*, 8.0)" />
  </ItemGroup>
</Project>
```

<!-- TODO verify: confirm floating version ranges like [8.*, 9.0) behave as intended with central package management in the current SDK, or switch to an exact pinned version (e.g. Version="8.x.y") plus a Dependabot/Renovate ignore rule. -->

### 3. Switch to a Fork or an Alternative

AwesomeAssertions for FluentAssertions is the cleanest case: forked from v7, near-identical API, permissive license. Shouldly is another assertion library with an MIT license.

For the others, the alternatives aren't forks but different tools: Mapster or source-generated mappers instead of AutoMapper; Wolverine, NServiceBus (commercial, long before it was fashionable) or Rebus instead of MassTransit. Each has its own trade-offs and its own maintainers who might one day want to get paid. Switching moves the risk, it doesn't remove it.

<!-- TODO verify: current license status of Mapster, Wolverine, Rebus and Shouldly before publishing. -->

### 4. Remove It

Sometimes the library was solving a problem you don't have anymore, or never had.

- **MediatR** in a lot of codebases is a very elegant way of calling a method. An `IHandler<TCommand>` interface and the built-in DI container cover many uses. If you rely on pipeline behaviors for cross-cutting concerns, decorators or ASP.NET Core filters can often do the job.
- **AutoMapper** hides mapping logic that, written by hand, is boring but explicit, debuggable, and checked by the compiler. With AI assistants generating the boilerplate, the "too much typing" argument is weaker than it was in 2015.
- **MassTransit**: if you use one transport, no sagas, and simple publish/subscribe, the broker's own SDK plus your own outbox is a few hundred lines you fully understand. If you use sagas, routing slips, and multiple transports, stop reading this bullet and go budget for the license.

My rule of thumb (opinion): remove the libraries that save typing, pay for the libraries that save thinking. MediatR and AutoMapper mostly save typing. MassTransit saves a lot of thinking.

<!-- TODO (Davide): what did your team actually decide for each library? A short real example would make this section much stronger than the generic advice. -->

---

## The Habit Worth Keeping

Whatever you decide this time, the useful change is in how you add dependencies next time:

- **Treat a new dependency as an architectural decision** when it will appear in more than a handful of files. Write a short ADR: what it does for us, how deep it goes, what we'd do if it disappeared.
- **Wrap the deep ones.** A thin interface you own between your business code and the messaging library makes a future switch a project instead of a rewrite.
- **Track licenses in CI.** Tools that list the licenses of every package (including transitive ones) turn "we found out from a blog post" into "the build told us on Monday".
- **Know your bus factor.** For each critical dependency, how many maintainers does it have, and who pays them? If the answer is "one person, nobody", that's a risk to put on the list, next to the server that runs on a Raspberry Pi under someone's desk.

---

## Lessons Learned

- FluentAssertions, AutoMapper, MediatR and MassTransit went commercial in 2025 and 2026. The old versions are still free, but MassTransit v8 is now out of official support.
- The cost of a license change is decided by coupling, not by price. Count the files that would change if the library vanished.
- Pay, pin, fork, or remove. Each is valid; pinning without a date to revisit is the only clearly wrong choice.
- Remove libraries that save typing; pay for libraries that save thinking.
- Treat deep dependencies as architectural decisions: write them down, wrap them, and track their licenses in CI.

---

## Conclusion

The hangover isn't really about four libraries. It's about discovering that "free" had a price all along, just not one we were paying. The teams that had their dependencies behind their own interfaces had a calm week; everyone else had a planning meeting.

Open question: if the maintainers of the libraries you depend on most came to you tomorrow and asked for money, how many of them could you name? I couldn't, for all of mine. That's this month's homework.

---

## Further Reading

- [AutoMapper is going commercial](https://github.com/LuckyPennySoftware/AutoMapper/discussions/4536), Jimmy Bogard on GitHub
- [Lucky Penny Software license](https://luckypennysoftware.com/license)
- [Massient](https://massient.com/), MassTransit licensing and v8 support
- [Fluent Assertions Library v8 Abandons Apache Licensing](https://www.infoq.com/news/2025/01/fluent-assertions-v8-license/), InfoQ
- [AwesomeAssertions](https://github.com/AwesomeAssertions/AwesomeAssertions)
- [Central Package Management](https://learn.microsoft.com/nuget/consume-packages/central-package-management), Microsoft Learn

## Practical Next Steps

1. Run `dotnet list package --include-transitive` on your main solution and look for the four libraries.
2. For each one you find, count the files that reference it and pick one of the four options.
3. If you pin, write the ADR with a revisit date. If you're on MassTransit v8, that date was last week.
4. Add a license report to CI so the next change doesn't arrive through a blog post.
