import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { defaultPlan, dateKey, loadStudy, scheduleRecall, isRetained, buildSession, studyStats, DAY, parseStudyBackup, mergeStudyBackup, normalizeSearch, placementSample, placeLevel, placementPerDay, placementPassMark, PLACEMENT_SAMPLE } from '../src/lib/study.ts';
const now = new Date(2026, 11, 14, 12).getTime();
const makeState = () => ({ version: 1, plan: defaultPlan(new Date(now)), reviews: {}, activities: {} });
const item = (id, level = 1, kind = 'vocabulary') => ({ id, level, kind, hanzi: '爱', pinyin: 'ài', meaning: 'love', page: 77 });
const sample = [item('one'), item('two', 2), item('three', 3), item('four', 4), item('read', 1, 'recognize'), item('write', 1, 'write')];

test('six calendar months handles December and end-of-month correctly', () => {
    assert.equal(defaultPlan(new Date(2026, 11, 14)).exam, '2027-06-14');
    assert.equal(defaultPlan(new Date(2026, 7, 31)).exam, '2027-02-28');
    assert.equal(defaultPlan(new Date(2027, 7, 31)).exam, '2028-02-29');
});
test('cumulative target excludes stretch and includes every earlier band', () => {
    const stats = studyStats(sample, makeState(), now);
    assert.deepEqual(stats.core.map(i => i.id), ['one', 'two', 'three', 'read', 'write']);
    assert.equal(stats.unseen, 5);
});
test('due reviews precede new items and future cards never return early', () => {
    const s = makeState();
    s.reviews.two = { ...scheduleRecall(undefined, 'good', now - 2 * DAY), due: now - 1 };
    s.reviews.one = scheduleRecall(undefined, 'good', now);
    const queue = buildSession(sample, s, now);
    assert.equal(queue[0].id, 'two');
    assert.ok(!queue.some(i => i.id === 'one' || i.id === 'four'));
});
test('daily new quota persists after a reload, including failed introductions', () => {
    const s = makeState();
    const queue = buildSession(sample, s, now);
    assert.equal(queue.length, 1);
    s.reviews[queue[0].id] = scheduleRecall(undefined, 'again', now);
    const restored = loadStudy(JSON.stringify(s), new Date(now));
    assert.equal(buildSession(sample, restored, now).length, 0);
    assert.equal(buildSession(sample, restored, now + 11 * 60000)[0].id, queue[0].id);
});
test('a backlog suppresses new items and bounds session size', () => {
    const s = makeState(); s.plan.minutes = 15;
    const cards = Array.from({ length: 35 }, (_, i) => item(String(i)));
    cards.slice(0, 30).forEach(c => { s.reviews[c.id] = scheduleRecall(undefined, 'again', now - DAY); });
    const stats = studyStats(cards, s, now);
    assert.equal(stats.capacity, 0);
    assert.equal(buildSession(cards, s, now).length, 15);
    assert.ok(buildSession(cards, s, now).every(c => s.reviews[c.id]));
});
test('retention cannot be earned by repeatedly grading on one day', () => {
    let r;
    for (let i = 0; i < 20; i++) r = scheduleRecall(r, 'easy', now + i * 1000);
    assert.equal(r.successes, 1); assert.equal(isRetained(r), false);
    r = scheduleRecall(r, 'good', now + 3 * DAY);
    r = scheduleRecall(r, 'good', now + 9 * DAY);
    assert.equal(isRetained(r), true);
    r = scheduleRecall(r, 'again', now + 10 * DAY);
    assert.equal(isRetained(r), false);
    assert.equal(r.successes, 0);
});
test('stretch contains only the next band and has a persistent five-new cap', () => {
    const s = makeState();
    const cards = Array.from({ length: 10 }, (_, i) => item(`next-${i}`, 4));
    const queue = buildSession([...sample, ...cards], s, now, true);
    assert.equal(queue.length, 5); assert.ok(queue.every(i => i.level === 4));
    queue.forEach(c => { s.reviews[c.id] = scheduleRecall(undefined, 'good', now); });
    assert.equal(buildSession([...sample, ...cards], s, now, true).length, 0);
    s.plan.level = 7; assert.deepEqual(buildSession(cards, s, now, true), []);
});
test('malformed storage recovers, while valid reviews and activities survive', () => {
    for (const raw of ['{', 'null', '[]', JSON.stringify({ version: 1, plan: { level: 99 } })]) assert.deepEqual(loadStudy(raw, new Date(now)), makeState());
    const s = makeState(); s.reviews.one = scheduleRecall(undefined, 'good', now); s.activities[dateKey(new Date(now))] = ['3-listening'];
    assert.deepEqual(loadStudy(JSON.stringify(s), new Date(now)), s);
    s.reviews.bad = { due: 'tomorrow' };
    assert.equal(loadStudy(JSON.stringify(s), new Date(now)).reviews.bad, undefined);
});
test('expired plans remain finite and changing levels keeps prior history', () => {
    const s = makeState(); s.plan.exam = '2026-12-15';
    s.reviews.four = scheduleRecall(undefined, 'good', now);
    const stats = studyStats(sample, s, now + 2 * DAY);
    assert.equal(stats.daysLeft, -1); assert.ok(Number.isFinite(stats.requiredNew));
    s.plan.level = 4;
    assert.equal(studyStats(sample, s, now).seen, 1);
});

