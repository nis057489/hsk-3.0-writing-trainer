import { createEmptyCard, fsrs, generatorParameters, Rating, State } from 'ts-fsrs';
import type { Card, Grade } from 'ts-fsrs';

/**
 * One spaced-repetition record per skill (recognition, pronunciation, handwriting, word).
 * Scheduling is FSRS (ts-fsrs), with short (re)learning steps so a failed recall comes back
 * inside the same session, and growing intervals after each successful independent recall.
 * Stored compactly; timestamps are epoch milliseconds.
 */
export type Srs = {
    due: number; s: number; d: number; reps: number; lapses: number;
    /** ts-fsrs State: 0 new, 1 learning, 2 review, 3 relearning. */
    state: 0 | 1 | 2 | 3; step: number; sd: number; last?: number;
    /** Imported from a v1 level check: skipped introduction, not yet recalled since. */
    placed?: true;
};
export type Rate = 'again' | 'hard' | 'good' | 'easy';
export const DAY = 86400000;
const RATING: Record<Rate, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };
const scheduler = fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9, maximum_interval: 365, learning_steps: ['1m', '10m'], relearning_steps: ['10m'] }));

const toCard = (srs: Srs | undefined, now: number): Card => srs ? {
    due: new Date(srs.due), stability: srs.s, difficulty: srs.d, elapsed_days: 0, scheduled_days: srs.sd,
    learning_steps: srs.step, reps: srs.reps, lapses: srs.lapses, state: srs.state as State,
    last_review: srs.last ? new Date(srs.last) : undefined,
} : createEmptyCard(new Date(now));
const fromCard = (card: Card): Srs => ({
    due: card.due.getTime(), s: Math.round(card.stability * 1000) / 1000, d: Math.round(card.difficulty * 1000) / 1000,
    reps: card.reps, lapses: card.lapses, state: card.state as Srs['state'], step: card.learning_steps, sd: card.scheduled_days,
    ...(card.last_review ? { last: card.last_review.getTime() } : {}),
});

export function review(prev: Srs | undefined, rate: Rate, now = Date.now()): Srs {
    return fromCard(scheduler.next(toCard(prev, now), new Date(now), RATING[rate]).card);
}

/** exposure → learning → acquired (passed an independent recall on a later day) → retained (stable ≥ 21 days). */
export type Mastery = 'new' | 'placed' | 'learning' | 'acquired' | 'retained';
export const RETAINED_DAYS = 21;
export function mastery(srs?: Srs): Mastery {
    if (!srs) return 'new';
    if (srs.placed) return 'placed';
    if (srs.state !== State.Review) return 'learning';
    return srs.s >= RETAINED_DAYS ? 'retained' : 'acquired';
}
export const isDue = (srs: Srs | undefined, now: number) => !!srs && srs.due <= now;
/** A lapse in the last two weeks, or repeated lapses: needs guided remediation, not just another test. */
export const isWeak = (srs: Srs | undefined, now: number) => !!srs && !srs.placed && (srs.lapses >= 3 || (srs.lapses > 0 && srs.state === State.Relearning) || (srs.lapses > 0 && !!srs.last && now - srs.last < 14 * DAY && srs.s < 3));

export function isSrs(value: unknown): value is Srs {
    const v = value as Srs;
    return !!v && typeof v === 'object' && [v.due, v.s, v.d, v.reps, v.lapses, v.step, v.sd].every(Number.isFinite)
        && [0, 1, 2, 3].includes(v.state) && (v.last === undefined || Number.isFinite(v.last)) && (v.placed === undefined || v.placed === true);
}

/** Map a v1 interval-doubling record onto an equivalent FSRS state. */
export function fromLegacy(r: { due: number; interval: number; successes: number; grade: Rate; placed?: true }): Srs {
    if (r.placed) return { due: r.due, s: Math.max(1, r.interval), d: 5, reps: 0, lapses: 0, state: 2, step: 0, sd: Math.max(1, Math.round(r.interval)), placed: true };
    if (r.successes === 0) return { due: r.due, s: 0.5, d: 6.5, reps: 1, lapses: r.grade === 'again' ? 1 : 0, state: r.grade === 'again' ? 3 : 1, step: 0, sd: 0, last: r.due - r.interval * DAY };
    const d = r.grade === 'easy' ? 4 : r.grade === 'hard' ? 6.5 : 5;
    return { due: r.due, s: Math.max(1, r.interval), d, reps: r.successes, lapses: 0, state: 2, step: 0, sd: Math.max(1, Math.round(r.interval)), last: r.due - r.interval * DAY };
}
