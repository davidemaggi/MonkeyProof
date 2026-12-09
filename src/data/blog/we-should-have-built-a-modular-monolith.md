---
title: "We Should Have Built a Modular Monolith"
description: "When microservices are the wrong first step: the hidden costs of distributing a system too early, what a modular monolith actually is, how to enforce module boundaries in .NET with project structure, internal types and architecture tests, and how to extract a service later when you really need one."
pubDatetime: 2027-01-12T06:00:00Z
tags:
  - software-architecture
  - dotnet
  - distributed-systems
featured: false
draft: false
mainImage: ../../assets/images/we-should-have-built-a-modular-monolith.webp
mainImageAlt: "A monkey architect facepalms in front of two blueprints: a tangled Microservices plan stamped APPROVED and a crumpled Modular Monolith plan showing one tidy house with rooms."
mainImageCaption: "Hindsight is 20/20. Distributed hindsight is eventually consistent."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

A lot of teams that went microservices-first would have been better off with a modular monolith: one deployable application, split inside into modules with strict boundaries, each owning its data and talking to the others only through explicit contracts. You get most of what people actually wanted from microservices (clear ownership, independent development, code that doesn't turn into one big ball of mud) without paying the distributed-systems tax on day one: network failures, eventual consistency everywhere, distributed tracing just to debug a form submission, and twelve pipelines for a team of six. The catch is that the boundaries have to be enforced, because inside one process nothing stops you from crossing them. In .NET that means one project per module, `internal` by default, a separate schema per module, and architecture tests that fail the build. Done right, extracting a module into a service later is a project, not a rewrite.

---

## The Architecture Diagram That Looked Great

Here's a story I've seen in several forms, in several companies, with the details changed to protect everyone, including me.

A new product. A motivated team of six or seven. A whiteboard session where someone draws the domain: customers, orders, catalogue, payments, notifications, reporting. Six boxes. Six services. Each with its own database, its own repo, its own pipeline. Communication over a message bus, because synchronous calls between services are a smell. It looks like the diagrams in the conference talks. Everyone's excited.

<!-- TODO anecdote (Davide): your own version of this story, anonymized. A project that went microservices-first, or one where you pushed back. What the team size was, what hurt first, and what you'd tell your past self. Only real details. -->

Eighteen months later, the team is still six or seven people. Every feature touches three services. A change to an order needs a coordinated release of four repos, in the right order. Half of the bugs are about messages that arrived late, twice, or never. Local development needs a docker-compose file with nineteen containers and a laptop that sounds like a jet engine. And the services are so chatty with each other that, in practice, they can't be deployed independently anyway.

That's the *distributed monolith*: all the costs of microservices, none of the independence. And it's very hard to get out of.

---

## What Microservices Actually Buy You

Before blaming microservices, it's worth being honest about what they're for. They solve real problems:

- **Independent deployment** for teams that would otherwise block each other.
- **Independent scaling** for parts of the system with very different load.
- **Fault isolation**, so one component failing doesn't take everything down.
- **Technology freedom**, when a part of the system needs a different stack.

Notice that the first one is about *teams*, plural. Microservices are mostly an organisational tool: they let many teams work on one product without stepping on each other. A single team of six doesn't have that problem. It has the opposite problem: not enough people to run six services well.

And they cost a lot, every day, from the first day:

- Every call between services can fail, time out, or be slow. You need retries, timeouts, circuit breakers, idempotency.
- Data is split, so transactions across modules are gone. Consistency becomes eventual, which means you need to design for "the order exists but the payment record doesn't, yet".
- Debugging needs distributed tracing, centralised logs, correlation IDs.
- Each service needs its own pipeline, infrastructure, monitoring, alerting, security patching.
- Refactoring a boundary means changing contracts between deployed systems, with versioning.

Martin Fowler wrote about this in [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) back in 2015: almost all the successful microservice stories he'd seen started as a monolith that got too big and was broken up. The opposite path, starting with microservices, mostly ended in trouble. A decade later my experience (opinion, small sample) points the same way.

---

## What a Modular Monolith Is

A modular monolith is one application, deployed as one unit, built from modules that behave as if they were separate services:

- **Each module owns a business capability**: Orders, Catalogue, Payments. Not technical layers: "Repositories" is not a module.
- **Each module owns its data.** Its own tables, ideally its own schema. No other module reads or writes them directly.
- **Modules talk through explicit contracts**: a public API (interfaces, commands, queries) or in-process events. Never through each other's internals.
- **Everything else is private.** Entities, repositories, handlers, the `DbContext`: internal to the module.

It's what people often hoped microservices would give them (boundaries, ownership, a system you can reason about in pieces) with in-process calls instead of network hops and one deployment instead of twelve.

<figure>
  <img
    src="/images/modular-monolith-house.webp"
    alt="On the left, a monkey in a big house with rooms labelled Orders, Catalogue and Payments, each with a padlocked fridge, slides a note under a door; on the right, a soaked monkey runs in the rain between six tiny huts."
  />
  <figcaption>Same boundaries, one roof. The monkey on the right also has twelve pipelines.</figcaption>
</figure>

The difference from a "normal" monolith isn't the deployment. It's the discipline. A classic layered monolith has boundaries only in the diagram; any class can call any other class, any query can join any table. Five years later it's a ball of mud and the only way out seems to be a rewrite into microservices. Which, if the team didn't learn to draw boundaries in the meantime, produces a distributed ball of mud.

---

## Enforcing Boundaries in .NET

Inside one process, nothing stops a developer from calling `OrdersDbContext` from the Payments module "just this once". The boundaries need to be enforced by the compiler and the build, not by good intentions.

### One Project per Module, Internal by Default

A structure that has worked well for me:

```text
src/
  Shop.Api/                      # host: composition root, endpoints wiring
  Modules/
    Orders/
      Shop.Orders/               # implementation: everything internal
      Shop.Orders.Contracts/     # public: commands, queries, integration events
    Payments/
      Shop.Payments/
      Shop.Payments.Contracts/
    Catalogue/
      Shop.Catalogue/
      Shop.Catalogue.Contracts/
  Shared/
    Shop.SharedKernel/           # tiny: IDs, Result, clock. Resist growing it.
tests/
  Shop.ArchitectureTests/
```

The rule: a module's implementation project may reference other modules' `.Contracts` projects, never their implementation. Inside the implementation project, types are `internal` unless there's a reason. The only public surface is a registration method for the host:

```csharp file=Modules/Orders/Shop.Orders/OrdersModule.cs
public static class OrdersModule
{
    public static IServiceCollection AddOrdersModule(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<OrdersDbContext>(o =>
            o.UseNpgsql(config.GetConnectionString("Shop"),
                npgsql => npgsql.MigrationsHistoryTable("__EFMigrationsHistory", "orders")));

        services.AddScoped<IOrdersApi, OrdersApi>();
        return services;
    }
}

internal sealed class OrdersDbContext(DbContextOptions<OrdersDbContext> options) : DbContext(options)
{
    public DbSet<Order> Orders => Set<Order>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("orders");
    }
}
```

With `OrdersDbContext` internal, the Payments project literally can't see it. The compiler enforces the boundary for free. (Test projects get access through `InternalsVisibleTo`, and nobody else does.)

### One Schema per Module

Same database server, separate schema per module: `orders`, `payments`, `catalogue`. Each module has its own `DbContext`, its own migrations, its own migration history table. No cross-schema joins, no foreign keys between modules. If Payments needs to know about an order, it asks Orders through the contract, or keeps its own copy of the data it needs, updated by events.

It feels wasteful at first. It's the single most important decision for being able to extract a module later. Shared tables are the glue that turns a modular monolith back into a plain one.

### Contracts and Events

Modules talk in two ways:

- **Synchronously**, through an interface in the `.Contracts` project (`IOrdersApi.GetOrderSummaryAsync(orderId)`), implemented inside the module. In-process, fast, transactional if you need it to be.
- **Asynchronously**, through integration events (`OrderPlaced`), published in-process. When a module later becomes a service, these become messages on a real broker, and if you used an [outbox](/posts/outbox-pattern-dotnet/) from the start, very little changes.

The contracts are plain DTOs. No entities leak out of a module, ever. If `Order` (the entity) shows up in another module's code, the boundary is already broken.

### Architecture Tests

The compiler catches references to internal types. It doesn't catch someone adding a project reference to another module's implementation and making a type public "temporarily". Architecture tests close the gap, as in [Your Architecture Diagram Is Lying to You](/posts/your-architecture-diagram-is-lying/):

```csharp file=tests/Shop.ArchitectureTests/ModuleBoundaryTests.cs
using System.Reflection;

public class ModuleBoundaryTests
{
    private static readonly string[] Modules = ["Shop.Orders", "Shop.Payments", "Shop.Catalogue"];

    public static TheoryData<string> ModuleNames() => new(Modules);

    [Theory]
    [MemberData(nameof(ModuleNames))]
    public void Modules_only_depend_on_other_modules_contracts(string module)
    {
        var assembly = Assembly.Load(module);
        var forbidden = Modules.Where(m => m != module);

        var violations = assembly.GetReferencedAssemblies()
            .Select(a => a.Name!)
            .Intersect(forbidden)
            .ToArray();

        Assert.True(violations.Length == 0,
            $"{module} depends on another module's internals: {string.Join(", ", violations)}");
    }
}
```

No NetArchTest this time, and there's a trap behind that. The obvious version, `HaveDependencyOnAny("Shop.Orders", ...)`, fails on Payments straight away. NetArchTest matches namespace *prefixes*, so `Shop.Orders` also matches `Shop.Orders.Contracts`: the test flags the one dependency that's explicitly allowed. (It does respect namespace segments, so `Shop.OrdersReporting` wouldn't match. Small mercies.) Since the boundary here is the project, comparing referenced assembly names is exact and needs no library. The compiler only records an assembly reference when a type from it is actually used, so a project reference added "just in case" stays green, and the first `Shop.Orders.Order` that sneaks into Payments turns it red.

---

## When to Extract a Service

The whole point of good boundaries is that extraction becomes an option you can exercise when you need it, not a decision you make on day one. Good reasons to pull a module out:

- **A different team will own it** and needs to deploy on its own schedule.
- **It has a very different scaling profile**: the PDF generator that needs ten replicas during month-end, while the rest needs two.
- **It needs fault isolation**: the integration with a flaky external system that shouldn't be able to take the checkout down.
- **It needs a different technology** for a real reason, not because someone wants to try Rust.

Bad reasons: "microservices are best practice", "it'll be easier to understand" (it won't, the boundaries already did that), "the CV".

When the day comes, a well-built module is most of the way there. It already owns its schema (move it to its own database), already talks through contracts (put HTTP or gRPC behind the interface), already publishes events (switch the in-process bus for a real broker, keep the outbox). It's real work, especially around the synchronous calls that now cross a network. But it's a project measured in weeks for one module, not a rewrite measured in years.

---

## The Objections

**"A monolith can't scale."** It scales horizontally like anything stateless: run more instances. Very few systems outgrow a well-built monolith on a few instances. When one part does, that's your first extraction.

**"Teams will step on each other in one repo."** With clear module ownership, CODEOWNERS on module folders, and architecture tests, a few teams can share a monolith comfortably. At some team count that stops being true. That's a real reason to split, and you'll see it coming.

**"We'll never get around to extracting."** Maybe. Then it turns out you didn't need to. That's a good outcome, not a failure.

**"Our monolith already is a ball of mud."** Then the modular monolith is also the way out: carve one module at a time, give it a schema, hide its internals, add the boundary test. Going straight from mud to microservices usually just distributes the mud.

---

## Lessons Learned

- Microservices are mainly a solution for many teams working on one product. A single team usually pays the costs without getting the benefits.
- A modular monolith gives you boundaries and ownership without the distributed-systems tax: one deployment, in-process calls, real transactions.
- Boundaries need enforcement: one project per module, `internal` by default, a schema per module, contracts as DTOs, architecture tests in CI.
- Never share tables between modules. It's the decision that makes later extraction possible.
- Extract a service when you have a concrete reason (team ownership, scaling, fault isolation, technology), not because of fashion.

---

## Conclusion

The best architecture decision I can make on a new system is usually the one that keeps the most options open for the longest time. A modular monolith does that: it can stay a monolith forever, or become a set of services one module at a time, and both are fine outcomes. A distributed system built too early closes options instead, because once the network is between your modules, every boundary mistake costs a migration to fix.

So, to the team in the story, and a little bit to my past self: we should have built a modular monolith. Next time, we will. And if it ever needs to become microservices, it'll be a lot easier from there.

---

## Further Reading

- [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), Martin Fowler
- [Microservice Prerequisites](https://martinfowler.com/bliki/MicroservicePrerequisites.html), Martin Fowler
- [Modular Monoliths](https://www.youtube.com/watch?v=5OjqD-ow8GE), Simon Brown at GOTO 2018
- [Your Architecture Diagram Is Lying to You](/posts/your-architecture-diagram-is-lying/), on architecture tests
- [The Outbox Pattern](/posts/outbox-pattern-dotnet/), for module events that might one day become messages

## Practical Next Steps

1. Draw your system's modules and, for each one, list the tables it reads and writes. Every table with two owners is a boundary problem.
2. Pick one module and make its implementation `internal`, with a public `.Contracts` project.
3. Give that module its own schema and `DbContext`.
4. Add one architecture test that fails if another module references its internals.
