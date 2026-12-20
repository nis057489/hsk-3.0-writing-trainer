import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { loadKey, strokeKey } from '../lib/strokes';
import type { StrokeData } from '../lib/strokes';
import { diagnose, proportions } from '../lib/feedback';
import type { Pt } from '../lib/feedback';

export type WriteResult = { mistakes: number; strokes: number; worstStroke: number; hinted: boolean; drawn: Pt[][]; advice: string[] };
type Mode = 'show' | 'animate' | 'quiz';
type Props = {
    char: string; mode: Mode; grid: 'mi' | 'tian'; label: string;
    /** Quiz: faint outline of the character to trace over. */
    outline?: boolean;
    /** Quiz: start dot and direction arrow for the next stroke (stage 3, guided). */
    guide?: boolean;
    /** Quiz: Hanzi Writer flashes the expected stroke after this many misses on it. */
    hintAfter?: number | false;
    /** Quiz: show the start dot and arrow after a mistake (progressive hint). */
    arrowAfterMistake?: boolean;
    only?: number[]; mark?: number[];
    /** Animate: show numbered start points once the animation ends. */
    numbers?: boolean;
    autoplay?: boolean; loop?: boolean;
    /** Change to restart the animation or quiz. */
    run?: number;
    maxSize?: number;
    /** Component proportions to compare against after a correct quiz. */
    parts?: { names: string[]; map: number[]; op: string };
    onDone?: (result: WriteResult) => void;
    /** Live progress text for the parent ("Stroke 3 of 7"). */
    onProgress?: (done: number, total: number) => void;
};

const css = (name: string, fallback: string) => getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
const PAD = 0.05;

