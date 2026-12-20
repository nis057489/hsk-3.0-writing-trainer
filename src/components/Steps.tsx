import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { HanziCanvas } from './HanziCanvas';
import type { WriteResult } from './HanziCanvas';
import { useLearner } from '../lib/store';
import { contextWord, foundationById, levelLabel, readings } from '../lib/curriculum';
import type { CharInfo, FoundationId } from '../lib/curriculum';
import { CONFUSABLES, STRUCTURES } from '../data/foundations';
import type { Rate } from '../lib/srs';
import { mastery } from '../lib/srs';
import { chineseVoice, fontFor, speak } from '../lib/speech';
import { gradeWriting } from '../lib/feedback';

export type Outcome =
    | { kind: 'next' }
    | { kind: 'known' }
    | { kind: 'write'; result: WriteResult }
    | { kind: 'recall'; rates: Partial<Record<'meaning' | 'sound', Rate>> }
    | { kind: 'word'; rate?: Rate }
    | { kind: 'drill'; correct: boolean };
type Done = (o: Outcome) => void;

/** Fixed action bar at the bottom of the session, within thumb reach. */
export function Actions({ children }: { children: ReactNode }) { return <div className="session-actions">{children}</div>; }

export function Hear({ text }: { text: string }) {
    const [voice, setVoice] = useState(() => !!chineseVoice());
    useEffect(() => {
        if (typeof speechSynthesis === 'undefined') return;
        const update = () => setVoice(!!chineseVoice());
        speechSynthesis.addEventListener('voiceschanged', update);
        return () => speechSynthesis.removeEventListener('voiceschanged', update);
    }, []);
    return voice ? <button type="button" className="hear" onClick={() => speak(text)} aria-label={`Hear ${text}`}>🔊</button> : null;
}

function Readings({ c }: { c: CharInfo }) {
    const { cur } = useLearner();
    return <div className="readings">{readings(cur, c).map(r => <div key={r.p}>
        <span className="pinyin">{r.p}</span><Hear text={r.word?.h && r.word.h.length > 1 ? r.word.h : c.c} />
        <span className="muted">{r.m}{r.word && r.word.h !== c.c ? <> · as in <span lang="zh">{r.word.h}</span> {r.word.p}</> : null}</span>
    </div>)}</div>;
}

function Words({ c, limit = 4 }: { c: CharInfo; limit?: number }) {
    const { cur, state } = useLearner();
    const list = c.words.map(i => cur.words[i]).filter(w => w.l <= Math.max(state.settings.level, c.r)).slice(0, limit);
    if (!list.length) return null;
    return <ul className="word-list">{list.map(w => <li key={w.id}><span lang="zh" className="word-hanzi">{w.h}</span> <span className="pinyin-sm">{w.p}</span> <span className="muted">{w.m || 'no gloss bundled'}</span></li>)}</ul>;
}

/** Components shown in place: each part's strokes highlighted inside the whole character, with its share of the box. */
export function Parts({ c, grid }: { c: CharInfo; grid: 'mi' | 'tian' }) {
    const structure = STRUCTURES.find(s => s.ops.includes([...c.ids][0])) || STRUCTURES[0];
    if (!c.parts.length) return <p className="muted">{structure.name} · {structure.english}: {structure.tip}</p>;
    const op = [...c.ids][0];
    return <div className="parts">
        <p><strong>{structure.name}</strong> · {structure.english}. {structure.tip}</p>
        <div className="parts-row">{c.parts.map((p, i) => {
            const strokes = c.sp.map((x, s) => x === i ? s : -1).filter(s => s >= 0);
            const box = c.box[i];
            const share = box && (op === '⿰' || op === '⿲' ? box[2] - box[0] : op === '⿱' || op === '⿳' ? box[3] - box[1] : 0);
            return <figure key={i}>
                <HanziCanvas char={c.c} mode="show" grid={grid} mark={strokes} maxSize={96} label={`${c.c} with ${p || 'part'} highlighted`} />
                <figcaption><span lang="zh">{p || '—'}</span>{share ? <small> ≈{share}% of the {op === '⿰' || op === '⿲' ? 'width' : 'height'}</small> : null}</figcaption>
            </figure>;
        })}</div>
    </div>;
}

