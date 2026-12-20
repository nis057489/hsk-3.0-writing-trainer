import { useMemo, useState } from 'react';
import { useLearner } from '../lib/store';
import { planSession, writes } from '../lib/planner';
import type { Step } from '../lib/planner';
import { isWeak, mastery } from '../lib/srs';
import { normalize } from '../lib/search';
import type { CharInfo } from '../lib/curriculum';
import { CharTile, useStarter } from './common';
import { Worksheet } from './Worksheet';

export function Handwriting() {
    const { cur, state } = useLearner();
    const { start, openChar } = useStarter();
    const [query, setQuery] = useState('');
    const [sheet, setSheet] = useState<string[] | null>(null);
    const [sheetInput, setSheetInput] = useState('');
    const now = Date.now();
    const plan = useMemo(() => planSession(cur, state, now, { focus: 'writing' }), [cur, state]); // eslint-disable-line react-hooks/exhaustive-deps
    const required = useMemo(() => cur.chars.filter(c => writes(c, state)), [cur, state]);
    const learned = required.filter(c => state.chars[c.c]?.skills.write);
    const weak = useMemo(() => learned.filter(c => isWeak(state.chars[c.c].skills.write, now)).sort((a, b) => (state.chars[b.c].skills.write!.lapses - state.chars[a.c].skills.write!.lapses)).slice(0, 16), [learned, state]); // eslint-disable-line react-hooks/exhaustive-deps
    const recent = useMemo(() => Object.entries(state.chars).filter(([, p]) => p.wtaught).sort((a, b) => b[1].wtaught! - a[1].wtaught!).slice(0, 8).map(([c]) => c), [state]);
    const results = useMemo(() => {
        const q = normalize(query);
        if (!q) return [];
        return cur.order.filter(c => c.c === query.trim() || normalize(`${c.py.map(r => r.p).join(' ')} ${c.m}`).includes(q)).slice(0, 24);
    }, [cur, query]);
    if (sheet) return <Worksheet chars={sheet} onClose={() => setSheet(null)} />;
    const writingDue = plan.counts.writing + plan.counts.remediation;
    const by = (status: string) => learned.filter(c => mastery(state.chars[c.c].skills.write) === status).length;

    return <main className="screen handwriting">
        <section className="hero-card">
            <p className="eyebrow">Handwriting</p>
            <h1>{writingDue ? `${writingDue} character${writingDue === 1 ? '' : 's'} to write from memory` : 'No handwriting due'}</h1>
            <p className="lead">{learned.length} of {required.length} handwriting characters started · {by('acquired') + by('retained')} written correctly on a later day · {by('retained')} retained.</p>
            {writingDue > 0 && <button type="button" className="primary big" onClick={() => start(plan.steps, 'Handwriting practice')}>Start handwriting practice</button>}
        </section>
        {weak.length > 0 && <section className="panel">
            <h2>Needs repair</h2>
            <p className="muted">Characters you recently could not write from memory. Repair is a guided copy, then a fresh test.</p>
            <div className="tiles">{weak.map(c => <CharTile key={c.c} c={c} />)}</div>
            <button type="button" onClick={() => start(weak.slice(0, 6).flatMap((c): Step[] => [{ t: 'copy', c: c.c, remedial: true }, { t: 'memory', c: c.c, review: true }]), 'Repair handwriting')}>Repair {Math.min(6, weak.length)} now</button>
        </section>}
        <section className="panel">
            <h2>Practise any character</h2>
            <label className="field">Character, pinyin or meaning<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="e.g. 好, hao, good" /></label>
            {query && <div className="tiles">{results.map((c: CharInfo) => <CharTile key={c.c} c={c} />)}</div>}
            {query && !results.length && <p className="muted" role="status">No syllabus character matches.</p>}
            {!query && recent.length > 0 && <><p className="muted">Recently learned to write:</p><div className="tiles">{recent.map(ch => <button type="button" key={ch} className="tile" lang="zh" onClick={() => openChar(ch)}>{ch}</button>)}</div></>}
        </section>
        <section className="panel">
            <h2>Worksheets</h2>
            <p className="muted">Regular-script models with stroke-by-stroke build-up, tracing rows and blank 米字格 / 田字格 boxes. Write on the screen with a finger or stylus, or print it for pen and paper.</p>
            <label className="field">Characters<input value={sheetInput} onChange={e => setSheetInput(e.target.value)} placeholder={recent.join('') || '你好我'} lang="zh" /></label>
            <button type="button" onClick={() => { const list = [...(sheetInput || recent.join('') || '你好我')].filter(ch => cur.byChar.has(ch) || cur.extras[ch]); if (list.length) setSheet([...new Set(list)].slice(0, 12)); }}>Make worksheet</button>
        </section>
    </main>;
}
