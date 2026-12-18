import type { Rate } from './srs.ts';

/** Character space used by Hanzi Writer / Make Me a Hanzi: x 0–1024 to the right, y −124–900 upwards. */
export type Pt = { x: number; y: number };
export type Medians = number[][][];
export type StrokeIssue = { kind: 'backwards' | 'order' | 'position' | 'short' | 'long' | 'shape'; message: string; stroke: number };

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const toPts = (median: number[][]): Pt[] => median.map(([x, y]) => ({ x, y }));
const length = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + dist(pts[i], p), 0);
function resample(pts: Pt[], n = 16): Pt[] {
    if (pts.length < 2) return pts;
    const total = length(pts), step = total / (n - 1), out = [pts[0]];
    let acc = 0;
    for (let i = 1; i < pts.length && out.length < n; i++) {
        let seg = dist(pts[i - 1], pts[i]), from = pts[i - 1];
        while (acc + seg >= step && out.length < n) {
            const t = (step - acc) / seg;
            const p = { x: from.x + (pts[i].x - from.x) * t, y: from.y + (pts[i].y - from.y) * t };
            out.push(p); seg -= step - acc; from = p; acc = 0;
        }
        acc += seg;
    }
    while (out.length < n) out.push(pts[pts.length - 1]);
    return out;
}
/** Mean distance between two strokes after resampling, in the drawn direction. */
const shapeDistance = (a: Pt[], b: Pt[]) => { const x = resample(a), y = resample(b); return x.reduce((s, p, i) => s + dist(p, y[i]), 0) / x.length; };
const centroid = (pts: Pt[]): Pt => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

/** Plain-language position of a stroke within the character. */
export function where(median: number[][]): string {
    const c = centroid(toPts(median));
    const v = c.y > 560 ? 'top' : c.y < 220 ? 'bottom' : '';
    const h = c.x < 380 ? 'left' : c.x > 640 ? 'right' : '';
    return v && h ? `${v} ${h}` : v || h || 'middle';
}
const ordinal = (n: number) => `stroke ${n + 1}`;

/**
 * Explain a rejected stroke. Hanzi Writer decides *whether* a stroke matches (tolerantly); this
 * says *why not*, in terms the learner can act on: direction, order, placement or length.
 */
export function diagnose(points: Pt[], medians: Medians, expected: number, isBackwards: boolean): StrokeIssue {
    const target = toPts(medians[expected]);
    const stroke = expected;
    if (isBackwards) return { kind: 'backwards', stroke, message: `Right place, wrong direction. Start ${ordinal(expected)} at the dot and follow the arrow.` };
    if (points.length < 2) return { kind: 'shape', stroke, message: 'Draw the whole stroke in one movement.' };
    const own = shapeDistance(points, target);
    // Order: the drawn stroke clearly matches a later stroke better than the expected one.
    let best = -1, bestDistance = Infinity;
    for (let i = expected + 1; i < medians.length; i++) {
        const d = shapeDistance(points, toPts(medians[i]));
        if (d < bestDistance) { bestDistance = d; best = i; }
    }
    if (best > 0 && bestDistance < 110 && bestDistance < own * 0.6) {
        return { kind: 'order', stroke, message: `That looks like ${ordinal(best)}. First write ${ordinal(expected)}, at the ${where(medians[expected])}.` };
    }
    const drawn = length(points), wanted = length(target);
    const Stroke = `${ordinal(expected)[0].toUpperCase()}${ordinal(expected).slice(1)}`;
    // Started in the right place but stopped early: say so before talking about position.
    if (dist(points[0], target[0]) < 140 && drawn < wanted * 0.5) return { kind: 'short', stroke, message: `${Stroke} is longer than that. Carry it through to the end.` };
    const offset = { x: centroid(points).x - centroid(target).x, y: centroid(points).y - centroid(target).y };
    if (Math.hypot(offset.x, offset.y) > 130) {
        const moves = [Math.abs(offset.y) > 110 ? (offset.y > 0 ? 'lower' : 'higher') : '', Math.abs(offset.x) > 110 ? (offset.x > 0 ? 'further left' : 'further right') : ''].filter(Boolean);
        return { kind: 'position', stroke, message: `Good shape, wrong place: draw ${ordinal(expected)} ${moves.join(' and ')}. Use the grid lines to judge.` };
    }
    if (drawn < wanted * 0.5) return { kind: 'short', stroke, message: `${Stroke} is longer than that. Carry it through to the end.` };
    if (drawn > wanted * 1.8) return { kind: 'long', stroke, message: `${Stroke} is shorter. Stop sooner.` };
    return { kind: 'shape', stroke, message: `Follow the shape of ${ordinal(expected)}: watch where it turns or hooks, then try again.` };
}

