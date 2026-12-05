# Umami (self-hosted analytics)

Cookieless visit statistics for monkeyproof.dev. This runs on its own, separate from the blog image.

## 1. Deploy it as a Portainer stack

Umami sits behind the Cloudflare Tunnel: no port is published on the host, and `cloudflared` reaches
the container as `http://umami:3000` over a shared Docker network.

1. **Find the tunnel network.** In Portainer → Containers → the `cloudflared` container → Connected
   networks, note the network name (e.g. `cloudflared_default`). That's `TUNNEL_NETWORK`.
   If `cloudflared` runs with `network_mode: host`, drop the `tunnel` network and add
   `ports: ["127.0.0.1:3000:3000"]` to `umami` instead, then point the tunnel at `localhost:3000`.
2. **Create the stack.** Stacks → Add stack → name `umami`, then either:
   - **Repository**: URL of this repo, reference `refs/heads/main`, compose path
     `docker/umami/docker-compose.yml` (optionally enable GitOps updates), or
   - **Web editor**: paste `docker-compose.yml`.
3. **Environment variables** (same section of the form). Generate each secret with
   `openssl rand -hex 32` (keep the hex format: `POSTGRES_PASSWORD` goes into a URL, so avoid `@ : / #`):

   | Name | Value |
   |---|---|
   | `APP_SECRET` | random hex |
   | `TWO_FACTOR_ENCRYPTION_KEY` | random hex |
   | `POSTGRES_PASSWORD` | random hex |
   | `TUNNEL_NETWORK` | network from step 1 |

4. **Deploy the stack** and wait for `umami` to show *healthy*.
5. **Public hostname on the tunnel.** Cloudflare Zero Trust → Networks → Tunnels → your tunnel →
   Public Hostname → Add: `stats.davidemaggi.dev`, service `HTTP` → `umami:3000`.
   (If the tunnel is configured with a local `config.yml` instead, add the same ingress rule there.)

Umami reads Cloudflare's `cf-connecting-ip` and `cf-ipcountry` headers out of the box, so visitor
location works through the tunnel with no extra settings.

Using another host? Change `SITE.analytics.scriptUrl` in `src/config.ts` to match.

## 2. Create the website

1. Open the dashboard and log in as `admin` / `umami`. You'll be asked to change the password right away.
2. Settings → Websites → Add website: name `MonkeyProof`, domain `monkeyproof.dev`.
3. Copy the **Website ID**.

## 3. Turn it on in the blog

In `src/config.ts`:

```ts
analytics: {
  enabled: true,
  scriptUrl: "https://stats.davidemaggi.dev/script.js",
  websiteId: "<the id>",
  domains: ["monkeyproof.dev"],
},
```

Bump `UPDATED` in `src/pages/privacy.astro` in the same commit: the visit-statistics section
appears automatically once `enabled` is true and `websiteId` is set.

The script is only included in production builds and only runs on the hostnames in `domains`, so
`npm run dev` and `npm run preview` on localhost are never counted.

## Notes

- `SALT_ROTATION=daily` is set on purpose: the privacy page says the session hash changes every day.
  Don't remove it without updating that page.
- Backups: the data lives in the `umami-db-data` volume. From Portainer → `umami-db` → Console:
  `pg_dump -U umami umami > /tmp/umami.sql`.
- Updates: Portainer → stack → *Pull and redeploy* (or GitOps). Pin `UMAMI_TAG` if you want to
  choose when to jump versions.
- Cloudflare: don't put the stats hostname behind Access or a WAF challenge, or the tracker requests
  from visitors get blocked.
- If you add a Content-Security-Policy to `docker/nginx.conf`, allow the stats host in `script-src`
  and `connect-src`.
