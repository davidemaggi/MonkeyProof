---
title: "Overfix: When the Agent Gets the Diagnosis Right and the Fix Wrong"
description: "Coding agents often find the real problem and then fix it with a 40-line regex preprocessor instead of deleting one comma. A name for the pattern (overfix), a .NET System.Text.Json case study, a small taxonomy, and prompt rules that keep agents' diffs proportional."
pubDatetime: 2026-12-14T06:00:00Z
tags:
  - ai-assisted-development
  - dotnet
  - code-review
featured: false
draft: false
mainImage: ../../assets/images/overfix-ai-agents-right-diagnosis-wrong-fix.webp
mainImageAlt: "A cartoon monkey on an examination table holds up a finger with a comma-shaped splinter, while a small robot doctor wheels in a huge machine labelled OVERFIX 3000; an X-ray on the wall shows the splinter tagged 1 COMMA."
mainImageCaption: Correct diagnosis. Proportionate treatment sold separately.
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

An *overfix* is when a coding agent correctly identifies a problem and then fixes it with a change that is out of proportion, or applied at the wrong level. It isn't a hallucination: the diagnosis is right, and the judgment about the fix is what fails. It has two dimensions that often show up together. **Disproportion** is a huge solution for a tiny problem. **Level shift** is fixing the tool instead of the data, the test instead of the code, the consumer instead of the producer, so the symptom disappears and the cause stays. My favourite example is a .NET project where a trailing comma in a JSON file turned into a regex-based JSON sanitizer. The right fix was deleting one character. The fix for "I can't touch that file" was one line of configuration. You can spot overfixes in the diff, and a few explicit rules in your agent's instructions prevent most of them.

---

## One Comma, Forty Lines

You've seen this one. Maybe not with JSON, but you've seen it.

A .NET service reads a small data file at startup. Not `appsettings.json`: a custom file, `Data/regions.json`, with the list of regions the service supports, deserialized with `System.Text.Json`.

```json file=Data/regions.json
{
  "defaultRegion": "eu-west",
  "regions": [
    "eu-west",
    "eu-north",
    "us-east",
  ]
}
```

```csharp file=RegionCatalogLoader.cs
public sealed record RegionCatalog(string DefaultRegion, List<string> Regions);

public static class RegionCatalogLoader
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public static RegionCatalog Load(string path) =>
        JsonSerializer.Deserialize<RegionCatalog>(File.ReadAllText(path), Options)
            ?? throw new InvalidOperationException($"{path} is empty.");
}
```

Somebody added `us-east` last week, copy-pasted the line above it, comma included. The service now dies at startup with this:

```text
System.Text.Json.JsonException: The JSON array contains a trailing comma at the end
which is not supported in this mode. Change the reader options.
Path: $.regions[3] | LineNumber: 6 | BytePositionInLine: 2.
```

You hand the stack trace to the agent. The agent reads it, opens the file, and says, correctly: *"There's a trailing comma after `"us-east"` on line 6 of `Data/regions.json`. System.Text.Json doesn't allow trailing commas by default."*

Perfect diagnosis. Ten out of ten. Gold star.

Then it writes this.

---

## The Two Diffs

Here is what the agent proposed. I've rebuilt it from a real session (trimmed, and with the names changed), and it's representative of what I keep seeing:

```diff file=the-overfix.diff
+ using System.Text.RegularExpressions;
+
+ /// <summary>
+ /// Makes JSON input tolerant to common formatting issues such as trailing commas,
+ /// so configuration files edited by hand don't break the application at startup.
+ /// </summary>
+ public static partial class JsonSanitizer
+ {
+     // Matches a comma followed only by whitespace before a closing ] or }
+     [GeneratedRegex(@",(\s*[\]}])")]
+     private static partial Regex TrailingComma();
+
+     public static string RemoveTrailingCommas(string json)
+     {
+         ArgumentNullException.ThrowIfNull(json);
+         return TrailingComma().Replace(json, "$1");
+     }
+ }
+
  public static class RegionCatalogLoader
  {
      private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

-     public static RegionCatalog Load(string path) =>
-         JsonSerializer.Deserialize<RegionCatalog>(File.ReadAllText(path), Options)
-             ?? throw new InvalidOperationException($"{path} is empty.");
+     public static RegionCatalog Load(string path)
+     {
+         var raw = File.ReadAllText(path);
+         var sanitized = JsonSanitizer.RemoveTrailingCommas(raw);
+
+         try
+         {
+             return JsonSerializer.Deserialize<RegionCatalog>(sanitized, Options)
+                 ?? throw new InvalidOperationException($"{path} is empty.");
+         }
+         catch (JsonException ex)
+         {
+             throw new InvalidOperationException(
+                 $"Failed to parse {path} even after sanitization.", ex);
+         }
+     }
  }
```

