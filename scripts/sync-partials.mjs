#!/usr/bin/env node
/**
 * Syncs the shared HTML partials (partials/head-common.html and
 * partials/footer.html) into the static pages and assets/js/layout.js.
 *
 * The site is served as plain static HTML (GitHub Pages), so partials are
 * compiled into every page at author time instead of fetched at runtime.
 * Each generated region sits between `<!-- partial:NAME:start -->` and
 * `<!-- partial:NAME:end -->` (or the JS comment equivalents in layout.js).
 *
 * Usage:
 *   node scripts/sync-partials.mjs          rewrite every generated region
 *   node scripts/sync-partials.mjs --check  fail if any region is stale
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

const SKIP_DIRS = new Set([
    'node_modules',
    'marketingskills',
    'docs',
    'audit',
    'seo-intelligence',
    '.git',
    '.kilo',
    '.well-known',
    'variants',
    '.github',
    'partials',
]);
const EXCLUDED_PAGES = new Set([
    'error.html',
    'services/index.html',
    'pages/case-studies.html',
    'f9xr-site-mindmap.html',
]);
const HEAD_START = '<!-- partial:head-common:start -->';
const HEAD_END = '<!-- partial:head-common:end -->';
const FOOTER_START = '<!-- partial:footer:start -->';
const FOOTER_END = '<!-- partial:footer:end -->';
// Static footers kept on the two standalone pages; layout.js serves the
// other pages at runtime from the same partial.
const FOOTER_PAGES = new Map([
    ['index.html', { ctaHref: '#book' }],
    ['404.html', { ctaHref: '/pages/contact.html#book' }],
]);
const LAYOUT_JS = 'assets/js/layout.js';
const LAYOUT_START = '/* partial:footer:start */';
const LAYOUT_END = '/* partial:footer:end */';
const LAYOUT_TOKENS = { ctaHref: '/pages/contact.html#book' };

function read(file) {
    return readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
}

function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function render(template, tokens, source) {
    return template
        .replace(/\r\n/g, '\n')
        .replace(/\{\{(\w+)\}\}/g, function (_, key) {
            if (!(key in tokens)) {
                throw new Error('Missing token ' + key + ' for ' + source);
            }
            return tokens[key];
        });
}

function blockRegex(start, end) {
    return new RegExp(
        '([ \\t]*)' + escapeRe(start) + '\\r?\\n[\\s\\S]*?([ \\t]*)' + escapeRe(end),
        'm',
    );
}

function buildBlock(indent, start, end, body) {
    const lines = body
        .replace(/\r\n/g, '\n')
        .replace(/\n+$/, '')
        .split('\n');
    return (
        indent +
        start +
        '\n' +
        lines.map((line) => (line.length ? indent + line : line)).join('\n') +
        '\n' +
        indent +
        end
    );
}

function listHtml(dir, out) {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        const stat = statSync(full);
        if (stat.isDirectory()) {
            if (!SKIP_DIRS.has(name)) listHtml(full, out);
        } else if (/\.html$/i.test(name)) {
            out.push(relative(ROOT, full).replace(/\\/g, '/'));
        }
    }
    return out;
}

const headPartial = read('partials/head-common.html');
const footerPartial = read('partials/footer.html');
const pages = listHtml(ROOT, []).sort();
const stale = [];
const changed = [];
const mismatched = [];

function syncRegion(file, start, end, expectedBody, required) {
    const text = read(file);
    const re = blockRegex(start, end);
    const match = text.match(re);
    if (!match) {
        if (required) mismatched.push(file + ' (missing ' + start + ' ... ' + end + ')');
        return;
    }
    const indent = match[1];
    const block = buildBlock(indent, start, end, expectedBody);
    if (match[0] === block) return;
    if (CHECK) {
        stale.push(file);
        return;
    }
    writeFileSync(join(ROOT, file), text.replace(re, () => block), 'utf8');
    changed.push(file);
}

for (const file of pages) {
    if (EXCLUDED_PAGES.has(file)) continue;
    syncRegion(file, HEAD_START, HEAD_END, headPartial, true);
    if (FOOTER_PAGES.has(file)) {
        const body = render(footerPartial, FOOTER_PAGES.get(file), file);
        syncRegion(file, FOOTER_START, FOOTER_END, body, true);
    }
}

syncRegion(
    LAYOUT_JS,
    LAYOUT_START,
    LAYOUT_END,
    'var FOOTER_HTML = ' + JSON.stringify(render(footerPartial, LAYOUT_TOKENS, LAYOUT_JS)) + ';',
    true,
);

if (mismatched.length) {
    console.error('Marker errors:\n  ' + mismatched.join('\n  '));
    process.exit(1);
}

if (CHECK) {
    if (stale.length) {
        console.error(
            'Out-of-sync partial regions (' +
                stale.length +
                '). Run `npm run sync:partials`:\n  ' +
                stale.join('\n  '),
        );
        process.exit(1);
    }
    console.log('Partials in sync (' + (pages.length - EXCLUDED_PAGES.size) + ' pages + layout.js).');
} else if (changed.length) {
    console.log('Rewrote partial regions in:\n  ' + changed.join('\n  '));
} else {
    console.log('Partials already in sync.');
}
