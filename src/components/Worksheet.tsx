import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { useLearner } from '../lib/store';
import { strokeData } from '../lib/strokes';
import type { StrokeData } from '../lib/strokes';

/** Character space → a 0–1024 box with y pointing down. */
const FLIP = 'matrix(1 0 0 -1 0 900)';
type CellProps = { data?: StrokeData; upTo?: number; faint?: boolean; grid: 'mi' | 'tian'; current?: number };
const Cell = memo(function Cell({ data, upTo, faint, grid, current }: CellProps) {
    return <svg className="ws-cell" viewBox="0 0 1024 1024" aria-hidden="true">
        <CellArt data={data} upTo={upTo} faint={faint} grid={grid} current={current} />
    </svg>;
});
function CellArt({ data, upTo, faint, grid, current }: CellProps) {
    return <>
        <rect x="8" y="8" width="1008" height="1008" className="ws-frame" />
        <line x1="512" y1="8" x2="512" y2="1016" className="ws-guide" /><line x1="8" y1="512" x2="1016" y2="512" className="ws-guide" />
        {grid === 'mi' && <><line x1="8" y1="8" x2="1016" y2="1016" className="ws-guide" /><line x1="1016" y1="8" x2="8" y2="1016" className="ws-guide" /></>}
        {data && <g transform={FLIP}>{data.strokes.map((d, i) => (upTo === undefined || i <= upTo) && <path key={i} d={d} className={faint ? 'ws-faint' : i === current ? 'ws-current' : 'ws-ink'} />)}</g>}
    </>;
}

type Ink = { char: string; cell: string; d: string };
/** A box to write in. Ink is stored in the cell's own 0–1024 space, so it survives resizing and prints sharply. */
const InkCell = memo(function InkCell({ char, cell, ink, data, grid, accepts, onStroke }: {
    char: string; cell: string; ink: string; data?: StrokeData; grid: 'mi' | 'tian';
    accepts: (type: string) => boolean; onStroke: (stroke: Ink) => void;
}) {
    const [live, setLive] = useState('');
    const active = useRef<{ id: number; d: string } | null>(null);
    const svg = useRef<SVGSVGElement>(null);
    // Without this, Safari can start a native selection or drag mid-stroke and swallow the rest of it.
    // React's touch listeners are passive, so these are attached directly.
    useEffect(() => {
        const el = svg.current!;
        const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
        const types = ['touchstart', 'mousedown', 'dragstart'];
        for (const type of types) el.addEventListener(type, stop, { passive: false });
        return () => { for (const type of types) el.removeEventListener(type, stop); };
    }, []);
    function at(target: SVGSVGElement, e: { clientX: number; clientY: number }) {
        const box = target.getBoundingClientRect();
        return `${Math.round((e.clientX - box.left) / box.width * 1024)} ${Math.round((e.clientY - box.top) / box.height * 1024)}`;
    }
    function down(e: PointerEvent<SVGSVGElement>) {
        if (active.current || e.button !== 0 || !accepts(e.pointerType)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = at(e.currentTarget, e);
        // The zero-length line makes a tap leave a dot.
        active.current = { id: e.pointerId, d: `M${p}L${p}` };
        setLive(active.current.d);
    }
    function move(e: PointerEvent<SVGSVGElement>) {
        if (active.current?.id !== e.pointerId) return;
        const points = e.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const point of points.length ? points : [e.nativeEvent]) active.current.d += `L${at(e.currentTarget, point)}`;
        setLive(active.current.d);
    }
    function end(e: PointerEvent<SVGSVGElement>, keep: boolean) {
        if (active.current?.id !== e.pointerId) return;
        if (keep) onStroke({ char, cell, d: active.current.d });
        active.current = null;
        setLive('');
    }
    return <svg ref={svg} className="ws-cell ws-writable" viewBox="0 0 1024 1024" role="img" aria-label={`Writing box for ${char}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={e => end(e, true)} onPointerCancel={e => end(e, false)}>
        <CellArt data={data} faint grid={grid} />
        {(ink || live) && <path d={ink + live} className="ws-pen" />}
    </svg>;
});

/** Practice sheet to write on screen or print: model, stroke-by-stroke build-up, tracing boxes and empty boxes. */
export function Worksheet({ chars, onClose }: { chars: string[]; onClose: () => void }) {
    const { cur, state } = useLearner();
    const [data, setData] = useState<Record<string, StrokeData>>({});
    useEffect(() => {
        let live = true;
        Promise.all(chars.map(async c => [c, await strokeData(c)] as const)).then(list => { if (live) setData(Object.fromEntries(list)); }).catch(() => undefined);
        return () => { live = false; };
    }, [chars]);
    const grid = state.settings.grid;
    const [ink, setInk] = useState<Ink[]>([]);
    const byCell = useMemo(() => { const map = new Map<string, string>(); for (const s of ink) map.set(s.cell, (map.get(s.cell) || '') + s.d); return map; }, [ink]);
    const addStroke = useCallback((stroke: Ink) => setInk(list => [...list, stroke]), []);
    // Once a stylus is used, touches are ignored so a resting palm leaves no marks.
    const pen = useRef(false);
    const accepts = useCallback((type: string) => { if (type === 'pen') pen.current = true; return type !== 'touch' || !pen.current; }, []);
    return <main className="screen worksheet">
        <div className="no-print ws-tools">
            <button type="button" className="link back" onClick={onClose}>← Back</button>
            <button type="button" onClick={() => setInk(list => list.slice(0, -1))} disabled={!ink.length}>Undo</button>
            <button type="button" onClick={() => setInk([])} disabled={!ink.length}>Clear all</button>
            <button type="button" className="primary" onClick={() => window.print()} disabled={Object.keys(data).length < chars.length}>Print</button>
        </div>
        <h1 className="print-title">Handwriting practice · {chars.join(' ')}</h1>
        <p className="muted no-print">Trace the grey characters, then write in the empty boxes with a finger or stylus. Scroll from outside the boxes.</p>
        {chars.map(c => {
            const info = cur.byChar.get(c), extra = cur.extras[c], d = data[c];
            const steps = d ? Math.min(d.strokes.length, 11) : 0;
            return <section key={c} className="ws-char">
                <p className="ws-label"><span lang="zh">{c}</span> {info?.py.map(r => r.p).join(' / ') || extra?.p} · {info?.m || extra?.m} · {d?.strokes.length ?? '…'} strokes</p>
                <div className="ws-row">{d && <Cell data={d} grid={grid} />}{d && Array.from({ length: steps }, (_, i) => <Cell key={i} data={d} upTo={d.strokes.length > 11 && i === steps - 1 ? d.strokes.length - 1 : i} current={i} grid={grid} />)}</div>
                <div className="ws-row ws-write">{Array.from({ length: 24 }, (_, i) => <InkCell key={i} char={c} cell={`${c}${i}`} ink={byCell.get(`${c}${i}`) || ''} data={i < 6 ? d : undefined} grid={grid} accepts={accepts} onStroke={addStroke} />)}</div>
            </section>;
        })}
        <p className="ws-credit">Stroke data: Make Me a Hanzi / Hanzi Writer (Arphic Public License).</p>
    </main>;
}
