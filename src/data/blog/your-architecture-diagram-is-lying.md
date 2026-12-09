---
title: "Your Architecture Diagram Is Lying to You"
description: "Why architecture diagrams drift away from the code, and three ways to keep them honest: the C4 model for the right level of detail, diagrams as code with Structurizr DSL, and architecture fitness functions in .NET with NetArchTest that fail the build when the code breaks the rules."
pubDatetime: 2026-12-22T06:00:00Z
tags:
  - software-architecture
  - dotnet
  - testing
featured: false
draft: false
mainImage: ../../assets/images/your-architecture-diagram-is-lying.webp
mainImageAlt: "A monkey proudly presents a whiteboard titled ARCHITECTURE with three tidy boxes, while the wall behind it reveals a jungle of tangled cables, a smoking server and a sign reading PRODUCTION."
mainImageCaption: "The diagram was accurate once. On a Tuesday. In 2021."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

Every architecture diagram is true on the day it's drawn and starts lying the day after. It's not malice, it's physics: the code changes every day, the diagram changes when someone remembers, and the diagram lives in a tool nobody opens. Three things help. The [C4 model](https://c4model.com/) gives you a shared vocabulary and stops you from drawing everything on one slide. Diagrams as code (Structurizr DSL, Mermaid) put the diagram in the repo, next to the code, where it gets reviewed in the same pull request. And architecture fitness functions, tests like "the domain must not reference the infrastructure", turn the rules on the diagram into a failing build. The diagram tells people what the system should look like. The tests make sure it still does.

---

## The Box Nobody Remembers Adding

You join a new team. On day one, someone shares The Diagram: a beautiful thing with boxes, arrows, three colours, and a legend. You study it. You feel you understand the system.

On day four you find a service calling the database of another service directly. It's not on the diagram. On day six you find a queue that, according to the diagram, doesn't exist, but that processes a few hundred thousand messages a day. On day ten someone says "oh, that diagram is from before the migration".

My personal opinion: a diagram starts lying the moment you hit Save. If you wanted it to stay true, you'd have to change it more often than your underwear, and let's be honest, nobody updates diagrams that often. (I hope the underwear is doing better.)

But my favourite liar is a different breed: the diagram that never saw the light of day as it was drawn. The target architecture. Approved in a meeting, admired by everyone, printed in the design document, and then the project happens: a deadline moves one box inside another, a vendor limitation adds a queue nobody wanted, a "temporary" shortcut becomes load-bearing. Two years later the diagram is still in the wiki, describing with great confidence a system that has never existed. Fiction from day one, with very good formatting.

The diagram wasn't wrong when it was drawn. It just never heard about anything that happened after. That's the default fate of every diagram that lives outside the code: draw.io file in a wiki, Visio in a SharePoint folder, slide 7 of a deck from a kickoff meeting in 2022.

---

## Why Diagrams Drift

It's worth being precise about the causes, because each one has a different fix.

- **Distance.** The diagram is in a different tool from the code. Changing the code never reminds you that the diagram exists.
- **No review.** Code changes go through pull requests. Diagram changes go through nobody. Even an updated diagram is rarely checked against reality.
- **Wrong level of detail.** A diagram that shows every class is out of date after one sprint. A diagram that shows "Frontend, Backend, Database" is never wrong and never useful.
- **No consequences.** If the code breaks a rule on the diagram, nothing happens. The diagram has opinions and no power. Like a cat on a keyboard: present, judgmental, ignored.

---

## Fix the Level of Detail: C4

Simon Brown's [C4 model](https://c4model.com/) is not a tool, it's a way of zooming. Four levels, each answering a different question:

1. **System context.** Your system as one box, with the people and other systems around it. For anyone, including non-technical people.
2. **Containers.** The deployable or runnable things inside your system: the API, the SPA, the database, the queue, the worker. ("Container" here means "separately running thing", not necessarily Docker.)
3. **Components.** The main building blocks inside one container.
4. **Code.** Classes. Almost never worth drawing by hand; your IDE does it better.

The practical value is that levels 1 and 2 change slowly. A new container is a big decision that happens a few times a year. Those diagrams can stay accurate with very little effort, and they're the ones newcomers actually need. Level 3 is where drift starts, so draw it only for the containers where it helps. Level 4, let it go.

