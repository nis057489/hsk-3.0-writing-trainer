/*
 * Build the character curriculum from the official syllabus (src/data/syllabus.json, extracted from
 * the supplied HSK 考试大纲 PDF), learner glosses (src/data/hsk.json), Make Me a Hanzi decompositions
 * and Hanzi Writer stroke data. Writes:
 *   src/data/hanzi/characters.json   one record per unique character + the official word list
 *   src/data/hanzi/strokes-N.json    stroke data grouped by reading level (0 = foundations)
 *   docs/data-audit.md               coverage and discrepancy report
 * Run: npm run hanzi:build   (add --check to verify the committed output is current)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { definitionForReading } from '../src/lib/reading.mjs';
import { STROKES, ORDER_RULES, STRUCTURES, COMPONENTS, CONFUSABLES } from '../src/data/foundations.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const check = process.argv.includes('--check');
const strokeDir = dirname(require.resolve('hanzi-writer-data/package.json'));

const syllabus = read('src/data/syllabus.json');
const cards = read('src/data/hsk.json');
const learnerGlosses = read('src/data/learner-glosses.json');
const mmah = new Map(readFileSync(join(root, 'data-sources/makemeahanzi/dictionary.txt'), 'utf8').trim().split('\n').map(line => { const d = JSON.parse(line); return [d.character, d]; }));
const strokeCache = new Map();
function strokes(char) {
    if (!strokeCache.has(char)) {
        const file = join(strokeDir, `${char}.json`);
        strokeCache.set(char, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
    }
    return strokeCache.get(char);
}

const clean = text => text.replace(/[0-9]/g, '');
const toneless = p => p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/v/g, 'u').replace(/[^a-z]/g, '');
const isHan = ch => /\p{Script=Han}/u.test(ch);
const SKIP = /^(?:(?:old |archaic |erroneous )?variant of|surname|CL:|Taiwan pr|also pr\.|see |used in |(?:\(old\)|\(archaic\)|\(Tw\)|\(dialect\)))/i;
function concise(meaning, max = 46) {
    if (!meaning) return '';
    const shorten = s => {
        if (s.length <= 50) return s;
        const stop = s.search(/[:,(]/);
        return (stop > 8 && stop <= 50 ? s.slice(0, stop) : s.slice(0, s.lastIndexOf(' ', 48))).trim() + (stop > 8 && stop <= 50 ? '' : ' …');
    };
    const senses = meaning.split(/;\s*/).map(s => shorten(s.replace(/\s+/g, ' ').trim())).filter(s => s && !SKIP.test(s));
    const out = [];
    for (const sense of senses) {
        if (out.length && [...out, sense].join('; ').length > max) break;
        out.push(sense);
        if (out.length === 3) break;
    }
    return out.join('; ') || meaning.split(';')[0].trim();
}

// ---- Official lists -------------------------------------------------------------------------
const reading = new Map(), writing = new Map();
for (const c of syllabus.characters) (c.kind === 'recognize' ? reading : writing).set(c.hanzi, c);
const audit = { notes: [], warnings: [] };
const fail = message => { throw new Error(message); };
for (const [char] of writing) if (!reading.has(char)) fail(`Handwriting character ${char} is missing from the reading list`);

// Learner glosses: syllabus-aligned dictionary built by src/data/convert.cjs (legacy hsk.json).
const dictionary = new Map(), allEntries = new Map();
for (const card of cards) {
    if (card.level?.includes('radical')) continue;
    if (!dictionary.has(card.hanzi)) dictionary.set(card.hanzi, card);
    allEntries.set(card.hanzi, [...(allEntries.get(card.hanzi) || []), card]);
}
const extraGlosses = { '没事': 'it is all right; nothing is wrong', '哪个': 'which one', '那个': 'that one', '你好': 'hello', '一下': 'once; a little while', '这个': 'this one', '冰激凌': 'ice cream', '电子书': 'e-book', '红绿灯': 'traffic lights', '检票': 'to check tickets' };
function gloss(hanzi, pinyin) {
    for (const p of pinyin.split('/')) {
        const own = learnerGlosses[`${hanzi}|${p}`];
        if (own) return typeof own === 'string' ? own : own.meaning;
    }
    return extraGlosses[hanzi] || definitionForReading(dictionary.get(hanzi), pinyin)?.meaning || '';
}

// ---- Words ----------------------------------------------------------------------------------
const words = syllabus.vocabulary.map(v => ({ id: v.id, h: clean(v.hanzi), p: v.pinyin, m: concise(gloss(clean(v.hanzi), v.pinyin), 52), l: v.level, pg: v.page }));
const missingGloss = words.filter(w => !w.m);

