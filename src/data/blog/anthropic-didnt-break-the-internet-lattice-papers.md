---
title: "Anthropic Didn't Break the Internet. It Wrote a Very Long Footnote."
description: "What Anthropic's four lattice papers actually claim: a galactic quantum algorithm for Module-LWE and Module-SIS, why ML-KEM and ML-DSA are still fine, what the CIRG recommends, and why the panic was the real incident."
pubDatetime: 2026-12-05T10:00:00Z
tags:
  - security
  - cryptography
  - ai-assisted-development
featured: false
draft: false
mainImage: ../../assets/images/anthropic-didnt-break-the-internet-lattice-papers.webp
mainImageAlt: "A cartoon monkey in an orange hoodie sits on a park bench under a street lamp, sipping coffee and reading a paper titled Abstract, next to a small robot reading a book, while panicking monkeys behind them carry canned bananas, shout into a megaphone, board up a window and wave a sign that says RSA IS DEAD."
mainImageCaption: One monkey read the abstract. The others read the replies.
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

On November 30 Anthropic published four math papers on lattice cryptography, with the proofs formalized in Lean 4. The headline result is a quantum algorithm that solves Module-LWE and Module-SIS, the problems under the post-quantum standards ML-KEM and ML-DSA, in quasi-polynomial time. It's also *galactic*: fast only for keys far bigger than anything in use, and slower than the attacks we already knew for the real parameter sets. Nothing changes for RSA, nothing changes for classical attackers, nothing changes for unstructured lattices like FrodoKEM. The one sentence worth losing a little sleep over is Anthropic's own: these results "lower our long-term confidence in structured lattices". And the only action they suggest is the one you were supposed to take anyway: keep migrating to post-quantum crypto, and make your systems able to swap algorithms without a six-month project. The panic over the weekend before the release was a bigger incident than the math.

---

## The Weekend the Internet Panicked

If you spent the last weekend of November doom-scrolling, you probably learned that RSA was dead, that an AI lab had broken all encryption, and that it might be wise to buy canned food. None of that was true, but it was very well distributed.

