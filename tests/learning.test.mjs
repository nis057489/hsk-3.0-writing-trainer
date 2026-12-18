import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCurriculum, foundationsFor, contextWord } from '../src/lib/curriculum.ts';
import { review, mastery, DAY, isWeak } from '../src/lib/srs.ts';
import { emptyState, rateSkill, rateWord, markTaught, migrateV1, loadLearner, parseBackup, mergeLearner, noteTrace, assistance, cleanState } from '../src/lib/learner.ts';
import { planSession, COST } from '../src/lib/planner.ts';
import { diagnose, gradeWriting, proportions } from '../src/lib/feedback.ts';

const read = file => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const cur = buildCurriculum(read('hanzi/characters.json'));
const strokes = Object.assign({}, ...[0, 1, 2, 3, 4, 5, 6, 7].map(n => read(`hanzi/strokes-${n}.json`)));
const now = new Date(2026, 11, 18, 9).getTime();
const MIN = 60000;

test('failed recall returns within the session; successful recall spaces out', () => {
    const failed = review(undefined, 'again', now);
    assert.ok(failed.due - now <= 10 * MIN, 'again is due within minutes');
    let card = review(undefined, 'good', now);
    card = review(card, 'good', card.due);
    const intervals = [];
    for (let i = 0; i < 4; i++) { const at = card.due; card = review(card, 'good', at); intervals.push(card.due - at); }
    for (let i = 1; i < intervals.length; i++) assert.ok(intervals[i] > intervals[i - 1], 'intervals grow');
    assert.equal(mastery(card), card.s >= 21 ? 'retained' : 'acquired');
    const lapsed = review(card, 'again', card.due);
    assert.equal(lapsed.lapses, 1);
    assert.ok(lapsed.due - card.due <= 10 * MIN, 'relearning is immediate');
    assert.equal(mastery(lapsed), 'learning');
});

test('recognition, pronunciation and handwriting are scheduled independently', () => {
    let s = emptyState();
    s = markTaught(s, '你', 'write', now);
    s = rateSkill(s, '你', 'meaning', 'good', now);
    s = rateSkill(s, '你', 'write', 'again', now);
    assert.ok(s.chars['你'].skills.meaning.due > s.chars['你'].skills.write.due);
    assert.equal(s.chars['你'].skills.sound, undefined, 'pronunciation is untouched');
    // Tracing is exposure only.
    s = noteTrace(s, '好', 0, now);
    assert.equal(s.chars['好'].skills.write, undefined);
    assert.equal(s.chars['好'].traced, 1);
});

test('the curriculum models each character once with official reading and writing levels', () => {
    assert.equal(cur.chars.length, new Set(cur.chars.map(c => c.c)).size);
    assert.equal(cur.chars.length, 3088);
    assert.equal(cur.chars.filter(c => c.w).length, 1200);
    for (const c of cur.chars) {
        assert.ok(strokes[c.c], `stroke data for ${c.c}`);
        assert.equal(strokes[c.c].strokes.length, c.n);
        assert.ok(c.py.length && c.m, `reading and meaning for ${c.c}`);
        if (c.w) assert.ok(c.w >= 1 && c.w <= 7);
    }
    for (const c of cur.foundation) assert.ok(strokes[c], `foundation data for ${c}`);
    const ni = cur.byChar.get('你');
    assert.equal(ni.r, 1); assert.equal(ni.w, 1); assert.deepEqual(ni.parts, ['亻', '尔']);
    assert.ok(foundationsFor(ni).includes('component:亻'));
    assert.ok(foundationsFor(ni).includes('structure:lr'));
    assert.equal(contextWord(cur, ni).blanked.includes('□'), true);
    // Polyphones carry each reading with an official example word.
    const hang = cur.byChar.get('行').py.map(r => r.p);
    assert.deepEqual(hang.slice(0, 2).sort(), ['háng', 'xíng']);
});

test('a beginner first learns strokes, then is taught before being tested', () => {
    const s = emptyState();
    const plan = planSession(cur, s, now);
    assert.equal(plan.steps[0].t, 'foundation');
    assert.ok(plan.steps.slice(0, 6).every(x => x.t === 'foundation' && x.id.startsWith('stroke:')));
    const first = plan.newChars[0];
    const order = plan.steps.filter(x => x.c === first).map(x => x.t);
    assert.ok(order.indexOf('intro') < order.indexOf('demo'));
    const info = cur.byChar.get(first);
    if (info.w) assert.deepEqual(order.slice(0, 6), ['intro', 'demo', 'guided', 'trace', 'copy', 'memory']);
    assert.equal(order.at(-1), 'recall', 'recall check comes after teaching');
    assert.ok(plan.newChars.length <= 8 && plan.newChars.length >= 1);
    // Components are introduced just before the first character that uses them.
    const ni = plan.steps.findIndex(x => x.t === 'intro' && x.c === '你');
    if (ni > 0) assert.ok(plan.steps.slice(0, ni).some(x => x.id === 'component:亻'));
});

