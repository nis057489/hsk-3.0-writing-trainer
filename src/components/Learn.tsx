import { useMemo, useState } from 'react';
import { useLearner } from '../lib/store';
import { FOUNDATIONS, LEVELS, levelLabel } from '../lib/curriculum';
import type { Foundation, FoundationId, Level } from '../lib/curriculum';
import { CharTile, Legend, teachSteps, useStarter } from './common';
import { FoundationLesson } from './Steps';
import { markFoundation } from '../lib/learner';

const GROUPS: Array<{ title: string; note: string; test: (f: Foundation) => boolean }> = [
    { title: 'Basic strokes', note: 'The six building blocks. Taught before your first character.', test: f => f.kind === 'stroke' && !f.lesson.compound },
    { title: 'Compound strokes', note: 'Strokes that turn or hook without lifting. Each is taught alongside a character that uses it.', test: f => f.kind === 'stroke' && !!f.lesson.compound },
    { title: 'Stroke order', note: 'General rules, and the common exceptions.', test: f => f.kind === 'rule' },
    { title: 'Structures', note: 'How parts share the box: spacing, balance and proportion.', test: f => f.kind === 'structure' },
    { title: 'Components', note: 'Common parts, introduced just before the first character that uses them. No need to learn all 214 radicals.', test: f => f.kind === 'component' },
];
const label = (f: Foundation) => f.kind === 'stroke' ? f.lesson.name : f.kind === 'rule' ? f.lesson.rule : f.kind === 'structure' ? f.lesson.name : f.lesson.c;

export function Learn() {
    const { cur, state, update } = useLearner();
    const { start } = useStarter();
    const [lesson, setLesson] = useState<FoundationId | null>(null);
    const [level, setLevel] = useState<Level>(state.settings.level);
    const next = useMemo(() => cur.order.filter(c => c.r <= state.settings.level && !state.chars[c.c]?.taught).slice(0, 12), [cur, state]);
    const chars = useMemo(() => cur.order.filter(c => c.r === level), [cur, level]);

    if (lesson) return <main className="screen">
        <button type="button" className="link back" onClick={() => setLesson(null)}>← All foundations</button>
        <FoundationLesson id={lesson} standalone />
        <div className="row-actions"><button type="button" className="primary" onClick={() => { update(s => markFoundation(s, lesson, Date.now())); setLesson(null); }}>{state.foundations[lesson] ? 'Done' : 'Mark as done'}</button></div>
    </main>;

    return <main className="screen learn">
        <section className="panel">
            <p className="eyebrow">Coming up next</p>
            <h2>Your next characters</h2>
            <p className="muted">Today’s practice introduces these in order, simpler parts before the characters built from them. Tap one to look ahead or learn it now.</p>
            <div className="tiles">{next.map(c => <CharTile key={c.c} c={c} />)}</div>
            {next[0] && <button type="button" onClick={() => start(teachSteps(next[0], state), `Learn ${next[0].c}`)}>Learn {next[0].c} now</button>}
        </section>
        <section className="panel">
            <p className="eyebrow">Handwriting foundations</p>
            <h2>Strokes, order, structure, components</h2>
            {GROUPS.map(g => {
                const items = FOUNDATIONS.filter(g.test);
                const done = items.filter(f => state.foundations[f.id]).length;
                return <div key={g.title} className="foundation-group">
                    <h3>{g.title} <small>{done} / {items.length}</small></h3>
                    <p className="muted">{g.note}</p>
                    <div className="chips">{items.map(f => <button type="button" key={f.id} className={`chip-button${state.foundations[f.id] ? ' done' : ''}`} onClick={() => setLesson(f.id)}><span lang="zh">{label(f)}</span>{f.kind === 'stroke' ? <small>{f.lesson.pinyin}</small> : f.kind === 'rule' || f.kind === 'structure' ? <small>{f.lesson.english}</small> : <small>{f.lesson.meaning.split(';')[0]}</small>}</button>)}</div>
                </div>;
            })}
        </section>
        <section className="panel">
            <p className="eyebrow">Official syllabus characters</p>
            <h2>Browse by level</h2>
            <div className="segmented" role="group" aria-label="Level">{LEVELS.map(l => <button type="button" key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{levelLabel(l)}</button>)}</div>
            <Legend />
            <p className="muted">{chars.length} reading characters at {levelLabel(level)}, {chars.filter(c => c.w).length} of them also on the handwriting list (marked ✎). Shown in teaching order.</p>
            <div className="tiles">{chars.map(c => <CharTile key={c.c} c={c}>{c.w ? <i className="pen" aria-hidden="true">✎</i> : null}</CharTile>)}</div>
        </section>
    </main>;
}
