// Repo-wide quality gate. No build step, no browser: fails CI on encoding
// drift, line-ending drift, malformed HTML, duplicate ids, invalid JSON-LD and
// the accessibility flags that are objectively checkable from markup alone.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'parse5';

const ROOT = process.cwd();
const SKIP_DIRS = /^(node_modules|marketingskills|docs|audit|seo-intelligence|partials|variants|\.git|\.kilo|\.github|\.well-known)$/i;
const TEXT_EXT = /\.(html|js|css|json|md|txt|xml|yml|yaml)$/i;
const MOJIBAKE = [/\uFFFD/, /\u00E2\u20AC/, /\u00C3[\u201A\u0192]/];

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) {
            if (!SKIP_DIRS.test(name)) walk(p, out);
        } else out.push(p);
    }
    return out;
}

const files = walk(ROOT);
const textFiles = files.filter((f) => {
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    if (!TEXT_EXT.test(f)) return false;
    if (/^src\/input\.css$/.test(rel)) return true; // source, checked
    if (/^assets\/css\/tailwind\.css$/.test(rel)) return false; // generated, single line
    if (/^package-lock\.json$/.test(rel)) return false; // npm-owned
    return true;
});
const htmlFiles = files.filter((f) => /\.html$/i.test(f) && !/^f9xr-site-mindmap\.html$/.test(relative(ROOT, f)) && !/marketingskills/i.test(f));

const fail = [];
const note = (msg) => fail.push(msg);

// ---- encoding / line endings / final newline ----
for (const f of textFiles) {
    const rel = relative(ROOT, f);
    const buf = readFileSync(f);
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) note(`${rel}: UTF-8 BOM`);
    let t;
    try {
        t = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
        note(`${rel}: not valid UTF-8`);
        continue;
    }
    if (MOJIBAKE.some((re) => re.test(t))) note(`${rel}: replacement char / mojibake`);
    if (t.includes('\r\n')) note(`${rel}: CRLF line endings (editorconfig requires LF)`);
    if (!/\n$/.test(t)) note(`${rel}: no final newline`);
}

// ---- HTML invariants ----
const ldBlocks = [];
let duplicateIds = 0, blankNoRel = 0, imgNoAlt = 0;

for (const f of htmlFiles) {
    const rel = relative(ROOT, f);
    const t = readFileSync(f, 'utf8');

    if (/<html(?![^>]*\blang=)/i.test(t)) note(`${rel}: <html> without lang`);
    if (!/<meta[^>]+charset=["']?utf-8/i.test(t)) note(`${rel}: missing charset declaration`);
    if (/(maximum-scale\s*=\s*1(\.0)?\b|[^-]user-scalable\s*=\s*no)/i.test(t)) note(`${rel}: zoom disabled in viewport`);

    let doc;
    try {
        doc = parse(t, { onParseError: (e) => note(`${rel}: parse error ${e.code}`) });
    } catch (e) {
        note(`${rel}: parse failed (${e.message})`);
        continue;
    }

    const ids = new Set();
    const walkNode = (n) => {
        if (n.attrs) {
            const id = n.attrs.find((a) => a.name === 'id')?.value;
            if (id) {
                if (ids.has(id)) {
                    duplicateIds++;
                    note(`${rel}: duplicate id "${id}"`);
                }
                ids.add(id);
            }
            if (n.tagName === 'img' && !n.attrs.some((a) => a.name === 'alt')) {
                imgNoAlt++;
                note(`${rel}: <img> without alt`);
            }
            if (n.tagName === 'a' && n.attrs.some((a) => a.name === 'target' && a.value === '_blank')
                && !n.attrs.some((a) => a.name === 'rel' && /noopener|noreferrer/.test(a.value))) {
                blankNoRel++;
                note(`${rel}: target=_blank anchor without rel=noopener`);
            }
            if (n.tagName === 'script' && n.attrs.some((a) => a.name === 'type' && a.value === 'application/ld+json')) {
                ldBlocks.push({ rel, text: n.childNodes.map((c) => c.value || '').join('') });
            }
        }
        (n.childNodes || []).forEach(walkNode);
        if (n.content) walkNode(n.content);
    };
    walkNode(doc);
}

for (const b of ldBlocks) {
    try {
        JSON.parse(b.text);
    } catch (e) {
        note(`${b.rel}: invalid JSON-LD (${e.message})`);
    }
}

// ---- report ----
const sitePages = htmlFiles.length;
const encChecked = textFiles.length;
console.log(`checked ${encChecked} text files, ${sitePages} HTML pages, ${ldBlocks.length} JSON-LD blocks`);
console.log(`html: duplicate ids=${duplicateIds}, img without alt=${imgNoAlt}, target=_blank without rel=${blankNoRel}`);
if (fail.length) {
    console.error(`\nQUALITY CHECK FAILED (${fail.length}):`);
    for (const m of fail.slice(0, 60)) console.error('  - ' + m);
    if (fail.length > 60) console.error(`  … and ${fail.length - 60} more`);
    process.exit(1);
}
console.log('quality check passed');
