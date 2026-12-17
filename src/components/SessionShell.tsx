import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Grade } from '../lib/types';
import { useSettingsOpener } from '../lib/settingsOpener';

export const GRADES: [Grade, string, string][] = [
    ['again', 'Again', 'Not recalled · 10 min'],
    ['hard', 'Hard', 'Hesitant · 1 day'],
    ['good', 'Good', 'Correct, unaided'],
    ['easy', 'Easy', 'Immediate recall'],
];

type Props = {
    label: string;
    exitLabel: string;
    onExit: () => void;
    /** Cards finished so far, and the session length. */
    done: number;
    total: number;
    /** Changes with each card; used to reset focus and scroll. */
    cardKey: string;
    /** One quiet line above the card: level, kind, topic. */
    meta?: ReactNode;
    children: ReactNode;
    revealed: boolean;
    onReveal: () => void;
    onGrade: (grade: Grade) => void;
    hint?: ReactNode;
    gradeNotes?: Partial<Record<Grade, string>>;
    /** Set when the session is over: the card shows the summary and the action bar this one button. */
    finish?: { label: string; onClick: () => void };
};

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(target.tagName));

/**
 * A focused recall session: the app nav is hidden, progress is one thin bar, the prompt and answer share
 * a single card, and Reveal and the grades occupy the same spot in a bar that stays within reach.
 * Keyboard: Space or Enter reveals, 1–4 grade.
 */
export function SessionShell({ label, exitLabel, onExit, done, total, cardKey, meta, children, revealed, onReveal, onGrade, hint, gradeNotes, finish }: Props) {
    const openSettings = useSettingsOpener();
    const root = useRef<HTMLElement>(null);
    const revealButton = useRef<HTMLButtonElement>(null);
    const grades = useRef<HTMLDivElement>(null);
    const first = useRef(true);

    useEffect(() => {
        if (first.current) { first.current = false; return; }
        root.current?.scrollIntoView({ block: 'start' });
        (finish ? root.current?.querySelector<HTMLElement>('.session-actions button') : revealButton.current)?.focus({ preventScroll: true });
    }, [cardKey, !!finish]);
    useEffect(() => { if (revealed) grades.current?.focus({ preventScroll: true }); }, [revealed]);
    useEffect(() => {
        function key(e: KeyboardEvent) {
            if (finish || e.altKey || e.ctrlKey || e.metaKey || typing(e.target) || document.querySelector('dialog[open]')) return;
            if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); onReveal(); }
            else if (revealed && /^[1-4]$/.test(e.key)) { e.preventDefault(); onGrade(GRADES[Number(e.key) - 1][0]); }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [finish, revealed, onReveal, onGrade]);

    return <section ref={root} className="study-session" aria-label={label}>
        <div className="session-bar">
            <button className="session-icon" onClick={onExit} aria-label={exitLabel} title={exitLabel}><span aria-hidden="true">←</span><span className="session-exit-text">{exitLabel}</span></button>
            <progress className="session-progress" max={total} value={done} aria-label={`${done} of ${total} done`} />
            <span className="session-count" aria-hidden="true">{Math.min(done + (finish ? 0 : 1), total)} / {total}</span>
            {openSettings && <button className="session-icon" onClick={openSettings} aria-label="Settings" title="Settings"><span aria-hidden="true">⚙</span></button>}
        </div>
        {meta && !finish && <p className="session-meta">{meta}</p>}
        <div className="session-card">{children}</div>
        <div className="session-actions">
            {finish ? <button className="study-primary" onClick={finish.onClick}>{finish.label}</button>
                : !revealed ? <button key="reveal" ref={revealButton} className="study-primary" onClick={onReveal}>Reveal & check<kbd aria-hidden="true">Space</kbd></button>
                    : <div key="grades" ref={grades} tabIndex={-1} className="session-grading">
                        {hint && <p className="session-hint">{hint}</p>}
                        <div className="study-grades" role="group" aria-label="How well did you recall it?">
                            {GRADES.map(([value, name, note], i) => <button key={value} data-grade={value} onClick={() => onGrade(value)}>{name}<small>{gradeNotes?.[value] || note}</small><kbd aria-hidden="true">{i + 1}</kbd></button>)}
                        </div>
                    </div>}
        </div>
    </section>;
}
