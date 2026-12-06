---
title: "The Outbox Pattern, or How I Stopped Losing Messages Between the DB and the Broker"
description: "The dual-write problem explained: why saving to the database and publishing to a message broker can't be done atomically, and how to implement the transactional outbox pattern in .NET with EF Core, a background publisher, and PostgreSQL row locking."
pubDatetime: 2026-12-18T06:00:00Z
tags:
  - dotnet
  - messaging
  - distributed-systems
  - software-architecture
featured: false
draft: false
mainImage: ../../assets/images/outbox-pattern-dotnet.webp
mainImageAlt: "A monkey writes in a ledger and drops a letter into a red OUTBOX mailbox, the two tied together by one golden ribbon, while a small delivery robot carries the letters toward a door marked BROKER."
mainImageCaption: "Write it down and post it in the same breath, or don't do either."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

"Save the order, then publish OrderPlaced" looks like two lines of code and is actually a distributed transaction that you don't have. If the save works and the publish fails, other services never hear about the order. If you publish first and the save fails, they hear about an order that doesn't exist. The transactional outbox fixes it by not publishing at all in the request: you write the message into an `OutboxMessages` table in the same database transaction as the order, and a background worker publishes it later. The cost is a table, a worker, a few seconds of latency, and messages that can be published more than once, which your consumers already handle because you read [the previous post](/posts/exactly-once-delivery-is-a-lie/). Right? Right.

---

## The Two Innocent Lines

Here's code I've seen in more codebases than I'd like, including ones I wrote:

```csharp file=PlaceOrderHandler.cs
public async Task<Guid> HandleAsync(PlaceOrder command, CancellationToken ct)
{
    var order = Order.Place(command.CustomerId, command.Lines);
    db.Orders.Add(order);
    await db.SaveChangesAsync(ct);

    await publisher.PublishAsync(new OrderPlaced(order.Id, order.Total), ct);
    return order.Id;
}
```

It passes every test. It works in production for weeks. Then one day the broker has a hiccup for thirty seconds, and a handful of orders exist in the database but never reach the warehouse, billing, or the email service. Nobody notices until a customer asks where their package is.

<!-- TODO anecdote (Davide): a real (anonymized) case of lost messages between DB and broker, or the moment you first understood the dual-write problem. -->

Swap the two lines and you get the opposite bug: the message goes out, the `SaveChanges` fails on a constraint, and the warehouse is now preparing a package for an order that was never saved. The ghost order. My favourite kind of incident, because everyone gets to be confused at once.

---

## The Dual-Write Problem

The general name for this is the *dual-write problem*: one operation has to update two systems (here, a database and a broker), and there's no transaction spanning both.

"Just use a distributed transaction" is the textbook answer and the practical non-answer. Two-phase commit across a database and a broker needs both to support it, it's slow, it's fragile, and most modern brokers (Kafka, Azure Service Bus, RabbitMQ) don't take part in an XA transaction with your PostgreSQL anyway. Retrying the publish in a loop helps until the process dies in the middle of the loop, and then the message is gone.

The trick is to stop updating two systems. Update one, the database, and let the second update happen from there.

---

## The Transactional Outbox

The pattern has two halves.

**In the request:** instead of publishing, insert the message into an outbox table, in the same transaction as the business change. Either both rows commit or neither does. The database is the only system involved, so atomicity is free.

**In the background:** a worker reads unpublished rows from the outbox, publishes them to the broker, and marks them as published.

<figure>
  <img
    src="/images/outbox-pattern-flow.webp"
    alt="Parchment diagram titled The Outbox Pattern: the API writes to the Orders and Outbox drawers inside one transaction frame, a Publisher robot reads the Outbox, sends to the Broker and marks rows Published; a monkey sits on a mailbox in the corner."
  />
  <figcaption>Two writes, one transaction, and a robot whose only job is to empty the mailbox.</figcaption>
</figure>

If the worker crashes after publishing but before marking the row, it publishes the same message again on restart. So the outbox gives you at-least-once publishing, never "lost", sometimes "twice". That's exactly the deal from the previous post, and it's why outbox and idempotent consumers are usually introduced together, like cheese and pasta.

---

## Building It in .NET With EF Core

### The Table

```csharp file=OutboxMessage.cs
public sealed class OutboxMessage
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string Type { get; init; }
    public required string Payload { get; init; }
    public DateTimeOffset OccurredAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? PublishedAt { get; set; }
    public int Attempts { get; set; }
    public string? LastError { get; set; }
}
```

The `Id` doubles as the message ID on the broker. Because it's generated once, when the row is written, every republish of the same row carries the same ID, which is what lets consumers deduplicate.

### Writing to It

The handler now only talks to the database:

```csharp file=PlaceOrderHandler.cs
public async Task<Guid> HandleAsync(PlaceOrder command, CancellationToken ct)
{
    var order = Order.Place(command.CustomerId, command.Lines);
    db.Orders.Add(order);

    var evt = new OrderPlaced(order.Id, order.Total);
    db.OutboxMessages.Add(new OutboxMessage
    {
        Type = nameof(OrderPlaced),
        Payload = JsonSerializer.Serialize(evt),
    });

    await db.SaveChangesAsync(ct); // one transaction, both rows
    return order.Id;
}
```

In a real codebase you'd hide this behind something nicer: domain events collected on the aggregate and turned into outbox rows in a `SaveChanges` override or an EF Core interceptor. The principle doesn't change: the outbox row is written by the same `SaveChanges` as the business data.

### Publishing From It

