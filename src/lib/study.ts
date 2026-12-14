import type { Grade } from './types';

export type StudyLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type StudyPlan = { level: StudyLevel; start: string; exam: string; minutes: number; daysPerWeek: number; stretch: boolean };
/** `placed`: skipped introduction via a level check; not yet recalled in a review of its own. */
export type Recall = { due: number; interval: number; successes: number; lastDay: string; firstDay: string; grade: Grade; placed?: true };
export type StudyState = { version: 1; plan: StudyPlan; reviews: Record<string, Recall>; activities: Record<string, string[]> };
export type StudyItem = { id: string; level: number; hanzi: string; pinyin: string; meaning: string; page: number; kind: 'vocabulary' | 'recognize' | 'write'; levelNote?: string; context?: string; searchText?: string };
export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '').trim();
export const DAY = 86400000;
export const STUDY_KEY = 'hsk3.study.v1';
export const levelLabel = (level: number) => level === 7 ? 'HSK 7–9' : `HSK ${level}`;
export function dateKey(date = new Date()): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function dayNumber(date: string): number {
    const [y, m, d] = date.split('-').map(Number);
    return Date.UTC(y, m - 1, d) / DAY;
}
export function validDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return new Date(dayNumber(value) * DAY).toISOString().slice(0, 10) === value;
}
export function defaultPlan(now = new Date()): StudyPlan {
    const exam = new Date(now.getFullYear(), now.getMonth() + 7, 0);
    exam.setDate(Math.min(now.getDate(), exam.getDate()));
    return { level: 3, start: dateKey(now), exam: dateKey(exam), minutes: 60, daysPerWeek: 6, stretch: true };
}
export function isStudyPlan(value: unknown): value is StudyPlan {
    if (!value || typeof value !== 'object') return false;
    const p = value as StudyPlan;
    return [1, 2, 3, 4, 5, 6, 7].includes(p.level) && validDate(p.start) && validDate(p.exam)
        && dayNumber(p.exam) > dayNumber(p.start) && Number.isInteger(p.minutes) && p.minutes >= 15 && p.minutes <= 240
        && Number.isInteger(p.daysPerWeek) && p.daysPerWeek >= 1 && p.daysPerWeek <= 7 && typeof p.stretch === 'boolean';
}
export function isRecall(value: unknown): value is Recall {
    if (!value || typeof value !== 'object') return false;
    const r = value as Recall;
    return Number.isFinite(r.due) && r.due >= 0 && Number.isFinite(r.interval) && r.interval >= 0
        && Number.isInteger(r.successes) && r.successes >= 0 && validDate(r.lastDay) && validDate(r.firstDay)
        && dayNumber(r.firstDay) <= dayNumber(r.lastDay) && ['again', 'hard', 'good', 'easy'].includes(r.grade)
        && (r.placed === undefined || r.placed === true);
}
export function loadStudy(raw: string | null, now = new Date()): StudyState {
    const fallback: StudyState = { version: 1, plan: defaultPlan(now), reviews: {}, activities: {} };
    try {
        const v = JSON.parse(raw || 'null');
        const p = v?.plan;
        if (v?.version !== 1 || !isStudyPlan(p)) return fallback;
        const reviews: Record<string, Recall> = {};
        for (const [id, r] of Object.entries(v.reviews || {}) as [string, Recall][]) {
            if (['__proto__', 'constructor', 'prototype'].includes(id)) continue;
            if (isRecall(r)) reviews[id] = r;
        }
        const activities: Record<string, string[]> = {};
        for (const [day, ids] of Object.entries(v.activities || {})) {
            if (validDate(day) && Array.isArray(ids)) activities[day] = ids.filter((id): id is string => typeof id === 'string');
        }
        return { version: 1, plan: p, reviews, activities };
    } catch { return fallback; }
}
export function scheduleRecall(prev: Recall | undefined, grade: Grade, now = Date.now()): Recall {
    const today = dateKey(new Date(now));
    const success = grade === 'good' || grade === 'easy';
    // A placed item's first check is a real recall, even on the day it was placed.
    const sameDay = prev?.lastDay === today && !prev.placed;
    // Its stored interval only spreads the checks out, so it must not compound into a long gap.
    const base = prev?.placed ? PLACED_INTERVAL : prev?.interval || 0;
    const successes = success ? (prev?.successes || 0) + (sameDay ? 0 : 1) : grade === 'again' ? 0 : (prev?.successes || 0);
    const interval = grade === 'again' ? 10 / 1440 : grade === 'hard' ? 1 :
        sameDay ? Math.max(1, base) :
        Math.min(90, Math.max(grade === 'easy' ? 3 : 1, base * (grade === 'easy' ? 2.5 : 2)));
    return { due: now + interval * DAY, interval, successes, lastDay: today, firstDay: prev?.firstDay || today, grade };
}
export const isRetained = (r?: Recall) => !!r && r.successes >= 3 && r.interval >= 7 && (r.grade === 'good' || r.grade === 'easy');
export function studyStats(items: StudyItem[], state: StudyState, now = Date.now()) {
    const today = dateKey(new Date(now));
    const core: StudyItem[] = [];
    let unseen = 0, due = 0, introducedToday = 0, retained = 0, reviewedToday = 0, placed = 0;
    for (const item of items) {
        if (item.level > state.plan.level) continue;
        core.push(item);
        const recall = state.reviews[item.id];
        if (!recall) { unseen++; continue; }
        if (recall.due <= now) due++;
        if (recall.placed) { placed++; continue; }
        if (recall.firstDay === today) introducedToday++;
        if (recall.lastDay === today) reviewedToday++;
        if (isRetained(recall)) retained++;
    }
    const daysLeft = dayNumber(state.plan.exam) - dayNumber(today);
    const learningDays = Math.max(1, Math.floor(Math.max(0, daysLeft - 28) * state.plan.daysPerWeek / 7));
    const requiredNew = Math.ceil(unseen / learningDays);
    // Half the budget is reserved for communication practice; reviews cost ~30s and new items ~2m.
    const capacity = Math.max(0, Math.floor((state.plan.minutes * .5 - Math.min(due, state.plan.minutes) * .5) / 2));
    const newLimit = Math.max(0, Math.min(requiredNew, capacity) - introducedToday);
    return { core, unseen, daysLeft, learningDays, requiredNew, capacity, newLimit, introducedToday, due,
        retained, placed,
        seen: core.length - unseen,
        reviewedToday };
}
export function buildSession(items: StudyItem[], state: StudyState, now = Date.now(), stretch = false): StudyItem[] {
    if (stretch && state.plan.level === 7) return [];
    const stats = studyStats(items, state, now);
    const pool = items.filter(i => stretch ? i.level === state.plan.level + 1 : i.level <= state.plan.level);
    const limit = stretch ? 5 : Math.max(1, Math.floor(state.plan.minutes));
    const due = pool.filter(i => state.reviews[i.id]?.due <= now)
        .sort((a, b) => state.reviews[a.id].due - state.reviews[b.id].due);
    const introduced = pool.filter(i => state.reviews[i.id]?.firstDay === dateKey(new Date(now)) && !state.reviews[i.id].placed).length;
    const newLimit = stretch ? Math.max(0, 5 - introduced) : stats.newLimit;
    // Group once, then stop as soon as this session has enough new material.
    const available = Math.min(newLimit, Math.max(0, limit - due.length));
    if (available === 0) return due.slice(0, limit);
    const groups = Array.from({ length: 8 }, () => ({ vocabulary: [] as StudyItem[], recognize: [] as StudyItem[], write: [] as StudyItem[] }));
    for (const item of pool) if (!state.reviews[item.id]) groups[item.level][item.kind].push(item);
    const introducedItems: StudyItem[] = [];
    outer: for (let level = 1; level <= 7; level++) {
        const kinds = Object.values(groups[level]);
        const max = Math.max(...kinds.map(g => g.length));
        for (let n = 0; n < max; n++) for (const group of kinds) if (group[n]) {
            introducedItems.push(group[n]);
            if (introducedItems.length >= available) break outer;
        }
    }
    return [...due, ...introducedItems].slice(0, limit);
}