// ---- Readings: which pronunciation of each character the official words use ------------------
const charReadings = new Map(); // char -> Map(toneless -> tone-marked)
function candidates(char) {
    if (charReadings.has(char)) return charReadings.get(char);
    const map = new Map(); // toneless -> tone-marked forms, dictionary order
    const add = p => { const key = toneless(p), form = p.replace(/\s+/g, '').normalize('NFC'); if (key && !(map.get(key) || []).includes(form)) map.set(key, [...(map.get(key) || []), form]); };
    for (const card of allEntries.get(char) || []) { add(card.pinyin); for (const r of card.readings || []) add(r.pinyin); }
    for (const p of mmah.get(char)?.pinyin || []) add(p);
    charReadings.set(char, map);
    return map;
}
function align(word) {
    const chars = [...word.h].filter(isHan);
    for (const alt of word.p.split('/')) {
        const target = toneless(alt);
        const marked = alt.normalize('NFC').toLowerCase().replace(/v/g, 'ü').replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, '');
        if (marked.length !== target.length) continue;
        const solve = (i, pos) => {
            if (i === chars.length) return pos === target.length ? [] : null;
            const options = [...candidates(chars[i]).keys()];
            if (chars[i] === '儿' && i > 0) options.push('r', '');
            for (const syllable of options.sort((a, b) => b.length - a.length)) {
                if (target.startsWith(syllable, pos)) {
                    const rest = solve(i + 1, pos + syllable.length);
                    if (rest) return [[syllable, marked.slice(pos, pos + syllable.length)], ...rest];
                }
            }
            return null;
        };
        const result = solve(0, 0);
        if (result) return chars.map((c, i) => [c, result[i]]);
    }
    return null;
}
const usage = new Map(); // char -> Map(toneless -> {count, level, word})
let unaligned = 0;
for (const [index, word] of words.entries()) {
    const pairs = align(word);
    if (!pairs) { unaligned++; continue; }
    for (const [char, [base, spoken]] of pairs) {
        if (!base || base === 'r') continue;
        // Prefer the dictionary reading with the same tone as the word; tone sandhi and neutral tones fall back to the first.
        const forms = candidates(char).get(base) || [base];
        // A neutral-tone syllable (暖和 nuǎnhuo) only supports the character's main reading, never a rarer one.
        if (!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(spoken) && !forms.includes(spoken) && base !== candidates(char).keys().next().value) continue;
        const syllable = forms.find(p => p === spoken) || forms[0];
        const byReading = usage.get(char) || new Map(); usage.set(char, byReading);
        const entry = byReading.get(syllable) || { count: 0, level: 9, word: index };
        entry.count++;
        // Example word: lowest level, then a real compound over the bare character, then the shortest.
        const rank = w => [w.l, w.h.length === 1 ? 1 : 0, w.h.length];
        const [x, y] = [rank(word), rank(words[entry.word])];
        const better = x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
        if (better < 0 || entry.count === 1) { entry.level = word.l; entry.word = index; }
        byReading.set(syllable, entry);
    }
}
function meaningFor(char, pinyin) {
    const own = learnerGlosses[`${char}|${pinyin}`];
    if (own) return concise(typeof own === 'string' ? own : own.meaning);
    const def = definitionForReading(dictionary.get(char), pinyin)?.meaning;
    return concise(def || '');
}

// ---- Decomposition --------------------------------------------------------------------------
const ARITY = { '⿰': 2, '⿱': 2, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2, '⿲': 3, '⿳': 3 };
function parseIds(ids) {
    let i = 0;
    const node = () => {
        const ch = [...ids][i++];
        if (ARITY[ch]) { const kids = []; for (let k = 0; k < ARITY[ch]; k++) kids.push(node()); return { op: ch, kids }; }
        return { leaf: ch };
    };
    try { return node(); } catch { return { leaf: '？' }; }
}
const leaves = node => node.leaf ? [node.leaf] : node.kids.flatMap(leaves);
function partBoxes(char, data, parts, map) {
    return parts.map((_, index) => {
        const points = data.medians.filter((_, s) => map[s] === index).flat();
        if (!points.length) return null;
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        const pct = v => Math.round(v / 1024 * 100);
        return [pct(Math.min(...xs)), pct(900 - Math.max(...ys)), pct(Math.max(...xs)), pct(900 - Math.min(...ys))];
    });
}

