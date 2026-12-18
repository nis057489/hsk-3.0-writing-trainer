import { useEffect, useRef, useState } from 'react';
import { useLearner } from '../lib/store';
import type { Step } from '../lib/planner';
import { addTime, assistance, markFoundation, markSeen, markTaught, noteConfusion, noteTrace, rateSkill, rateWord } from '../lib/learner';
import type { LearnerState } from '../lib/learner';
import { gradeWriting } from '../lib/feedback';
import { CONFUSABLES } from '../data/foundations';
import { Demo, Discriminate, FoundationLesson, Intro, Recall, Word, Write } from './Steps';
import type { Outcome } from './Steps';

type Tally = { taught: string[]; reviews: number; correct: number; written: number; writtenOk: number; foundations: number };
const charOf = (s: Step) => 'c' in s ? s.c : undefined;
const isTeaching = (s: Step) => ['demo', 'guided', 'trace', 'copy'].includes(s.t);

/**
 * Runs a planned session. The queue adapts as the learner works:
 *  - accurate tracers skip guided/trace/copy stages (help fades), strugglers repeat a stage once;
 *  - "I already know it" swaps teaching for an immediate check, and teaching returns if the check fails;
 *  - a failed recall or handwriting test comes back a few steps later (relearning);
 *  - forgetting a character with a look-alike schedules a discrimination drill.
 */
