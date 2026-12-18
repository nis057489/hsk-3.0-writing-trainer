import { foundationsFor, inScope, STARTER, writingRequired } from './curriculum.ts';
import type { CharInfo, Curriculum, FoundationId } from './curriculum.ts';
import { dateKey, daysAgo } from './learner.ts';
import type { LearnerState } from './learner.ts';
import { isDue, isWeak, mastery } from './srs.ts';

/**
 * One step of a session. New characters are taught in stages
 *   intro (1) → demo (2) → guided (3) → trace (4) → copy (5) → memory (6)
 * and reading-only characters take the short route intro → demo → recall.
 * The session runner may skip guided/trace/copy for accurate writers, or repeat a stage.
 */
export type Step =
    | { t: 'foundation'; id: FoundationId }
    | { t: 'intro'; c: string; track: 'read' | 'write' }
    | { t: 'demo'; c: string; track: 'read' | 'write' }
    | { t: 'guided'; c: string }
    | { t: 'trace'; c: string }
    | { t: 'copy'; c: string; remedial?: true }
    /** Handwriting from memory: the last teaching stage, or a scheduled handwriting review. */
    | { t: 'memory'; c: string; review?: true }
    /** Recognition and/or pronunciation recall. `first` marks the end-of-lesson check. */
    | { t: 'recall'; c: string; skills: Array<'meaning' | 'sound'>; first?: true; context?: boolean }
    | { t: 'word'; id: string; fresh?: true }
    | { t: 'discriminate'; c: string; set: number };

export type Plan = {
    steps: Step[]; seconds: number;
    counts: { reviews: number; writing: number; words: number; newChars: number; remediation: number; foundations: number; drills: number };
    /** Due items that did not fit today. While there is a backlog no new characters are added. */
    backlog: number;
    /** Characters introduced in this plan, in order. */
    newChars: string[];
};

/** Rough seconds per step, used to fit a session into the chosen time. */
export const COST = { recall: 12, word: 10, memory: 35, copy: 30, drill: 20, foundation: 40, readChar: 55, writeChar: 170, writeIntro: 140 };
const NEW_CAP: Record<number, number> = { 10: 4, 20: 8, 30: 12, 45: 18 };

/** Writing is practised for a character when the syllabus requires it, or the learner opted in. */
export const writes = (c: CharInfo, state: LearnerState) => writingRequired(c, state.settings.level) || state.settings.writeAll;

/** Recent recall accuracy (last three days); undefined until there is enough evidence. */
export function recentAccuracy(state: LearnerState, now: number): number | undefined {
    let reviews = 0, correct = 0;
    for (let i = 0; i < 3; i++) { const d = state.days[daysAgo(now, i)]; if (d) { reviews += d.reviews; correct += d.correct; } }
    return reviews >= 10 ? correct / reviews : undefined;
}

export type PlanOptions = { minutes?: number; focus?: 'all' | 'writing'; extra?: boolean };

