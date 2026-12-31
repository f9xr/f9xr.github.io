# Design & copy variants (internal)

Concept mockups for choosing a homepage direction. Nothing here ships to production.

| File | Direction | Copy voice |
| --- | --- | --- |
| `index.html` | Chooser | — |
| `design-a.html` | Refined Carbon (dark, closest to live site) | A · Precision engineering |
| `design-b.html` | Editorial Snow (light, magazine layout) | B · Problem-first clarity |
| `design-c.html` | Blueprint Console (bento, mono labels) | C · Quiet confidence |
| `copy-options.html` | Side-by-side headline/subhead/CTA sets + guardrails | — |

Preview from the repo root, e.g. `npx http-server -p 8767`, then open `/variants/`.

These files are excluded from Tailwind's content scan (`assets/js/tailwind.config.js`),
the quality gate (`scripts/check-quality.mjs`), the partial sync (`scripts/sync-partials.mjs`),
and are not listed in the sitemap or search index. They carry `noindex, nofollow`.

Facts policy: all numbers are the current homepage's self-reported figures, relabeled;
avatar/proof placeholders stay labeled illustrative; no expert names, addresses, or
results were invented for the mockups.
