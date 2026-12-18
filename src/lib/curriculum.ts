import { COMPONENTS, CONFUSABLES, ORDER_RULES, STROKES, STRUCTURES } from '../data/foundations.ts';

export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Reading = { p: string; m: string; w?: number };
/** One record per unique character in the official syllabus (see scripts/hanzi.mjs). */
export type CharInfo = {
    c: string; r: Level; rn: number; rp: number; w?: Level; wn?: number; wp?: number;
    py: Reading[]; m: string; n: number; ids: string; parts: string[]; sp: number[];
    box: (number[] | null)[]; rad: string; words: number[]; sim?: number[]; o: number;
};
export type WordInfo = { id: string; h: string; p: string; m: string; l: Level; pg: number };
export type CurriculumJson = {
    source: { title: string; file: string; published: string; effective: string; strokes: string; decomposition: string };
    chars: CharInfo[]; words: WordInfo[]; extras: Record<string, { p: string; m: string; n: number }>; foundation: string[];
};
export type Curriculum = CurriculumJson & {
    byChar: Map<string, CharInfo>; wordById: Map<string, WordInfo>; order: CharInfo[];
    /** Characters of each official word, for "all characters introduced" checks. */
    wordChars: string[][];
};

export const levelLabel = (level: number) => level === 7 ? 'HSK 7–9' : `HSK ${level}`;
export const LEVELS: Level[] = [1, 2, 3, 4, 5, 6, 7];
const isHan = (ch: string) => /\p{Script=Han}/u.test(ch);

export function buildCurriculum(json: CurriculumJson): Curriculum {
    const byChar = new Map(json.chars.map(c => [c.c, c]));
    return {
        ...json, byChar,
        wordById: new Map(json.words.map(w => [w.id, w])),
        order: [...json.chars].sort((a, b) => a.o - b.o),
        wordChars: json.words.map(w => [...w.h].filter(isHan)),
    };
}

/** Handwriting is mandatory only for characters on the official handwriting list up to the target level. */
export const writingRequired = (c: CharInfo, target: Level) => !!c.w && c.w <= target;
export const inScope = (c: CharInfo, target: Level) => c.r <= target;

/** Disambiguating context for a write-from-memory prompt: a word with the character blanked out. */
export function contextWord(cur: Curriculum, c: CharInfo, known?: (ch: string) => boolean): { word: WordInfo; blanked: string } | undefined {
    const options = c.words.map(i => cur.words[i]).filter(w => w.h.length > 1);
    const word = options.find(w => !known || [...w.h].every(ch => ch === c.c || !isHan(ch) || known(ch))) || options[0];
    return word && { word, blanked: [...word.h].map(ch => ch === c.c ? '□' : ch).join('') };
}

/** Pronunciations to show for a character, each with the official word that uses it. */
export function readings(cur: Curriculum, c: CharInfo) {
    return c.py.map(r => ({ ...r, word: r.w === undefined ? undefined : cur.words[r.w] }));
}

// ---- Foundations: which lesson a character needs first ----------------------------------
export type FoundationId = `stroke:${string}` | `rule:${string}` | `structure:${string}` | `component:${string}`;
export type Foundation =
    | { kind: 'stroke'; id: FoundationId; lesson: typeof STROKES[number] }
    | { kind: 'rule'; id: FoundationId; lesson: typeof ORDER_RULES[number] }
    | { kind: 'structure'; id: FoundationId; lesson: typeof STRUCTURES[number] }
    | { kind: 'component'; id: FoundationId; lesson: typeof COMPONENTS[number] };
export const FOUNDATIONS: Foundation[] = [
    ...STROKES.map(lesson => ({ kind: 'stroke' as const, id: `stroke:${lesson.id}` as FoundationId, lesson })),
    ...ORDER_RULES.map(lesson => ({ kind: 'rule' as const, id: `rule:${lesson.id}` as FoundationId, lesson })),
    ...STRUCTURES.map(lesson => ({ kind: 'structure' as const, id: `structure:${lesson.id}` as FoundationId, lesson })),
    ...COMPONENTS.map(lesson => ({ kind: 'component' as const, id: `component:${lesson.c}` as FoundationId, lesson })),
];
export const foundationById = new Map(FOUNDATIONS.map(f => [f.id, f]));
/** The six basic strokes are taught before the very first character. */
export const STARTER: FoundationId[] = STROKES.filter(s => !s.compound).map(s => `stroke:${s.id}` as FoundationId);
const componentIds = new Map(COMPONENTS.map(c => [c.c, `component:${c.c}` as FoundationId]));

/**
 * Foundations to teach just before character `c`, in teaching order: its structure (first time each
 * structure appears), each common component it contains, any compound stroke or order rule
 * it demonstrates. Lessons already done are skipped by the caller.
 */
export function foundationsFor(c: CharInfo): FoundationId[] {
    const ids: FoundationId[] = [];
    const op = [...c.ids][0];
    const structure = STRUCTURES.find(s => s.ops.includes(op) || (s.id === 'single' && !c.parts.length));
    if (structure) ids.push(`structure:${structure.id}`);
    for (const part of c.parts) { const id = componentIds.get(part); if (id) ids.push(id); }
    if (componentIds.has(c.c)) ids.push(componentIds.get(c.c)!);
    for (const s of STROKES) if (s.compound && (s.example[0] === c.c || s.seeAlso.includes(c.c))) ids.push(`stroke:${s.id}`);
    for (const r of ORDER_RULES) if (r.examples.includes(c.c)) ids.push(`rule:${r.id}`);
    return [...new Set(ids)];
}

export function confusableSets(c: CharInfo) {
    return (c.sim || []).map(i => CONFUSABLES[i]);
}
