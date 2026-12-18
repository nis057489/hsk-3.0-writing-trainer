import type { Curriculum, Level } from './curriculum.ts';
import { DAY, fromLegacy, isSrs, review } from './srs.ts';
import type { Rate, Srs } from './srs.ts';

export const LEARN_KEY = 'hsk3.learn.v2';
/** The v1 study plan key. Read once for migration and never modified or deleted. */
export const LEGACY_KEY = 'hsk3.study.v1';

export type Minutes = 10 | 20 | 30 | 45;
export const MINUTES: Minutes[] = [10, 20, 30, 45];
export type Settings = {
    level: Level; minutes: Minutes;
    /** Also practise handwriting for characters that the syllabus only requires for reading. */
    writeAll: boolean;
    grid: 'mi' | 'tian';
    /** Vary the font in recognition reviews once a character is acquired. */
    fonts: boolean;
};
/** Independent objectives: recognition (meaning), pronunciation and handwriting recall. */
export type CharSkill = 'meaning' | 'sound' | 'write';
export type CharProgress = {
    /** First exposure (instruction started). */
    seen: number;
    /** Reading instruction finished; handwriting instruction finished. */
    taught?: number; wtaught?: number;
    skills: Partial<Record<CharSkill, Srs>>;
    /** Guided and traced completions: exposure only, never handwriting mastery. */
    traced?: number;
    /** Look-alike confusion: correct discriminations still needed. */
    confused?: number;
};
export type DayLog = { reviews: number; correct: number; taught: number; seconds: number };
export type LearnerState = {
    version: 2; settings: Settings;
    chars: Record<string, CharProgress>;
    words: Record<string, Srs>;
    foundations: Record<string, number>;
    days: Record<string, DayLog>;
    /** Recent tracing mistake rates (mistakes per stroke), newest last: drives assistance. */
    assist: number[];
    migrated?: { from: 1; at: number; items: number; dismissed?: true };
};

export const dateKey = (time: number) => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const defaultSettings = (): Settings => ({ level: 1, minutes: 20, writeAll: false, grid: 'mi', fonts: true });
export const emptyState = (): LearnerState => ({ version: 2, settings: defaultSettings(), chars: {}, words: {}, foundations: {}, days: {}, assist: [] });
const SAFE = (key: string) => !['__proto__', 'constructor', 'prototype'].includes(key);
const nearestMinutes = (m: number): Minutes => MINUTES.reduce((best, x) => Math.abs(x - m) < Math.abs(best - m) ? x : best, 20 as Minutes);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function cleanSettings(value: unknown): Settings {
    const v = (value || {}) as Partial<Settings>;
    const base = defaultSettings();
    return {
        level: [1, 2, 3, 4, 5, 6, 7].includes(v.level as number) ? v.level as Level : base.level,
        minutes: MINUTES.includes(v.minutes as Minutes) ? v.minutes as Minutes : base.minutes,
        writeAll: typeof v.writeAll === 'boolean' ? v.writeAll : base.writeAll,
        grid: v.grid === 'tian' ? 'tian' : 'mi',
        fonts: typeof v.fonts === 'boolean' ? v.fonts : base.fonts,
    };
}

