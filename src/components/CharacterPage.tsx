import { useState } from 'react';
import { useLearner } from '../lib/store';
import { levelLabel } from '../lib/curriculum';
import type { CharInfo } from '../lib/curriculum';
import { mastery } from '../lib/srs';
import { noteTrace } from '../lib/learner';
import { writes } from '../lib/planner';
import { HanziCanvas } from './HanziCanvas';
import { Hear, Parts } from './Steps';
import { STATUS_LABEL, teachSteps, useStarter } from './common';
import { formatWhen } from './Today';

type Practice = 'watch' | 'guided' | 'trace' | 'copy' | 'memory';
const PRACTICE: Array<[Practice, string]> = [['watch', 'Watch'], ['guided', 'Guided'], ['trace', 'Trace'], ['copy', 'Copy'], ['memory', 'From memory']];

/** Everything about one character, with free practice. Free practice is never scored as mastery. */
export function CharacterPage({ c, onClose }: { c: CharInfo; onClose: () => void }) {
    const { cur, state, update } = useLearner();
    const { start } = useStarter();
    const [mode, setMode] = useState<Practice>('watch');
    const [run, setRun] = useState(0);
    const [note, setNote] = useState('');
    const p = state.chars[c.c];
    const now = Date.now();
    const skill = (k: 'meaning' | 'sound' | 'write', label: string) => {
        const srs = p?.skills[k];
        return <div><dt>{label}</dt><dd>{STATUS_LABEL[mastery(srs)]}{srs && !srs.placed ? <small> · next {srs.due <= now ? 'now' : formatWhen(srs.due, now)}</small> : null}</dd></div>;
    };
    const words = c.words.map(i => cur.words[i]);
    return <main className="screen character-page">
        <button type="button" className="link back" onClick={onClose}>← Back</button>
        <section className="panel char-head">
            <HanziCanvas char={c.c} mode="show" grid={state.settings.grid} maxSize={180} label={`The character ${c.c}`} />
            <div>
                <p className="eyebrow">{levelLabel(c.r)} reading{c.w ? ` · ${levelLabel(c.w === 1 ? 1 : c.w)}${c.w === 1 ? '–2' : ''} handwriting` : ' · handwriting optional'}</p>
                <h1 lang="zh">{c.c}</h1>
                {c.py.map(r => <p key={r.p} className="reading"><span className="pinyin">{r.p}</span><Hear text={c.c} /> <span className="muted">{r.m}</span></p>)}
                <dl className="skills">{skill('meaning', 'Recognition')}{skill('sound', 'Pronunciation')}{writes(c, state) ? skill('write', 'Handwriting') : <div><dt>Handwriting</dt><dd>Not required at your goal</dd></div>}</dl>
                {!p?.taught && <button type="button" className="primary" onClick={() => start(teachSteps(c, state), `Learn ${c.c}`)}>Learn this character now</button>}
            </div>
        </section>
        <section className="panel">
            <h2>Parts and proportions</h2>
            <Parts c={c} grid={state.settings.grid} />
        </section>
        <section className="panel practice">
            <h2>Practise writing</h2>
            <div className="segmented" role="group" aria-label="Practice mode">{PRACTICE.map(([m, label]) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => { setMode(m); setNote(''); setRun(r => r + 1); }}>{label}</button>)}</div>
            <div className={mode === 'copy' ? 'copy-row' : undefined}>
                {mode === 'copy' && <HanziCanvas char={c.c} mode="show" grid={state.settings.grid} maxSize={150} label={`Model of ${c.c}`} />}
                {mode === 'watch' ? <HanziCanvas key={`w${run}`} char={c.c} mode="animate" numbers grid={state.settings.grid} label={`Stroke order of ${c.c}`} />
                    : <HanziCanvas key={`${mode}${run}`} char={c.c} mode="quiz" run={run} grid={state.settings.grid} outline={mode === 'guided' || mode === 'trace'} guide={mode === 'guided'} arrowAfterMistake={mode !== 'memory'}
                        hintAfter={mode === 'memory' ? 3 : 1} parts={{ names: c.parts, map: c.sp, op: [...c.ids][0] }} label={`Practice writing ${mode === 'memory' ? 'the character' : c.c}`}
                        onDone={r => { update(s => noteTrace(s, c.c, r.mistakes / Math.max(1, r.strokes), Date.now())); setNote([r.mistakes ? `${r.mistakes} correction${r.mistakes === 1 ? '' : 's'}.` : 'No mistakes.', ...r.advice].join(' ')); }} />}
            </div>
            {note && <p className="advice" aria-live="polite">{note} <button type="button" className="link" onClick={() => { setNote(''); setRun(r => r + 1); }}>Again</button></p>}
            <p className="muted">Practice here is not scored. Handwriting is marked as learned only in scheduled tests from memory.</p>
        </section>
        <section className="panel">
            <h2>Words</h2>
            <ul className="word-list">{words.slice(0, 12).map(w => <li key={w.id}><span lang="zh" className="word-hanzi">{w.h}</span> <span className="pinyin-sm">{w.p}</span> <span className="muted">{w.m || 'no gloss bundled'} · {levelLabel(w.l)}</span></li>)}</ul>
            <p className="muted">Source: {cur.source.title}, reading list p. {c.rp}{c.wp ? `, handwriting list p. ${c.wp}` : ''}.</p>
        </section>
    </main>;
}