// ---- Stage 1: introduce ------------------------------------------------------------------
export function Intro({ c, track, onDone }: { c: CharInfo; track: 'read' | 'write'; onDone: Done }) {
    const { state } = useLearner();
    return <>
        <div className="step-card intro">
            <p className="eyebrow">New character · {levelLabel(c.r)}{track === 'write' ? ' · reading and writing' : ' · reading'}</p>
            <div className="intro-grid">
                <HanziCanvas char={c.c} mode="show" grid={state.settings.grid} maxSize={220} label={`The character ${c.c}`} />
                <div>
                    <Readings c={c} />
                    <p className="meaning">{c.m}</p>
                    <p className="muted">{c.n} strokes{c.rad ? <> · radical <span lang="zh">{c.rad}</span></> : null}</p>
                </div>
            </div>
            <Parts c={c} grid={state.settings.grid} />
            <h3>In words</h3>
            <Words c={c} />
        </div>
        <Actions>
            <button type="button" onClick={() => onDone({ kind: 'known' })}>I already know it</button>
            <button type="button" className="primary" onClick={() => onDone({ kind: 'next' })}>Show the strokes</button>
        </Actions>
    </>;
}

// ---- Stage 2: demonstrate ----------------------------------------------------------------
export function Demo({ c, track, onDone }: { c: CharInfo; track: 'read' | 'write'; onDone: Done }) {
    const { state } = useLearner();
    return <>
        <div className="step-card">
            <p className="eyebrow">Stroke order · <span lang="zh">{c.c}</span> {c.py[0]?.p}</p>
            <HanziCanvas char={c.c} mode="animate" numbers grid={state.settings.grid} label={`Stroke order animation for ${c.c}`} />
            <p className="muted center">Watch where each stroke starts and which way it moves. Use ‹ › to go stroke by stroke.</p>
        </div>
        <Actions><button type="button" className="primary" onClick={() => onDone({ kind: 'next' })}>{track === 'write' ? 'Now trace it' : 'Got it'}</button></Actions>
    </>;
}

// ---- Stages 3–6 and handwriting reviews ----------------------------------------------------
type WriteKind = 'guided' | 'trace' | 'copy' | 'memory';
const WRITE_COPY: Record<WriteKind, { title: string; help: string }> = {
    guided: { title: 'Trace it, stroke by stroke', help: 'Start at the dot and follow the arrow.' },
    trace: { title: 'Trace it on your own', help: 'The outline stays; the order and direction are up to you.' },
    copy: { title: 'Copy it into the empty box', help: 'Look at the model, then write it without an outline.' },
    memory: { title: 'Write it from memory', help: 'The box starts empty on purpose. If you are stuck, use Hint or Show character; either counts as not recalled.' },
};
export function Write({ c, kind, review, remedial, onDone }: { c: CharInfo; kind: WriteKind; review?: boolean; remedial?: boolean; onDone: Done }) {
    const { cur, state } = useLearner();
    const [result, setResult] = useState<WriteResult | null>(null);
    const [run, setRun] = useState(0);
    const ctx = useMemo(() => contextWord(cur, c, ch => !!state.chars[ch]?.taught), [cur, c, state.chars]);
    const parts = { names: c.parts, map: c.sp, op: [...c.ids][0] };
    const copy = WRITE_COPY[kind];
    const grade = result && kind === 'memory' ? gradeWriting(result) : null;
    const canvas = <HanziCanvas key={`${c.c}-${kind}-${run}`} char={c.c} mode="quiz" grid={state.settings.grid} run={run} parts={parts}
        outline={kind === 'guided' || kind === 'trace'} guide={kind === 'guided'} arrowAfterMistake={kind !== 'memory'}
        hintAfter={kind === 'memory' ? 3 : kind === 'copy' ? 2 : 1} label={`Writing box for ${kind === 'memory' ? 'the character' : c.c}`}
        onDone={r => setResult(r)} />;
    return <>
        <div className="step-card">
            <p className="eyebrow">{review ? 'Handwriting review' : remedial ? 'Guided repair' : `Writing · stage ${({ guided: 3, trace: 4, copy: 5, memory: 6 })[kind]} of 6`}</p>
            <h2>{copy.title}</h2>
            {kind === 'memory' ? <div className="prompt">
                <p className="pinyin">{c.py.map(r => r.p).join(' / ')}</p>
                <p className="meaning">{c.m}</p>
                {ctx && <p>as in <span lang="zh" className="context">{[...ctx.h].map((ch, i) => ch === c.c ? <span key={i} className="blank" role="img" aria-label="the character to write">?</span> : ch)}</span> <span className="muted">{ctx.p} · {ctx.m}</span></p>}
            </div> : null}
            <p className="muted">{copy.help}</p>
            <div className={kind === 'copy' ? 'copy-row' : undefined}>
                {kind === 'copy' && <HanziCanvas char={c.c} mode="show" grid={state.settings.grid} maxSize={150} label={`Model of ${c.c}`} />}
                {canvas}
            </div>
            {result && <div className="result" aria-live="polite">
                {kind === 'memory' && <p className={`grade grade-${grade}`}>{grade === 'good' ? 'Recalled correctly.' : grade === 'hard' ? 'Recalled, with small corrections.' : 'Not yet: you will see it again soon.'}</p>}
                {result.advice.map(a => <p key={a} className="advice">{a}</p>)}
                {kind === 'memory' && grade !== 'good' && <div className="model-compare"><HanziCanvas char={c.c} mode="animate" numbers grid={state.settings.grid} maxSize={150} label={`Correct stroke order for ${c.c}`} /></div>}
            </div>}
        </div>
        <Actions>
            {result ? <>
                {kind !== 'memory' && <button type="button" onClick={() => { setResult(null); setRun(n => n + 1); }}>Write again</button>}
                <button type="button" className="primary" onClick={() => onDone({ kind: 'write', result })}>Continue</button>
            </> : null}
        </Actions>
    </>;
}

