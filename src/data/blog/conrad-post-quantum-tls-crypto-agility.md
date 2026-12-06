---
title: "I Took My Own Advice: Post-Quantum TLS in Conrad"
description: "Two days after writing about Anthropic's lattice papers, I applied the checklist to Conrad, my self-hosted CA: hybrid ML-KEM key exchange in Go, crypto-agility as one config line, a crypto inventory, and an honest no on ML-DSA certificates."
pubDatetime: 2026-12-07T06:00:00Z
tags:
  - security
  - cryptography
  - open-source
  - go
featured: false
draft: false
mainImage: ../../assets/images/conrad-post-quantum-tls-crypto-agility.webp
mainImageAlt: "A cartoon monkey in an orange hoodie sits at a desk at night, clicking a golden padlock tagged ML-KEM onto a glowing treasure chest that already has an iron padlock tagged ECDH, under a wall checklist titled Monday Checklist with every line ticked."
mainImageCaption: "Two padlocks, one chest. Somebody has to pick both."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

On Friday I published a post telling everyone to keep migrating to post-quantum crypto, go hybrid, build for crypto-agility and keep an inventory. On Sunday I noticed I maintain a certificate authority, so I'd better do my homework. [Conrad](https://github.com/davidemaggi/Conrad) now negotiates hybrid ML-KEM + ECDH on its HTTPS listener with every client that supports it, lets you change the allowed algorithms with one config line and a restart, checks at startup which algorithms it can *really* negotiate, and shows a crypto inventory in the API and the UI. What it doesn't do is issue post-quantum certificates, because nothing in the chain (Go, PKCS#11, TLS and ACME clients) can handle ML-DSA yet. Conrad says so in the docs, the API and the UI instead of pretending.

---

## Homework From My Own Blog Post

Last Friday I wrote [Anthropic Didn't Break the Internet. It Wrote a Very Long Footnote.](/posts/anthropic-didnt-break-the-internet-lattice-papers), a long way of saying "put the canned bananas back, the math is galactic". It ended with a "What to Actually Do on Monday" list, mostly lifted from the CIRG statement: keep migrating, use the highest security level you can afford, go hybrid, design for crypto-agility, make an inventory.

Writing a checklist for other people is very satisfying. You feel wise, you feel useful, and you don't have to do any of it.

Then I remembered that two weeks earlier I had started a project whose entire job is cryptography. Giving advice about crypto inventories while running a CA without one is a bit like a dentist with a sugar habit. So on Sunday I opened [PR #1](https://github.com/davidemaggi/Conrad/pull/1), and it's merged now. This post is what's in it, why, and what I deliberately left out.

---

## Meet Conrad

Conrad is a self-hosted certificate authority with a built-in ACME server, written in Go. The tagline is "Your homelab, certified."

The problem it solves is the browser warning on `https://nas.home.lab` and its friends: self-signed certificates copied around by hand, the wildcard you forgot to renew, the "proceed anyway" button you click so often you no longer see it. Conrad gives your network its own private PKI and speaks ACME, the protocol Let's Encrypt uses, so certbot, acme.sh, Caddy, Traefik, cert-manager and lego work against it out of the box. You point them at Conrad, and your internal hostnames get real certificates that renew themselves, with no public DNS and no ports opened to the internet.

It's one static binary (server, React web UI and SQLite all inside), with Docker images, multiple intermediate issuers each with its own ACME directory, root rollover, notifications, and CA keys encrypted at rest or kept in an HSM through PKCS#11. It's built for homelabs and small networks: one admin, one node.

<figure>
  <img
    src="/images/conrad-notary-monkey.webp"
    alt="A cartoon monkey in reading glasses sits behind a notary desk with a nameplate reading Conrad, stamping a certificate, while a queue of cartoon homelab devices (a NAS, a Wi-Fi router and a Raspberry Pi) waits with numbered tickets under a sign that reads home.lab."
  />
  <figcaption>Take a ticket. The Raspberry Pi has been waiting since the last expired wildcard.</figcaption>
</figure>

And because it's a CA, it's exactly the kind of thing my own checklist was talking about.

---

## Hybrid Key Exchange on Conrad's Own HTTPS

The part of TLS that ML-KEM protects is the key exchange: the handshake step where client and server agree on the session keys that encrypt everything afterwards. That's also the step exposed to harvest-now-decrypt-later. Someone records your traffic today, waits for a big enough quantum computer, breaks the classical key exchange with Shor's algorithm, and reads the lot. Certificates only matter while the handshake is happening. Recorded traffic stays readable for as long as the key exchange stays unbroken.

So when Conrad terminates TLS itself, every TLS 1.3 connection now uses a hybrid group whenever the client supports one:

- `X25519MLKEM768`
- `SecP256r1MLKEM768`
- `SecP384r1MLKEM1024`

Each one runs ML-KEM and a classical ECDH exchange side by side and mixes both secrets into the session keys. To read the traffic, an attacker has to break both halves. This is the "go hybrid" item from the checklist, and it also answers the uncomfortable sentence from Anthropic's statement, the one about "lower long-term confidence in structured lattices". ML-KEM *is* a structured lattice scheme. If someone ever improves that galactic attack into a practical one, the ECDH half still stands, and you're back to exactly the security you have today. If a quantum computer shows up first, ML-KEM covers you. You lose only if both happen.

The default allowlist looks like this:

```go file=internal/config/keyexchange.go
var DefaultKeyExchange = []tls.CurveID{
	tls.X25519MLKEM768,
	tls.SecP256r1MLKEM768,
	tls.SecP384r1MLKEM1024,
	tls.X25519,
	tls.CurveP256,
	tls.CurveP384,
	tls.CurveP521,
}
```

Most of the credit goes to Go: `crypto/tls` ships all three hybrid groups, and Conrad requires Go 1.26. A detail that surprised me: the order of `CurvePreferences` doesn't matter anymore. `crypto/tls` ignores it and always picks a hybrid group when the client offers one, then falls back to classical ECDHE. Conrad still pins the list, so a future Go upgrade can't quietly change what the listener accepts.

Browsers are already on board. Chrome, Firefox and Safari negotiate hybrid key exchange, and I checked that Chromium picks `X25519MLKEM768` against Conrad. Clients without ML-KEM support still connect with classical ECDHE, and TLS 1.2 clients still work too. Nobody gets locked out by default.

---

## Crypto-Agility Is One Config Line

The CIRG's wording was "design agile systems so that individual schemes can be replaced quickly". In Conrad, that's a setting: `tls_key_exchange` in the config file, or `CONRAD_TLS_KEY_EXCHANGE` in the environment.

```yaml file=conrad.yaml
# Top security level only: ML-KEM-1024 with P-384.
tls_key_exchange: [SecP384r1MLKEM1024]

# Hybrid only: refuse clients without post-quantum key exchange.
# tls_key_exchange: [X25519MLKEM768, SecP256r1MLKEM768, SecP384r1MLKEM1024]

# Prefer the strongest hybrid but keep a classical fallback.
# tls_key_exchange: [SecP384r1MLKEM1024, X25519MLKEM768, secp384r1]
```

Change the line and restart: no code change and no new release.

Two details I care about more than the feature itself.

If you configure hybrid groups only, Conrad also refuses TLS 1.2. ML-KEM groups exist only in TLS 1.3, so a TLS 1.2 handshake could never succeed anyway. Refusing it up front gives the client a clean "protocol version" error instead of a confusing handshake failure halfway through.

An unknown group name stops startup with an error listing the supported names. A typo in a crypto setting should never silently fall back to "whatever the defaults are". That's how you end up thinking you're post-quantum when you're running last year's config.

---

## Configured Isn't the Same as Effective

I've been burned by config files before, which is why this part exists.

The groups you put in the config aren't necessarily the groups the process can negotiate. Go has `GODEBUG` switches (`tlsmlkem=0`, `tlssecpmlkem=0`) that remove the hybrid groups. FIPS 140-3 mode drops X25519. Both happen without any error: the setting says one thing, the listener does another, and everybody is happy until the audit.

So at startup Conrad doesn't trust its own config. For every configured group it runs a real TLS 1.3 handshake, in memory, between a throwaway server and client connected by `net.Pipe`, with the client allowed to offer only that group:

```go file=internal/server/kex.go
cli := tls.Client(cc, &tls.Config{
	MinVersion:         tls.VersionTLS13,
	CurvePreferences:   []tls.CurveID{g},
	InsecureSkipVerify: true, // in-memory probe against our own ephemeral certificate
})
return cli.Handshake() == nil && cli.ConnectionState().CurveID == g
```

If the handshake succeeds and actually used that group, the group is effective. Conrad logs the effective list (`tls key exchange groups=[...] post_quantum=true`), warns about every configured group that didn't survive, and, if no hybrid group is left, warns with the line that sums up this whole post: "session keys are exposed to harvest-now-decrypt-later attacks".

A handful of in-memory handshakes at startup costs nothing, and it beats reading the Go release notes to figure out what your own server does.

---

## The Inventory: You Can't Migrate What You Can't See

"Make an inventory" is the least exciting item on the checklist and probably the most useful. In Conrad it's `GET /api/v1/system/crypto` plus a new Settings → Cryptography tab, showing:

- the configured and effective key exchange groups, and how many handshakes since start used each one, which gives you the share of post-quantum connections;
- for every root and issuer: the key algorithm, the algorithm it signs with, and the algorithm its own certificate is signed with;
- where the CA keys live (`software` or `pkcs11`);
- valid certificates grouped by key algorithm;
- whether FIPS 140-3 mode is on.

The handshake counter is the one I check. A config file shows what you intended. The counter shows what your clients actually did. If it says 98% of handshakes are hybrid, the remaining 2% is a shortlist of devices to update. In a homelab it's usually the smart TV, which also still thinks it's 2019.

---

## What Conrad Doesn't Claim (Yet)

Hybrid key exchange protects the session keys. It doesn't make certificate authentication quantum-resistant. For that you need post-quantum signatures, meaning ML-DSA certificates, and Conrad doesn't issue them. I went down the whole chain looking for a way and found a wall at every step:

- Go's `crypto/x509` can't parse or create ML-DSA (or SLH-DSA) certificates;
- Go has no public ML-DSA API;
- the PKCS#11 provider Conrad uses has no ML-DSA mechanism;
- mainstream TLS and ACME clients don't accept these certificates yet.

I could have hacked something together with an external library, issued certificates that nothing can verify, and put "post-quantum CA" in the README. That would have been the security equivalent of a Kickstarter render. Instead the inventory API returns this field verbatim, so no dashboard can ever imply otherwise:

```go file=internal/api/crypto.go
const pqSignatureStatus = "not supported: Go's crypto/x509 has no ML-DSA or SLH-DSA, there is no public ML-DSA API in Go, " +
	"the PKCS#11 provider has no ML-DSA mechanism, and mainstream TLS and ACME clients do not accept such certificates"
```

The same sentence is in the docs and in the UI. Overpromising in security tooling is worse than missing a feature: a missing feature makes you go looking for alternatives, a false claim makes you stop looking.

There's a cheaper way to be ready. Certificates don't need to be quantum-proof today, because a future quantum computer can't go back in time and impersonate your server during a handshake that already happened. What matters is how fast you can swap them when ML-DSA becomes usable. So the docs now recommend `ecdsa-p384` for new CAs and short leaf lifetimes. With ACME renewing every few weeks, changing the signature algorithm later means waiting for the next renewal cycle, not for a five-year certificate on a forgotten printer to expire.

---

## Tests That Fail on Purpose

TLS tests have a sneaky failure mode: they keep passing after the thing they test silently stops happening. A handshake that falls back to classical ECDHE is still a successful handshake.

So the tests check, on both the client and the server side, the TLS version and the group that was actually negotiated, across a table of client configurations, plus the allowlist, hybrid-only mode, TLS 1.2 refusal and the handshake counters. Then I checked the tests themselves: with `GODEBUG=tlsmlkem=0` or `tlssecpmlkem=0`, the hybrid cases fail, as they should. A test that can't fail is decoration.

---

## Lessons Learned

- The checklist was right, and shorter than it looked. Hybrid key exchange was mostly a matter of not getting in Go's way. Most of the PR is the stuff around it: the config, the startup checks, the inventory, the tests, the honest docs.
- Verify the effective state. Config, environment switches and compliance modes can all quietly change what your crypto does. A real handshake at startup is cheap proof.
- Say what you don't support as loudly as what you do: in the docs, in the API, in the UI. Future you, and future auditors, will thank you.
- Short-lived certificates are crypto-agility you get for free. If renewal is automatic, an algorithm migration is just a slightly unusual renewal.

---

## Try It

[Conrad v0.2.0](https://github.com/davidemaggi/Conrad/releases/tag/v0.2.0) ships it. Start it with Docker:

```sh
docker run -d --name conrad -p 80:80 -p 443:443 \
  -e CONRAD_HOSTNAMES=ca.home.lab -v conrad-data:/data \
  ghcr.io/davidemaggi/conrad:latest
```

Then check what your connection negotiates. You need OpenSSL 3.5 or later. On a Mac, the `openssl` in `/usr/bin` is actually LibreSSL and won't know what you're talking about, so use the Homebrew one:

```sh
echo | openssl s_client -connect ca.home.lab:443 -groups X25519MLKEM768 2>/dev/null \
  | grep "Negotiated TLS1.3 group"
# Negotiated TLS1.3 group: X25519MLKEM768
```

Or skip the terminal: open Settings → Cryptography in the UI and watch the handshake counter go up as your browser reloads the page.

My own homework is done, at least the part Go lets me do. When `crypto/x509` learns ML-DSA, the certificates are next.

---

## Further Reading

- [Conrad on GitHub](https://github.com/davidemaggi/Conrad) and [PR #1](https://github.com/davidemaggi/Conrad/pull/1), the change described here.
- [Conrad's post-quantum status docs](https://github.com/davidemaggi/Conrad/blob/main/docs/configuration.md#post-quantum-status): every option, plus what is and isn't supported.
- [Anthropic Didn't Break the Internet. It Wrote a Very Long Footnote.](/posts/anthropic-didnt-break-the-internet-lattice-papers): the post that assigned the homework.
- [CIRG statement](https://cirg.org/statements/1/): the recommendations this PR follows.
- [Cloudflare: PQ is still safe](https://blog.cloudflare.com/pq-is-still-safe/): why ML-KEM is still the right bet.
