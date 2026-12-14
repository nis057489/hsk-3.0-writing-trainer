import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultPlan, scheduleRecall } from '../src/lib/study.ts';
import { createPartnerProfile, makePartnerSnapshot, encodePartner, decodePartner, partnerUrl, savePartnerSnapshot, loadPartnerSnapshots } from '../src/lib/partners.ts';
const now = new Date('2026-12-14T02:00:00Z');
const profile = { id: '0123456789abcdef', name: '小明 & Zoë 🌱' };
const state = { version: 1, plan: defaultPlan(now), reviews: { word: scheduleRecall(undefined, 'good', now.getTime()) }, activities: { '2026-12-14': ['3-listening', '4-listening', '3-writing', 'recall'], '2026-12-10': ['recall'], '2026-11-01': ['3-speaking'] } };
const items = [{ id: 'word', level: 1 }, { id: 'later', level: 4 }];
const snapshot = makePartnerSnapshot(profile, state, items, now);
test('Unicode check-ins round-trip entirely within a GitHub Pages URL fragment', () => {
    const url = new URL(partnerUrl(snapshot, 'https://example.github.io/hsk-3.0-writing-trainer/?perf=1#old'));
    assert.equal(url.pathname, '/hsk-3.0-writing-trainer/'); assert.equal(url.search, '');
    assert.ok(url.hash.startsWith('#checkin=')); assert.deepEqual(decodePartner(url.hash), snapshot);
    assert.ok(url.href.length < 1500);
});
test('shared data is cumulative and excludes individual review history and duplicate daily skill logs', () => {
    assert.equal(snapshot.total, 1); assert.equal(snapshot.introduced, 1);
    assert.equal(snapshot.skills.listening, 1); assert.equal(snapshot.skills.writing, 1); assert.equal(snapshot.skills.speaking, 0);
    assert.equal(snapshot.activeDays, 2);
    assert.equal(snapshot.reviews, undefined); assert.equal(snapshot.activities, undefined);
    assert.ok(!JSON.stringify(snapshot).includes('"word"'));
});
test('malformed and oversized fragments are rejected', () => {
    for (const fragment of ['#checkin=', '#checkin=bad!', '#checkin='+ 'a'.repeat(2001), '#checkin=bnVsbA']) assert.throws(() => decodePartner(fragment));
    for (const changed of [{ ...snapshot, retained: 999999 }, { ...snapshot, name: 'a'.repeat(41) }, { ...snapshot, created: 'not-a-date' }]) assert.throws(() => encodePartner(changed));
});
test('saving a newer check-in replaces only that partner; older links cannot overwrite it', () => {
    const fresh = { ...snapshot, created: '2026-12-15T02:00:00Z' };
    const other = { ...snapshot, id: 'abcdef0123456789', name: 'Other partner' };
    const list = savePartnerSnapshot([snapshot, other], fresh);
    assert.equal(list.length, 2); assert.equal(list[0].created, fresh.created);
    assert.deepEqual(savePartnerSnapshot(list, snapshot), list);
});
test('invalid saved profiles recover locally and corrupt partner records are isolated', () => {
    const created = createPartnerProfile('null'); assert.match(created.id, /^[a-f0-9]{16}$/);
    assert.deepEqual(createPartnerProfile(JSON.stringify(profile)), profile);
    assert.deepEqual(loadPartnerSnapshots(JSON.stringify([snapshot, { broken: true }])), [snapshot]);
    assert.deepEqual(loadPartnerSnapshots('null'), []);
});
