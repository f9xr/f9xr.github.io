# Agent Discovery Setup (RFC 8288 / DNS-AID / Markdown for Agents)

This document tracks the `isitagentready.com` audit goals for `https://f9xr.org`
and what each one requires. Some goals are satisfied by files in this repo
(served by GitHub Pages); four require changes in the **Cloudflare dashboard**
(the site is GitHub Pages origin, proxied by Cloudflare).

## Status

| Goal | In-repo artifact | Still required |
|---|---|---|
| Link response headers | — (values in §1 below) | Cloudflare Transform Rule — see §1 |
| DNS-AID records | — | Cloudflare DNS records + DNSSEC — see §2 |
| Markdown for Agents | — | Enable Cloudflare feature — see §3 |
| OAuth/OIDC discovery | *intentionally omitted* (no auth backend) | — |
| OAuth Protected Resource | *intentionally omitted* (no auth backend) | — |
| auth.md | `/auth.md` ✅ self-contained | — |
| MCP Server Card | `/.well-known/mcp/server-card.json` ✅ | Deploy a live `/mcp` endpoint — see §4 |
| Agent Skills index | `/.well-known/agent-skills/index.json` ✅ | — |
| ARD manifest | `/.well-known/ai-catalog.json` ✅ | — |
| robots.txt AI crawler policy | `robots.txt` ✅ (after deploy) | Remove Cloudflare managed robots.txt block — see §6 |

Also updated: `robots.txt` (`Agentmap:` directive) and `index.html` `<link>` hints.

> **Note:** The legacy `_headers` file has been removed from the repo, since
> GitHub Pages ignores it. The header values in §1 are the source of truth and
> work as-is if the site is ever moved to Cloudflare Pages or Netlify. On GitHub
> Pages, apply the values via the Cloudflare Transform Rules below.

---

## 1. Link response headers (RFC 8288)

Cloudflare dashboard → `f9xr.org` zone → **Rules → Transform Rules → Modify
Response Header** → **Create rule**.

- **Rule name**: `Link headers for agent discovery`
- **When incoming requests match** (Custom filter expression):

  ```
  (http.host eq "f9xr.org" and http.request.uri.path eq "/")
  ```

- **Then**: **Set static** header
  - **Header name**: `Link`
  - **Value**:

    ```
    </.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json", </.well-known/ai-catalog.json>; rel="service-desc"; type="application/json", </llms.txt>; rel="service-desc"; type="text/plain", </.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json", </auth.md>; rel="describedby"; type="text/markdown"
    ```

- **Deploy**.

Verify:

```bash
curl -sI https://f9xr.org/ | findstr /I "link"
```

---

## 2. DNS-AID records (RFC 9460 SVCB/HTTPS)

