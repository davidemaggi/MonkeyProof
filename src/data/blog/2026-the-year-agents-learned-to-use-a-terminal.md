---
title: "2026: The Year Agents Learned to Use a Terminal"
description: "A personal look back at 2026 on MonkeyProof: coding agents moving from autocomplete into the shell, what changed in how I design, review and ship software, what I got wrong, and what I'm watching in 2027."
pubDatetime: 2026-12-29T06:00:00Z
tags:
  - ai-assisted-development
  - claude-code
  - software-architecture
featured: false
draft: true
mainImage: ../../assets/images/2026-the-year-agents-learned-to-use-a-terminal.webp
mainImageAlt: "A small robot types at a glowing terminal while a monkey in a party hat reviews over its shoulder with a red pen; a 2026 calendar hangs on the wall and fireworks spell 2027 outside the window."
mainImageCaption: "The robot types. The monkey reviews. Somebody still has to bring the bananas."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

MonkeyProof was born in April 2026, so this is its first year-end post, and a good excuse to look at what changed. The short version, from where I sit: coding agents stopped being a smarter autocomplete and started working in the terminal, with access to the repo, the build, the tests, and every CLI on the machine. That moved the hard problems. Writing code got cheap; specs, review, provenance and context got expensive. Most of what I wrote this year was, in hindsight, about that shift. This post connects the dots, admits a few wrong predictions, and lists what I'm watching in 2027. Everything here is opinion unless it links somewhere.

---

## A Blog Is Born, Mostly by Accident

<!-- TODO anecdote (Davide): why you started MonkeyProof in April 2026. What pushed you to finally do it, and what you expected. A sentence or two on the name. -->

The first posts were about the things I'd been explaining to people at work for years: that you don't need to [master Kubernetes to do DevOps](/posts/do-you-really-need-to-master-kubernetes-for-devops/), and how to run [databases on Kubernetes with OpenEverest](/posts/openeverest-database-platform-on-kubernetes/) without getting locked into a cloud. Then there was a long silence between April and November.

<!-- TODO (Davide): what happened between April and November? Work, a project, summer, or "the blog was there and I wasn't". Honest is better than polished here. -->

When the blog came back in November, almost every post was about agents. That wasn't a plan. It's just what my working days had become.

---

## From Autocomplete to Terminal

If I had to pick the one change of the year (opinion): agents left the editor sidebar and moved into the shell.

An autocomplete suggests the next line. An agent in a terminal reads the repo, runs the build, reads the failing test, fixes it, runs it again, and opens the pull request. It uses `git`, `gh`, `docker`, `kubectl`, whatever is on the path. The unit of work went from "a line" to "a task", and the human role went from "typing with help" to "describing, supervising, and reviewing".

<!-- TODO (Davide): your own timeline. When did you switch from editor-assisted coding to terminal agents for real work? Which tools do you actually use day to day (Claude Code, Codex, Copilot CLI...)? One concrete "this is when it clicked" moment. -->

That shift is why [I built mcpsh](/posts/mcpsh-every-mcp-server-one-shell-command/). Once you notice that agents are very good at using a shell, the obvious move is to give them everything as shell commands, MCP servers included, instead of inventing yet another integration layer. The terminal turned out to be the universal plugin system we already had.

---

## What Got Cheap, and What Got Expensive

Code got cheap. Not free, and not always good, but cheap. A feature that used to be two days of typing can be an hour of describing and an hour of reading. That's real, and pretending otherwise is just nostalgia.

What got expensive instead:

- **Knowing what you want.** If writing code is cheap, a vague requirement produces a lot of very confident wrong code, fast. That's the root of my [BMAD review](/posts/bmad-method-review-and-why-i-built-my-own/): spec-driven approaches matter because the spec is now the bottleneck. And on a large brownfield platform, the spec isn't enough without knowledge of the system, which is why I ended up building my own framework.
- **Reviewing.** When an agent writes half the pull request, the reviewer is often the first human to read the code properly. I wrote a whole post about [what that does to code review](/posts/reviewing-prs-written-by-agents/), and I'm still not sure I have the answer.
- **Provenance.** When something breaks, the first question is now "did the AI write this?". In [Guilty Until Proven Human](/posts/guilty-until-proven-human/) I argued that this reversed burden of proof is coming whether we like it or not, so you'd better keep the evidence.
- **Context.** Agents are only as good as what they know about your system. Project instructions, architecture docs, conventions: the boring documentation we never wrote is suddenly the most valuable input in the room.

