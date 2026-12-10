---
title: "Don't RAG What You Can Cache (and Don't Cache What You Should RAG)"
description: "CAG vs RAG without the vendor pitch: how cache-augmented generation and retrieval-augmented generation work, where each one breaks, which use cases fit, and how to layer a cached base context on top of a RAG pipeline in Python with prompt caching on Claude, OpenAI, and Gemini."
pubDatetime: 2026-12-10T20:00:00Z
tags:
  - software-architecture
  - ai-assisted-development
  - python
  - llm
featured: false
draft: false
mainImage: ../../assets/images/cag-vs-rag.webp
mainImageAlt: "A cartoon monkey in an orange hoodie fishing from a wooden dock into a sea of floating paper documents marked by a buoy labelled RAG, with an open lunchbox of bananas and index cards beside it under a sign labelled CACHE."
mainImageCaption: Pack a lunch for what you always need. Fish for the rest.
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

RAG (retrieval-augmented generation) searches your documents at question time and pastes the best chunks into the prompt. CAG (cache-augmented generation) skips the search: it loads the whole knowledge base into the context once and reuses the cached computation for every question. CAG is simpler and never "misses" a document, but it only works when the knowledge fits in the context window, changes rarely, and everyone is allowed to see all of it. RAG scales to anything and respects permissions, but every answer is only as good as the retriever. In practice the best setup is often both: a small, stable *base context* cached at the front of every prompt, and RAG for the long tail behind it. The rule that makes it cheap: stable stuff first, variable stuff last, and watch your cache hit rate like it's your error budget.

---

## Forty Pages and a Vector Database

Picture a team that has built a beautiful RAG pipeline. Chunker, embedding model, vector database, reranker, a Grafana dashboard for retrieval latency. Then someone asks how big the knowledge base is and the answer is "about forty pages". Forty pages fit in a single prompt with room to spare. They built a library card catalogue for a bookshelf.

The opposite happens too, and it's closer to home. In my current team we run a classic RAG over our documentation, and the documentation is big. Far too big to stuff into any context window, so CAG alone was never an option. But reading the answers, I kept noticing the same failure: the model would retrieve the right *specific* paragraph and still get the answer subtly wrong, because it didn't know the handful of concepts that paragraph assumed. The glossary. The core domain model. The "everybody here knows that" stuff that no chunk ever repeats because a human reader learns it in their first week.