// ---- Character records ----------------------------------------------------------------------
const confusableIndex = new Map();
CONFUSABLES.forEach((set, i) => set.set.forEach(c => confusableIndex.set(c, [...(confusableIndex.get(c) || []), i])));
const wordsByChar = new Map();
words.forEach((w, i) => new Set([...w.h].filter(isHan)).forEach(c => wordsByChar.set(c, [...(wordsByChar.get(c) || []), i])));

const records = [];
const missingStrokes = [], missingReading = [], missingMeaning = [];
for (const [char, entry] of reading) {
    const data = strokes(char);
    if (!data) { missingStrokes.push(char); continue; }
    const dict = mmah.get(char);
    const tree = parseIds(dict?.decomposition || '？');
    // A nested part is labelled by its pieces (旦寸); an undecomposed piece stays unlabelled.
    let parts = tree.leaf ? [] : tree.kids.map(k => k.leaf ? (k.leaf === '？' ? '' : k.leaf) : leaves(k).includes('？') ? '' : leaves(k).join(''));
    if (parts.filter(Boolean).length < 2) parts = [];
    const map = (dict?.matches || []).map(m => Array.isArray(m) ? m[0] : -1);
    const byReading = usage.get(char);
    let py = byReading ? [...byReading.entries()].sort((a, b) => a[1].level - b[1].level || b[1].count - a[1].count).slice(0, 3)
        .map(([p, u]) => ({ p, w: u.word })) : [];
    if (!py.length) {
        const first = candidates(char).values().next().value?.[0];
        if (first) py = [{ p: first }]; else missingReading.push(char);
    }
    py = py.map(r => ({ ...r, m: meaningFor(char, r.p) }));
    let m = py[0]?.m || '';
    if (!m) m = concise(dict?.definition?.replace(/,\s*/g, '; ') || '');
    if (py[0] && !py[0].m) py[0].m = m;
    if (!m) missingMeaning.push(char);
    const own = (wordsByChar.get(char) || []).sort((a, b) => words[a].l - words[b].l || (words[a].h.length === 1) - (words[b].h.length === 1) || words[a].h.length - words[b].h.length);
    const w = writing.get(char);
    records.push({
        c: char, r: entry.level, rn: entry.number, rp: entry.page,
        ...(w ? { w: w.level, wn: w.number, wp: w.page } : {}),
        py, m, n: data.strokes.length,
        ids: dict?.decomposition || '？', parts, sp: parts.length && map.length === data.strokes.length ? map : [],
        box: parts.length ? partBoxes(char, data, parts, map) : [],
        rad: dict?.radical || '',
        words: own.slice(0, 8),
        ...(confusableIndex.has(char) ? { sim: confusableIndex.get(char) } : {}),
    });
}
if (missingStrokes.length) fail(`Missing stroke data for: ${missingStrokes.join(' ')}`);