If there's a single thread through this year's posts, it's that one: the work moved from producing code to specifying it, checking it, and remembering why it is the way it is. That's architecture work, by the way. Architects have been doing it with humans for decades. Now we do it with agents too.

---

## The Panic Department

2026 also had its share of "the internet is broken" moments. The one I wrote about was the reaction to [Anthropic's lattice papers](/posts/anthropic-didnt-break-the-internet-lattice-papers/): a serious piece of research, a very long footnote in cryptography, and a news cycle that treated it like the end of encryption. The papers were fine. The panic was the incident.

<!-- TODO (Davide): any other moment of the year that fits here? An outage, a hype cycle, a "this changes everything" announcement that didn't. Only things you actually lived or followed. -->

The lesson I keep relearning: the more powerful the tools get, the more valuable it is to read the primary source before forming an opinion. Agents can summarize a paper in seconds. They can also summarize the *panic* about a paper in seconds, and those are different things.

---

## What I Got Wrong

<!-- TODO (Davide): this section only works with real items. Two or three predictions or beliefs you had at the start of 2026 that turned out wrong. Examples of the shape (replace with yours): "I thought agents would be useless on large brownfield codebases", "I thought juniors would benefit most", "I thought MCP would replace CLIs". Keep it honest and a bit self-ironic. -->

---

## What I Changed in How I Work

<!-- TODO (Davide): concrete changes in your daily work as architect and manager. Possible prompts: how your team uses agents now, rules you introduced (PR size, AI disclosure, tests), how you write specs or project instructions, what you stopped doing. Two to four items, each with one real detail. -->

---

## What I'm Watching in 2027

Speculation section, clearly labelled as such:

- **Review tooling catching up.** Writing code got a ten-times tool upgrade. Reviewing it hasn't, yet. I expect the next wave of tools to be about understanding changes, not producing them.
- **Agents with real architectural context.** Today most agents see the files you give them. The interesting step is agents that understand the system: its boundaries, its decisions, its fitness functions. That's where architecture as code stops being nice to have.
- **Provenance becoming normal.** Trailers, PR fields, audit trails for AI-assisted changes. Right now it's a good practice; I expect it to become a requirement in regulated industries.
- **Juniors.** The question I worry about most. If agents do the work juniors used to learn from, how do we grow the next seniors? I don't have an answer. I have experiments.

<!-- TODO (Davide): add or remove items. Anything specific you plan to write about or build in 2027? -->

---

## On the Blog Itself

A few small things happened here too: the blog got [seasonal themes](/posts/my-blog-changes-seasons/) (you're probably looking at the Christmas one), a desktop-like look shared with [davidemaggi.dev](https://davidemaggi.dev), and a publishing schedule that I'm trying very hard to respect. The plan for 2027 is about two posts a week: architecture, .NET, distributed systems, platform work, and whatever rabbit hole the agents dig next.

<!-- TODO (Davide): a thank-you line to readers, if you want one, and where people can follow along (RSS, LinkedIn, daily.dev). -->

---

## Conclusion

2026 was the year the code started writing itself, more or less, and the year I realised that was never the hard part. The hard part is still deciding what to build, explaining it clearly, checking it honestly, and remembering why. Those were architecture problems before agents, and they're architecture problems now, just with a much faster junior developer in the room who never sleeps and never asks for a raise.

See you in 2027. Bring bananas.

---

## Further Reading

The 2026 posts, in the order this one mentions them:

- [Do You Really Need to Master Kubernetes for DevOps?](/posts/do-you-really-need-to-master-kubernetes-for-devops/)
- [OpenEverest in the Real World](/posts/openeverest-database-platform-on-kubernetes/)
- [Your Agent Already Has the Best MCP Client. It's Called a Shell.](/posts/mcpsh-every-mcp-server-one-shell-command/)
- [BMAD Method, Honestly](/posts/bmad-method-review-and-why-i-built-my-own/)
- [Reviewing a PR When Half of It Was Written by an Agent](/posts/reviewing-prs-written-by-agents/)
- [Guilty Until Proven Human](/posts/guilty-until-proven-human/)
- [Anthropic Didn't Break the Internet](/posts/anthropic-didnt-break-the-internet-lattice-papers/)