A `BackgroundService` polls the table. With more than one instance of the app running, two workers must not grab the same rows, so on PostgreSQL I use `FOR UPDATE SKIP LOCKED`: each worker locks a batch, and the others skip locked rows instead of waiting.

```csharp file=OutboxPublisher.cs
public sealed class OutboxPublisher(
    IServiceScopeFactory scopes,
    ILogger<OutboxPublisher> logger) : BackgroundService
{
    private const int BatchSize = 50;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await PublishBatchAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Outbox publishing failed, retrying on next tick");
            }
        }
    }

    private async Task PublishBatchAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ShopDbContext>();
        var publisher = scope.ServiceProvider.GetRequiredService<IMessagePublisher>();

        await using var tx = await db.Database.BeginTransactionAsync(ct);

        var batch = await db.OutboxMessages
            .FromSql($"""
                SELECT * FROM "OutboxMessages"
                WHERE "PublishedAt" IS NULL
                ORDER BY "OccurredAt"
                LIMIT {BatchSize}
                FOR UPDATE SKIP LOCKED
                """)
            .ToListAsync(ct);

        foreach (var message in batch)
        {
            try
            {
                await publisher.PublishAsync(message.Id, message.Type, message.Payload, ct);
                message.PublishedAt = DateTimeOffset.UtcNow;
            }
            catch (Exception ex)
            {
                message.Attempts++;
                message.LastError = ex.Message;
                logger.LogWarning(ex, "Could not publish outbox message {Id}", message.Id);
                break; // keep order: don't publish later messages past a failed one
            }
        }

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
}
```

`IMessagePublisher` is your thin wrapper over the broker client (Service Bus, RabbitMQ, Kafka). It must use `message.Id` as the broker's message ID, so Service Bus duplicate detection and your idempotent consumers can recognise a republish.

The `break` on failure is a choice. It keeps messages in order (a later "OrderCancelled" never overtakes the "OrderPlaced" it refers to), at the price of one poison message blocking the queue. If your messages don't depend on each other, skip the failed one and move on, and add a dead-letter state after N attempts. Pick one on purpose; the default you get by not thinking about it is usually the wrong one.

<!-- TODO verify: run this snippet against a real PostgreSQL + Npgsql + EF Core setup before publishing (FromSql with FOR UPDATE SKIP LOCKED inside an explicit transaction). On SQL Server the equivalent hint is WITH (UPDLOCK, READPAST, ROWLOCK). -->

### Housekeeping

Published rows pile up. Delete them after a retention period with a scheduled job, or move them to an archive table if you like having an audit trail of every event you ever sent. Either way, keep an index on `PublishedAt` (a partial index `WHERE "PublishedAt" IS NULL` on PostgreSQL works nicely), otherwise the poll query gets slower every day and you'll find out during Black Friday.

And monitor two numbers: how many unpublished rows there are, and how old the oldest one is. A growing outbox is the first symptom of a broker problem, usually long before anyone downstream notices.

---

## Polling vs Change Data Capture

Polling is simple and good enough for most systems. A couple of seconds of delay is invisible to a warehouse.

The alternative is *change data capture* (CDC): a tool like [Debezium](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html) reads the database's transaction log (the PostgreSQL WAL, the SQL Server CDC tables) and publishes outbox rows as they're committed. No polling, very low latency, no load on the outbox table. The price is another piece of infrastructure to run, usually Kafka Connect, and the knowledge to operate it.

My rule of thumb (opinion): start with polling. Move to CDC when you have a concrete latency or load problem, or when you're already running Kafka Connect for something else. Don't adopt Kafka Connect to avoid writing a `BackgroundService`.

---

## Or Let a Library Do It

MassTransit, NServiceBus, and Wolverine all ship a transactional outbox that integrates with EF Core. If you're already on one of them, use it: it handles the details above (locking, retries, cleanup) and the inbox side for consumers too. Writing it by hand once is still the best way to understand what the library is doing for you, and what it can't do.

<!-- TODO verify: current names and EF Core integration of the outbox in MassTransit (Bus Outbox / Transactional Outbox), NServiceBus (Outbox) and Wolverine (durable outbox), with doc links. Note the MassTransit commercial license if relevant. -->

---

## Lessons Learned

- Saving to a database and publishing to a broker is a dual write. Without an outbox, one of them will eventually happen without the other.
- Write the message to an outbox table in the same transaction as the business change. Publish it from a background worker.
- The outbox gives at-least-once publishing. Consumers must be idempotent; give each message a stable ID generated when the outbox row is written.
- Decide explicitly between preserving order (stop at the first failure) and throughput (skip and dead-letter).
- Monitor the outbox size and the age of the oldest unpublished message. It's your early warning for broker trouble.

---

## Conclusion

The outbox pattern is a small amount of code that replaces "hope the broker is up" with "the database remembers until the broker is up". It moves a distributed-systems problem back into the one place where transactions still work.

Together with the idempotent consumer from the previous post, it gives you the closest thing to exactly-once that exists: messages that never get lost, and duplicates that never do damage.

---

## Further Reading

- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), microservices.io
- [Debezium Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)
- [Background tasks with hosted services in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/host/hosted-services), Microsoft Learn
- [Exactly-Once Delivery Is a Lie](/posts/exactly-once-delivery-is-a-lie/), the previous post on idempotent consumers

## Practical Next Steps

1. Search your codebase for `SaveChangesAsync` followed by a publish or a send. Each one is a dual write.
2. Pick the most important one and move its publish into an outbox table.
3. Add a dashboard panel for "unpublished outbox rows" and "age of oldest unpublished row".
4. Kill the publisher in the middle of a batch and check that consumers handle the republished messages.