test('reading-only characters take the short route and never get a handwriting card', () => {
    const s = emptyState(); s.settings.level = 3;
    const readOnly = cur.order.find(c => c.r === 1 && !c.w);
    const ahead = cur.order.slice(0, cur.order.indexOf(readOnly));
    for (const c of ahead) s.chars[c.c] = { seen: now - DAY, taught: now - DAY, wtaught: now - DAY, skills: {} };
    s.foundations = Object.fromEntries(['heng', 'shu', 'pie', 'na', 'dian', 'ti'].map(id => [`stroke:${id}`, now]));
    const plan = planSession(cur, s, now);
    const steps = plan.steps.filter(x => x.c === readOnly.c).map(x => x.t);
    assert.deepEqual(steps, ['intro', 'demo', 'recall']);
    // Opting in to all handwriting adds the writing stages.
    s.settings.writeAll = true;
    assert.ok(planSession(cur, s, now).steps.some(x => x.c === readOnly.c && x.t === 'memory'));
});

test('due reviews come first; a backlog pauses new characters; time limits the session', () => {
    let s = emptyState();
    const chars = cur.order.slice(0, 120);
    for (const c of chars) {
        s = markTaught(s, c.c, 'read', now - 10 * DAY);
        s = rateSkill(s, c.c, 'meaning', 'good', now - 10 * DAY);
        s = rateSkill(s, c.c, 'sound', 'good', now - 10 * DAY);
    }
    const plan = planSession(cur, s, now + 30 * DAY);
    assert.ok(plan.backlog > 0);
    assert.equal(plan.counts.newChars, 0);
    assert.ok(plan.seconds <= 20 * 60);
    const small = emptyState();
    for (const c of chars.slice(0, 3)) { small.chars[c.c] = { seen: now, taught: now, skills: { meaning: review(undefined, 'good', now - 5 * DAY) } }; }
    const mixed = planSession(cur, small, now);
    const firstNew = mixed.steps.findIndex(x => x.t === 'intro' || x.t === 'foundation');
    const lastReview = mixed.steps.findLastIndex(x => x.t === 'recall' && !x.first);
    assert.ok(lastReview < firstNew, 'reviews precede new material');
    assert.ok(planSession(cur, emptyState(), now, { minutes: 10 }).newChars.length <= 4);
});

test('weak handwriting gets guided remediation before the memory test', () => {
    let s = emptyState();
    s = markTaught(s, '好', 'write', now - 20 * DAY);
    for (const [t, r] of [[0, 'good'], [2, 'good'], [6, 'again']]) s = rateSkill(s, '好', 'write', r, now - (20 - t) * DAY);
    assert.ok(isWeak(s.chars['好'].skills.write, now));
    const plan = planSession(cur, s, now, { focus: 'writing' });
    const i = plan.steps.findIndex(x => x.t === 'copy' && x.c === '好');
    assert.ok(i >= 0 && plan.steps[i + 1].t === 'memory' && plan.steps[i + 1].review);
});

test('new words appear only once all their characters are known', () => {
    const plan = planSession(cur, emptyState(), now, { minutes: 45 });
    const known = new Set(plan.newChars);
    for (const step of plan.steps.filter(x => x.t === 'word' && x.fresh)) {
        const word = cur.wordById.get(step.id);
        const at = plan.steps.indexOf(step);
        const taughtBefore = new Set(plan.steps.slice(0, at).filter(x => x.t === 'intro').map(x => x.c));
        for (const ch of word.h) assert.ok(taughtBefore.has(ch) || known.has(ch), `${word.h} needs ${ch}`);
    }
});

test('v1 progress migrates without losing reviews or re-teaching known characters', () => {
    const ni = cur.byChar.get('你'), hao = cur.byChar.get('好');
    const v1 = { version: 1, plan: { level: 4, start: '2026-12-01', exam: '2027-06-01', minutes: 60, daysPerWeek: 6, stretch: true }, activities: { '2026-12-10': ['recall', '3-reading'] }, reviews: {
        [`char-recognize-${ni.r}-${ni.rn}`]: { due: now + 3 * DAY, interval: 4, successes: 3, lastDay: '2026-12-14', firstDay: '2026-12-02', grade: 'good' },
        [`char-write-${hao.w}-${hao.wn}`]: { due: now - DAY, interval: 1, successes: 1, lastDay: '2026-12-16', firstDay: '2026-12-10', grade: 'hard' },
        'syllabus-1': { due: now + DAY, interval: 2, successes: 2, lastDay: '2026-12-16', firstDay: '2026-12-10', grade: 'good' },
        'syllabus-999999': { due: now, interval: 1, successes: 1, lastDay: '2026-12-16', firstDay: '2026-12-10', grade: 'good' },
        'char-recognize-2-5': { due: now + 9 * DAY, interval: 2, successes: 0, lastDay: '2026-12-16', firstDay: '2026-12-16', grade: 'good', placed: true },
    } };
    const s = migrateV1(JSON.stringify(v1), cur, now);
    assert.equal(s.settings.level, 4); assert.equal(s.settings.minutes, 45);
    assert.equal(s.chars['你'].skills.meaning.due, now + 3 * DAY);
    assert.equal(s.chars['你'].skills.sound.due, now + 3 * DAY);
    assert.ok(s.chars['你'].taught);
    assert.equal(s.chars['好'].skills.write.state, 2);
    assert.ok(s.chars['好'].wtaught);
    assert.ok(s.words['syllabus-1']);
    assert.equal(s.migrated.items, 4);
    const placedChar = cur.chars.find(c => c.r === 2 && c.rn === 5).c;
    assert.equal(mastery(s.chars[placedChar].skills.meaning), 'placed');
    // The planner does not teach migrated characters again.
    const plan = planSession(cur, s, now);
    assert.ok(!plan.steps.some(x => x.t === 'intro' && x.c === '你'));
    // Loading prefers v2 and falls back to v1; v1 stays importable as a backup.
    assert.equal(loadLearner(null, JSON.stringify(v1), cur, now).chars['你'].taught, s.chars['你'].taught);
    assert.equal(loadLearner(JSON.stringify(emptyState()), JSON.stringify(v1), cur, now).chars['你'], undefined);
    assert.ok(parseBackup(JSON.stringify(v1), cur).chars['好']);
    assert.throws(() => parseBackup('{"version":3}', cur));
});

