import type { Curriculum } from './curriculum.ts';

export type StrokeData = { strokes: string[]; medians: number[][][]; radStrokes?: number[] };
/** Bundled Make Me a Hanzi stroke data (Arphic Public License), one file per reading level; 0 = foundations. */
const urls = import.meta.glob('../data/hanzi/strokes-*.json', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const groupUrl = (n: number) => urls[`../data/hanzi/strokes-${n}.json`];
const groups = new Map<number, Promise<Record<string, StrokeData>>>();
let index: { foundation: Set<string>; level: Map<string, number> } | undefined;

export function setStrokeIndex(cur: Curriculum) {
    index = { foundation: new Set(cur.foundation), level: new Map(cur.chars.map(c => [c.c, c.r])) };
}
function group(n: number) {
    let pending = groups.get(n);
    if (!pending) {
        pending = fetch(groupUrl(n)).then(r => { if (!r.ok) throw new Error('Stroke data unavailable offline. Reconnect once to download it.'); return r.json(); });
        pending.catch(() => groups.delete(n));
        groups.set(n, pending);
    }
    return pending;
}
export async function strokeData(char: string): Promise<StrokeData> {
    const order = [index?.foundation.has(char) ? 0 : index?.level.get(char), 0, 1, 2, 3, 4, 5, 6, 7].filter((n): n is number => n !== undefined);
    for (const n of [...new Set(order)]) {
        const data = (await group(n))[char];
        if (data) return data;
    }
    throw new Error(`No stroke data for ${char}`);
}

/**
 * Virtual keys let one character be shown in parts:
 *   `你|only=0`      just stroke 0 (stroke lessons)
 *   `你|mark=0,1`    all strokes, with 0 and 1 drawn in the highlight colour (components in place)
 */
export const strokeKey = (char: string, opts: { only?: number[]; mark?: number[] } = {}) =>
    opts.only ? `${char}|only=${opts.only.join(',')}` : opts.mark?.length ? `${char}|mark=${opts.mark.join(',')}` : char;
export async function loadKey(key: string): Promise<StrokeData> {
    const [char, option] = key.split('|');
    const data = await strokeData(char);
    if (!option) return data;
    const [name, list] = option.split('=');
    const picked = list.split(',').map(Number);
    if (name === 'only') return { strokes: picked.map(i => data.strokes[i]), medians: picked.map(i => data.medians[i]) };
    return { ...data, radStrokes: picked };
}

/** Download stroke data for every level up to the target, so handwriting works offline. */
export async function prefetchStrokes(upTo: number) {
    for (let n = 0; n <= upTo; n++) await group(n).catch(() => undefined);
}