Cloudflare dashboard → `f9xr.org` zone → **DNS → Records → Add record**. Add
the following records (Cloudflare's DNS editor accepts `SVCB`/`HTTPS` types):

```dns
_index._agents.f9xr.org.   3600 IN HTTPS 1 . alpn="agents" port=443
_a2a._agents.f9xr.org.     3600 IN SVCB  1 f9xr.org. alpn="a2a" port=443 mandatory=alpn,port
_catalog._agents.f9xr.org. 3600 IN TXT   "url=https://f9xr.org/.well-known/ai-catalog.json"
```

`_catalog._agents` is the ARD spec's DNS pointer to the ai-catalog manifest
(reported only). Use numeric `keyNNNNN` names for any experimental parameters
until they are registered.

**DNSSEC** — Go to the zone → **DNS → Settings → DNSSEC** → **Enable DNSSEC**,
then add the generated **DS record** at your registrar so validating resolvers
return authenticated data.

Verify (DNS-over-HTTPS, as the scanner does):

```bash
curl -s "https://cloudflare-dns.com/dns-query?name=_a2a._agents.f9xr.org&type=SVCB" -H "accept: application/dns-json"
```

---

## 3. Markdown for Agents

Requires a **Pro or Business** Cloudflare plan.

Cloudflare dashboard → `f9xr.org` zone → **AI Crawl Control** → enable
**Markdown for Agents**.

Or via API:

```bash
curl -X PATCH "https://api.cloudflare.com/client/v4/zones/{zone_tag}/settings/content_converter" \
  --header "Content-Type: application/json" \
  --header "Authorization: Bearer {api_token}" \
  --data-raw '{"value":"on"}'
```

Verify — the response should be `Content-Type: text/markdown`:

```bash
curl -sI https://f9xr.org/ -H "Accept: text/markdown"
```

---

## 4. MCP Server Card endpoint

`/.well-known/mcp/server-card.json` advertises a Streamable HTTP MCP transport at
`https://f9xr.org/mcp`. GitHub Pages is static and cannot serve the MCP
handshake, so that endpoint must be provided by a Worker (or other host) before
agents can connect. Until then the card is a valid discovery document but the
transport will not respond.

---

## 5. OAuth goals — intentionally not published

`ai.txt` and `/auth.md` state that F9XR runs no authenticated APIs. Publishing
`oauth-authorization-server`, `openid-configuration`, or
`oauth-protected-resource` would advertise endpoints that do not exist, so they
are deliberately omitted. If a real identity provider is ever added (e.g.
Cloudflare Access), publish the matching metadata and set the issuer in
`/auth.md`.

---

## 6. Cloudflare managed robots.txt (AI crawler policy)

Target policy for `f9xr.org`: **allow search and AI retrieval/citation, block
model training**. The origin `robots.txt` in the `f9xr.github.io` repo is the
source of truth. It has:

- `Content-Signal: search=yes`, `ai-input=yes`, `ai-train=no`,
  `use=reference`
- `Disallow: /` groups for the 16 training crawlers (GPTBot, ClaudeBot,
  anthropic-ai, Claude-Web, Google-Extended, Applebot-Extended, CCBot,
  Bytespider, ImagesiftBot, meta-externalagent, cohere-ai,
  MistralAI-Training, KimiBot, Diffbot, omgili, ICC-Crawler)
- Search and retrieval agents (Googlebot, Bingbot, OAI-SearchBot,
  ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot,
  Perplexity-User) allowed under `User-agent: *`

Cloudflare currently prepends a `# BEGIN Cloudflare Managed content` block
before the origin file. That block does **not** match the policy:

- Its signal is `Content-Signal: search=yes,ai-train=no,use=reference`. It has
  no `ai-input=yes`.
- It blocks 30+ crawlers, including search crawlers such as Baiduspider,
  PetalBot and GoogleOther, and training crawlers that are not in the origin
  list.
- Cloudflare does not let you edit or delete single lines inside this block.

### Step 1 — Deploy the origin robots.txt first

The updated `robots.txt` must be live on GitHub Pages before Cloudflare stops
injecting, or the live file will fall back to the older origin file.

1. Commit and push `robots.txt` in the `f9xr.github.io` repo.
2. Wait for GitHub Pages to deploy (usually 1–2 minutes).
3. Check the raw origin file (this bypasses Cloudflare):

   ```bash
   curl -s https://raw.githubusercontent.com/f9xr/f9xr.github.io/main/robots.txt | findstr /I "ai-input GPTBot"
   ```

   You should see the `ai-input=yes` line and the `User-agent: GPTBot` group.

### Step 2 — Remove the managed block (recommended)

Do not rely on the old comment in `robots.txt` that says to keep the values in
line with Cloudflare's managed section. Removing the block makes the repo file
the only source of truth.

1. Sign in at <https://dash.cloudflare.com/> and select the **f9xr.org** zone.
2. Open **Security → Settings**
   (<https://dash.cloudflare.com/?to=/:account/:zone/security/settings>).
3. In the filter, choose **Bot traffic**.
4. Select **AI Crawler and Agent access policies** (older name: **Configure AI
   bot policies**).
5. Set the three actions:
   - **Search**: **Allow (do not block)**
   - **Agent**: **Allow (do not block)**
   - **Training**: **Disallow** (or **Allow (do not block)** if you do not want
     Cloudflare to hold a training policy; with the sync off below it injects
     nothing either way)
   - If the panel lists **Personal Agents**, leave them on **Allow (do not
     block)**.
6. Turn **Enable Bot Preference Sync** **OFF**.
7. Select **Save**.
8. Open **AI Crawl Control** (left menu in the zone) → **Directives** tab and
   check the managed robots.txt status card at the top:
   - It should no longer say **Cloudflare Managed**.
   - If it still shows managed, open its **Managed robots.txt** control (older
     UI: **Overview → Control AI Crawlers → Managed robots.txt** or **AI Crawl
     Control → Signals**) and select **Disable robots.txt configuration**, then
     save. Older labels for the same control include **Set your preference to
     block training in robots.txt** and **Content Signals Policy**; both inject
     content and must not be selected.
9. Do not turn either control back on. The Security Settings panel and the AI
   Crawl Control panel write the same setting and can overwrite each other.

No cache purge is needed. Cloudflare applies the change in a few seconds.

### Step 3 — Trim instead of removing (only if the managed block must stay)

Cloudflare cannot keep only selected lines of its managed block. The closest
trim is the Training-only block:

1. Go to **Security → Settings → Bot traffic → AI Crawler and Agent access
   policies**.
2. Set **Search** to **Allow (do not block)** and **Agent** to **Allow (do not
   block)**. Set **Training** to **Disallow**.
3. Turn **Enable Bot Preference Sync** **ON** and select **Save**.

This removes the Search and Agent directives from the managed block. Limits:

- Cloudflare still writes its own signal line
  (`search=yes,ai-train=no,use=reference`, no `ai-input=yes`). You cannot add
  `ai-input=yes` to the managed block.
- Cloudflare still uses its own training-crawler list, which can include more
  bots than the 16 in the origin file (for example Baiduspider, PetalBot and
  GoogleOther in the block served today).
- The managed block always sits in front of the origin file, so both signal
  sections appear.

If the live rules must match the origin file exactly, use Step 2.

### Step 4 — Check that no crawler block remains elsewhere

1. Go to **AI Crawl Control → Crawlers**.
2. Check the **Action** column. Per-crawler **Block** actions create a WAF rule
   and can block crawlers even after the `robots.txt` block is gone.
3. Remove or set to **Allow** any block on search or retrieval agents
   (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot,
   Claude-User, PerplexityBot, Perplexity-User). Keep blocks only on training
   crawlers if you want edge enforcement.

### Step 5 — Verify the live file

```bash
curl -s https://f9xr.org/robots.txt | findstr /I /C:"Cloudflare Managed"
```

Expected: no output. Then:

```bash
curl -s https://f9xr.org/robots.txt | findstr /I "Content-Signal"
```

Expected: four lines from the origin file:

```txt
Content-Signal: search=yes
Content-Signal: ai-input=yes
Content-Signal: ai-train=no
Content-Signal: use=reference
```

Then check the crawler groups:

```bash
curl -s https://f9xr.org/robots.txt | findstr /I /C:"User-agent: GPTBot" /C:"User-agent: ClaudeBot" /C:"User-agent: OAI-SearchBot" /C:"User-agent: ChatGPT-User" /C:"User-agent: PerplexityBot"
```

Expected: GPTBot and ClaudeBot appear in the training block with `Disallow: /`.
OAI-SearchBot, ChatGPT-User and PerplexityBot do not appear with a `Disallow`;
they are covered by the `User-agent: *` allow group.

Also confirm in **AI Crawl Control → Directives** that **Content Signals** shows
**Declared** and the status card no longer shows Cloudflare managed.

### Optional: API check and update

The same switches are fields in the zone Bot Management configuration.

- Read: `GET https://api.cloudflare.com/client/v4/zones/{zone_id}/bot_management`
- Update: `PUT https://api.cloudflare.com/client/v4/zones/{zone_id}/bot_management`

In the response, check `result.is_robots_txt_managed` and
`result.bot_preference_sync_enabled`. To remove the managed block, send the
current configuration back with both fields set to `false`:

```json
{
  "is_robots_txt_managed": false,
  "bot_preference_sync_enabled": false
}
```

Keep every other field from the `GET` response unchanged so bot settings are
not reset. Use an API token with **Zone Settings Edit** (or **Bot Management
Edit**) permission for the f9xr.org zone.