export type QuizResult = { mistakes: number; strokes: number; worstStroke: number; hinted: boolean };
/**
 * Grade a handwriting test. Correct with no errors → good; a few small slips → hard;
 * many errors or needing a hint on a stroke → again (relearn). Never 'easy': handwriting
 * stability should be earned over several days.
 */
export function gradeWriting(r: QuizResult): Rate {
    if (r.hinted || r.mistakes > Math.max(2, Math.ceil(r.strokes / 3))) return 'again';
    if (r.mistakes === 0) return 'good';
    return 'hard';
}

export type Proportion = { message: string; kind: 'size' | 'offset' | 'part' };
const box = (pts: Pt[]) => ({ x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), y1: Math.max(...pts.map(p => p.y)) });
/**
 * After a correct character, compare the learner's overall size, position and component
 * proportions with the reference. Returns at most two specific suggestions.
 */
export function proportions(drawn: Pt[][], medians: Medians, parts: string[] = [], partOfStroke: number[] = [], op = ''): Proportion[] {
    const mine = drawn.flat(), ref = medians.flat().map(([x, y]) => ({ x, y }));
    if (mine.length < 4) return [];
    const a = box(mine), b = box(ref);
    const out: Proportion[] = [];
    const scale = ((a.x1 - a.x0) * (a.y1 - a.y0)) / Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
    if (scale < 0.55) out.push({ kind: 'size', message: 'Your character is small for the box. Use about the same space as the model.' });
    else if (scale > 1.6) out.push({ kind: 'size', message: 'Your character spills past the model. Keep it inside the box with a little margin.' });
    if (parts.length >= 2 && partOfStroke.length === medians.length && (op === '⿰' || op === '⿱')) {
        const axis = op === '⿰' ? 'x' : 'y';
        const share = (strokes: Pt[][], filter: (i: number) => boolean) => {
            const pts = strokes.filter((_, i) => filter(i)).flat();
            if (!pts.length) return 0;
            const all = box(strokes.flat()), own = box(pts);
            return axis === 'x' ? (own.x1 - own.x0) / Math.max(1, all.x1 - all.x0) : (own.y1 - own.y0) / Math.max(1, all.y1 - all.y0);
        };
        const refStrokes = medians.map(m => toPts(m));
        const first = (i: number) => partOfStroke[i] === 0;
        const want = share(refStrokes, first), got = share(drawn, first);
        if (want > 0 && got > 0 && Math.abs(got - want) > 0.15 && parts[0]) {
            const name = parts[0], dim = axis === 'x' ? 'width' : 'height';
            out.push({ kind: 'part', message: `${name} takes about ${Math.round(want * 100)}% of the ${dim} in the model; yours takes ${Math.round(got * 100)}%. ${got > want ? `Make ${name} ${axis === 'x' ? 'narrower' : 'shorter'}` : `Give ${name} more room`}.` });
        }
    }
    const cx = (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2, cy = (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2;
    if (out.length < 2 && Math.hypot(cx, cy) > 140) out.push({ kind: 'offset', message: `Your character sits ${[Math.abs(cy) > 100 ? (cy > 0 ? 'high' : 'low') : '', Math.abs(cx) > 100 ? (cx > 0 ? 'to the right' : 'to the left') : ''].filter(Boolean).join(' and ')} in the box. Centre it on the grid lines.` });
    return out.slice(0, 2);
}
