import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { Step } from '../lib/planner';
import { useLearner } from '../lib/store';
import { mastery } from '../lib/srs';
import type { Mastery } from '../lib/srs';
import { foundationsFor } from '../lib/curriculum';
import type { CharInfo } from '../lib/curriculum';
import { writes } from '../lib/planner';

export type Starter = { start: (steps: Step[], title: string) => void; openChar: (c: string) => void };
export const SessionStarter = createContext<Starter | null>(null);
export const useStarter = () => { const v = useContext(SessionStarter); if (!v) throw new Error('SessionStarter missing'); return v; };

/** The full teaching sequence for one chosen character (used from Learn and character pages). */
export function teachSteps(c: CharInfo, state: ReturnType<typeof useLearner>['state']): Step[] {
    const track = writes(c, state) ? 'write' : 'read';
    return [
        ...foundationsFor(c).filter(id => !state.foundations[id]).map(id => ({ t: 'foundation', id }) as Step),
        { t: 'intro', c: c.c, track }, { t: 'demo', c: c.c, track },
        ...(track === 'write' ? [{ t: 'guided', c: c.c }, { t: 'trace', c: c.c }, { t: 'copy', c: c.c }, { t: 'memory', c: c.c }] as Step[] : []),
        { t: 'recall', c: c.c, skills: ['meaning', 'sound'], first: true },
    ];
}

/** The strongest summary of a character's skills, for colour-coded grids. */
export function charStatus(c: CharInfo, state: ReturnType<typeof useLearner>['state']): Mastery {
    const p = state.chars[c.c];
    if (!p) return 'new';
    const ranks: Mastery[] = ['new', 'placed', 'learning', 'acquired', 'retained'];
    // The weakest required skill decides; handwriting only counts where writing is practised.
    const skills = [p.skills.meaning, p.skills.sound, ...(writes(c, state) ? [p.skills.write] : [])].map(mastery);
    const lowest = skills.reduce((low, m) => ranks.indexOf(m) < ranks.indexOf(low) ? m : low, 'retained');
    return lowest === 'new' ? 'learning' : lowest;
}
export const STATUS_LABEL: Record<Mastery, string> = { new: 'Not started', placed: 'Placed, unchecked', learning: 'Learning', acquired: 'Acquired', retained: 'Retained' };

export function CharTile({ c, children }: { c: CharInfo; children?: ReactNode }) {
    const { state } = useLearner();
    const { openChar } = useStarter();
    const status = charStatus(c, state);
    return <button type="button" className={`tile tile-${status}`} onClick={() => openChar(c.c)} title={`${c.c} ${c.py[0]?.p} · ${c.m} · ${STATUS_LABEL[status]}`} aria-label={`${c.c}, ${c.py[0]?.p}, ${STATUS_LABEL[status]}`}>
        <span lang="zh">{c.c}</span>{children}
    </button>;
}

export function Legend() {
    return <p className="legend">{(['new', 'learning', 'acquired', 'retained'] as Mastery[]).map(m => <span key={m}><i className={`dot tile-${m}`} />{STATUS_LABEL[m]}</span>)}</p>;
}