test('backups round-trip and merges keep the most recent review per skill', () => {
    let a = emptyState(), b = emptyState();
    a = rateSkill(a, '你', 'meaning', 'good', now);
    b = rateSkill(b, '你', 'meaning', 'again', now + DAY);
    b = rateSkill(b, '你', 'write', 'good', now);
    b = rateWord(b, 'syllabus-1', 'good', now);
    const merged = mergeLearner(a, parseBackup(JSON.stringify(b), cur));
    assert.equal(merged.chars['你'].skills.meaning.lapses, 0, 'b was a first review, so no lapse; just most recent');
    assert.equal(merged.chars['你'].skills.meaning.last, now + DAY);
    assert.ok(merged.chars['你'].skills.write);
    assert.ok(merged.words['syllabus-1']);
    const polluted = JSON.parse(JSON.stringify(a)); polluted.chars.__proto__ = { seen: 1, skills: {} }; polluted.chars['不是字'] = { seen: 1, skills: {} };
    assert.equal(Object.keys(cleanState(polluted, cur).chars).length, 1);
});

test('assistance adapts to recent tracing accuracy', () => {
    let s = emptyState();
    assert.equal(assistance(s), 'normal');
    for (let i = 0; i < 4; i++) s = noteTrace(s, '一', 0, now);
    assert.equal(assistance(s), 'low');
    for (let i = 0; i < 5; i++) s = noteTrace(s, '一', 0.8, now);
    assert.equal(assistance(s), 'high');
});

test('stroke feedback names the actual problem', () => {
    const shi = strokes['十'].medians; // 横 then 竖
    const pts = m => m.map(([x, y]) => ({ x, y }));
    assert.equal(diagnose(pts([...shi[0]].reverse()), shi, 0, true).kind, 'backwards');
    assert.equal(diagnose(pts(shi[1]), shi, 0, false).kind, 'order');
    const shifted = pts(shi[0]).map(p => ({ x: p.x, y: p.y - 300 }));
    assert.match(diagnose(shifted, shi, 0, false).message, /higher/);
    const [start, end] = [pts(shi[0])[0], pts(shi[0]).at(-1)];
    const stub = [start, { x: start.x + (end.x - start.x) * 0.3, y: start.y + (end.y - start.y) * 0.3 }];
    assert.equal(diagnose(stub, shi, 0, false).kind, 'short');
    assert.equal(gradeWriting({ mistakes: 0, strokes: 7, worstStroke: 0, hinted: false }), 'good');
    assert.equal(gradeWriting({ mistakes: 1, strokes: 7, worstStroke: 1, hinted: false }), 'hard');
    assert.equal(gradeWriting({ mistakes: 1, strokes: 7, worstStroke: 3, hinted: true }), 'again');
    assert.equal(gradeWriting({ mistakes: 6, strokes: 7, worstStroke: 2, hinted: false }), 'again');
    // Proportions: an over-wide 亻 in 你 is reported.
    const ni = cur.byChar.get('你'), m = strokes['你'].medians;
    const wide = m.map((s, i) => pts(s).map(p => ni.sp[i] === 0 ? { x: p.x * 1.9, y: p.y } : { x: 400 + p.x * 0.6, y: p.y }));
    assert.ok(proportions(wide, m, ni.parts, ni.sp, '⿰').some(p => p.kind === 'part'));
    assert.deepEqual(proportions(m.map(pts), m, ni.parts, ni.sp, '⿰'), []);
});

test('a session fits the budget estimate model', () => {
    for (const minutes of [10, 20, 30, 45]) {
        const plan = planSession(cur, emptyState(), now, { minutes });
        assert.ok(plan.seconds <= minutes * 60 + COST.writeChar, `${minutes} min plan is ${plan.seconds}s`);
    }
});
