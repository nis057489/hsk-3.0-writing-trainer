import { useEffect, useMemo, useState } from 'react';
import { useLearner } from '../lib/store';
import { planSession, summary } from '../lib/planner';
import { dateKey, MINUTES } from '../lib/learner';
import type { Minutes } from '../lib/learner';
import { LEVELS, levelLabel } from '../lib/curriculum';
import type { Level } from '../lib/curriculum';
import { useStarter } from './common';

export function Today() {
    const { cur, state, update, saveError } = useLearner();
    const { start } = useStarter();
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const tick = () => setNow(Date.now());
        const timer = window.setInterval(tick, 60000);
        window.addEventListener('focus', tick);
        return () => { window.clearInterval(timer); window.removeEventListener('focus', tick); };
    }, []);
    const plan = useMemo(() => planSession(cur, state, now), [cur, state, now]);
    const extra = useMemo(() => plan.steps.length ? null : planSession(cur, state, now, { minutes: 10, extra: true }), [cur, state, now, plan]);
    const s = summary(plan);
    const beginner = Object.keys(state.chars).length === 0;
    const today = state.days[dateKey(now)];
    const nextDue = useMemo(() => {
        const all = [...Object.values(state.chars).flatMap(p => Object.values(p.skills)), ...Object.values(state.words)].map(x => x!.due).filter(d => d > now);
        return all.length ? Math.min(...all) : null;
    }, [state, now]);
    const setMinutes = (m: Minutes) => update(x => ({ ...x, settings: { ...x.settings, minutes: m } }));
    const setLevel = (l: Level) => update(x => ({ ...x, settings: { ...x.settings, level: l } }));

    return <main className="screen today">
        {saveError && <p className="notice" role="alert">This browser could not save your progress. Export a backup from Progress before closing the page.</p>}
        {state.migrated && !state.migrated.dismissed && <p className="notice">Your earlier study progress ({state.migrated.items} reviewed items) was carried over: characters you had reviewed will not be taught again.
            <button type="button" className="link" onClick={() => update(x => ({ ...x, migrated: x.migrated && { ...x.migrated, dismissed: true } }))}>Dismiss</button></p>}
        <section className="hero-card">
            <p className="eyebrow">{beginner ? 'Welcome' : `Today · ${new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}`}</p>
            {beginner ? <>
                <h1>Learn to read and write Chinese characters, one at a time.</h1>
                <p className="lead">Each new character is taught first: meaning, sound, parts and stroke order. Then you trace it, copy it and write it from memory. Reviews are scheduled for you.</p>
                <label className="inline-field">Goal
                    <select value={state.settings.level} onChange={e => setLevel(Number(e.target.value) as Level)}>{LEVELS.map(l => <option key={l} value={l}>{levelLabel(l)}</option>)}</select>
                </label>
            </> : plan.steps.length ? <>
                <h1>{s.newChars ? `${s.newChars} new character${s.newChars === 1 ? '' : 's'}` : 'Reviews'}{s.newChars && s.reviews ? ` and ${s.reviews} review${s.reviews === 1 ? '' : 's'}` : s.reviews ? ` · ${s.reviews} due` : ''}</h1>
                <p className="lead">About {s.minutes} minutes{plan.counts.writing + plan.counts.remediation ? `, including ${plan.counts.writing + plan.counts.remediation} handwriting test${plan.counts.writing + plan.counts.remediation === 1 ? '' : 's'}` : ''}{plan.counts.foundations ? ` and ${plan.counts.foundations} short foundation lesson${plan.counts.foundations === 1 ? '' : 's'}` : ''}.</p>
            </> : <>
                <h1>You’re done for today.</h1>
                <p className="lead">{nextDue ? `Next review ${formatWhen(nextDue, now)}.` : 'Nothing is due.'} Come back then; spacing is what makes it stick.</p>
            </>}
            {plan.steps.length > 0 && <button type="button" className="primary big" onClick={() => start(plan.steps, 'Today’s practice')}>Start today’s practice</button>}
            {!plan.steps.length && extra && extra.steps.length > 0 && <button type="button" className="big" onClick={() => start(extra.steps, 'Extra practice')}>Learn a few more ({extra.counts.newChars} new)</button>}
            {plan.backlog > 0 && <p className="muted">{plan.backlog} more review{plan.backlog === 1 ? '' : 's'} are waiting. New characters pause until the backlog is cleared, so nothing piles up.</p>}
            <div className="minutes" role="group" aria-label="Daily study time">
                <span>Daily time</span>
                {MINUTES.map(m => <button type="button" key={m} aria-pressed={state.settings.minutes === m} onClick={() => setMinutes(m)}>{m} min</button>)}
            </div>
        </section>
        {!beginner && <section className="today-stats" aria-label="Today so far">
            <div><strong>{today?.taught || 0}</strong><span>new today</span></div>
            <div><strong>{today?.reviews || 0}</strong><span>recall checks</span></div>
            <div><strong>{Math.round((today?.seconds || 0) / 60)}</strong><span>minutes</span></div>
            <div><strong>{levelLabel(state.settings.level)}</strong><span>goal</span></div>
        </section>}
    </main>;
}

export function formatWhen(time: number, now: number) {
    const mins = Math.round((time - now) / 60000);
    if (mins < 60) return `in ${Math.max(1, mins)} min`;
    if (dateKey(time) === dateKey(now)) return `today at ${new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    if (dateKey(time) === dateKey(now + 86400000)) return 'tomorrow';
    return new Date(time).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}