Here is how we got there, reconstructed from [BleepingComputer](https://bleepingcomputer.com/news/security/anthropic-cryptography-disclosure-draws-backlash-after-rsa-panic), [NPR](https://www.kuow.org/npr-news/2026-11-30/anthropic-has-found-a-theoretical-way-to-crack-advanced-encryption) and [CSO Online](https://www.csoonline.com/article/4255093/anthropics-ai-driven-cryptography-breakthrough-puts-enterprise-crypto-agility-to-the-test.html):

- Around mid-November, researchers learned about the results at an MIT workshop ("Lattice Frontier"), and on November 16 Anthropic shared them with a group of independent cryptographers. The US government was also briefed before publication.
- That group became the **Cryptography Incident Review Group** (CIRG): 21 cryptographers, including Dan Boneh, Matthew Green, Vinod Vaikuntanathan and Chris Peikert.
- The CIRG website went live announcing that a statement was coming. Just that. A website that says "something cryptographic is coming, stay tuned" is the security equivalent of a doctor saying "we need to talk" and then leaving for two weeks.
- Social media filled the silence. People claimed insider knowledge. Elon Musk said he'd heard from several people that RSA had been broken. Threads discussed emergency infrastructure changes and, yes, stockpiling food and water. Germany's BSI told Reuters its experts were looking into the claims and called them unsupported.
- Teams scrambled over the weekend "in case of a catastrophic cryptographic breakthrough", as one user put it on X.
- On Monday evening, November 30, the papers came out. They don't mention breaking RSA at all.

Vaikuntanathan summed up the rumors pretty well: "Some are blown up, others flat out wrong."

<figure>
  <img
    src="/images/lattice-panic-bunker.webp"
    alt="A sweating cartoon monkey sits on a crate in a basement bunker, clutching a hand-cranked radio, surrounded by shelves of tin cans labelled Bananas, water jugs and a first-aid kit, while a laptop on the table shows math formulas with the word Galactic circled in red and a wall calendar has two days crossed out."
  />
  <figcaption>Step one of any crypto emergency: read the abstract. Step two: put the canned bananas back.</figcaption>
</figure>

---

## Lattices for People Who Skipped That Lecture

Lattice cryptography is the family most of the post-quantum world is betting on. NIST finalized two standards built on it in August 2024: **ML-KEM** (FIPS 203, the one that negotiates keys, formerly Kyber) and **ML-DSA** (signatures, formerly Dilithium).

A lattice is a grid of points in a space with a lot of dimensions. Hundreds, not three. If you have a good description of the grid (the secret key), moving around it is easy. If you only have a bad, skewed description (the public key), finding things like "the grid point closest to here" is brutally hard, and as far as we know it stays hard even for a quantum computer. That's the whole reason lattices replaced RSA and elliptic curves in the post-quantum plans: Shor's algorithm eats RSA and ECC for breakfast, while lattices so far have given quantum computers indigestion.

Two problems show up in this story:

- **LWE** (Learning With Errors): I give you a pile of linear equations with a little random noise added to each answer, and you have to recover the secret. Without the noise it's school algebra. With the noise it's a lattice problem. **Module-LWE** is the version used in ML-KEM and ML-DSA.
- **SIS** (Short Integer Solution): find a combination of some given vectors that adds up to zero using only small coefficients. **Module-SIS** is part of what makes ML-DSA signatures unforgeable.

The word "Module" is where things get interesting. Plain LWE uses big random matrices, which makes keys large. The module versions add algebraic *structure*: the matrices are built from polynomials, so you can describe them with much less data. Keys get smaller and faster, which is why the standards use them. The price is that structure is something an attacker can try to exploit. Unstructured schemes like **FrodoKEM** skip the trick, keep the big random matrices, and pay for it with fatter keys.

Think of it as the difference between a maze drawn by hand and a maze generated from a short formula. The formula version fits on a postcard, which is handy. It also means somebody clever might, one day, find a pattern in the formula.

That's exactly the kind of somebody these papers are about.

---

## What the Papers Actually Claim

The papers live in [anthropics/formal-math/lattices](https://github.com/anthropics/formal-math/tree/main/lattices). The README says the results "were discovered by an internal research Claude model" and that the Lean formalization "was written by AI models".

There are four of them:

1. *Galactic quasi-polynomial quantum algorithms for integral and module lattices*, the one everybody is talking about.
2. *Approximate search SVP reduces to SIS and SIVP and, quantumly, to LWE and GapSVP*.
3. *A converse of the dual attack, and a quantum equivalence of SIVP and LWE at small noise rates*.
4. *Public-key encryption from GapSVP within Õ(n), classically*.

Papers 2 to 4 are mostly about the theory under lattice crypto, and the CIRG statement notes that some of the findings "strengthen the theoretical foundation for cryptography based on unstructured lattices". So in the same release where structured lattices took a hit, unstructured ones got a small vote of confidence. That half of the news did not trend on X.

Paper 1 gives a quantum algorithm that solves search Module-LWE (and, with related results, Module-SIS) in **quasi-polynomial** time. Quick decoder ring:

- *Polynomial* time (n², n³) means "efficient". That's what an attacker dreams of.
- *Exponential* time (2ⁿ) means "forget it". That's where we believe lattice problems live.
- *Quasi-polynomial* (2 to the power of a polynomial in log n) sits in between, much closer to polynomial than to exponential, *asymptotically*.

The formalization is serious work. The main theorems assume no conjecture and no published theorem: even the cited results are formalized with their proofs, the algorithms are programs for a quantum machine defined in about 1,000 lines of Lean, and running time is counted in steps of that machine. Here's the Module-LWE statement straight from the repository:

```lean file=PaperDefs/P01/Cases.lean
def ModuleLWETheorem : Prop :=
  ∃ program : QuantumProgram, ∃ c : ℕ, ∀ rank ≥ (1 : ℕ),
    ∀ᶠ n : ℕ in largePowersOfTwo, ∀ noise ≥ 1, ∀ q ∈ Set.Icc (11 * rank * noise ^ 2 * n) (2 ^ n),
      ForAllButFraction (2 ^ (-(n : ℝ) / (240 * rank))) fun A : Fin rank → Fin rank → Fin n → Fin q =>
        program.SolvesEveryInstance (moduleLWE A noise) (told := [n, rank, rank])
          (time := 2 ^ (c * rank ^ 8 * n.log2 ^ 2))
```

Look at that last line. The running time is 2 to the power of `c * rank^8 * (log n)^2`, and `∀ᶠ n in largePowersOfTwo` means "for all *sufficiently large* n". The whole story is in those two details. The README says it right below the snippet: "The results are asymptotic, and the algorithms are not practical for the parameter sets of ML-KEM and ML-DSA."

If you want to check the proofs yourself, `lake build` takes a little over an hour on 12 cores. It's a nicer way to spend an evening than refreshing X.

---

## "Galactic" Is a Technical Term

In complexity theory a *galactic algorithm* is one that beats everything else asymptotically, but only on inputs so large they will never exist on this planet. It's a real term, not marketing, and the paper puts it in the title.

The paper's own "Limitations" section is refreshingly blunt. For a lattice of rank 1024, one run of the core quantum circuit prepares about **2^840 copies** of a quantum state. For comparison, the number of atoms in the observable universe is usually estimated around 2^266. The same section says the Gaussian sampler gets applied to lattices of rank greater than n⁵²·k², and for ML-KEM the ring degree n is 256. I did the arithmetic once and then decided I didn't want to see it again.

[Cloudflare's analysis](https://blog.cloudflare.com/pq-is-still-safe/) puts it in practical terms:

- With real parameters the attack costs on the order of 2^x with **x above 1000**. The smallest ML-DSA instance targets 2^128. For the real parameter sets, Cloudflare notes, the gain "isn't even quasi-polynomial": it goes back to exponential, and it's slower than the best classical attacks we already had.
- Running it would need a quantum computer with at least **billions of logical qubits**. Today's machines are in the thousands.

PQShield's CEO, Ali El-Kaafarani, [told MIT Technology Review](https://technologyreview.com/2026/12/01/1150237/anthropics-bombshell-cryptography-breakthrough-is-kind-of-fine-actually) the attack needs a quantum computer "far beyond anything that would ever exist in the universe". Vaikuntanathan, asked by NPR whether people should worry about their bank accounts: "Absolutely not." Then: "It's very, very theoretical."

Anthropic's own statement on X: "The results do not have practical, real-world consequences for today's security systems." And from the announcement, quoted by BleepingComputer: "For real-world key sizes, the method is still dramatically slower than the methods that already exist."

So the attack is a TARDIS in reverse: much bigger on the inside, and it doesn't fit in our universe at all.

<figure>
  <img
    src="/images/galactic-algorithm-socket.webp"
    alt="A cartoon monkey in an orange space suit and brass helmet floats in space holding a giant two-pin plug, its cable running back to a golden quantum computer swirling like a spiral galaxy, while a tiny household socket on a scrap of floral wallpaper, labelled ML-KEM-768, waits nearby and a banana drifts past."
  />
  <figcaption>Asymptotically fast. Practically, the extension cord is the problem.</figcaption>
</figure>

---

## What Is Not Affected

This list is the part to forward to your manager.

- **Classical attacks.** According to the CIRG, Anthropic found no improvement against the main lattice schemes on normal computers. Nobody with a GPU farm is closer to your ML-KEM keys than they were in October.
- **Unstructured lattices.** As Peikert pointed out, there is no reported progress against schemes like FrodoKEM. The algorithm feeds on the *Module* structure.
- **RSA and elliptic curves.** The papers are about lattices, full stop. The "RSA is broken" rumor came from social media, and no technical source ever confirmed it. RSA and ECC are exactly as safe as before, which against a large future quantum computer means *not very*. More on that in a minute.
- **Your data today.** Cloudflare's summary: "This research is purely theoretical, and does not impact the security of deployed cryptosystems."

Anthropic still calls ML-KEM and ML-DSA "two of the strongest public key algorithms available", and the CIRG says the attack "falls far short of compromising the current NIST standards".

---

## The Sentence You Should Actually Worry About

If I stopped here this would be a "nothing to see, move along" post, and that isn't quite honest either. There is one sentence in Anthropic's statement that deserves attention:

> These results do, however, lower our long-term confidence in structured lattices.

What it means: the mathematical structure that makes Module-LWE keys small also gave the attacker something to grab. Today the grip is galactic. The CIRG says it is "reasonable to expect that the attack will be improved in the near future", and the open question is whether improvements will ever bring the cost down for the real parameter sets. Nobody knows. The CIRG doesn't claim to know, and I won't pretend to either.

There's also the speed question. Scott Aaronson, who otherwise wrote that the result "will not lead to imminent danger for any currently deployed cryptosystems", told NPR: "I think we are in a period of enormous volatility for cryptography." His worry is how quickly AI is producing results in mathematics. Neil Shah of Counterpoint Research put it in a line I'll steal for my next architecture review: "AI is compressing the shelf life of cryptographic assumptions." Cloudflare says something similar: AI doesn't change whether a system is secure, it changes how quickly we find out.

My opinion, clearly labelled as such: the right reaction to "lower long-term confidence" is diversification. Standards come with security margins precisely because attacks only get better. What's new is that "better" may now arrive in months instead of decades.

---

## The Irony: Panic Makes You Less Safe

Here's the bit that makes the canned-food crowd look worse than just silly.

Suppose you read "Anthropic broke post-quantum crypto" and decide to pause your migration to ML-KEM until the dust settles. What are you running in the meantime? RSA and elliptic curves. Those are the algorithms a real quantum computer breaks with Shor's algorithm, using *far* fewer resources than this attack needs against lattices.

The CIRG says it directly: delaying the transition "would prolong reliance on existing systems that can be broken with far fewer quantum resources". El-Kaafarani: "Nothing in these findings suggests organisations should pause their migration to post-quantum cryptography." Pareekh Jain, quoted by CSO Online, gives the same advice.

And there's harvest-now-decrypt-later: anything encrypted today with classical key exchange can be recorded now and decrypted whenever a big enough quantum computer shows up. Pausing the migration doesn't pause the recording.

So reacting to a galactic attack on the new locks by keeping the old locks, the ones with a known, much cheaper attack, is like refusing to leave a burning building because you heard the fire exit might have a squeaky hinge in a few million years.

---

## What to Actually Do on Monday

None of this is new advice. The papers just made it harder to postpone. The CIRG statement is the best checklist, with a couple of practical items from CSO Online's analysts:

- **Keep migrating.** If you terminate TLS behind a CDN or a modern reverse proxy, a lot of this may already be done for you. Cloudflare says 73% of human traffic to its network already uses post-quantum encryption. And in a December 3 update, Cloudflare wrote that, "based on our own risk analysis and the NSA's joint statement", it moved its own deadline to be fully post-quantum [from 2029 to 2027](https://blog.cloudflare.com/project-quantum-leap/). Their reaction to the papers was to hurry up.
- **Use the highest security level each application can afford.** The CIRG recommends exactly this for anyone adopting the current NIST standards. A bigger parameter set is cheap insurance against "the attack got better".
- **Go hybrid.** Combine schemes with different mathematical foundations (for example a classical exchange plus ML-KEM), so an attacker has to break both.
- **Build for crypto-agility.** In the CIRG's words: "we recommend designing agile systems so that individual schemes can be replaced quickly if the need arises". In practice: know where your crypto lives (libraries, certificates, HSMs, config), avoid hardcoded algorithm choices, and make swapping one a config change plus a deploy, not a rewrite.
- **Make an inventory.** You can't replace what you can't find. Automated tracking of cryptographic dependencies (Shah's suggestion) beats a spreadsheet somebody updated in 2023.
- **Ask your vendors.** Sakshi Grover of IDC: "CIOs should press vendors for credible migration and algorithm-replacement plans."
- **Budget for it as an ongoing capability.** Again Grover: "CIOs have to budget for PQC as an ongoing capability they will keep revising, not a one-time project."

And on risk assessments, Grover again: "The finding warrants close scrutiny, not a change in the current risk assessment." If your risk register gets a new line this week, it should be "we can't swap algorithms quickly", not "lattices are broken".

---

## The Real Incident Was the Comms

The math was handled responsibly: findings shared with independent cryptographers two weeks ahead, the government briefed, papers and machine-checked proofs published in the open, a clear statement about practical impact. The CIRG also asked AI labs to share their failed attempts too, which cryptosystems resisted their attacks and with how much effort. I'd love to see that become normal.

The weekend before was a mess. A website that teases a statement and then goes quiet for days is an invitation for everyone with an X account to write the statement for you. BleepingComputer notes the lack of clarity turned rumors into fears of a global cybersecurity crisis, which is exactly the kind of problem the CIRG was formed to handle. Aaronson also criticized the partial communication before publication.

Shah points at the structural problem: our disclosure process was built for software bugs, and a mathematical result is a different animal. A CVE comes with a patch, a version number and a severity score. A theorem comes with a 200-page PDF and the phrase "asymptotically, for sufficiently large n", which is an awful headline and completely accurate.

My takeaway (opinion again): for this kind of disclosure, the plain-language "what this does and doesn't mean" belongs on day one, next to the teaser, not after two weeks of silence. In the meantime the defense is the boring one: read the primary source before the screenshots of the primary source. The abstract fit in a paragraph. It said "not practical for the parameter sets of ML-KEM and ML-DSA" right there.

The tins of beans can go back in the cupboard. The crypto inventory can't wait any longer.

---

## Further Reading

- [CIRG statement](https://cirg.org/statements/1/): the official assessment and recommendations. Start here.
- [anthropics/formal-math/lattices](https://github.com/anthropics/formal-math/tree/main/lattices): the four papers and the Lean 4 formalization.
- [Cloudflare: PQ is still safe](https://blog.cloudflare.com/pq-is-still-safe/): the cost estimates and the qubit counts.
- [MIT Technology Review: Anthropic's bombshell cryptography breakthrough is kind of fine, actually](https://technologyreview.com/2026/12/01/1150237/anthropics-bombshell-cryptography-breakthrough-is-kind-of-fine-actually)
- [CSO Online: crypto-agility put to the test](https://www.csoonline.com/article/4255093/anthropics-ai-driven-cryptography-breakthrough-puts-enterprise-crypto-agility-to-the-test.html)
- [BleepingComputer: the RSA panic and the disclosure backlash](https://bleepingcomputer.com/news/security/anthropic-cryptography-disclosure-draws-backlash-after-rsa-panic)
- [NPR: Anthropic has found a theoretical way to crack advanced encryption](https://www.kuow.org/npr-news/2026-11-30/anthropic-has-found-a-theoretical-way-to-crack-advanced-encryption)
- [Anthropic: Discovering cryptographic weaknesses](https://anthropic.com/research/discovering-cryptographic-weaknesses): the earlier (July) post on Claude-assisted cryptanalysis of HAWK and reduced-round AES. Useful context: this didn't come out of nowhere.