// ---- Recall: recognition and pronunciation, self-assessed ---------------------------------
const RATES: Array<[Rate, string]> = [['again', 'Forgot'], ['hard', 'Unsure'], ['good', 'Knew it']];
export function Recall({ c, skills, context, first, onDone }: { c: CharInfo; skills: Array<'meaning' | 'sound'>; context?: boolean; first?: boolean; onDone: Done }) {
    const { cur, state } = useLearner();
    const [shown, setShown] = useState(false);
    const [rates, setRates] = useState<Partial<Record<'meaning' | 'sound', Rate>>>({});
    const p = state.chars[c.c];
    const acquired = mastery(p?.skills.meaning) === 'acquired' || mastery(p?.skills.meaning) === 'retained';
    const font = fontFor(c.c, state.settings.fonts && acquired, Math.floor(Date.now() / 86400000));
    const word = useMemo(() => context ? contextWord(cur, c, ch => !!state.chars[ch]?.taught) : undefined, [context, cur, c, state.chars]);
    const all = skills.every(k => rates[k]);
    useEffect(() => { if (all) onDone({ kind: 'recall', rates }); }, [all]); // eslint-disable-line react-hooks/exhaustive-deps
    return <>
        <div className="step-card center">
            <p className="eyebrow">{first ? 'Check' : 'Review'} · what does it mean and how is it said?</p>
            {word ? <p className="recall-word" lang="zh" style={{ fontFamily: font.stack }}>{[...word.h].map((ch, i) => <span key={i} className={ch === c.c ? 'target' : undefined}>{ch}</span>)}</p>
                : <p className="recall-char" lang="zh" style={{ fontFamily: font.stack }}>{c.c}</p>}
            {font.id !== 'sans' && <p className="muted">Font: {font.label}</p>}
            {shown && <div className="reveal">
                <Readings c={c} />
                {c.py.length > 1 && <p className="meaning">{c.m}</p>}
                {word && <p><span lang="zh">{word.h}</span> {word.p}{word.m ? ` · ${word.m}` : ''}</p>}
            </div>}
        </div>
        <Actions>
            {!shown ? <button type="button" className="primary" onClick={() => setShown(true)}>Show answer</button> :
                <div className="rate-rows">{skills.map(k => <div key={k} className="rate-row" role="group" aria-label={k === 'meaning' ? 'Meaning' : 'Pronunciation'}>
                    <span>{k === 'meaning' ? 'Meaning' : 'Pronunciation'}</span>
                    {RATES.map(([r, label]) => <button type="button" key={r} aria-pressed={rates[k] === r} className={`rate-${r}`} onClick={() => setRates(x => ({ ...x, [k]: r }))}>{label}</button>)}
                </div>)}</div>}
        </Actions>
    </>;
}