export function Session({ steps: initial, onExit, title }: { steps: Step[]; onExit: () => void; title: string }) {
    const { cur, state, update } = useLearner();
    const [queue, setQueue] = useState<Step[]>(initial);
    const [index, setIndex] = useState(0);
    const [tally, setTally] = useState<Tally>({ taught: [], reviews: 0, correct: 0, written: 0, writtenOk: 0, foundations: 0 });
    const started = useRef(Date.now());
    const retried = useRef(new Set<string>());
    const checking = useRef(new Set<string>());
    const repeated = useRef(new Set<string>());
    const top = useRef<HTMLDivElement>(null);
    const step = queue[index];

    // Skip stages the learner no longer needs, before rendering them.
    useEffect(() => {
        if (!step) return;
        const c = charOf(step);
        const help = assistance(state);
        const skip = (step.t === 'foundation' && state.foundations[step.id] && !initial.includes(step))
            || (step.t === 'guided' && help === 'low')
            || (step.t === 'intro' && c && state.chars[c]?.taught && step.track === 'read');
        if (skip) setIndex(i => i + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, step]);
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [index]);
    useEffect(() => () => { const seconds = Math.min(3600, (Date.now() - started.current) / 1000); update(s => addTime(s, seconds, Date.now())); }, [update]);

    function insert(at: number, ...items: Step[]) { setQueue(q => [...q.slice(0, at), ...items, ...q.slice(at)]); }
    function later(item: Step, gap = 3) { setQueue(q => { const at = Math.min(q.length, index + 1 + gap); return [...q.slice(0, at), item, ...q.slice(at)]; }); }
    function dropAhead(test: (s: Step) => boolean) { setQueue(q => [...q.slice(0, index + 1), ...q.slice(index + 1).filter(s => !test(s))]); }

    function finish(outcome: Outcome) {
        const now = Date.now();
        let change: (s: LearnerState) => LearnerState = s => s;
        const t = { ...tally };
        switch (step.t) {
            case 'foundation': change = s => markFoundation(s, step.id, now); t.foundations++; break;
            case 'intro':
                change = s => markSeen(s, step.c, now);
                if (outcome.kind === 'known') {
                    // Replace teaching with an immediate check; teaching comes back if the check fails.
                    checking.current.add(step.c);
                    dropAhead(s => charOf(s) === step.c && (isTeaching(s) || s.t === 'memory' || (s.t === 'recall' && !!s.first)));
                    insert(index + 1, { t: 'recall', c: step.c, skills: ['meaning', 'sound'] }, ...(step.track === 'write' ? [{ t: 'memory', c: step.c } as Step] : []));
                }
                break;
            case 'demo':
                if (step.track === 'read') { change = s => markTaught(s, step.c, 'read', now); t.taught.push(step.c); }
                break;
            case 'guided': case 'trace': case 'copy': {
                if (outcome.kind !== 'write') break;
                const r = outcome.result;
                const rate = r.mistakes / Math.max(1, r.strokes);
                change = s => noteTrace(s, step.c, rate, now);
                const key = `${step.t}:${step.c}`;
                if (rate > 0.5 && !repeated.current.has(key)) { repeated.current.add(key); insert(index + 1, step); }
                else if (r.mistakes === 0 && assistance(state) !== 'high') {
                    // Help fades: a clean guided trace skips independent tracing; a clean trace skips copying.
                    if (step.t === 'guided') dropAhead(s => s.t === 'trace' && s.c === step.c);
                    if (step.t === 'trace' && assistance(state) === 'low') dropAhead(s => s.t === 'copy' && s.c === step.c && !s.remedial);
                }
                break;
            }
            case 'memory': {
                if (outcome.kind !== 'write') break;
                const rate = gradeWriting(outcome.result);
                const known = checking.current.has(step.c);
                change = s => { let n = rateSkill(s, step.c, 'write', rate, now); if (!step.review && rate !== 'again') n = markTaught(n, step.c, 'write', now); return n; };
                t.written++; if (rate !== 'again') t.writtenOk++;
                if (!step.review && rate !== 'again' && !t.taught.includes(step.c)) t.taught.push(step.c);
                if (rate === 'again') {
                    if (known) { checking.current.delete(step.c); insert(index + 1, { t: 'demo', c: step.c, track: 'write' }, { t: 'trace', c: step.c }, { t: 'copy', c: step.c }, { t: 'memory', c: step.c }); }
                    else if (!retried.current.has(`w:${step.c}`)) { retried.current.add(`w:${step.c}`); later({ t: 'copy', c: step.c, remedial: true }, 2); later({ t: 'memory', c: step.c, review: step.review }, 3); }
                }
                break;
            }
            case 'recall': {
                if (outcome.kind !== 'recall') break;
                const rates = outcome.rates;
                const known = checking.current.has(step.c);
                change = s => {
                    let n = s;
                    for (const [k, r] of Object.entries(rates) as Array<['meaning' | 'sound', 'again' | 'hard' | 'good']>) n = rateSkill(n, step.c, k, known && r === 'good' ? 'easy' : r, now);
                    if (known && !Object.values(rates).includes('again')) n = markTaught(n, step.c, 'read', now);
                    return n;
                };
                const failed = Object.values(rates).includes('again');
                t.reviews++; if (!failed) t.correct++;
                if (known && failed) {
                    checking.current.delete(step.c);
                    const track = queue.some(s => s.t === 'memory' && s.c === step.c) ? 'write' : 'read';
                    dropAhead(s => s.t === 'memory' && s.c === step.c);
                    insert(index + 1, { t: 'demo', c: step.c, track }, ...(track === 'write' ? [{ t: 'guided', c: step.c }, { t: 'trace', c: step.c }, { t: 'copy', c: step.c }, { t: 'memory', c: step.c }] as Step[] : []));
                    later({ t: 'recall', c: step.c, skills: ['meaning', 'sound'], first: true }, 6);
                } else if (failed) {
                    const info = cur.byChar.get(step.c);
                    // Forgetting a character that has a look-alike the learner has also seen → discrimination drill.
                    const set = info?.sim?.find(i => CONFUSABLES[i].set.some(x => x !== step.c && !!state.chars[x]));
                    if (rates.meaning === 'again' && set !== undefined) { change = (prev => s => noteConfusion(prev(s), step.c, 'confused', now))(change); later({ t: 'discriminate', c: step.c, set }, 2); }
                    if (!retried.current.has(`r:${step.c}`)) { retried.current.add(`r:${step.c}`); later({ t: 'recall', c: step.c, skills: Object.entries(rates).filter(([, r]) => r === 'again').map(([k]) => k as 'meaning' | 'sound') }, 4); }
                }
                break;
            }
            case 'word':
                if (outcome.kind === 'word' && outcome.rate) {
                    const r = outcome.rate;
                    change = s => rateWord(s, step.id, r, now);
                    t.reviews++; if (r !== 'again') t.correct++;
                    if (r === 'again' && !retried.current.has(`v:${step.id}`)) { retried.current.add(`v:${step.id}`); later({ t: 'word', id: step.id }, 4); }
                }
                break;
            case 'discriminate':
                if (outcome.kind === 'drill') { const ok = outcome.correct; change = s => noteConfusion(s, step.c, ok ? 'correct' : 'confused', now); }
                break;
        }
        update(change);
        setTally(t);
        setIndex(i => i + 1);
    }

    const total = queue.length;
    let body;
    if (!step) {
        const accuracy = tally.reviews ? Math.round(tally.correct / tally.reviews * 100) : null;
        body = <div className="step-card session-done" aria-live="polite">
            <p className="eyebrow">Session complete</p>
            <h2>{tally.taught.length ? `${tally.taught.length} new character${tally.taught.length === 1 ? '' : 's'} learned` : 'Practice done'}</h2>
            {tally.taught.length > 0 && <p className="done-chars" lang="zh">{tally.taught.join(' ')}</p>}
            <ul className="done-list">
                {tally.reviews > 0 && <li>{tally.reviews} recall checks{accuracy !== null ? ` · ${accuracy}% recalled` : ''}</li>}
                {tally.written > 0 && <li>{tally.writtenOk} of {tally.written} written correctly from memory</li>}
                {tally.foundations > 0 && <li>{tally.foundations} foundation lesson{tally.foundations === 1 ? '' : 's'}</li>}
            </ul>
            <p className="muted">Everything is scheduled. Characters you found hard come back sooner.</p>
            <div className="session-actions"><button type="button" className="primary" onClick={onExit}>Done</button></div>
        </div>;
    } else {
        const c = charOf(step) ? cur.byChar.get(charOf(step)!) : undefined;
        const key = `${index}-${step.t}`;
        body = step.t === 'foundation' ? <FoundationLesson key={key} id={step.id} onDone={finish} />
            : step.t === 'word' ? <Word key={key} id={step.id} fresh={step.fresh} onDone={finish} />
                : !c ? null
                    : step.t === 'intro' ? <Intro key={key} c={c} track={step.track} onDone={finish} />
                        : step.t === 'demo' ? <Demo key={key} c={c} track={step.track} onDone={finish} />
                            : step.t === 'recall' ? <Recall key={key} c={c} skills={step.skills} context={step.context} first={step.first} onDone={finish} />
                                : step.t === 'discriminate' ? <Discriminate key={key} c={c} set={step.set} onDone={finish} />
                                    : <Write key={key} c={c} kind={step.t === 'memory' ? 'memory' : step.t} review={step.t === 'memory' && step.review} remedial={step.t === 'copy' && step.remedial} onDone={finish} />;
    }
    return <section className="session" aria-label={title} ref={top}>
        <div className="session-bar">
            <button type="button" className="icon" onClick={onExit} aria-label="End session" title="End session">←</button>
            <progress max={Math.max(1, total)} value={Math.min(index, total)} aria-label={`${Math.min(index, total)} of ${total} steps done`} />
            <span className="session-count">{Math.min(index + 1, total)} / {total}</span>
        </div>
        {body}
    </section>;
}