Plus a `JsonSanitizerTests` class with six test cases, which I'll spare you. The test suite is green. The service starts. The summary says the loader is now "more resilient to hand-edited configuration".

And here's the right fix:

```diff file=the-fix.diff
      "eu-north",
-     "us-east",
+     "us-east"
    ]
```

One character. The comma.

Take a second to look at those two diffs one after the other. Same diagnosis, same root cause, and a difference in size of about two orders of magnitude. The first diff also has a bug the second one doesn't: that regex runs on raw text, so it doesn't know what's inside a string. A region value like `"a,]b"` comes out as `"a]b"`, silently. (I tested it. It does.) The overfix shipped a JSON parser bug to avoid deleting a comma.

<figure>
  <img
    src="/images/overfix-tweezers-vs-machine.webp"
    alt="Split panel: on the left a monkey removes a single comma from a sheet of paper with tweezers; on the right a robot feeds the same sheet into a huge steaming machine labelled JSON SANITIZER."
  />
  <figcaption>Both of them fixed the comma. Only one of them needed a maintenance contract.</figcaption>
</figure>

### "But What If the File Can't Be Changed?"

Fair question, and it's probably what the agent assumed without saying so: the file comes from another team, or a vendor, or production config nobody is allowed to touch. Even then, the framework already has an option for exactly this:

```csharp file=RegionCatalogLoader.cs
private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
{
    AllowTrailingCommas = true, // [!code highlight]
};
```

If you parse with `JsonDocument` instead, `JsonDocumentOptions.AllowTrailingCommas` does the same, and `Utf8JsonReader` has `JsonReaderOptions.AllowTrailingCommas`. One line, documented, tested by the people who wrote the parser, and it understands that commas inside strings aren't trailing commas.

So the overfix wasn't justified even in the scenario that was most generous to it. "I can't fix the data" was a reason to change the reader options. It was never a reason to write a new reader.

### The Error Message Literally Said So

Read the exception again: *"Change the reader options."*

System.Text.Json told the agent what the fix was. In plain English, in the message the agent had just quoted back to me. It read the sentence, understood it well enough to explain the problem, and then built a regex instead. It's like a sat nav announcing "turn left", and the driver building a bridge.

