import assert from 'node:assert/strict';
import test from 'node:test';
import { modernWords, modernTopics } from '../src/data/modernVocabulary.ts';
import { buildModernSession, loadModern, modernAllowance } from '../src/lib/modern.ts';
import { dateKey, DAY, scheduleRecall, isRetained } from '../src/lib/study.ts';

const now = new Date(2026, 11, 14, 12).getTime();
const recall = (time = now) => scheduleRecall(undefined, 'good', time);

test('interest collection content has permanent unique IDs, context and coverage', () => {
    assert.equal(new Set(modernWords.map(w => w.id)).size, modernWords.length);
    assert.equal(new Set(modernWords.map(w => w.hanzi)).size, modernWords.length, 'each word appears once');
    for (const topic of modernTopics) assert.ok(modernWords.filter(w => w.topic === topic.id).length >= 8, topic.id);
    assert.ok(modernWords.every(w => modernTopics.some(t => t.id === w.topic)));
    for (const word of modernWords) {
        assert.match(word.id, /^modern-[a-z-]+$/);
        assert.ok(word.note && word.example.hanzi && word.example.pinyin && word.example.meaning);
        assert.ok(word.example.hanzi.includes(word.hanzi), word.hanzi);
        assert.doesNotMatch(word.pinyin, /[0-9:]/);
        assert.equal('level' in word, false, 'interest words must not pretend to be syllabus entries');
    }
});

test('mixed sessions interleave interests; due reviews outrank new vocabulary', () => {
    const mixed = buildModernSession(modernWords, {}, now);
    assert.equal(mixed.length, 5);
    assert.equal(new Set(mixed.map(w => w.topic)).size, 5);
    const last = modernWords.at(-1);
    const reviews = { [last.id]: recall(now - 2 * DAY) };
    const queue = buildModernSession(modernWords, reviews, now);
    assert.equal(queue[0].id, last.id);
    assert.equal(queue.length, 6);
    assert.ok(queue.every(w => !reviews[w.id] || reviews[w.id].due <= now));
    const backlog = Object.fromEntries(modernWords.slice(0, 12).map(w => [w.id, recall(now - 2 * DAY)]));
    assert.equal(buildModernSession(modernWords, backlog, now).length, 10);
    assert.ok(buildModernSession(modernWords, backlog, now).every(w => backlog[w.id]));
});

test('five new words per day is shared across topics and survives reload', () => {
    const reviews = Object.fromEntries(modernWords.slice(0, 5).map(w => [w.id, recall()]));
    const restored = loadModern(JSON.stringify({ version: 1, reviews }));
    assert.equal(modernAllowance(restored, now), 0);
    assert.deepEqual(buildModernSession(modernWords.filter(w => w.topic === 'slang'), restored, now), []);
    assert.equal(modernAllowance(restored, now + DAY), 5);
    assert.equal(buildModernSession(modernWords.filter(w => w.topic === 'slang'), restored, now + DAY).length, 5);
});

test('mistakes return when due, not immediately; repeated same-day success cannot earn retention', () => {
    const word = modernWords[0];
    const failed = scheduleRecall(undefined, 'again', now);
    assert.deepEqual(buildModernSession([word], { [word.id]: failed }, now), []);
    assert.deepEqual(buildModernSession([word], { [word.id]: failed }, now + 10 * 60000), [word]);
    let state = recall();
    for (let i = 0; i < 10; i++) state = scheduleRecall(state, 'easy', now + 1000);
    assert.equal(isRetained(state), false);
    assert.equal(state.firstDay, dateKey(new Date(now)));
});

test('progress loading tolerates corrupt storage and rejects HSK IDs and invalid recalls', () => {
    for (const raw of [null, '', 'broken', '{}', '{"version":2,"reviews":{}}', '{"version":1,"reviews":[]}']) assert.deepEqual(loadModern(raw), {});
    const reviews = { [modernWords[0].id]: recall(), [modernWords[1].id]: { ...recall(), due: -1 }, 'syllabus-1': recall(), '__proto__': recall() };
    assert.deepEqual(Object.keys(loadModern(JSON.stringify({ version: 1, reviews }))), [modernWords[0].id]);
});