/** Validate untrusted JSON (storage or an imported backup) into a well-formed state. */
export function cleanState(value: unknown, known?: Curriculum): LearnerState {
    const v = value as LearnerState;
    if (!v || v.version !== 2) throw new Error('Not a version 2 progress file.');
    const state = emptyState();
    state.settings = cleanSettings(v.settings);
    for (const [c, p] of Object.entries(v.chars || {})) {
        if (!SAFE(c) || !p || !finite(p.seen) || (known && !known.byChar.has(c))) continue;
        const skills: CharProgress['skills'] = {};
        for (const k of ['meaning', 'sound', 'write'] as const) if (isSrs(p.skills?.[k])) skills[k] = p.skills[k];
        state.chars[c] = { seen: p.seen, skills, ...(finite(p.taught) ? { taught: p.taught } : {}), ...(finite(p.wtaught) ? { wtaught: p.wtaught } : {}), ...(finite(p.traced) ? { traced: p.traced } : {}), ...(finite(p.confused) && p.confused > 0 ? { confused: Math.min(3, p.confused) } : {}) };
    }
    for (const [id, srs] of Object.entries(v.words || {})) if (SAFE(id) && isSrs(srs) && (!known || known.wordById.has(id))) state.words[id] = srs;
    for (const [id, at] of Object.entries(v.foundations || {})) if (SAFE(id) && finite(at)) state.foundations[id] = at;
    for (const [day, log] of Object.entries(v.days || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(day) && log && [log.reviews, log.correct, log.taught, log.seconds].every(finite)) state.days[day] = { reviews: log.reviews, correct: log.correct, taught: log.taught, seconds: log.seconds };
    state.assist = Array.isArray(v.assist) ? v.assist.filter(finite).slice(-12) : [];
    if (v.migrated && finite(v.migrated.at)) state.migrated = { from: 1, at: v.migrated.at, items: finite(v.migrated.items) ? v.migrated.items : 0, ...(v.migrated.dismissed === true ? { dismissed: true as const } : {}) };
    return state;
}

type LegacyRecall = { due: number; interval: number; successes: number; lastDay: string; firstDay: string; grade: Rate; placed?: true };
const validLegacy = (r: LegacyRecall) => !!r && [r.due, r.interval, r.successes].every(finite) && ['again', 'hard', 'good', 'easy'].includes(r.grade) && /^\d{4}-\d{2}-\d{2}$/.test(r.firstDay);
const dayStart = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

/**
 * Migrate the v1 study plan (one record per syllabus *item*) into per-skill records.
 * A v1 reading-character review seeds both recognition and pronunciation (v1 tested them together);
 * a v1 handwriting review seeds handwriting; vocabulary reviews keep their syllabus id.
 * Characters reviewed in v1 are treated as already taught, so nobody is sent back to stage 1.
 * The plan's target level and study time carry over; exam dates, checklists and milestones are dropped.
 */
export function migrateV1(raw: string, cur: Curriculum, now = Date.now()): LearnerState {
    const v1 = JSON.parse(raw);
    if (v1?.version !== 1 || !v1.reviews || typeof v1.reviews !== 'object') throw new Error('Not a version 1 study backup.');
    const state = emptyState();
    if ([1, 2, 3, 4, 5, 6, 7].includes(v1.plan?.level)) state.settings.level = v1.plan.level;
    if (finite(v1.plan?.minutes)) state.settings.minutes = nearestMinutes(Math.min(45, v1.plan.minutes));
    const reading = new Map<string, string>(), writing = new Map<string, string>();
    for (const c of cur.chars) {
        reading.set(`char-recognize-${c.r}-${c.rn}`, c.c);
        if (c.w) writing.set(`char-write-${c.w}-${c.wn}`, c.c);
    }
    let items = 0;
    for (const [id, r] of Object.entries(v1.reviews as Record<string, LegacyRecall>)) {
        if (!SAFE(id) || !validLegacy(r)) continue;
        const srs = fromLegacy(r);
        const seen = dayStart(r.firstDay);
        const char = reading.get(id) || writing.get(id);
        if (char) {
            const p = state.chars[char] ||= { seen, skills: {} };
            p.seen = Math.min(p.seen, seen);
            if (reading.has(id)) { p.skills.meaning = srs; p.skills.sound = { ...srs }; p.taught = p.seen; }
            else { p.skills.write = srs; p.wtaught = seen; p.taught ??= seen; }
            items++;
        } else if (cur.wordById.has(id)) { state.words[id] = srs; items++; }
    }
    for (const [day, ids] of Object.entries(v1.activities || {})) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(ids) && ids.includes('recall')) state.days[day] = { reviews: 0, correct: 0, taught: 0, seconds: 0 };
    }
    state.migrated = { from: 1, at: now, items };
    return state;
}

/** Load saved progress; if there is none, migrate a v1 save (left in place as a fallback). */
export function loadLearner(raw: string | null, legacy: string | null, cur: Curriculum, now = Date.now()): LearnerState {
    if (raw) { try { return cleanState(JSON.parse(raw), cur); } catch { /* fall through */ } }
    if (legacy) { try { return migrateV1(legacy, cur, now); } catch { /* fall through */ } }
    return emptyState();
}

/** Accept a v2 export or a v1 study backup. */
export function parseBackup(raw: string, cur: Curriculum): LearnerState {
    let value: { version?: number };
    try { value = JSON.parse(raw); } catch { throw new Error('This file is not valid JSON.'); }
    if (value?.version === 1) return migrateV1(raw, cur);
    if (value?.version === 2) return cleanState(value, cur);
    throw new Error('This is not a progress backup from this app.');
}

const newer = (a?: Srs, b?: Srs) => !a ? b : !b ? a : a.placed !== b.placed ? (a.placed ? b : a) : (b.last || 0) > (a.last || 0) ? b : a;
/** Merge two devices' progress: per skill the most recent review wins; nothing is double counted. */
export function mergeLearner(current: LearnerState, incoming: LearnerState, useSettings = false): LearnerState {
    const out: LearnerState = { ...current, settings: useSettings ? incoming.settings : current.settings, chars: { ...current.chars }, words: { ...current.words }, foundations: { ...current.foundations }, days: { ...current.days } };
    const min = (a?: number, b?: number) => a === undefined ? b : b === undefined ? a : Math.min(a, b);
    for (const [c, p] of Object.entries(incoming.chars)) {
        const q = out.chars[c];
        if (!q) { out.chars[c] = p; continue; }
        const skills: CharProgress['skills'] = {};
        for (const k of ['meaning', 'sound', 'write'] as const) { const s = newer(q.skills[k], p.skills[k]); if (s) skills[k] = s; }
        out.chars[c] = { seen: Math.min(q.seen, p.seen), skills, taught: min(q.taught, p.taught), wtaught: min(q.wtaught, p.wtaught), traced: Math.max(q.traced || 0, p.traced || 0), confused: Math.max(q.confused || 0, p.confused || 0) || undefined };
    }
    for (const [id, s] of Object.entries(incoming.words)) out.words[id] = newer(out.words[id], s)!;
    for (const [id, at] of Object.entries(incoming.foundations)) out.foundations[id] = Math.min(at, out.foundations[id] ?? at);
    for (const [day, log] of Object.entries(incoming.days)) {
        const mine = out.days[day];
        out.days[day] = mine ? { reviews: Math.max(mine.reviews, log.reviews), correct: Math.max(mine.correct, log.correct), taught: Math.max(mine.taught, log.taught), seconds: Math.max(mine.seconds, log.seconds) } : log;
    }
    return out;
}