/** Validate an explicit import instead of silently replacing it with a default plan. */
export function parseStudyBackup(raw: string): StudyState {
    const v = JSON.parse(raw);
    const record = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value);
    if (v?.version !== 1 || !isStudyPlan(v.plan) || !record(v.reviews) || !record(v.activities)) throw new Error('This is not a supported study backup. Export a JSON backup from Study plan.');
    const clean = loadStudy(raw);
    if (Object.keys(clean.reviews).length !== Object.keys(v.reviews).length || Object.keys(clean.activities).length !== Object.keys(v.activities).length || Object.entries(v.activities).some(([day, ids]) => !Array.isArray(ids) || clean.activities[day].length !== ids.length)) throw new Error('This backup contains invalid progress. Your current progress has not changed.');
    return clean;
}
/** Merge independently reviewed items; never inflate retention by adding successes. */
export function mergeStudyBackup(current: StudyState, incoming: StudyState, usePlan = false): StudyState {
    const reviews = { ...current.reviews };
    for (const [id, recall] of Object.entries(incoming.reviews)) {
        const existing = reviews[id];
        const reviewedAt = (r: Recall) => r.due - r.interval * DAY;
        // A real review always beats a placement, whose due date is a spread-out slot.
        if (!existing || (!!existing.placed !== !!recall.placed ? !recall.placed : reviewedAt(recall) > reviewedAt(existing))) reviews[id] = recall;
    }
    const activities = { ...current.activities };
    for (const [day, ids] of Object.entries(incoming.activities)) activities[day] = [...new Set([...(activities[day] || []), ...ids])];
    return { version: 1, plan: usePlan ? incoming.plan : current.plan, reviews, activities };
}