const syllabus = JSON.parse(fs.readFileSync(new URL('../src/data/syllabus.json', import.meta.url)));
test('PDF extraction preserves all 11,000 numbered entries and exact cumulative counts', () => {
    assert.equal(syllabus.vocabulary.length, 11000);
    assert.deepEqual(syllabus.vocabulary.map(v => v.number), Array.from({ length: 11000 }, (_, i) => i + 1));
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(l => syllabus.vocabulary.filter(v => v.level <= l).length), [300, 500, 1000, 2000, 3600, 5400, 11000]);
    assert.equal(syllabus.vocabulary.find(v => v.hanzi === '半').levelNote, '1（4）');
    assert.equal(syllabus.vocabulary[0].hanzi, '爱');
});
test('character targets distinguish reading and shared level 1–2 writing', () => {
    const counts = kind => [1, 2, 3, 4, 5, 6, 7].map(l => syllabus.characters.filter(c => c.kind === kind && c.level <= l).length);
    assert.deepEqual(counts('recognize'), [246, 371, 655, 1096, 1527, 1940, 3088]);
    assert.deepEqual(counts('write'), [100, 100, 250, 400, 550, 700, 1200]);
    const all = [...syllabus.vocabulary, ...syllabus.characters];
    assert.equal(new Set(all.map(i => i.id)).size, all.length);
});
test('grammar section boundaries match printed headings, including the final page', () => {
    const starts = [383, 386, 389, 392, 395, 398, 400];
    for (let l = 1; l <= 7; l++) {
        const pages = syllabus.sections.grammar.filter(p => p.level === l);
        assert.equal(pages[0].page, starts[l - 1]);
        assert.ok(pages[0].text.startsWith('HSK'));
        assert.ok(pages.slice(1).every(p => !p.text.includes('HSK（')));
    }
    assert.equal(syllabus.sections.grammar.at(-1).page, 403);
});