// ---- Teaching order: level, then usefulness, then simplicity, with parts before wholes ------
const byChar = new Map(records.map(r => [r.c, r]));
const score = r => {
    const own = (wordsByChar.get(r.c) || []).map(i => words[i]);
    const minLevel = Math.min(9, ...own.map(w => w.l));
    const useful = own.filter(w => w.l <= r.r).length;
    // Simple, useful characters first: a beginner meets 一 人 大 before 饭 or 题.
    return [r.r, minLevel, r.n <= 4 ? 0 : r.n <= 7 ? 1 : 2, -useful, r.n];
};
const sorted = [...records].sort((a, b) => { const x = score(a), y = score(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.rn - b.rn; });
const order = [], placed = new Set();
function place(r, depth = 0) {
    if (placed.has(r.c) || depth > 6) return;
    for (const part of leaves(parseIds(r.ids))) {
        const dep = byChar.get(part);
        if (dep && dep !== r && dep.r <= r.r) place(dep, depth + 1);
    }
    placed.add(r.c); order.push(r);
}
sorted.forEach(r => place(r));
order.forEach((r, i) => { r.o = i; });

// ---- Foundations: validate examples and collect stroke data ---------------------------------
const foundationChars = new Set([
    ...STROKES.flatMap(s => [s.example[0], ...s.seeAlso]), ...ORDER_RULES.flatMap(r => r.examples),
    ...STRUCTURES.flatMap(s => s.examples), ...COMPONENTS.map(c => c.c), ...CONFUSABLES.flatMap(s => s.set),
]);
for (const lesson of STROKES) {
    const [char, index] = lesson.example;
    const data = strokes(char) || fail(`Stroke lesson ${lesson.id}: no data for ${char}`);
    if (index >= data.strokes.length) fail(`Stroke lesson ${lesson.id}: ${char} has ${data.strokes.length} strokes`);
    const median = data.medians[index], [x0, y0] = median[0], [x1, y1] = median.at(-1);
    for (const t of lesson.travel || []) {
        const ok = t === 'x+' ? x1 - x0 > 40 : t === 'x-' ? x0 - x1 > 40 : t === 'y-' ? y0 - y1 > 40 : y1 - y0 > 30;
        if (!ok) fail(`Stroke lesson ${lesson.id}: stroke ${index} of ${char} does not travel ${t}`);
    }
    for (const c of lesson.seeAlso) if (!byChar.has(c)) audit.warnings.push(`Stroke lesson ${lesson.id}: ${c} is not an HSK reading character`);
}
const partCount = new Map();
for (const r of records) for (const p of r.parts) if (p) partCount.set(p, (partCount.get(p) || 0) + 1);
for (const comp of COMPONENTS) {
    if (!strokes(comp.c)) fail(`Component ${comp.c} has no stroke data`);
    if (!partCount.get(comp.c)) fail(`Component ${comp.c} is not a first-level part of any HSK character`);
}
for (const s of STRUCTURES) for (const c of s.examples) {
    const r = byChar.get(c) || fail(`Structure ${s.id}: ${c} is not an HSK character`);
    if (!s.ops.includes([...r.ids][0])) fail(`Structure ${s.id}: ${c} decomposes as ${r.ids}`);
}
for (const set of CONFUSABLES) for (const c of set.set) if (!strokes(c)) fail(`Confusable ${c} has no stroke data`);
for (const rule of ORDER_RULES) for (const c of rule.examples) if (!strokes(c)) fail(`Order rule ${rule.id}: no data for ${c}`);
const extras = {};
for (const c of foundationChars) if (!byChar.has(c)) {
    const d = mmah.get(c);
    extras[c] = { p: d?.pinyin?.[0] || '', m: concise((d?.definition || '').replace(/,\s*/g, '; ')), n: strokes(c).strokes.length };
}

// ---- Output ---------------------------------------------------------------------------------
const out = {};
out['src/data/hanzi/characters.json'] = JSON.stringify({
    source: { ...syllabus.source, words: words.length, reading: records.length, writing: writing.size, strokes: 'hanzi-writer-data@2.0.1 (Arphic Public License)', decomposition: 'Make Me a Hanzi bddc96d (LGPL-3.0-or-later)' },
    chars: records, words, extras, foundation: [...foundationChars].sort(),
});
const groups = Array.from({ length: 8 }, () => ({}));
for (const r of records) { const d = strokes(r.c); groups[r.r][r.c] = { strokes: d.strokes, medians: d.medians }; }
for (const c of foundationChars) { const d = strokes(c); groups[0][c] = { strokes: d.strokes, medians: d.medians }; }
groups.forEach((g, i) => { out[`src/data/hanzi/strokes-${i}.json`] = JSON.stringify(g); });

// ---- Audit ----------------------------------------------------------------------------------
const readLevels = [1, 2, 3, 4, 5, 6, 7].map(l => records.filter(r => r.r === l).length);
const writeLevels = [1, 2, 3, 4, 5, 6, 7].map(l => records.filter(r => r.w === l).length);
const writeBeforeRead = records.filter(r => r.w && r.w < r.r);
const outside = words.filter(w => [...w.h].some(c => isHan(c) && !byChar.has(c)));
const above = words.filter(w => [...w.h].some(c => byChar.get(c)?.r > w.l));
const homographs = [...words.reduce((m, w) => m.set(w.h, (m.get(w.h) || 0) + 1), new Map())].filter(([, n]) => n > 1);
const legacyLevel = new Map();
for (const card of cards) { const l = card.level?.find(x => x.startsWith('new-')); if (l && !legacyLevel.has(card.hanzi)) legacyLevel.set(card.hanzi, l === 'new-7+' ? 7 : Number(l.slice(4))); }
const officialWord = new Map(); for (const w of words) if (!officialWord.has(w.h)) officialWord.set(w.h, w.l);
const legacyDiff = [...officialWord].filter(([h, l]) => legacyLevel.has(h) && legacyLevel.get(h) !== l);
const legacyOnly = [...legacyLevel.keys()].filter(h => !officialWord.has(h));
const duplicateIds = cards.length - new Set(cards.map(c => c.id)).size;
const duplicateHanzi = [...cards.filter(c => !c.level?.includes('radical')).reduce((m, c) => m.set(`${c.hanzi}|${c.pinyin}`, (m.get(`${c.hanzi}|${c.pinyin}`) || 0) + 1), new Map())].filter(([, n]) => n > 1);
const noParts = records.filter(r => !r.parts.length || r.parts.every(p => !p)).length;
const list = (items, n = 30) => items.slice(0, n).join(' ') + (items.length > n ? ` … (+${items.length - n})` : '');
out['docs/data-audit.md'] = `# Character data audit

Generated by \`npm run hanzi:build\` from:

- **Authoritative:** ${syllabus.source.title} (${syllabus.source.file}), published ${syllabus.source.published}, effective ${syllabus.source.effective}, sha256 \`${syllabus.source.sha256.slice(0, 16)}…\`, extracted by \`scripts/syllabus.py\`.
- **Glosses only:** \`src/data/hsk.json\` (CC-CEDICT-derived, aligned to syllabus readings by \`src/data/convert.cjs\`). Its \`new-N\` levels follow the 2021 *proposed* standard (GF0025-2021) and its \`old-N\` levels follow HSK 2.0; the trainer never uses either for levels.
- **Decomposition:** Make Me a Hanzi \`dictionary.txt\` (LGPL-3.0+), commit bddc96d.
- **Strokes:** \`hanzi-writer-data\` 2.0.1 (Arphic Public License).

## Official lists

| | HSK 1 | 2 | 3 | 4 | 5 | 6 | 7–9 | Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reading characters (认读) | ${readLevels.join(' | ')} | ${records.length} |
| Handwriting characters (书写) | ${writeLevels.join(' | ')} | ${writing.size} |

- Words: ${words.length} official vocabulary entries (${homographs.length} written forms appear more than once with different readings, e.g. ${list(homographs.map(([h]) => h), 12)}).
- Each character is modelled once, with its reading level, optional handwriting level and source pages. Level 1–2 handwriting is one shared list of 100 characters, stored as level 1.
- Handwriting characters that are required for writing at a *lower* level than they are listed for reading: ${writeBeforeRead.length}${writeBeforeRead.length ? ` (${list(writeBeforeRead.map(r => `${r.c}(${r.w}/${r.r})`))})` : ''}.

## Coverage

- Stroke data: ${records.length - missingStrokes.length} / ${records.length} reading characters (missing: ${missingStrokes.length ? missingStrokes.join(' ') : 'none'}).
- Decomposition into parts: ${records.length - noParts} characters split into parts; ${noParts} are single units or undecomposed.
- Pronunciation: aligned for ${words.length - unaligned} / ${words.length} words; ${missingReading.length} characters without any reading${missingReading.length ? `: ${missingReading.join(' ')}` : ''}.
- Character meaning: ${records.length - missingMeaning.length} / ${records.length}${missingMeaning.length ? ` (missing: ${list(missingMeaning)})` : ''}.
- Word gloss: ${words.length - missingGloss.length} / ${words.length} (missing glosses are shown as "no gloss bundled" and the learner is pointed to the source page; examples: ${list(missingGloss.map(w => w.h), 20)}).

## Discrepancies

- Official words containing characters outside the official reading list: ${outside.length} (${list(outside.map(w => w.h), 20)}).
- Official words that use a character listed for a higher reading level than the word: ${above.length} (${list(above.map(w => `${w.h}(${w.l})`), 20)}). Such words are introduced only after all of their characters.
- Legacy \`hsk.json\` level differs from the official word level for ${legacyDiff.length} words (e.g. ${list(legacyDiff.map(([h, l]) => `${h} ${legacyLevel.get(h)}→${l}`), 12)}); ${legacyOnly.length} legacy "new-N" words are not in the official list. The official level always wins.
- Legacy \`hsk.json\`: ${duplicateIds} duplicate ids; ${duplicateHanzi.length} duplicated hanzi+pinyin entries (e.g. ${list(duplicateHanzi.map(([k]) => k.split('|')[0]), 10)}). Only the first entry is used as a gloss.

## Foundations

- ${STROKES.length} stroke lessons, ${ORDER_RULES.length} stroke-order rules, ${STRUCTURES.length} structures, ${COMPONENTS.length} components and ${CONFUSABLES.length} look-alike sets; every example character has stroke data and every stroke-lesson index and direction was checked.
${audit.warnings.map(w => `- Note: ${w}`).join('\n')}
`;

let stale = false;
for (const [file, text] of Object.entries(out)) {
    const path = join(root, file);
    const body = file.endsWith('.md') ? text : `${text}\n`;
    if (check) { if (!existsSync(path) || readFileSync(path, 'utf8') !== body) { console.error(`Out of date: ${file}`); stale = true; } }
    else { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); }
}
if (stale) process.exit(1);
console.log(`${records.length} characters, ${words.length} words; teaching order starts ${order.slice(0, 24).map(r => r.c).join('')}`);
