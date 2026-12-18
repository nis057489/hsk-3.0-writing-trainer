import { useMemo, useRef, useState } from 'react';
import { useLearner } from '../lib/store';
import { FOUNDATIONS, LEVELS, levelLabel } from '../lib/curriculum';
import { mastery } from '../lib/srs';
import type { Mastery, Srs } from '../lib/srs';
import { dateKey, mergeLearner, parseBackup } from '../lib/learner';
import type { LearnerState } from '../lib/learner';
import { writes } from '../lib/planner';
import { CONFUSABLES } from '../data/foundations';
import { CharTile } from './common';

type Count = { total: number; seen: number; acquired: number; retained: number };
const empty = (): Count => ({ total: 0, seen: 0, acquired: 0, retained: 0 });
function add(count: Count, m: Mastery, seen: boolean) {
    count.total++;
    if (seen) count.seen++;
    if (m === 'acquired' || m === 'retained') count.acquired++;
    if (m === 'retained') count.retained++;
}
function Bar({ c, label }: { c: Count; label: string }) {
    if (!c.total) return <td className="muted">—</td>;
    const pct = (n: number) => `${(n / c.total) * 100}%`;
    return <td>
        <div className="bar" role="img" aria-label={`${label}: ${c.retained} retained, ${c.acquired} acquired, ${c.seen} introduced of ${c.total}`}>
            <span className="bar-seen" style={{ width: pct(c.seen) }} /><span className="bar-acquired" style={{ width: pct(c.acquired) }} /><span className="bar-retained" style={{ width: pct(c.retained) }} />
        </div>
        <small>{c.retained} / {c.acquired} / {c.seen} of {c.total}</small>
    </td>;
}

