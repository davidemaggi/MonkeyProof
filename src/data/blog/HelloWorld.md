---
title: "Welcome to MonkeyProof"
description: "Start here: what MonkeyProof is, who writes it, which posts to read first depending on your mood, and how to follow along via RSS or socials."
pubDatetime: 2026-04-06T10:00:00Z
tags:
  - welcome
  - software-architecture
featured: true
draft: false
mainImage: ../../assets/images/welcome-to-monkeyproof.webp
mainImageAlt: "A cartoon monkey in an orange hoodie strolls along the Rapallo seaside promenade with a gelato in one hand and a laptop under his arm, past palm trees, a bandstand and a small castle on the water, while a seagull on the railing eyes the banana sticking out of his backpack."
mainImageCaption: The office. Allegedly.
mainImageCredit: MonkeyProof internal artwork
ogImage: /monkeyproof-og.png # fallback used only if mainImage is not provided
---

The first version of this post went up in April and was, by its own admission, a placeholder. It promised real articles "soon". Against all odds and several production incidents, they actually showed up, so the placeholder got evicted and this page took its spot. If you just landed here, this is the "start here" page.

---

## What This Place Is

MonkeyProof is where I write about software architecture, backend engineering, distributed systems, and whatever rabbit hole has eaten my evenings lately. The motto is *technically accurate chaos*: the jokes are allowed to be silly, the code and the facts are not.

I'm Davide, a system architect who has been writing software since 2006 and breaking it for roughly the same amount of time. My day job involves drawing boxes and arrows and then convincing the code to agree with them. The long version, including water polo and an unhealthy loyalty to the Galactic Empire, is on the [About page](/about/).

The name comes from a simple goal: systems that survive the monkeys. The monkeys being users, deadlines, Friday deploys, and very often me.

---

## Where to Start

Pick a door depending on your mood.

If you're learning DevOps and Kubernetes looks like a cliff, [Do You Really Need to Master Kubernetes for DevOps?](/posts/do-you-really-need-to-master-kubernetes-for-devops/) argues for a saner order of learning things. Spoiler: you can stop panicking.

If you want to run databases on Kubernetes without signing your soul to a cloud provider, [OpenEverest in the Real World](/posts/openeverest-database-platform-on-kubernetes/) walks through a realistic setup with PostgreSQL, backups, point-in-time recovery, and the boring Day 2 stuff that actually keeps you employed.

If you've been using AI agents to write code and wonder how much structure they need, [BMAD Method, Honestly](/posts/bmad-method-review-and-why-i-built-my-own/) is a review of one framework, plus the confession that I ended up building my own. *Of course I did.*

If you work in operations and have a feeling the next outage will be blamed on "the AI" before anyone opens a log, [Guilty Until Proven Human](/posts/guilty-until-proven-human/) is for you. It's partly opinion, and labelled as such.

If you live in the terminal and your agent juggles MCP servers, [Your Agent Already Has the Best MCP Client. It's Called a Shell.](/posts/mcpsh-every-mcp-server-one-shell-command/) explains why I wrapped them all into one CLI called mcpsh.

Everything else is in [the full list](/posts/) or under [tags](/tags/), if you prefer to browse by topic.

---

## What to Expect From a Post

Most articles are long, because with architecture decisions the good stuff is in the trade-offs and in what went wrong on the way. Longer posts open with a TL;DR, and the sidebar ("On this page") lets you jump straight to the section you care about.

A few rules I try to follow:

- Code samples should be real: actual flags, actual APIs, versions that exist.
- Opinions are marked as opinions. Facts come with sources.
- Mistakes stay in. Mine especially. They are usually the most useful part.

If you're settling in for a long read, the control center in the menu bar has a focus mode that calms the background down and centres the text. Search lives behind ⌘K (Ctrl+K on everything that isn't a Mac).

---

## The Neighbourhood

This blog has a sibling: [davidemaggi.dev](https://davidemaggi.dev/), a desktop-in-the-browser I call DaveOS. The two share the same look on purpose, and the little logo in the top-left corner takes you there, bringing your theme and wallpaper along. It's like moving between rooms in the same flat, if the flat had seven wallpapers and an opinion about dark mode.

And if the terminal prompt on the home page looks suspicious, trust your instincts.

---

## Staying in Touch

New posts land in the [RSS feed](/rss.xml), which remains the least annoying way to follow anything on the internet. I also share them on [LinkedIn](https://www.linkedin.com/in/DavideMaggi/) and [X](https://x.com/DavideMaggi), and the code that comes out of my experiments usually ends up on [GitHub](https://github.com/DavideMaggi/).

If something I wrote is wrong, outdated, or just made you want to argue, write to [monkeyproofdev@gmail.com](mailto:monkeyproofdev@gmail.com). Corrections are welcome. Arguments too, as long as they come with a stack trace.

The April version of this post ended with a classic: *"Let's do a quick thing."* Five articles later, I can confirm it was not quick. It rarely is, and the rest of this blog is the evidence.