C4 also forces some discipline in the notation: every box has a name, a type, a technology, and a one-line responsibility; every arrow has a label saying *what* flows. "API → Database" tells you nothing. "API → Database: reads and writes orders (SQL/TCP)" tells you something.

<figure>
  <img
    src="/images/c4-zoom-monkey.webp"
    alt="A monkey with a magnifying glass walks into four nested frames labelled Context, Containers, Components and Code, looking more confused at each level until its eyes spin at the code level."
  />
  <figcaption>Four zoom levels. Most teams only need the first two, and that's fine.</figcaption>
</figure>

---

## Fix the Distance: Diagrams as Code

If the diagram lives in the repo as text, three good things happen. It changes in the same pull request as the code. Reviewers see the diff. And it's versioned, so you can see what the architecture looked like six months ago.

[Structurizr DSL](https://docs.structurizr.com/dsl) is built around C4. You describe the *model* once, and generate several *views* from it:

```text file=workspace.dsl
workspace "Shop" {
    model {
        customer = person "Customer" "Buys things"
        payments = softwareSystem "Payment Provider" "External card payments"

        shop = softwareSystem "Shop" {
            spa = container "Web App" "Storefront" "React"
            api = container "API" "Orders, catalogue, checkout" "ASP.NET Core"
            worker = container "Worker" "Publishes outbox messages" ".NET"
            db = container "Database" "Orders and catalogue" "PostgreSQL"
            bus = container "Message Bus" "Integration events" "Azure Service Bus"
        }

        customer -> spa "Browses and orders"
        spa -> api "Calls" "HTTPS/JSON"
        api -> db "Reads and writes" "SQL"
        api -> payments "Charges cards" "HTTPS"
        worker -> db "Reads outbox" "SQL"
        worker -> bus "Publishes events" "AMQP"
    }

    views {
        systemContext shop {
            include *
            autolayout lr
        }
        container shop {
            include *
            autolayout lr
        }
    }
}
```

Note the difference from a drawing: the `api -> db` relationship exists once in the model and shows up in every view that includes both. Change it once, every diagram updates.

If Structurizr feels like too much, Mermaid is the low-ceremony option. GitHub, GitLab, Azure DevOps and most documentation tools render it inline in Markdown, so a `mermaid` code block in a README is a diagram with zero tooling. It has no shared model between views, but for a context diagram and a container diagram that's often fine. Mermaid even has a dedicated [C4 diagram type](https://mermaid.js.org/syntax/c4.html). Check your renderer before betting on it, though: Azure DevOps [supports a subset of Mermaid](https://learn.microsoft.com/azure/devops/project/wiki/markdown-guidance?view=azure-devops#work-with-mermaid-diagrams), C4 isn't on the list, and it still wants `graph` instead of `flowchart`. A plain `graph LR` with boxes and labelled arrows gets you a perfectly honest container diagram there.

Diagrams as code fix distance and review. They don't fix the last problem: nothing checks that the diagram matches the code. A beautifully versioned lie is still a lie.

---

## Fix the Consequences: Fitness Functions

The term comes from [*Building Evolutionary Architectures*](https://www.thoughtworks.com/insights/books/building-evolutionary-architectures) (Ford, Parsons, Kua): an *architecture fitness function* is any automated check that tells you whether the system still has a property you care about. Performance budgets and dependency scanners count. The ones I want to talk about here check structure: who's allowed to depend on whom.

Most of the arrows on a diagram are really rules. "The domain doesn't know about the database." "Modules talk through their public contracts, not each other's internals." "Controllers don't call repositories directly." In .NET you can write those rules as unit tests. Here with [NetArchTest](https://github.com/BenMorris/NetArchTest) and xUnit:

```csharp file=ArchitectureTests.cs
using NetArchTest.Rules;

public class ArchitectureTests
{
    private static readonly System.Reflection.Assembly Domain = typeof(Shop.Domain.Order).Assembly;
    private static readonly System.Reflection.Assembly Application = typeof(Shop.Application.PlaceOrderHandler).Assembly;

    [Fact]
    public void Domain_does_not_depend_on_infrastructure_or_web()
    {
        var result = Types.InAssembly(Domain)
            .ShouldNot()
            .HaveDependencyOnAny("Shop.Infrastructure", "Shop.Api", "Microsoft.EntityFrameworkCore")
            .GetResult();

        Assert.True(result.IsSuccessful, Describe(result));
    }

    [Fact]
    public void Handlers_live_in_application_and_are_sealed()
    {
        var result = Types.InAssembly(Application)
            .That().HaveNameEndingWith("Handler")
            .Should().BeSealed()
            .And().ResideInNamespaceStartingWith("Shop.Application")
            .GetResult();

        Assert.True(result.IsSuccessful, Describe(result));
    }

    private static string Describe(TestResult result) =>
        result.IsSuccessful
            ? string.Empty
            : "Violations: " + string.Join(", ", result.FailingTypeNames ?? []);
}
```

If you outgrow NetArchTest, [ArchUnitNET](https://github.com/TNG/ArchUnitNET) is the .NET port of Java's ArchUnit, with a richer API for layers and slices.

Now the diagram's arrows have teeth. Someone adds a `using Microsoft.EntityFrameworkCore;` to an entity "just for this one attribute", and CI goes red with the type name in the message. The conversation happens in the pull request, when it's cheap, not eighteen months later during the "why is our domain impossible to test" retrospective.

A few things I learned writing these:

- **Start with three rules, not thirty.** The ones that encode decisions you'd actually defend in a meeting. A wall of rules gets disabled the first time it's inconvenient.
- **Name the test after the decision.** `Domain_does_not_depend_on_infrastructure_or_web` reads like an architecture decision record, because it is one.
- **Link rules to the diagram.** If the container diagram says modules are independent, there should be a test saying so. If there's a rule with no box or arrow behind it, ask whether it's architecture or just taste.
- **Expect to find violations on day one.** Turning these on in an existing codebase usually reveals a few. Fix them, or write them down as known exceptions with a ticket, but don't loosen the rule until it passes.

---

## Putting It Together

The setup I aim for (opinion, and not every project gets all of it):

- A C4 **context** and **container** diagram, as code, in the repo, rendered in the README or docs site.
- **Component** diagrams only for the one or two containers that are complicated enough to need them.
- **Fitness functions** for the handful of dependency rules the diagrams imply, running in the normal test suite.
- Architecture changes go through a pull request that touches all three: code, diagram, tests. If a PR adds a container and doesn't touch `workspace.dsl`, that's a review comment.

None of this is heavy. The DSL file is a hundred lines. The tests are a single file. The hard part is the habit.

---

## Lessons Learned

- Diagrams drift because they're far from the code, unreviewed, too detailed, and powerless. Each needs its own fix.
- C4 levels 1 and 2 change slowly and give newcomers most of the value. Draw those carefully; be stingy with level 3, skip level 4.
- Diagrams as code put architecture changes in pull requests, where they get reviewed alongside the code.
- Fitness functions turn the rules behind the arrows into failing tests. A rule that doesn't fail the build is a suggestion.
- Start small: a context diagram, a container diagram, three rules.

---

## Conclusion

A diagram is a claim about the code. Claims need evidence, and in software the evidence is a test. Keep the picture for humans, keep the rules for the build, and keep both in the same repo so they get changed together.

Next experiment on my list: generating parts of the container diagram from the deployment manifests, so the boxes come from what's actually running. That's the point where the diagram stops being a claim and becomes an observation.

---

## Further Reading

- [The C4 model](https://c4model.com/), Simon Brown
- [Structurizr DSL documentation](https://docs.structurizr.com/dsl)
- [Mermaid](https://mermaid.js.org/)
- [Building Evolutionary Architectures](https://www.thoughtworks.com/insights/books/building-evolutionary-architectures), Ford, Parsons, Kua
- [NetArchTest](https://github.com/BenMorris/NetArchTest) and [ArchUnitNET](https://github.com/TNG/ArchUnitNET)

## Practical Next Steps

1. Find your team's architecture diagram and list everything in production that isn't on it.
2. Redraw the context and container levels in Structurizr DSL or Mermaid, inside the repo.
3. Write one fitness function for the dependency rule you care about most, and run it in CI.
4. Add "does this change the architecture diagram?" to your pull request template.