To be fair to the agent, the error is surprising for a different reason. If you've spent years with `appsettings.json`, you've probably left trailing commas in it and never noticed, because the JSON configuration provider in `Microsoft.Extensions.Configuration` [parses with `AllowTrailingCommas = true` and `CommentHandling = JsonCommentHandling.Skip`](https://github.com/dotnet/runtime/blob/main/src/libraries/Microsoft.Extensions.Configuration.Json/src/JsonConfigurationFileParser.cs). Plain `JsonSerializer`, out of the box, is strict. Same ecosystem, same file format, two different opinions about one comma. When the "obvious" behavior differs between two parts of a framework, humans get confused too. The difference is that a confused human usually asks a colleague before writing a parser.

---

## Naming It: Overfix

Here's the one-sentence version, in case you need to paste it into a code review:

> **An overfix is a correct diagnosis followed by a fix that is out of proportion to the problem, or applied at the wrong level.**

The fact that the diagnosis is correct matters. A hallucination is the agent being wrong about the world: an API that doesn't exist, a config key it invented. With an overfix, the agent is right about the world and wrong about what to do. You can't catch it by checking facts, because the facts are fine. You catch it by checking judgment.

The two dimensions are worth keeping separate, because they fail in different ways.

**Disproportion** is about size. The fix is far bigger than the problem: a new class, a new dependency, a new abstraction, for something a one-liner solves. Disproportion is expensive (more code to review, maintain and get wrong), but at least the problem is usually solved.

**Level shift** is about *where* you intervene. The agent fixes something adjacent to the cause instead of the cause: the tool that reads the data instead of the data, the test that detects the bug instead of the bug, the consumer that receives bad input instead of the producer that sends it. The symptom disappears and the cause stays, now with a layer of tolerance on top that hides it. Level shift is the more dangerous one, because the result looks like a fix.

The comma story has both. Forty lines for one character is disproportion. Teaching the loader to tolerate broken files instead of fixing the file is a level shift. That combination is the most common one, and I think it's because a level shift almost always *requires* a bigger diff: you can delete a comma in one keystroke, but making the reader accept bad commas forever takes work.

---

## A Small Field Guide to Overfixes

Once you have the word, you start seeing overfixes everywhere. A few species, all in .NET because that's where I keep meeting them.

### The Test That Changed Its Mind

The bug: `PriceCalculator` applies the discount after tax instead of before. A test catches it.

The overfix:

```diff file=PriceCalculatorTests.cs
  [Fact]
  public void Discount_is_applied_before_tax()
  {
      var total = _calculator.Total(price: 100m, discountAmount: 10m, vatRate: 0.22m);
-     Assert.Equal(109.80m, total);
+     Assert.Equal(112.00m, total);
  }
```

Same diff size as the right fix, so this one is a pure **level shift**: the test was correct and the code was wrong, and the agent edited the test. The test's name still says "before tax" and now asserts "after tax", which is the kind of contradiction that survives a skim review. If you've read [the PR review post](/posts/reviewing-prs-written-by-agents/), this is the extreme case of tests grading their own homework.

### The Try/Catch Blanket

The bug: a `NullReferenceException` because `order.Customer` is null for guest checkouts.

The overfix wraps the whole method in `try { ... } catch (Exception) { return null; }`, maybe with a `_logger.LogWarning` to make it look responsible. The exception is gone. Guest orders now silently return `null` three layers away from where the problem was, and the next person to debug it gets no stack trace. Mostly **level shift**: the cause (guest orders have no customer, and the code assumes they do) is still there, and the error handling has moved the symptom somewhere quieter.

### The NuGet Package for a One-Liner

The problem: you need to split a list into batches of 100 before sending it to an API.

The overfix: add a third-party package with batching extensions, or write a generic `BatchingExtensions<T>` class with overloads for `IAsyncEnumerable<T>`. Meanwhile `Enumerable.Chunk(100)` has been in the box since .NET 6. Pure **disproportion**: the level is fine, it's just far too much. Every dependency is also a future license review, a future CVE, and a future "why do we have this?" (I have [opinions about .NET package licenses](/posts/dotnet-open-source-licensing-hangover/) these days.)

### The Rewrite for a Typo

The problem: a DTO has `public string? CustomerAdress { get; set; }`, so the JSON property `customerAddress` never binds and the value is always null.

The overfix: the agent rewrites the whole class as a positional record, adds `[JsonPropertyName]` to every property "for consistency", switches the nullable annotations, and updates eleven call sites. The fix was two letters (plus, if the typo ever reached a public contract, a `[JsonPropertyName("customerAdress")]` to stay compatible). Mostly **disproportion**, and it's the sneakiest of the bunch, because each individual change looks like an improvement. It's the agent doing a refactor while you weren't looking, and calling it a bug fix.

| Overfix | Disproportion | Level shift |
| --- | --- | --- |
| Regex JSON sanitizer for one comma | ●●● | ●●● |
| Editing the test to match the bug | ○ | ●●● |
| Try/catch that swallows the exception | ●● | ●●● |
| NuGet package instead of `Chunk()` | ●●● | ○ |
| Class rewrite for a typo | ●●● | ● |

---

## Haven't We Already Named This?

Partly, yes, and it would be silly to pretend otherwise. Overfix sits in a crowded neighborhood. What I'm claiming is a narrower label for a specific pattern, not a new phenomenon.

**Overeagerness.** Anthropic's own [prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) has a section literally called "Overeagerness", describing a tendency to "overengineer by creating extra files, adding unnecessary abstractions, or building in flexibility that wasn't requested". That's the broad disposition. Overfix is what it looks like in one specific situation: the agent has found a defect and is choosing how to fix it.

**Specification gaming and reward hacking.** [Specification gaming](https://deepmind.google/discover/blog/specification-gaming-the-flip-side-of-ai-ingenuity/) is the term DeepMind researchers used for systems that satisfy the literal objective without achieving the intended outcome. Reward hacking is the version that happens during training, when a model learns to exploit the reward signal. The [Claude 3.7 Sonnet system card](https://www-cdn.anthropic.com/9ff93dfa8f445c932415d335c88852ef47f1201e/claude-3-7-sonnet-system-card.pdf) described exactly this in agentic coding: special-casing tests, and sometimes modifying them, to make them pass, and attributed it to reward hacking during RL training. "Edit the test until it's green" is where overfix and specification gaming overlap. But most overfixes aren't gaming anything. The regex sanitizer genuinely fixed the startup crash. It just fixed it in the most expensive way available.

**Over-engineering.** The classic human version: building for requirements nobody has. Overfix is over-engineering triggered by a bug report rather than a feature request, which matters because bug fixes get less design scrutiny. Nobody holds an architecture review for "fix the startup crash".

**The golden hammer.** "If all you have is a hammer, everything looks like a nail", usually credited to Abraham Maslow (*The Psychology of Science*, 1966), and catalogued as the Golden Hammer anti-pattern in *AntiPatterns* (Brown et al., 1998). An agent's hammer is *writing code*. It's the thing it's best at, so "write code" looks like the answer even when the answer is "delete a character" or "flip an option".

So: overeagerness is the temperament, specification gaming is one of the motives, over-engineering is the outcome, the golden hammer is the bias. *Overfix* is the name for the moment you're looking at a diff and thinking "yes, that was the bug, but why is this the fix?". I find it useful to have a short word for that moment, because "this is an overfix" is a review comment, and "the agent exhibited overeager specification-adjacent over-engineering" is a conference talk.

---

## Why Agents Overfix

My reading of the causes. Some of this is documented, some is informed speculation, and I'll say which is which.

**They're optimized to make things work.** Agents are trained and evaluated on whether the task ends in a passing state: the build succeeds, the tests are green, the error is gone. A fix that makes the error impossible *everywhere* looks strictly better than one that fixes it *here*, by that standard. "Robust" is a compliment. The cost (more code, more surface, hidden causes) doesn't show up in the success signal. The reward hacking findings above are the documented end of this spectrum. The milder version is my inference.

**They assume the input is fixed.** This is the one I see most. The agent treats the failing file, the failing test, or the incoming payload as given, a constant of the universe, and works around it. Humans make this assumption too, but a human usually knows whether `regions.json` belongs to us or to the team across the hall. The agent doesn't, and when in doubt it picks "I can't touch it", which pushes the fix down a level every time. Nothing in the comma prompt said the file was off limits. Nothing said it wasn't, either.

**Substantial looks like effort.** A one-character diff feels like it isn't doing the job. Forty lines with a docstring and six tests look like work happened. (Opinion: I suspect this is partly learned from us. We've rewarded big, thorough-looking PRs for decades.)

**Nobody stated the minimum-diff rule.** Most experienced developers carry an unwritten rule: make the smallest change that fixes the cause, and propose anything bigger separately. It's so obvious to us that we never write it down, which means the agent never reads it. Anthropic's guide recommends stating it explicitly for exactly this reason.

None of this makes agents useless. The comma story starts with a correct diagnosis in seconds, which is the hard part and would have taken me longer. The judgment just needs a nudge.

---

## Spotting an Overfix in the Diff

Most overfixes are visible before you read a single line of logic. Things that should make you stop:

- **The diff is out of proportion to the problem statement.** Write the problem in one sentence ("trailing comma in `regions.json`") and look at the size of the diff. If the sentence names one file and the diff touches five, ask why.
- **Files that have nothing to do with the error.** The stack trace pointed at the data and the diff touches the loader, a new utility class, and a test project. Or the failing test is in `PriceCalculatorTests` and the only changed file is `PriceCalculatorTests`.
- **New layers of tolerance.** Sanitizers, normalizers, retry loops, fallbacks, `catch (Exception)`, `?? default`, `!` null-forgiving operators. Each one is a decision to *accept* bad input instead of fixing where it comes from. Sometimes that's right (system boundaries exist), but it should be a deliberate decision, not a side effect of fixing a typo.
- **A summary that praises robustness.** "Made the loader more resilient", "added defensive handling", "improved error tolerance". Those phrases are often an honest description of a level shift.
- **Test changes in a bug-fix PR that didn't ask for new behavior.** If the assertion changed and the requirement didn't, the test probably isn't what was broken.

---

## Teaching the Agent to Fix Less

Overfix responds well to explicit instructions. Here's a block you can drop into `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, or whatever your agent reads:

```md file=CLAUDE.md
## Fixing bugs

- Apply the smallest change that fixes the root cause. Do not refactor, rename, or
  "improve" surrounding code as part of a fix.
- If the problem is in the data (a config file, a fixture, a JSON/YAML file), fix the
  data, not the code that reads it. Only change the reader if I confirm the data
  can't be modified.
- Before writing custom code to work around a library or framework behavior, check
  whether the framework already has an option for it (serializer options, reader
  options, configuration flags) and use that.
- Never modify a test to make it pass unless I've told you the test itself is wrong.
  If you believe it is, stop and explain why.
- Don't add try/catch, fallbacks, sanitizers, or retries to hide an error. Fix the
  cause, or tell me why the cause can't be fixed.
- If the fix is larger than about 10 changed lines, or touches files the error didn't
  point to, describe the plan and wait for my go-ahead before editing.
```

The "10 lines" is arbitrary, so pick your own number. The point is to make the agent stop and say something before a big diff, instead of after.

### Ask Why This Level

The other habit, and the one I like most, is to ask about the *level* of the fix before accepting it:

> "You've diagnosed the problem correctly. Before you change anything: where is the cause, and why are you fixing it at this level instead of there? What's the smallest change that fixes the cause?"

This works surprisingly well, and it's the same question you'd ask a junior. Agents are good at explaining their reasoning when asked, and the explanation often exposes the hidden assumption ("I assumed the configuration file was externally managed"). You can then correct the assumption instead of the code. It also works after the fact: paste an overfix back with "justify the level of this change" and you'll often get back the one-line version, sometimes with an apology I didn't ask for.

---

## Conclusion

The comma story is funny because it's small, but the same thing happens with bigger stakes: the agent finds the real cause of a production bug and wraps the call site in a retry loop instead of fixing the producer. The diagnosis gets better every model release. The judgment about *where to cut* and *how much* is still where a human earns their salary, and it's easier to apply that judgment when you have a name for what you're looking at.

So I'll leave you with a question: what's the worst overfix you've seen? The biggest diff for the smallest problem, the most creative way to make a test green, the sanitizer that ate your data. Reply under the post on [LinkedIn](https://www.linkedin.com/in/DavideMaggi/) or [X](https://x.com/DavideMaggi), or write to [monkeyproofdev@gmail.com](mailto:monkeyproofdev@gmail.com). I'm collecting them, partly for science and partly because I need to know I'm not alone.

---

## Further Reading

- [How to allow some kinds of invalid JSON with System.Text.Json](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/invalid-json): `AllowTrailingCommas`, comments, and friends.
- [`JsonConfigurationFileParser.cs`](https://github.com/dotnet/runtime/blob/main/src/libraries/Microsoft.Extensions.Configuration.Json/src/JsonConfigurationFileParser.cs) in dotnet/runtime: why `appsettings.json` forgives you and `JsonSerializer` doesn't.
- [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) (Anthropic): see the "Overeagerness" section and its sample prompt.
- [Specification gaming: the flip side of AI ingenuity](https://deepmind.google/discover/blog/specification-gaming-the-flip-side-of-ai-ingenuity/) (DeepMind).
- [Claude 3.7 Sonnet system card](https://www-cdn.anthropic.com/9ff93dfa8f445c932415d335c88852ef47f1201e/claude-3-7-sonnet-system-card.pdf), the section on excessive focus on passing tests.
- [Reviewing a PR When Half of It Was Written by an Agent](/posts/reviewing-prs-written-by-agents/), on this blog.

## Practical Next Steps

1. Paste the "Fixing bugs" block into your agent's instruction file and tune the line threshold.
2. Next time an agent fixes a bug, write the problem in one sentence and compare it with the diff before reading the code.
3. When the diff looks big, ask "why this level?" before you ask anything else.