/*
 * Level check ("test out"). A random sample of a level's unseen items is studied as a normal
 * session, graded strictly. Passing does not mark the level as known: the remaining unseen items
 * skip the slow introduction and each returns once as a spaced check, at a capped daily rate.
 * A miss there drops the item into normal learning. Placed items earn no retention credit.
 */
export const PLACEMENT_SAMPLE = 24;
export const PLACEMENT_MIN_UNSEEN = PLACEMENT_SAMPLE * 2;
export const PLACED_INTERVAL = 2;
export const placementPassMark = (size: number) => Math.ceil(size * .9);
export const isPlacementPass = (grade: Grade) => grade === 'good' || grade === 'easy';
/** First checks per day: about a quarter of the budget at ~30s each, leaving room for new items. */
export const placementPerDay = (plan: StudyPlan) => Math.max(5, Math.floor(plan.minutes / 4));
function shuffle<T>(list: T[], random: () => number): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
/** Stratified by kind, so handwriting and character reading are always represented. */
export function placementSample(items: StudyItem[], state: StudyState, level: number, size = PLACEMENT_SAMPLE, random = Math.random): StudyItem[] {
    const kinds = new Map<StudyItem['kind'], StudyItem[]>();
    for (const item of items) if (item.level === level && !state.reviews[item.id]) kinds.set(item.kind, [...(kinds.get(item.kind) || []), item]);
    const keyed: [number, StudyItem][] = [];
    for (const list of kinds.values()) shuffle(list, random).forEach((item, n) => keyed.push([(n + random()) / list.length, item]));
    return keyed.sort((a, b) => a[0] - b[0]).slice(0, size).map(([, item]) => item);
}
/** Place every unseen item of a level, queued after earlier placements at the daily rate. */
export function placeLevel(items: StudyItem[], state: StudyState, level: number, now = Date.now(), random = Math.random): StudyState {
    const today = dateKey(new Date(now));
    const perDay = placementPerDay(state.plan);
    const queued = Object.values(state.reviews).filter(r => r.placed && r.due > now).length;
    const reviews = { ...state.reviews };
    shuffle(items.filter(i => i.level === level && !reviews[i.id]), random).forEach((item, n) => {
        const day = 1 + Math.floor((queued + n) / perDay);
        reviews[item.id] = { due: now + day * DAY, interval: day, successes: 0, lastDay: today, firstDay: today, grade: 'good', placed: true };
    });
    return { ...state, reviews };
}
