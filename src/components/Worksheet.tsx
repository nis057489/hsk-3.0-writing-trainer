import { useEffect, useState } from 'react';
import { useLearner } from '../lib/store';
import { strokeData } from '../lib/strokes';
import type { StrokeData } from '../lib/strokes';

/** Character space → a 0–1024 box with y pointing down. */
const FLIP = 'matrix(1 0 0 -1 0 900)';
function Cell({ data, upTo, faint, grid, current }: { data?: StrokeData; upTo?: number; faint?: boolean; grid: 'mi' | 'tian'; current?: number }) {
    return <svg className="ws-cell" viewBox="0 0 1024 1024" aria-hidden="true">
        <rect x="8" y="8" width="1008" height="1008" className="ws-frame" />
        <line x1="512" y1="8" x2="512" y2="1016" className="ws-guide" /><line x1="8" y1="512" x2="1016" y2="512" className="ws-guide" />
        {grid === 'mi' && <><line x1="8" y1="8" x2="1016" y2="1016" className="ws-guide" /><line x1="1016" y1="8" x2="8" y2="1016" className="ws-guide" /></>}
        {data && <g transform={FLIP}>{data.strokes.map((d, i) => (upTo === undefined || i <= upTo) && <path key={i} d={d} className={faint ? 'ws-faint' : i === current ? 'ws-current' : 'ws-ink'} />)}</g>}
    </svg>;
}

/** Printable practice sheet: model, stroke-by-stroke build-up, tracing row and empty boxes. */
export function Worksheet({ chars, onClose }: { chars: string[]; onClose: () => void }) {
    const { cur, state } = useLearner();
    const [data, setData] = useState<Record<string, StrokeData>>({});
    useEffect(() => {
        let live = true;
        Promise.all(chars.map(async c => [c, await strokeData(c)] as const)).then(list => { if (live) setData(Object.fromEntries(list)); }).catch(() => undefined);
        return () => { live = false; };
    }, [chars]);
    const grid = state.settings.grid;
    return <main className="screen worksheet">
        <div className="no-print row-actions">
            <button type="button" className="link back" onClick={onClose}>← Back</button>
            <button type="button" className="primary" onClick={() => window.print()} disabled={Object.keys(data).length < chars.length}>Print</button>
        </div>
        <h1 className="print-title">Handwriting practice · {chars.join(' ')}</h1>
        {chars.map(c => {
            const info = cur.byChar.get(c), extra = cur.extras[c], d = data[c];
            const steps = d ? Math.min(d.strokes.length, 11) : 0;
            return <section key={c} className="ws-char">
                <p className="ws-label"><span lang="zh">{c}</span> {info?.py.map(r => r.p).join(' / ') || extra?.p} · {info?.m || extra?.m} · {d?.strokes.length ?? '…'} strokes</p>
                <div className="ws-row">{d && <Cell data={d} grid={grid} />}{d && Array.from({ length: steps }, (_, i) => <Cell key={i} data={d} upTo={d.strokes.length > 11 && i === steps - 1 ? d.strokes.length - 1 : i} current={i} grid={grid} />)}</div>
                <div className="ws-row">{Array.from({ length: 12 }, (_, i) => <Cell key={i} data={i < 6 ? d : undefined} faint grid={grid} />)}</div>
                <div className="ws-row">{Array.from({ length: 12 }, (_, i) => <Cell key={i} grid={grid} />)}</div>
            </section>;
        })}
        <p className="ws-credit">Stroke data: Make Me a Hanzi / Hanzi Writer (Arphic Public License).</p>
    </main>;
}