export function HanziCanvas(props: Props) {
    const { char, mode, grid, label, outline, guide, hintAfter = 3, arrowAfterMistake, only, mark, numbers, autoplay = true, loop, run = 0, maxSize = 360, parts, onDone, onProgress } = props;
    const wrap = useRef<HTMLDivElement>(null);
    const target = useRef<HTMLDivElement>(null);
    const writer = useRef<HanziWriter | null>(null);
    const [size, setSize] = useState(0);
    const [data, setData] = useState<StrokeData | null>(null);
    const [error, setError] = useState('');
    const [next, setNext] = useState(0);
    const [showArrow, setShowArrow] = useState(false);
    const [message, setMessage] = useState('');
    const [step, setStep] = useState<number | null>(null);
    const [animated, setAnimated] = useState(false);
    const [ready, setReady] = useState(false);
    const [revealed, setRevealed] = useState(false);
    const key = strokeKey(char, { only, mark });
    const latest = useRef({ onDone, onProgress, parts });
    latest.current = { onDone, onProgress, parts };

    useLayoutEffect(() => {
        const el = wrap.current;
        if (!el) return;
        const measure = () => setSize(Math.floor(Math.min(maxSize, el.clientWidth || maxSize)));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [maxSize]);

    useEffect(() => {
        let live = true;
        setData(null); setError('');
        loadKey(key).then(d => { if (live) setData(d); }).catch(e => { if (live) setError(e instanceof Error ? e.message : String(e)); });
        return () => { live = false; };
    }, [key]);

    // Create the writer once per character/mode/run; resize without resetting.
    useEffect(() => {
        const el = target.current;
        if (!el || !data || !size) return;
        el.innerHTML = '';
        setNext(0); setShowArrow(false); setMessage(''); setStep(null); setAnimated(false); setReady(false); setRevealed(false);
        const text = css('--text', '#222'), accent = css('--accent', '#a50009');
        const w = HanziWriter.create(el, key, {
            width: size, height: size, padding: Math.round(size * PAD),
            showCharacter: mode === 'show', showOutline: mode === 'quiz' ? !!outline : mode === 'animate',
            strokeColor: text, radicalColor: mark?.length ? accent : null, outlineColor: css('--outline', '#d9d2d2'),
            highlightColor: accent, drawingColor: text, drawingWidth: Math.max(4, size / 40), strokeAnimationSpeed: 1.1, delayBetweenStrokes: 250,
            charDataLoader: (_, onLoad) => onLoad(data),
        });
        writer.current = w;
        let live = true;
        if (mode === 'animate' && autoplay) {
            const play = () => w.animateCharacter({ onComplete: () => { if (!live) return; setAnimated(true); if (loop) window.setTimeout(() => live && play(), 1600); } });
            void play();
        }
        if (mode === 'quiz') {
            const drawn: Pt[][] = [];
            const perStroke: number[] = [];
            let hinted = false;
            latest.current.onProgress?.(0, data.strokes.length);
            w.quiz({
                leniency: 1.15, showHintAfterMisses: hintAfter, highlightOnComplete: true, acceptBackwardsStrokes: false,
                onMistake: s => {
                    perStroke[s.strokeNum] = s.mistakesOnStroke;
                    if (hintAfter !== false && s.mistakesOnStroke >= hintAfter) hinted = true;
                    setMessage(diagnose(s.drawnPath.points, data.medians, s.strokeNum, s.isBackwards).message);
                    if (arrowAfterMistake) setShowArrow(true);
                },
                onCorrectStroke: s => {
                    drawn[s.strokeNum] = s.drawnPath.points;
                    setNext(s.strokeNum + 1); setShowArrow(false); setMessage('');
                    latest.current.onProgress?.(s.strokeNum + 1, data.strokes.length);
                },
                onComplete: summary => {
                    if (!live) return;
                    const p = latest.current.parts;
                    const advice = proportions(drawn.filter(Boolean), data.medians, p?.names, p?.map, p?.op).map(x => x.message);
                    setMessage(summary.totalMistakes === 0 ? 'Correct, every stroke in order.' : `Done, with ${summary.totalMistakes} ${summary.totalMistakes === 1 ? 'correction' : 'corrections'}.`);
                    latest.current.onDone?.({ mistakes: summary.totalMistakes, strokes: data.strokes.length, worstStroke: Math.max(0, ...perStroke.filter(Number.isFinite)), hinted: hinted || (w as unknown as { _hinted?: boolean })._hinted === true, drawn, advice });
                },
            }).then(() => { if (live) setReady(true); }, () => undefined);
        }
        return () => { live = false; try { w.cancelQuiz(); } catch { /* not quizzing */ } el.innerHTML = ''; writer.current = null; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, mode, run, outline, hintAfter, key]);

    useEffect(() => { if (size) writer.current?.updateDimensions({ width: size, height: size, padding: Math.round(size * PAD) }); }, [size]);

    const transform = size ? HanziWriter.getScalingTransform(size, size, Math.round(size * PAD)).transform : '';
    const arrowFor = mode === 'quiz' ? ((guide || showArrow) && data && next < data.medians.length ? next : null) : step;
    const median = arrowFor !== null && data ? data.medians[arrowFor] : null;
    const unit = 1024 / Math.max(1, size);

    function hint() {
        const w = writer.current as unknown as { highlightStroke: (n: number) => void; _hinted?: boolean } | null;
        if (!w || !data) return;
        w._hinted = true;
        setShowArrow(true);
        w.highlightStroke(next);
    }
    /** Shows the whole character as a tracing outline. Like a hint, it means the character was not recalled. */
    function toggleReveal() {
        const w = writer.current as unknown as { showOutline: () => void; hideOutline: () => void; _hinted?: boolean } | null;
        if (!w) return;
        w._hinted = true;
        if (revealed) w.hideOutline(); else w.showOutline();
        setRevealed(!revealed);
    }
    function stepStroke(delta: number) {
        const w = writer.current;
        if (!w || !data) return;
        const current = step === null ? -1 : step;
        const to = Math.max(0, Math.min(data.strokes.length - 1, current + delta));
        if (step === null || delta < 0) {
            void w.hideCharacter({ duration: 0 }).then(async () => {
                for (let i = 0; i < to; i++) await w.animateStroke(i);
                setStep(to); await w.animateStroke(to);
            });
            if (step === null) setStep(to);
            return;
        }
        setStep(to); void w.animateStroke(to);
    }

    return <div className="hz-block">
        <div ref={wrap} className="hz-wrap" style={{ maxWidth: maxSize }}>
            <div className="hz" style={{ width: size || undefined, height: size || undefined }} role="img" aria-label={label} data-ready={mode === 'quiz' ? ready : undefined}>
                <svg className="hz-grid" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
                    <rect x="0.5" y="0.5" width="99" height="99" />
                    <line x1="50" y1="0" x2="50" y2="100" /><line x1="0" y1="50" x2="100" y2="50" />
                    {grid === 'mi' && <><line x1="0" y1="0" x2="100" y2="100" /><line x1="100" y1="0" x2="0" y2="100" /></>}
                </svg>
                <div ref={target} className={`hz-target${mode === 'quiz' ? ' hz-writing' : ''}`} />
                {size > 0 && data && <svg className="hz-overlay" width={size} height={size} aria-hidden="true">
                    <defs><marker id={`arrow-${char}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker></defs>
                    <g transform={transform}>
                        {median && <>
                            <polyline points={median.map(p => p.join(',')).join(' ')} className="hz-arrow" strokeWidth={unit * 3} markerEnd={`url(#arrow-${char})`} />
                            <circle cx={median[0][0]} cy={median[0][1]} r={unit * 7} className="hz-start" />
                        </>}
                        {mode === 'animate' && numbers && (animated || step !== null) && data.medians.map((m, i) => (step === null || i <= step) &&
                            <text key={i} x={m[0][0]} y={m[0][1]} transform={`translate(${m[0][0]},${m[0][1]}) scale(1,-1) translate(${-m[0][0]},${-m[0][1]})`} className="hz-number" fontSize={unit * 13} dx={unit * 6} dy={unit * 6}>{i + 1}</text>)}
                    </g>
                </svg>}
                {!data && !error && <span className="hz-loading">Loading strokes…</span>}
                {error && <span className="hz-loading" role="alert">{error}</span>}
            </div>
        </div>
        {mode === 'quiz' && <p className="hz-message" aria-live="polite">{message || ' '}</p>}
        {mode === 'quiz' && data && next < data.strokes.length && <div className="hz-tools">
            <span>Stroke {next + 1} of {data.strokes.length}</span>
            <button type="button" onClick={hint}>Hint</button>
            {!outline && <button type="button" aria-pressed={revealed} onClick={toggleReveal}>Show character</button>}
        </div>}
        {mode === 'animate' && data && data.strokes.length > 1 && <div className="hz-tools">
            <button type="button" onClick={() => { setStep(null); setAnimated(false); void writer.current?.animateCharacter({ onComplete: () => setAnimated(true) }); }}>▶ Replay</button>
            <button type="button" onClick={() => stepStroke(-1)} disabled={step === null || step === 0} aria-label="Previous stroke">‹</button>
            <span>{step === null ? `${data.strokes.length} strokes` : `Stroke ${step + 1} of ${data.strokes.length}`}</span>
            <button type="button" onClick={() => stepStroke(1)} disabled={step === data.strokes.length - 1} aria-label="Next stroke">›</button>
        </div>}
    </div>;
}
