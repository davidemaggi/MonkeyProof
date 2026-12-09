---
title: "Exactly-Once Delivery Is a Lie (and Your Consumers Should Know It)"
description: "Why no message broker can deliver a message exactly once to your code, what Kafka's exactly-once semantics and Azure Service Bus duplicate detection actually guarantee, and how to build idempotent consumers in .NET with EF Core so duplicates stop being a problem."
pubDatetime: 2026-12-15T06:00:00Z
tags:
  - dotnet
  - messaging
  - distributed-systems
  - software-architecture
featured: false
draft: false
mainImage: ../../assets/images/exactly-once-delivery-is-a-lie.webp
mainImageAlt: "A monkey magician under an EXACTLY ONCE banner pulls the same envelope out of a top hat again and again, while a pile of identical envelopes grows on stage and an audience of small robots looks unimpressed."
mainImageCaption: "For his next trick, the broker will deliver this message again. And again."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

Every message broker gives you one of two deals: at-most-once (you might lose messages) or at-least-once (you might get them twice). "Exactly-once delivery" to your code, across a network, with side effects, isn't on the menu. The features with "exactly-once" in the name are real, but they're narrower than the marketing: Kafka's covers reads and writes *inside Kafka*, Azure Service Bus duplicate detection drops duplicate *sends* within a time window. Neither stops your handler from charging a credit card twice. What you can build is exactly-once *processing*: at-least-once delivery plus an idempotent consumer. In .NET that usually means recording the message ID in the same database transaction as the business change. It's boring, it's a few lines of code, and it works.

---

## The Bug That Shows Up on Day 90

Every team building with messages goes through the same arc. Week one: the queue works, everything is fast, we should have done this years ago. Month three: a customer gets two confirmation emails. Then an invoice is created twice. Then someone's loyalty points double, and that customer, curiously, doesn't complain.

My favourite version involved a welcome email. New user signs up, a `UserRegistered` message goes on Azure Service Bus, a consumer builds a nice HTML email with a personalised PDF guide attached and sends it. Most days the PDF took a few seconds. On busy days it took more than a minute, which happened to be the queue's lock duration. The lock expired, the broker assumed the consumer was dead, and handed the message to another instance. Which also generated the PDF. Slowly. Some users got the same welcome email three times, and one of them replied: "Thanks, I've never felt so welcome." We spent two days collecting evidence that Service Bus was broken, and five minutes reading the documentation of the lock duration.

The first reaction is always the same: "the broker is broken, it delivered the message twice". It isn't broken. It's doing exactly what it promised, and the promise was always "at least once".

---

## Why Exactly-Once Delivery Can't Exist

Picture the simplest possible flow. The broker hands your consumer a message. Your consumer processes it: writes to the database, calls an API, sends an email. Then it tells the broker "done" (an *ack*), and the broker deletes the message.

Now pull the plug at different moments:

| Crash happens | What the broker knows | What happens next |
| --- | --- | --- |
| Before processing | No ack | Redelivers. Fine. |
| After processing, before the ack | No ack | Redelivers. **Processed twice.** |
| After the ack, before processing | Acked | Message is gone. **Lost.** |