// ---- Updates (pure; the caller persists) -------------------------------------------------
const day = (state: LearnerState, now: number) => state.days[dateKey(now)] || { reviews: 0, correct: 0, taught: 0, seconds: 0 };
function log(state: LearnerState, now: number, patch: Partial<DayLog>): Record<string, DayLog> {
    const d = day(state, now);
    return { ...state.days, [dateKey(now)]: { reviews: d.reviews + (patch.reviews || 0), correct: d.correct + (patch.correct || 0), taught: d.taught + (patch.taught || 0), seconds: d.seconds + (patch.seconds || 0) } };
}
const progress = (state: LearnerState, c: string, now: number): CharProgress => state.chars[c] || { seen: now, skills: {} };

export function markSeen(state: LearnerState, c: string, now: number): LearnerState {
    return state.chars[c] ? state : { ...state, chars: { ...state.chars, [c]: { seen: now, skills: {} } } };
}
export function markTaught(state: LearnerState, c: string, track: 'read' | 'write', now: number): LearnerState {
    const p = progress(state, c, now);
    const first = !p.taught && !p.wtaught;
    const next = track === 'read' ? { ...p, taught: p.taught ?? now } : { ...p, taught: p.taught ?? now, wtaught: p.wtaught ?? now };
    return { ...state, chars: { ...state.chars, [c]: next }, days: first ? log(state, now, { taught: 1 }) : state.days };
}
export function rateSkill(state: LearnerState, c: string, skill: CharSkill, rate: Rate, now: number): LearnerState {
    const p = progress(state, c, now);
    const prev = p.skills[skill];
    // A placed record's first real check starts from a clean card, so placement never inflates stability.
    const srs = review(prev?.placed ? undefined : prev, rate, now);
    return { ...state, chars: { ...state.chars, [c]: { ...p, skills: { ...p.skills, [skill]: srs } } }, days: log(state, now, { reviews: 1, correct: rate === 'again' ? 0 : 1 }) };
}
export function rateWord(state: LearnerState, id: string, rate: Rate, now: number): LearnerState {
    const prev = state.words[id];
    return { ...state, words: { ...state.words, [id]: review(prev?.placed ? undefined : prev, rate, now) }, days: log(state, now, { reviews: 1, correct: rate === 'again' ? 0 : 1 }) };
}
export function markFoundation(state: LearnerState, id: string, now: number): LearnerState {
    return state.foundations[id] ? state : { ...state, foundations: { ...state.foundations, [id]: now } };
}
/** Record a guided or traced attempt: exposure, plus the mistake rate that sets how much help comes next. */
export function noteTrace(state: LearnerState, c: string, mistakesPerStroke: number, now: number): LearnerState {
    const p = progress(state, c, now);
    return { ...state, chars: { ...state.chars, [c]: { ...p, traced: (p.traced || 0) + 1 } }, assist: [...state.assist, Math.round(mistakesPerStroke * 100) / 100].slice(-12) };
}
export function noteConfusion(state: LearnerState, c: string, outcome: 'confused' | 'correct', now: number): LearnerState {
    const p = progress(state, c, now);
    const confused = outcome === 'confused' ? 2 : Math.max(0, (p.confused || 0) - 1);
    const next = { ...p }; if (confused) next.confused = confused; else delete next.confused;
    return { ...state, chars: { ...state.chars, [c]: next } };
}
export function addTime(state: LearnerState, seconds: number, now: number): LearnerState {
    return seconds > 0 ? { ...state, days: log(state, now, { seconds: Math.round(seconds) }) } : state;
}
/** How much tracing help the learner currently needs, from recent mistake rates. */
export function assistance(state: LearnerState): 'high' | 'normal' | 'low' {
    const recent = state.assist.slice(-5);
    if (recent.length < 3) return 'normal';
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    return avg < 0.08 ? 'low' : avg > 0.5 ? 'high' : 'normal';
}
export const daysAgo = (now: number, n: number) => dateKey(now - n * DAY);