// ---- Words -------------------------------------------------------------------------------
export function Word({ id, fresh, onDone }: { id: string; fresh?: boolean; onDone: Done }) {
    const { cur } = useLearner();
    const word = cur.wordById.get(id)!;
    const [shown, setShown] = useState(!!fresh);
    const chars = [...word.h].map(ch => cur.byChar.get(ch)).filter((x): x is CharInfo => !!x);
    return <>
        <div className="step-card center">
            <p className="eyebrow">{fresh ? 'New word' : 'Word review'} · {levelLabel(word.l)}</p>
            <p className="recall-word" lang="zh">{word.h}</p>
            {shown && <div className="reveal">
                <p className="pinyin">{word.p} <Hear text={word.h} /></p>
                <p className="meaning">{word.m || 'No gloss is bundled for this word yet. Its characters:'}</p>
                <p className="muted">{chars.map(c => `${c.c} ${c.m.split(';')[0]}`).join(' · ')}</p>
            </div>}
        </div>
        <Actions>
            {fresh ? <button type="button" className="primary" onClick={() => onDone({ kind: 'word' })}>Got it</button>
                : !shown ? <button type="button" className="primary" onClick={() => setShown(true)}>Show answer</button>
                    : <div className="rate-row">{RATES.map(([r, label]) => <button type="button" key={r} className={`rate-${r}`} onClick={() => onDone({ kind: 'word', rate: r })}>{label}</button>)}</div>}
        </Actions>
    </>;
}

// ---- Look-alike discrimination -------------------------------------------------------------
export function Discriminate({ c, set, onDone }: { c: CharInfo; set: number; onDone: Done }) {
    const { cur } = useLearner();
    const group = CONFUSABLES[set];
    const options = useMemo(() => [...group.set].sort(() => Math.random() - 0.5), [group]);
    const [picked, setPicked] = useState<string | null>(null);
    const info = (ch: string) => cur.byChar.get(ch) ? { p: cur.byChar.get(ch)!.py[0].p, m: cur.byChar.get(ch)!.m } : cur.extras[ch];
    return <>
        <div className="step-card center">
            <p className="eyebrow">Look-alikes · which one is it?</p>
            <p className="pinyin">{c.py[0].p}</p><p className="meaning">{c.m}</p>
            <div className="choices">{options.map(ch => <button type="button" key={ch} lang="zh" disabled={!!picked}
                className={picked ? ch === c.c ? 'correct' : ch === picked ? 'wrong' : '' : ''} onClick={() => setPicked(ch)}>{ch}</button>)}</div>
            {picked && <div className="reveal">
                <p className={picked === c.c ? 'grade grade-good' : 'grade grade-again'}>{picked === c.c ? 'Right.' : `That is ${picked} (${info(picked)?.p || ''}, ${info(picked)?.m || ''}).`}</p>
                <p>{group.tip}</p>
            </div>}
        </div>
        <Actions>{picked ? <button type="button" className="primary" onClick={() => onDone({ kind: 'drill', correct: picked === c.c })}>Continue</button> : <p className="muted">Choose the character that matches.</p>}</Actions>
    </>;
}

