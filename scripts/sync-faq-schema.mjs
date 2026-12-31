// Regenerates the FAQPage JSON-LD on every page from the FAQ section that is
// actually visible on the page, so structured data can never drift from the
// copy (Google ignores / penalises FAQ markup that is not on the page).
//
// Usage:
//   node scripts/sync-faq-schema.mjs          # rewrite pages in place
//   node scripts/sync-faq-schema.mjs --check  # exit 1 if any page is out of sync
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'parse5';

const ROOT = process.cwd();
const SKIP = /^(node_modules|marketingskills|docs|audit|variants|\.git|\.kilo|\.github|\.well-known|\.freepi)$/i;
const CHECK = process.argv.includes('--check');

// Sections that hold real FAQ items (excludes look-alike accordions such as
// the ICAI advisory block on services/indian-professionals.html).
const FAQ_CONTAINERS = new Set(['faq', 'faq-bot', 'aeo-qa', 'ts-faq-section']);

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) {
            if (!SKIP.test(name)) walk(p, out);
        } else if (/\.html$/i.test(name)) out.push(p);
    }
    return out;
}

function attr(node, name) {
    const a = (node.attrs || []).find((x) => x.name === name);
    return a ? a.value : '';
}

function text(node) {
    let s = '';
    const visit = (n) => {
        if (n.nodeName === '#text') s += n.value || '';
        (n.childNodes || []).forEach(visit);
    };
    visit(node);
    return s.replace(/\s+/g, ' ').trim();
}

/** Visible FAQ Q&A pairs, in document order. */
function visibleFaq(raw) {
    const doc = parse(raw);
    const items = [];
    const visit = (n, inFaq) => {
        const id = n.tagName === 'section' || n.tagName === 'div' ? attr(n, 'id') : '';
        const inside = inFaq || FAQ_CONTAINERS.has(id);
        if (inside && n.tagName === 'div' && /\bfaq-item\b/.test(attr(n, 'class'))) {
            let q = '';
            let a = '';
            const sub = (x) => {
                if (!q && x.tagName === 'button') q = text(x);
                if (!a && x.tagName === 'div' && /\bfaq-(answer|content)\b/.test(attr(x, 'class'))) a = text(x);
                (x.childNodes || []).forEach(sub);
            };
            (n.childNodes || []).forEach(sub);
            if (q && a) items.push({ q, a });
        }
        (n.childNodes || []).forEach((c) => visit(c, inside));
    };
    visit(doc, false);
    return items;
}

function questionEntries(items) {
    return items.map((it) => ({
        '@type': 'Question',
        name: it.q,
        acceptedAnswer: { '@type': 'Answer', text: it.a },
    }));
}

function faqNode(items) {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: questionEntries(items),
    };
}

/** Find the [start, end] of the JSON array that follows "mainEntity". */
function findMainEntityArray(json) {
    const key = json.indexOf('"mainEntity"');
    if (key === -1) return null;
    const start = json.indexOf('[', key);
    if (start === -1) return null;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < json.length; i++) {
        const c = json[i];
        if (inStr) {
            if (esc) esc = false;
            else if (c === '\\') esc = true;
            else if (c === '"') inStr = false;
            continue;
        }
        if (c === '"') inStr = true;
        else if (c === '[') depth++;
        else if (c === ']') {
            depth--;
            if (depth === 0) return [start, i];
        }
    }
    return null;
}

function reindent(json, indent) {
    return json
        .split('\n')
        .map((line, i) => (i === 0 ? line : indent + line))
        .join('\n');
}

function syncPage(raw) {
    const items = visibleFaq(raw);
    if (!items.length) return { changed: false, raw, items: 0 };

    const wanted = questionEntries(items);
    const wantedJson = JSON.stringify(wanted);

    let changed = false;
    let handled = false;

    const out = raw.replace(
        /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/g,
        (whole, open, body, close) => {
            if (handled) return whole;
            let parsed;
            try {
                parsed = JSON.parse(body);
            } catch {
                return whole;
            }
            const nodes = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
            const hasFaq = nodes.some((o) => o && o['@type'] === 'FAQPage');
            if (!hasFaq) return whole;
            handled = true;

            const span = findMainEntityArray(body);
            if (!span) return whole;
            const current = body.slice(span[0], span[1] + 1);
            try {
                if (JSON.stringify(JSON.parse(current)) === wantedJson) return whole;
            } catch {
                /* malformed array: fall through and rewrite it */
            }

            // Keep the block's readable formatting: pretty-print the array at
            // the indentation level of the key it belongs to.
            const lineStart = body.lastIndexOf('\n', span[0]) + 1;
            const baseIndent = body.slice(lineStart, span[0]).replace(/[^\s]/g, ' ');
            const pretty = JSON.stringify(wanted, null, 2)
                .split('\n')
                .map((line, i) => (i === 0 ? line : baseIndent + line))
                .join('\n');
            const nextBody = body.slice(0, span[0]) + pretty + body.slice(span[1] + 1);
            changed = true;
            return `${open}${nextBody}${close}`;
        }
    );

    if (!handled) {
        // Page has a visible FAQ but no FAQPage markup: add one before </head>.
        const block = `    <script type="application/ld+json">\n${reindent(
            JSON.stringify(faqNode(items), null, 2),
            '    '
        )}\n    </script>\n`;
        const idx = out.search(/<\/head>/i);
        if (idx === -1) return { changed: false, raw, items: items.length, warning: 'no </head>' };
        changed = true;
        return { changed, raw: out.slice(0, idx) + block + out.slice(idx), items: items.length };
    }

    return { changed, raw: out, items: items.length };
}

let touched = 0;
const stale = [];
for (const file of walk(ROOT)) {
    const rel = relative(ROOT, file).split('\\').join('/');
    const raw = readFileSync(file, 'utf8');
    if (!/faq-item/.test(raw)) continue;
    const result = syncPage(raw);
    if (result.warning) console.log(`! ${rel}: ${result.warning}`);
    if (!result.changed) continue;
    stale.push(rel);
    if (CHECK) continue;
    writeFileSync(file, result.raw, 'utf8');
    touched++;
    console.log(`updated ${rel} (${result.items} questions)`);
}

if (CHECK) {
    if (stale.length) {
        console.error(`FAQ schema out of sync on ${stale.length} page(s):`);
        stale.forEach((r) => console.error('  - ' + r));
        process.exit(1);
    }
    console.log('FAQ schema in sync on every page');
} else {
    console.log(touched ? `synced FAQ schema on ${touched} page(s)` : 'FAQ schema already in sync');
}