test('backup imports reject invalid files rather than resetting progress', () => {
    for (const raw of ['{}', 'null', '{broken', JSON.stringify({ ...makeState(), reviews: [] })]) assert.throws(() => parseStudyBackup(raw));
    const broken = makeState(); broken.reviews.one = { due: 'yesterday' };
    assert.throws(() => parseStudyBackup(JSON.stringify(broken)));
    const valid = makeState(); valid.reviews.one = scheduleRecall(undefined, 'good', now);
    assert.deepEqual(parseStudyBackup(JSON.stringify(valid)), valid);
});
test('backup merge keeps newer reviews and goals, unions logs, and never adds mastery counts', () => {
    const current = makeState(), incoming = makeState();
    current.reviews.one = scheduleRecall(undefined, 'good', now + DAY);
    incoming.reviews.one = scheduleRecall(undefined, 'easy', now);
    incoming.reviews.two = scheduleRecall(undefined, 'hard', now);
    current.activities['2026-12-14'] = ['listening']; incoming.activities['2026-12-14'] = ['listening', 'writing'];
    incoming.plan.level = 5;
    const merged = mergeStudyBackup(current, incoming);
    assert.equal(merged.plan.level, 3);
    assert.deepEqual(merged.reviews.one, current.reviews.one);
    assert.equal(merged.reviews.two.grade, 'hard');
    assert.deepEqual(merged.activities['2026-12-14'], ['listening', 'writing']);
    assert.equal(mergeStudyBackup(current, incoming, true).plan.level, 5);
    assert.equal(Object.keys(current.reviews).length, 1);
});
test('search ignores pinyin tones, spacing and case without changing Chinese', () => {
    assert.equal(normalizeSearch('Nǐ Hǎo'), normalizeSearch('nihao'));
    assert.equal(normalizeSearch('nǚ ér'), normalizeSearch('NU ER'));
    assert.equal(normalizeSearch('  中文 '), '中文');
});
test('prototype-shaped review IDs cannot change the progress record prototype', () => {
    const s = makeState();
    const r = scheduleRecall(undefined, 'good', now);
    const raw = JSON.stringify(s).replace('"reviews":{}', `"reviews":{"__proto__":${JSON.stringify(r)}}`);
    assert.throws(() => parseStudyBackup(raw));
});

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const level1 = [
    ...Array.from({ length: 300 }, (_, i) => item(`v${i}`, 1)),
    ...Array.from({ length: 246 }, (_, i) => item(`r${i}`, 1, 'recognize')),
    ...Array.from({ length: 100 }, (_, i) => item(`w${i}`, 1, 'write')),
];
test('level check samples unseen items of one level and always includes every kind', () => {
    const s = makeState();
    s.reviews.v0 = scheduleRecall(undefined, 'good', now);
    for (let seed = 1; seed < 40; seed++) {
        const picked = placementSample([...level1, ...sample], s, 1, PLACEMENT_SAMPLE, seeded(seed));
        assert.equal(picked.length, PLACEMENT_SAMPLE);
        assert.equal(new Set(picked.map(i => i.id)).size, PLACEMENT_SAMPLE);
        assert.ok(picked.every(i => i.level === 1 && i.id !== 'v0'));
        for (const kind of ['vocabulary', 'recognize', 'write']) assert.ok(picked.some(i => i.kind === kind), kind);
    }
    assert.equal(placementPassMark(24), 22);
});
test('placed items are spread at a daily cap and never count as introduced or retained', () => {
    const s = makeState();
    s.reviews.v0 = scheduleRecall(undefined, 'again', now);
    const placed = placeLevel([...level1, ...sample], s, 1, now, seeded());
    const perDay = placementPerDay(s.plan);
    assert.deepEqual(placed.reviews.v0, s.reviews.v0);
    assert.equal(placed.reviews.two, undefined);
    const ids = [...level1, ...sample].filter(i => i.level === 1 && i.id !== 'v0').map(i => i.id);
    assert.ok(ids.every(id => placed.reviews[id].placed));
    for (let d = 0; d < 60; d++) {
        const due = ids.filter(id => placed.reviews[id].due <= now + d * DAY && placed.reviews[id].due > now + (d - 1) * DAY).length;
        assert.ok(due <= perDay, `day ${d}: ${due}`);
    }
    const stats = studyStats([...level1, ...sample], placed, now);
    assert.equal(stats.placed, ids.length);
    assert.equal(stats.introducedToday, 1);
    assert.equal(stats.retained, 0);
    assert.equal(stats.due, 0); // nothing placed is due on the day of placement
    // A later placement queues behind the first instead of doubling the daily load.
    const more = Array.from({ length: 100 }, (_, i) => item(`l2-${i}`, 2));
    const both = placeLevel(more, placed, 2, now, seeded());
    const lastFirst = Math.max(...ids.map(id => placed.reviews[id].due));
    assert.ok(more.every(i => both.reviews[i.id].due >= lastFirst));
});
test('a placed item gets a short first interval, and a miss falls back into normal learning', () => {
    const s = placeLevel(level1, makeState(), 1, now, seeded());
    const far = Object.values(s.reviews).reduce((a, b) => (b.due > a.due ? b : a));
    assert.ok(far.interval > 30);
    const checked = scheduleRecall(far, 'good', far.due);
    assert.equal(checked.placed, undefined);
    assert.equal(checked.successes, 1);
    assert.equal(checked.interval, 4);
    const missed = scheduleRecall(far, 'again', far.due);
    assert.equal(missed.successes, 0);
    assert.ok(missed.interval < 1);
    // The first check counts even on the day the level was placed.
    assert.equal(scheduleRecall(far, 'good', now + 1000).successes, 1);
});
test('placed reviews survive storage, and real reviews win backup merges', () => {
    const placed = placeLevel(level1.slice(0, 50), makeState(), 1, now, seeded());
    assert.deepEqual(loadStudy(JSON.stringify(placed), new Date(now)), placed);
    assert.deepEqual(parseStudyBackup(JSON.stringify(placed)), placed);
    const other = makeState();
    other.reviews.v1 = scheduleRecall(undefined, 'hard', now - 5 * DAY);
    assert.equal(mergeStudyBackup(other, placed).reviews.v1.placed, undefined);
    assert.equal(mergeStudyBackup(placed, other).reviews.v1.placed, undefined);
    const bad = structuredClone(placed); bad.reviews.v1.placed = 'yes';
    assert.equal(loadStudy(JSON.stringify(bad), new Date(now)).reviews.v1, undefined);
});