// ---- Foundations -------------------------------------------------------------------------
export function FoundationLesson({ id, onDone, standalone }: { id: FoundationId; onDone?: Done; standalone?: boolean }) {
    const { cur, state } = useLearner();
    const f = foundationById.get(id)!;
    const grid = state.settings.grid;
    const [tried, setTried] = useState(false);
    const chip = (ch: string) => <span key={ch} lang="zh" className="chip">{ch}</span>;
    let body: ReactNode;
    if (f.kind === 'stroke') {
        const [ch, i] = f.lesson.example;
        body = <>
            <h2><span lang="zh">{f.lesson.name}</span> {f.lesson.pinyin} · {f.lesson.english}</h2>
            <p>{f.lesson.how}</p>
            <div className="foundation-row">
                <HanziCanvas char={ch} mode="animate" only={[i]} grid={grid} maxSize={200} loop label={`The ${f.lesson.english} stroke`} />
                <figure><HanziCanvas char={ch} mode="show" mark={[i]} grid={grid} maxSize={120} label={`${ch} with the stroke highlighted`} /><figcaption>in <span lang="zh">{ch}</span></figcaption></figure>
            </div>
            <h3>Try it</h3>
            <HanziCanvas char={ch} mode="quiz" only={[i]} outline guide grid={grid} maxSize={240} hintAfter={2} arrowAfterMistake label={`Practice the ${f.lesson.english} stroke`} onDone={() => setTried(true)} />
            <p className="muted">Also in {f.lesson.seeAlso.map(chip)}</p>
        </>;
    } else if (f.kind === 'rule') {
        body = <>
            <h2><span lang="zh">{f.lesson.rule}</span> · {f.lesson.english}</h2>
            <p>{f.lesson.note}</p>
            <div className="foundation-row">{f.lesson.examples.map(ch => <HanziCanvas key={ch} char={ch} mode="animate" numbers grid={grid} maxSize={160} label={`Stroke order of ${ch}`} />)}</div>
        </>;
    } else if (f.kind === 'structure') {
        body = <>
            <h2><span lang="zh">{f.lesson.name}</span> · {f.lesson.english}</h2>
            <p>{f.lesson.tip}</p>
            <div className="foundation-row">{f.lesson.examples.map(ch => cur.byChar.get(ch)).filter((c): c is CharInfo => !!c).map(c =>
                <figure key={c.c}><HanziCanvas char={c.c} mode="show" mark={c.sp.map((x, s) => x === 0 ? s : -1).filter(s => s >= 0)} grid={grid} maxSize={130} label={`${c.c}, first part highlighted`} />
                    <figcaption><span lang="zh">{c.parts.filter(Boolean).join(' + ')}</span></figcaption></figure>)}</div>
        </>;
    } else {
        const hosts = cur.order.filter(c => c.parts.includes(f.lesson.c) && c.r <= Math.max(2, state.settings.level)).sort((a, b) => Number(!state.chars[b.c]) - Number(!state.chars[a.c]) || a.o - b.o).slice(0, 5);
        body = <>
            <h2><span lang="zh">{f.lesson.c}</span> · <span lang="zh">{f.lesson.name}</span> {f.lesson.pinyin}</h2>
            <p><strong>Usually signals:</strong> {f.lesson.meaning}. It is a hint to meaning, not a rule.{f.lesson.note ? ` ${f.lesson.note}` : ''}</p>
            <div className="foundation-row">
                <HanziCanvas char={f.lesson.c} mode="animate" numbers grid={grid} maxSize={170} label={`Stroke order of ${f.lesson.c}`} />
                {hosts.map(c => { const index = c.parts.indexOf(f.lesson.c); return <figure key={c.c}>
                    <HanziCanvas char={c.c} mode="show" mark={c.sp.map((x, s) => x === index ? s : -1).filter(s => s >= 0)} grid={grid} maxSize={92} label={`${c.c} with ${f.lesson.c} highlighted`} />
                    <figcaption><span lang="zh">{c.c}</span> {c.py[0].p}<br /><small>{c.m.split(';')[0]}</small></figcaption></figure>; })}
            </div>
            <p className="muted">Notice how much of the box it takes inside each character.</p>
        </>;
    }
    return <>
        <div className="step-card foundation">
            <p className="eyebrow">Foundation · {f.kind === 'stroke' ? (f.lesson.compound ? 'compound stroke' : 'basic stroke') : f.kind === 'rule' ? (f.lesson.exception ? 'stroke order exception' : 'stroke order rule') : f.kind}</p>
            {body}
        </div>
        {!standalone && onDone && <Actions><button type="button" className="primary" onClick={() => onDone({ kind: 'next' })}>{f.kind === 'stroke' && !tried ? 'Skip practice' : 'Continue'}</button></Actions>}
    </>;
}