So I added a layer underneath the RAG: a base context that's always there, with those foundational concepts, and retrieval on top for everything else. Internally I've been calling it Context-Augmented Retrieval (not to be confused with Anthropic's [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval), which is a different trick for improving the chunks themselves; naming things remains the hardest problem in computer science). That's all I'll say about my team. The pattern is general, and we'll get back to it after a look at the two contenders on their own.

---

## RAG in 90 Seconds

Retrieval-augmented generation has three steps, and the name tells you two of them.

1. **Index (offline).** Split your documents into *chunks* (a few hundred tokens each), turn each chunk into an *embedding* (a vector of numbers that captures its meaning), and store the vectors in a vector database. Often you also keep a keyword index like BM25, because embeddings are bad at exact matches such as error codes and product names.
2. **Retrieve (per question).** Embed the question, find the *top-k* closest chunks, maybe rerank them with a second model.
3. **Generate.** Paste those chunks into the prompt next to the question and let the model answer.

The model never sees your whole knowledge base, only whatever the retriever decided was relevant. That's why RAG scales to millions of documents, and also why it can fail on a question whose answer is sitting right there in the index.

---

## CAG in 90 Seconds

Cache-augmented generation got its name from a December 2024 paper with a subtle title: ["Don't Do RAG: When Cache-Augmented Generation is All You Need for Knowledge Tasks"](https://arxiv.org/abs/2412.15605) (Chan, Chen, Cheng, Huang, accepted at the Web Conference 2025). The idea: if your knowledge base is small enough, load all of it into the model's context *ahead of time*, compute the model's internal state for it once (the *KV cache*, the attention keys and values for every token), and reuse that state for every question. No retrieval step, no retrieval errors, less latency.

The paper works with self-hosted models where you can hold on to the KV cache yourself. If you use a hosted API, you get the same effect through *prompt caching*: the provider caches the processed prefix of your prompt, and every later request that starts with the identical prefix reuses it, faster and much cheaper. Every major provider has it now:

- Anthropic (Claude): you mark the cacheable part with `cache_control`, or set it once at the top level and let the API place the breakpoint. Cache reads cost a fraction of the base input price (10% on most models, 5% on Opus 5.5 and Sonnet 5.5). Writes cost 1.25× for the default 5-minute TTL or 2× for the 1-hour TTL, and every hit refreshes the timer ([docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)).
- OpenAI: caching is automatic on supported models once the prefix passes the minimum length (1,024 tokens on GPT-5.6 and later), with cached reads billed at a steep discount ([docs](https://developers.openai.com/api/docs/guides/prompt-caching)).
- Google (Gemini): implicit caching is on by default for matching prefixes, and on Gemini 3 and 2.5 you can also create explicit caches with a TTL and reference them by name ([docs](https://aistudio.google.com/docs/caching)).

With context windows at 1M tokens on the current Claude models, "small enough" now covers a lot of knowledge bases. Anthropic's own guidance, back when the limit was 200k, was blunt: under about 200,000 tokens (roughly 500 pages), [skip RAG and put the whole thing in the prompt](https://www.anthropic.com/news/contextual-retrieval).

So CAG on an API is mostly "a really long system prompt, cached". That sounds less impressive than a paper title, but it's the version you can ship on Monday.

---

## Where RAG Hurts

**The retriever is a single point of failure.** If the right chunk isn't in the top-k, the model can't use it. It will answer anyway, confidently, from whatever it did get. My bet is that a good share of "the AI hallucinated" bugs in RAG systems are retrieval bugs wearing a hallucination costume.

**Chunking destroys context.** A chunk that says "the limit was raised to 50 in the last release" is useless without knowing which limit and which product. The surrounding document knew; the chunk forgot. Anthropic's Contextual Retrieval exists precisely for this: prepend a short explanation to each chunk before indexing. In their benchmark, contextual embeddings plus contextual BM25 cut top-20 retrieval failures by 49%, and 67% with reranking on top. Great numbers, and also a confession of how much the plain version was missing.

**Questions that need the whole picture.** "Which of our services still use the legacy auth flow?" isn't answered by the five most similar chunks. Aggregation, comparison, and "list all the X" questions are where top-k quietly fails.

**It's a system to run.** Ingestion jobs, re-embedding when you change model, index freshness, chunk size tuning, a vector database with its own on-call rota. None of it is hard, all of it is work.

---

## Where CAG Hurts

**The context window is a hard ceiling.** 1M tokens is a lot of tokens and still not your Confluence. Once the corpus outgrows the window, CAG is off the table, however much you like it.

**Change invalidates the cache.** Prompt caching works on exact prefixes. Change one character in the cached block and every request pays full price again until the cache warms up. A knowledge base edited fifty times a day turns CAG into "expensive uncached prompts with extra steps".

**Everyone sees everything.** A cached context is one blob. If user A may see document X and user B may not, you can't put X in a shared cache. Per-tenant caches work but multiply your cache writes; per-user permissions over a large corpus are RAG territory.

**Long contexts aren't read evenly.** The ["Lost in the Middle"](https://arxiv.org/abs/2307.03172) paper (Liu et al., TACL 2023) showed models using information at the start and end of a long input much better than the middle. Models have improved a lot since 2023, so treat this as "measure it on your data" rather than a law of physics. My opinion: it hasn't gone to zero, and a 900k-token prompt full of mostly irrelevant text is still asking the model to find the needle while you keep adding hay.

**Cheap per token, not free per token.** Cache reads are discounted, not zero. Some quick arithmetic with Sonnet 5.5 list prices ($2 per million input tokens): a 100k-token context costs $0.20 per request uncached, $0.01 per request as a cache read (5% of base), and $0.40 to write once with the 1-hour TTL. At volume that's a fantastic deal. At three requests an hour with a 5-minute TTL, you're mostly paying for cache writes.

---

## Picking One

| Question | Leans CAG | Leans RAG |
| --- | --- | --- |
| How big is the knowledge? | Fits comfortably in the window | Doesn't, or won't next year |
| How often does it change? | Daily or less, in batches | Constantly, document by document |
| Who can see what? | Everyone sees everything (or per-tenant blobs) | Per-user or per-document permissions |
| What do questions look like? | Cross-cutting, "compare", "list all" | Pointed lookups, "what does X say about Y" |
| Traffic shape | Many requests on the same context | Sparse requests across a huge corpus |
| Do you need citations to the source? | Nice to have | Must have, per paragraph |

Some use cases that map cleanly:

- CAG: a product manual or API reference for a support bot, the rules of an internal process, a single contract or codebase module you're asking twenty questions about, an onboarding assistant over the team handbook.
- RAG: the entire company wiki, ticket history, legal documents with per-client access, anything with "search" in the product requirements.
- Both: almost everything real, including the documentation from my intro.

<figure>
  <img
    src="/images/cag-vs-rag-desk-and-library.webp"
    alt="A cartoon monkey librarian at a desk with a small shelf of well-thumbed books labelled CACHE within arm's reach, while behind it a giant library labelled RAG stretches into the distance, accessible only by a wobbly ladder and a card catalogue."
  />
  <figcaption>The books you open every day stay on the desk. The rest of the library can wait for the ladder.</figcaption>
</figure>

---

## Making Them Work Together

The hybrid matches how people actually work: you carry the basics in your head and look up the specifics. Nobody re-reads the glossary before every email (well, almost nobody).

### Pattern 1: Cached Base Context, Retrieved Long Tail

This is the layer I described in the intro. Split your knowledge into two piles:

- **Base context**: the concepts every answer depends on. Glossary, domain model, the main entities and how they relate, policies, naming conventions, "how our system is shaped". Small (tens of thousands of tokens, not hundreds), stable, and safe for every user to see.
- **Long tail**: everything else. Specific procedures, edge cases, release notes, per-team docs. Indexed for RAG as usual.

The base context goes at the front of the prompt and gets cached. The retrieved chunks go *after* it, together with the question. The retriever's job gets easier, too: it no longer has to fetch the glossary entry for every acronym in the question, because the model already knows it.

How to pick what's "base"? My heuristic: if a new hire would need it explained before they could understand a random page of the docs, it's base. If they could look it up when needed, it's long tail. A more data-driven version: log which chunks the retriever returns, and the ones that show up in a large share of answers are telling you they want to live in the base context.

### Pattern 2: Retrieve Once, Then Cache for the Session

Some conversations are about one bounded thing: one customer, one project, one incident. Use retrieval (or plain metadata filtering) once at the start of the session to pull *everything* about that thing, put it in the cached prefix, and let the conversation run against it CAG-style. You get RAG's reach across the corpus and CAG's "the model has read all of it" for the part that matters. This also solves the permissions problem neatly: the session context only contains what this user may see.

### Pattern 3: Route the Question

Not every question needs retrieval. A cheap classifier (a small model like Haiku is ideal for this) can decide whether the base context is enough or whether to go fetch. "What does SLO mean here?" needs nothing. "What was the root cause of last Tuesday's outage?" needs search. Skipping retrieval when it isn't needed saves latency and removes a whole category of irrelevant-chunk noise.

### The Ordering Rule

All three patterns depend on one rule: stable first, variable last. Prompt caches match on prefixes, so anything that changes per request must come after the cached part. With Claude the order is `tools` → `system` → `messages`, and a change anywhere invalidates everything after it. OpenAI's docs say the same thing in different words: instructions, tools, and reference material first, timestamps and user-specific details at the end.

The classic own goal is a system prompt that starts with `Current date and time: 2027-01-19 06:00:03`. Congratulations, you've built a cache that expires every second.

<figure>
  <img
    src="/images/cag-vs-rag-prompt-layout.webp"
    alt="Hand-drawn parchment diagram titled Prompt Layout: boxes for Tools, Instructions, and Base Context inside a padlocked frame labelled Cached, a dashed line marked with scissors, then boxes for Retrieved Docs and Question labelled Every Request. Two small monkeys in the corners hold a key and juggle pages."
  />
  <figcaption>Everything left of the line is paid for once. Everything right of it, every time.</figcaption>
</figure>

---

## The Code

Here's Pattern 1 with the Anthropic Python SDK. `search()` is your existing retriever, whatever it is; the point is where things go in the prompt.

```python file=hybrid_answer.py
import logging

import anthropic

log = logging.getLogger(__name__)
client = anthropic.Anthropic()

# Glossary, domain model, core policies: small, stable, visible to everyone.
with open("base_context.md", encoding="utf-8") as f:
    BASE_CONTEXT = f.read()

INSTRUCTIONS = (
    "You answer questions about our platform. Use <base_context> for core "
    "concepts and <retrieved> documents for specifics. Cite document ids. "
    "If neither contains the answer, say so."
)


def answer(question: str) -> str:
    chunks = search(question, k=8)  # your existing RAG retriever
    retrieved = "\n\n".join(
        f'<doc id="{c.id}" source="{c.source}">\n{c.text}\n</doc>' for c in chunks
    )

    response = client.messages.create(
        model="claude-sonnet-5-5",
        max_tokens=1024,
        system=[
            {"type": "text", "text": INSTRUCTIONS},
            {
                "type": "text",
                "text": f"<base_context>\n{BASE_CONTEXT}\n</base_context>",
                "cache_control": {"type": "ephemeral", "ttl": "1h"},  # [!code highlight]
            },
        ],
        messages=[
            {
                "role": "user",
                "content": f"<retrieved>\n{retrieved}\n</retrieved>\n\n{question}",
            }
        ],
    )

    usage = response.usage
    log.info(
        "cache_read=%s cache_write=%s uncached=%s",
        usage.cache_read_input_tokens,
        usage.cache_creation_input_tokens,
        usage.input_tokens,
    )
    return "".join(block.text for block in response.content if block.type == "text")
```

Three details in there are easy to get wrong:

- The breakpoint sits on the base context block, the last thing that's identical across requests. The retrieved chunks and the question come after it, so they never invalidate the cache.
- The 1-hour TTL costs more to write (2× instead of 1.25×) but survives quiet periods. If your traffic is steady, the 5-minute default refreshes itself on every hit and is cheaper.
- Below the model's minimum cacheable length, the request just runs uncached, with no error. That's why the logging line is there: if `cache_read_input_tokens` is always 0, something in your prefix is changing.

On OpenAI the structure is the same and the caching is automatic. You just keep the order and, optionally, give requests that share a prefix a `prompt_cache_key`:

```python file=hybrid_answer_openai.py
from openai import OpenAI

client = OpenAI()


def answer(question: str, retrieved: str) -> str:
    response = client.responses.create(
        model=OPENAI_MODEL,  # any model that supports prompt caching
        instructions=f"{INSTRUCTIONS}\n\n<base_context>\n{BASE_CONTEXT}\n</base_context>",
        input=f"<retrieved>\n{retrieved}\n</retrieved>\n\n{question}",
        prompt_cache_key="kb-base-context",
    )
    print("cached tokens:", response.usage.input_tokens_details.cached_tokens)
    return response.output_text
```

Gemini's implicit caching rewards the same layout with no code changes. If you want a guaranteed cache with an explicit TTL on Gemini 3 or 2.5, create it with `client.caches.create(...)` and pass its name as `cached_content`.

---

## Lessons Learned

**Measure retrieval and generation separately.** When a RAG answer is wrong, first check whether the right chunk was retrieved. If it wasn't, no amount of prompt engineering will help. If it was and the answer is still wrong, that's often the "missing base concept" problem, and a base context is the fix.

**Version the base context like code.** It's a prompt, it lives in git, changes go through review, and every change costs one cache write per TTL window. Batch the edits. Nobody needs the glossary hot-reloaded at 3 p.m. on a Tuesday.

**Keep the base context small and boring.** The temptation is to keep promoting "important" docs into it until it's half the knowledge base. At that point you've rebuilt CAG with extra latency and all the "lost in the middle" risk. If everything is foundational, nothing is.

**Watch the cache hit rate in production.** Log `cache_read` vs `cache_write` tokens (or `cached_tokens` on OpenAI) per request. A sudden drop means someone put something dynamic in the prefix. The usual suspects are a timestamp, a request ID, or a "helpful" line that greets the user by name.

**Never put permissioned content in a shared cache.** The base context must be something every user is allowed to read. Per-user material goes in the uncached half, or in per-tenant caches if the volume justifies it.

**Eval before architecture.** Build a set of fifty real questions with known answers before you pick CAG, RAG, or both. It's the only way to know whether the vector database is earning its keep, or whether you've built a card catalogue for forty pages.

---

## Conclusion

Choosing between CAG and RAG mostly comes down to deciding which parts of your knowledge the model should *always* know and which parts it should *look up*. Put the first in a small cached prefix and the second behind a retriever, and be strict about what crosses the line.

The open question I'm still chewing on: how to promote and demote content between the two layers automatically, based on what the retriever keeps fetching. If you've built something like that, I'd love to hear how it went.

### Further Reading

- [Don't Do RAG: When Cache-Augmented Generation is All You Need for Knowledge Tasks](https://arxiv.org/abs/2412.15605), the original CAG paper.
- [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172), on uneven attention over long inputs.
- [Introducing Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval), Anthropic's take on fixing chunks, plus the "under 200k tokens, skip RAG" advice.
- Prompt caching docs: [Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching), [Gemini](https://aistudio.google.com/docs/caching).

### Practical Next Steps

1. Count the tokens in your knowledge base. If it fits in the window with room to spare, try plain CAG with prompt caching before building anything else.
2. If you already run RAG, grep your retrieval logs for the chunks that come back most often. That list is the first draft of your base context.
3. Move every timestamp, user name, and request ID to the end of your prompt, and start logging cache hit rates today.