export function Progress() {
    const { cur, state, update, replace } = useLearner();
    const [message, setMessage] = useState('');
    const [pending, setPending] = useState<LearnerState | null>(null);
    const file = useRef<HTMLInputElement>(null);
    const table = useMemo(() => LEVELS.map(level => {
        const row = { level, reading: empty(), sound: empty(), writing: empty(), words: empty() };
        for (const c of cur.chars) {
            if (c.r !== level) continue;
            const p = state.chars[c.c];
            add(row.reading, mastery(p?.skills.meaning), !!p?.taught);
            add(row.sound, mastery(p?.skills.sound), !!p?.taught);
            if (writes(c, state) && c.w) add(row.writing, mastery(p?.skills.write), !!p?.wtaught);
        }
        for (const w of cur.words) if (w.l === level) add(row.words, mastery(state.words[w.id]), !!state.words[w.id]);
        return row;
    }), [cur, state]);
    const weak = useMemo(() => Object.entries(state.chars).map(([c, p]) => ({ c, lapses: Object.values(p.skills).reduce((n, s) => n + (s as Srs).lapses, 0), p }))
        .filter(x => x.lapses > 0).sort((a, b) => b.lapses - a.lapses).slice(0, 18), [state]);
    const confused = Object.entries(state.chars).filter(([, p]) => p.confused).map(([c]) => c);
    const days = Array.from({ length: 14 }, (_, i) => { const key = dateKey(Date.now() - (13 - i) * 86400000); return { key, log: state.days[key] }; });
    const maxMinutes = Math.max(10, ...days.map(d => (d.log?.seconds || 0) / 60));
    const foundationsDone = FOUNDATIONS.filter(f => state.foundations[f.id]).length;

    function exportBackup() {
        const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = `hanzi-progress-${dateKey(Date.now())}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    async function choose(f: File | undefined) {
        if (!f) return;
        try { const incoming = parseBackup(await f.text(), cur); setPending(incoming); setMessage(`Ready to merge ${Object.keys(incoming.chars).length} characters and ${Object.keys(incoming.words).length} words. For each skill, the most recent review is kept.`); }
        catch (e) { setPending(null); setMessage(e instanceof Error ? e.message : 'Could not read that file.'); }
        if (file.current) file.current.value = '';
    }

    return <main className="screen progress">
        <section className="panel">
            <p className="eyebrow">Goal · {levelLabel(state.settings.level)}</p>
            <h2>Syllabus coverage</h2>
            <p className="muted">Each skill is tracked separately. <b className="key-retained">Retained</b>: stable for 3+ weeks. <b className="key-acquired">Acquired</b>: recalled on a later day. <b className="key-seen">Introduced</b>: taught, still settling. Tracing never counts as handwriting.</p>
            <div className="table-wrap"><table className="coverage">
                <thead><tr><th>Level</th><th>Recognition</th><th>Pronunciation</th><th>Handwriting</th><th>Words</th></tr></thead>
                <tbody>{table.filter(r => r.level <= Math.max(state.settings.level, 1) || r.reading.seen).map(r => <tr key={r.level}>
                    <th>{levelLabel(r.level)}</th><Bar c={r.reading} label="Recognition" /><Bar c={r.sound} label="Pronunciation" /><Bar c={r.writing} label="Handwriting" /><Bar c={r.words} label="Words" />
                </tr>)}</tbody>
            </table></div>
            <p className="muted">Handwriting counts only characters on the official handwriting list{state.settings.writeAll ? '' : ' (reading-only characters are optional)'}. {foundationsDone} of {FOUNDATIONS.length} foundation lessons done.</p>
        </section>
        <section className="panel">
            <h2>Weak areas</h2>
            {weak.length ? <><p className="muted">Characters you have forgotten most often. They return sooner, with guided repair for handwriting.</p>
                <div className="tiles">{weak.map(w => <CharTile key={w.c} c={cur.byChar.get(w.c)!}><small>{w.lapses}×</small></CharTile>)}</div></> : <p className="muted">Nothing stands out yet.</p>}
            {confused.length > 0 && <p>Look-alikes being practised: {confused.map(c => <span key={c} lang="zh" className="chip">{(cur.byChar.get(c)?.sim || []).map(i => CONFUSABLES[i].set.join('/')).join(', ')}</span>)}</p>}
        </section>
        <section className="panel">
            <h2>Last two weeks</h2>
            <div className="days" role="img" aria-label="Minutes practised per day over the last 14 days">{days.map(d => <div key={d.key} title={`${d.key}: ${Math.round((d.log?.seconds || 0) / 60)} min, ${d.log?.reviews || 0} checks, ${d.log?.taught || 0} new`}>
                <span style={{ height: `${((d.log?.seconds || 0) / 60) / maxMinutes * 100}%` }} /><small>{new Date(`${d.key}T12:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}</small>
            </div>)}</div>
        </section>
        <section className="panel">
            <h2>Backup</h2>
            <p className="muted">Progress is saved in this browser only. Export a file to keep it safe or move it to another device. Backups from the earlier study plan can be imported too.</p>
            <div className="row-actions">
                <button type="button" onClick={exportBackup}>Export progress</button>
                <label className="button">Import or merge…<input ref={file} type="file" accept="application/json,.json" className="sr-only" aria-label="Progress backup file" onChange={e => void choose(e.target.files?.[0])} /></label>
            </div>
            {message && <p role="status">{message}</p>}
            {pending && <div className="row-actions">
                <button type="button" className="primary" onClick={() => { update(s => mergeLearner(s, pending)); setPending(null); setMessage('Merged.'); }}>Merge</button>
                <button type="button" onClick={() => { if (window.confirm('Replace all progress on this device with the backup?')) { replace(pending); setPending(null); setMessage('Replaced.'); } }}>Replace instead</button>
                <button type="button" className="link" onClick={() => { setPending(null); setMessage(''); }}>Cancel</button>
            </div>}
            <p className="muted small">Data: {cur.source.title} ({cur.source.file}, published {cur.source.published}) · {cur.source.strokes} · {cur.source.decomposition}.</p>
        </section>
    </main>;
}