You get to choose the order of "process" and "ack", and that's all you get to choose. Ack first, and a crash loses the message: at-most-once. Process first, and a crash duplicates it: at-least-once. There's no third order. The ack and your side effects live in different systems, and no network call can update two systems atomically. It's the [Two Generals' Problem](https://en.wikipedia.org/wiki/Two_Generals%27_Problem) wearing a hoodie.

And the crash doesn't have to be a crash. Lock timeouts, a consumer that takes too long and loses its lease, a rebalance in a Kafka consumer group, a network blip on the ack: all of them produce the same "processed but not acked" state. In a busy system this isn't an edge case. It's Tuesday.

Most of us pick at-least-once, because a duplicate is usually fixable and a lost order usually isn't.

---

## So What Are All These "Exactly-Once" Features?

They exist, they're useful, and they guarantee less than people assume.

### Kafka's Exactly-Once Semantics

Kafka has idempotent producers and transactions. Together they let a "consume from topic A, transform, produce to topic B" pipeline commit its output messages and its consumer offsets atomically. If the app crashes halfway, the transaction aborts and consumers reading with `isolation.level=read_committed` never see the partial output. Confluent's [own explanation](https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/) is worth reading.

The fine print: it works *inside Kafka*. The moment your handler writes to PostgreSQL, calls Stripe, or sends an email, those side effects aren't part of the Kafka transaction. If the transaction aborts after the email went out, the email stays sent. Kafka is exactly-once with Kafka, the way I'm very punctual with myself.

### Azure Service Bus Duplicate Detection

Service Bus can [remember the `MessageId`](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection) of every message sent to a queue or topic during a time window (10 minutes by default, configurable from 20 seconds to 7 days, Standard and Premium tiers only). A second send with the same ID is accepted and silently dropped.

That solves a real problem: the *producer* that retried a send because it didn't get the confirmation. It does nothing for the *consumer* side. If your handler processes a message and then loses its lock before completing it, Service Bus redelivers it, duplicate detection or not. Also note that it only works if you set a meaningful `MessageId` yourself, tied to the business operation (`order-12345-payment`), not a fresh GUID on every retry. A new GUID per retry makes every duplicate look unique, and the feature quietly does nothing.

### RabbitMQ

RabbitMQ doesn't pretend. With manual acks you get at-least-once, and redelivered messages come with a `redelivered` flag set. Useful as a hint, not as a guarantee: a message delivered for the first time to your consumer can still be a business duplicate if the producer published it twice.

---

## Exactly-Once Processing: The Idempotent Consumer

If delivery is at-least-once, the fix goes in the consumer: processing the same message twice must have the same effect as processing it once. That property is *idempotency*, and it's the actual thing people want when they say "exactly-once".

Some operations are naturally idempotent. "Set the order status to Shipped" can run ten times with the same result. "Add 10 points to the balance" can't. You can often reshape the second into the first ("set the points from *this* purchase to 10"), and when you can, do it. When you can't, you need the consumer to remember what it already did.

The pattern: store the IDs of processed messages in the same database as your business data, and write the ID **in the same transaction** as the business change. Either both commit or neither does. Here it is with EF Core:

```csharp file=ProcessedMessage.cs
public sealed class ProcessedMessage
{
    public required string MessageId { get; init; }
    public required string Consumer { get; init; }
    public DateTimeOffset ProcessedAt { get; init; } = DateTimeOffset.UtcNow;
}

// In OnModelCreating:
// modelBuilder.Entity<ProcessedMessage>().HasKey(m => new { m.MessageId, m.Consumer });
```

```csharp file=OrderPaidHandler.cs
public sealed class OrderPaidHandler(ShopDbContext db, ILogger<OrderPaidHandler> logger)
{
    private const string ConsumerName = nameof(OrderPaidHandler);

    public async Task HandleAsync(OrderPaid message, string messageId, CancellationToken ct)
    {
        var alreadyDone = await db.ProcessedMessages
            .AnyAsync(m => m.MessageId == messageId && m.Consumer == ConsumerName, ct);
        if (alreadyDone)
        {
            logger.LogInformation("Skipping duplicate {MessageId}", messageId);
            return; // ack it: the work is already done
        }

        var order = await db.Orders.SingleAsync(o => o.Id == message.OrderId, ct);
        order.MarkPaid(message.PaidAt);
        db.LoyaltyEntries.Add(LoyaltyEntry.ForPurchase(order));

        db.ProcessedMessages.Add(new ProcessedMessage { MessageId = messageId, Consumer = ConsumerName });

        try
        {
            // One SaveChanges = one transaction: business change and message ID together.
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another instance may have processed the same message at the same moment and won.
            if (!await IsDuplicateAsync(messageId, ct)) throw;
            logger.LogInformation("Concurrent duplicate {MessageId}", messageId);
        }
    }

    private Task<bool> IsDuplicateAsync(string messageId, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        return db.ProcessedMessages
            .AnyAsync(m => m.MessageId == messageId && m.Consumer == ConsumerName, ct);
    }
}
```

A few details that matter more than they look:

- **The `AnyAsync` check is an optimization, the primary key is the guarantee.** Two instances can both pass the check at the same moment. Only one can insert the row; the other gets a key violation, its whole transaction rolls back (including the loyalty points), and it can safely ack.
- **The key includes the consumer name.** The same event is often handled by several consumers in the same database. If they share a table, each one needs its own "I did this" row.
- **Which ID?** Use an ID that identifies the *business* message, set by the producer, not the broker's delivery ID. A producer that publishes the same event twice should produce the same ID twice.
- **Clean up eventually.** The table grows forever if you let it. Keep IDs at least as long as a duplicate could realistically arrive (think retries, dead-letter replays, manual reprocessing), then delete old rows with a scheduled job. How long is "realistically" depends on your system; err on the long side.

<figure>
  <img
    src="/images/idempotent-consumer-monkey.webp"
    alt="A monkey postman holds out a letter at a door with an ALREADY GOT IT sign, while the identical letter already lies on the doormat and a robot waves politely from the window."
  />
  <figcaption>An idempotent consumer: polite, firm, and not opening the door twice.</figcaption>
</figure>

### What About Side Effects Outside the Database?

The transaction trick works because the business data and the processed IDs live in the same database. An email or an HTTP call to a payment provider can't join that transaction. Options, from best to least bad:

- **Pass an idempotency key downstream.** Many payment APIs accept one (Stripe calls it exactly that, `Idempotency-Key`). Derive it from the message ID, and the provider deduplicates for you.
- **Turn the side effect into a message.** Record "send confirmation email for order 123" in your database inside the transaction, and let a separate process send it. That's the outbox pattern, and it's the subject of the next post.
- **Accept it.** A duplicate "your order shipped" email is embarrassing, not a disaster. Not every side effect deserves engineering effort. Duplicate payments do.

---

## What About MassTransit, NServiceBus, Wolverine?

The big .NET messaging libraries ship this pattern so you don't have to hand-roll it. If you already use one of them, turn the feature on before writing your own table:

- **MassTransit** has the [Consumer Outbox](https://masstransit.massient.com/documentation/patterns/transactional-outbox), an inbox that locks each message by its `MessageId` plus an outbox that holds outgoing messages until the consumer succeeds. With EF Core it's `AddEntityFrameworkOutbox<TDbContext>()` and `UseEntityFrameworkOutbox<TDbContext>(context)` on the endpoint. Heads-up: v9 is commercial, v8 stays on Apache 2.0.
- **NServiceBus** has the [Outbox](https://docs.particular.net/nservicebus/outbox/): `endpointConfiguration.EnableOutbox()`, deduplication by message ID, outgoing messages stored in the same transaction as your business data and dispatched after the commit.
- **Wolverine** has a [durable inbox](https://wolverinefx.net/guide/durability/): `UseDurableInbox()` per listener or `opts.Policies.UseDurableInboxOnAllListeners()`, keyed by the envelope's message ID (or ID plus destination, if one message fans out to several handlers).

Read the docs for what exactly is covered, because "inbox" means slightly different things in each. MassTransit, for example, treats an explicit redelivery as a new attempt with a new `MessageId`, so it won't be deduplicated against the original.

The hand-rolled version above is still worth understanding. When a library's inbox misbehaves at 2 AM, you want to know what it's supposed to be doing.

---

## Lessons Learned

- Brokers deliver at-least-once or at-most-once. Pick at-least-once unless losing messages is genuinely fine.
- "Exactly-once" features are scoped: Kafka's covers Kafka-to-Kafka pipelines, Service Bus duplicate detection covers producer retries within a window. Read the fine print before relying on them.
- Exactly-once *processing* comes from idempotent consumers. Store processed message IDs in the same transaction as the business change, and let a unique key handle races.
- Use business-meaningful message IDs, set by the producer. A fresh GUID per retry defeats every deduplication mechanism downstream.
- For side effects outside your database, pass idempotency keys downstream or move them behind an outbox.

---

## Conclusion

"Exactly-once delivery" is a promise about the network, and the network doesn't make promises. "Exactly-once processing" is a promise about your code, and that one you can keep. The work moves from the broker to the consumer, which is annoying, but it's also the only place where you know what "doing it twice" actually means.

Test it on purpose: kill a consumer between the database commit and the ack, and watch what happens on redelivery. If the answer is "nothing", you're done.

---

## Further Reading

- [Exactly-Once Semantics Are Possible: Here's How Kafka Does It](https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/), Confluent
- [Duplicate detection in Azure Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection), Microsoft Learn
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms), RabbitMQ
- [Idempotent Consumer pattern](https://microservices.io/patterns/communication-style/idempotent-consumer.html), microservices.io

## Practical Next Steps

1. List every consumer in your system and write next to each one what happens if it processes the same message twice.
2. For the ones where the answer is "something bad", add a processed-messages table and write the ID in the same transaction.
3. Check whether your producers set stable, business-meaningful message IDs.
4. Add a test that delivers the same message twice and asserts the state is the same as after one delivery.