export function planSession(cur: Curriculum, state: LearnerState, now: number, opts: PlanOptions = {}): Plan {
    const budget = (opts.minutes ?? state.settings.minutes) * 60;
    const target = state.settings.level;
    const counts = { reviews: 0, writing: 0, words: 0, newChars: 0, remediation: 0, foundations: 0, drills: 0 };
    type Due = { due: number; cost: number; steps: Step[]; kind: keyof typeof counts };
    const due: Due[] = [];

    // ---- Due reviews: each skill on its own schedule ----
    for (const [c, p] of Object.entries(state.chars)) {
        const info = cur.byChar.get(c);
        if (!info || !inScope(info, target)) continue;
        if (opts.focus !== 'writing') {
            const skills = (['meaning', 'sound'] as const).filter(k => isDue(p.skills[k], now));
            if (skills.length) due.push({ due: Math.min(...skills.map(k => p.skills[k]!.due)), cost: COST.recall, kind: 'reviews', steps: [{ t: 'recall', c, skills, context: mastery(p.skills.meaning) !== 'learning' && info.words.length > 0 }] });
            if (p.confused) due.push({ due: now, cost: COST.drill, kind: 'drills', steps: (info.sim || []).slice(0, 1).map(set => ({ t: 'discriminate', c, set })) });
        }
        const write = p.skills.write;
        if (write && isDue(write, now) && writes(info, state)) {
            const weak = isWeak(write, now);
            due.push({ due: write.due, cost: COST.memory + (weak ? COST.copy : 0), kind: weak ? 'remediation' : 'writing', steps: [...(weak ? [{ t: 'copy', c, remedial: true } as Step] : []), { t: 'memory', c, review: true }] });
        }
    }
    if (opts.focus !== 'writing') for (const [id, srs] of Object.entries(state.words)) {
        const word = cur.wordById.get(id);
        if (word && word.l <= target && isDue(srs, now)) due.push({ due: srs.due, cost: COST.word, kind: 'words', steps: [{ t: 'word', id }] });
    }
    due.sort((a, b) => a.due - b.due);

    const steps: Step[] = [];
    let spent = 0, backlog = 0;
    const reviewBudget = budget * 0.85;
    for (const item of due) {
        if (spent + item.cost > reviewBudget && steps.length) { backlog++; continue; }
        steps.push(...item.steps); spent += item.cost; counts[item.kind]++;
    }
    // Interleave skills so a session never becomes a long run of one task type.
    interleave(steps);

    // ---- New material, only when reviews are under control ----
    const accuracy = recentAccuracy(state, now);
    const today = state.days[dateKey(now)];
    let allowance = Math.max(0, (NEW_CAP[opts.minutes ?? state.settings.minutes] ?? 8) - (opts.extra ? 0 : today?.taught || 0));
    if (accuracy !== undefined && accuracy < 0.7) allowance = Math.floor(allowance / 2);
    if (backlog > 0) allowance = 0;

    const newChars: string[] = [];
    const later: Step[] = [];
    const done = new Set(Object.keys(state.foundations));
    const seenWords = new Set(Object.keys(state.words));
    const known = (ch: string) => !!state.chars[ch]?.taught || newChars.includes(ch);
    const foundation = (ids: FoundationId[]) => {
        const out: Step[] = [];
        for (const id of ids) if (!done.has(id)) { done.add(id); out.push({ t: 'foundation', id }); counts.foundations++; spent += COST.foundation; }
        return out;
    };

    if (allowance > 0 && opts.focus !== 'writing') {
        // Handwriting instruction for characters already read, whose writing became required.
        const queue: Array<{ c: CharInfo; track: 'read' | 'write' | 'write-only' }> = [];
        for (const c of cur.order) {
            if (!inScope(c, target)) continue;
            const p = state.chars[c.c];
            if (!p?.taught) queue.push({ c, track: writes(c, state) ? 'write' : 'read' });
            else if (!p.wtaught && writes(c, state)) queue.push({ c, track: 'write-only' });
        }
        // Teach unread characters in curriculum order; mix in at most one pending writing upgrade per two new.
        const fresh = queue.filter(q => q.track !== 'write-only'), upgrades = queue.filter(q => q.track === 'write-only');
        const picks: typeof queue = [];
        while (picks.length < allowance && (fresh.length || upgrades.length)) {
            if (upgrades.length && (picks.length % 3 === 2 || !fresh.length)) picks.push(upgrades.shift()!);
            else picks.push(fresh.shift()!);
        }
        if (picks.length && !Object.keys(state.chars).length) steps.push(...foundation(STARTER));
        for (const { c, track } of picks) {
            const cost = track === 'read' ? COST.readChar : track === 'write' ? COST.writeChar : COST.writeIntro;
            if (spent + cost > budget && newChars.length) break;
            const block: Step[] = [...foundation(foundationsFor(c))];
            if (track === 'write-only') block.push({ t: 'demo', c: c.c, track: 'write' }, { t: 'guided', c: c.c }, { t: 'trace', c: c.c }, { t: 'copy', c: c.c }, { t: 'memory', c: c.c });
            else {
                block.push({ t: 'intro', c: c.c, track }, { t: 'demo', c: c.c, track });
                if (track === 'write') block.push({ t: 'guided', c: c.c }, { t: 'trace', c: c.c }, { t: 'copy', c: c.c }, { t: 'memory', c: c.c });
                newChars.push(c.c);
                later.push({ t: 'recall', c: c.c, skills: ['meaning', 'sound'], first: true });
                counts.newChars++;
            }
            spent += cost;
            // Vocabulary reinforcement: words that just became fully readable.
            for (const i of c.words) {
                const word = cur.words[i];
                if (word.l > target || seenWords.has(word.id) || word.h.length < 2 || !cur.wordChars[i].every(known)) continue;
                seenWords.add(word.id);
                block.push({ t: 'word', id: word.id, fresh: true });
                later.push({ t: 'word', id: word.id });
                counts.words++; spent += COST.word * 2;
                if (block.filter(s => s.t === 'word').length >= 2) break;
            }
            steps.push(...block);
        }
    }
    // End-of-lesson checks come last, so there is a gap between learning and the first recall.
    steps.push(...later);
    return { steps, seconds: Math.max(spent, 0), counts, backlog, newChars };
}

/** Spread consecutive same-type steps apart (stable, in place). */
function interleave(steps: Step[]) {
    for (let i = 2; i < steps.length; i++) {
        if (steps[i].t === steps[i - 1].t && steps[i].t === steps[i - 2].t) {
            const j = steps.findIndex((s, k) => k > i && s.t !== steps[i].t);
            if (j > 0) { const [s] = steps.splice(j, 1); steps.splice(i, 0, s); }
        }
    }
}

/** Overview numbers for the Today screen. */
export function summary(plan: Plan) {
    const reviews = plan.counts.reviews + plan.counts.writing + plan.counts.words + plan.counts.remediation + plan.counts.drills;
    return { reviews, newChars: plan.counts.newChars, minutes: Math.max(1, Math.round(plan.seconds / 60)) };
}
