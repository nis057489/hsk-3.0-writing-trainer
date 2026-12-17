import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Grade } from '../lib/types';
import type { StudyItem } from '../lib/study';
import { levelLabel } from '../lib/study';
import { cleanHanzi } from '../lib/studyData';
import { PracticeArea } from './PracticeArea';
import { SessionShell } from './SessionShell';
import { padProps, usePreferences } from '../lib/preferences';

type Check = { eyebrow: string; guidance: string; summary: ReactNode };
const kinds = { write: 'Handwriting from memory', recognize: 'Character recognition', vocabulary: 'Vocabulary recall' } as Record<string, string>;

/** `check` turns the session into a level check: stricter grading guidance and a result summary. */
export function StudySession({ items, onGrade, onClose, check }: { items: StudyItem[]; onGrade: (id: string, grade: Grade) => void; onClose: () => void; check?: Check }) {
    const [queue, setQueue] = useState(items);
    const [revealed, setRevealed] = useState(false);
    const [counts, setCounts] = useState({ total: 0, recalled: 0 });
    const [errors, setErrors] = useState<StudyItem[]>([]);
    const [answer, setAnswer] = useState('');
    const item = queue[0];
    const handwriting = usePreferences();
    function grade(value: Grade) {
        if (!item || !revealed) return;
        onGrade(item.id, value);
        setCounts(c => ({ total: c.total + 1, recalled: c.recalled + (value === 'good' || value === 'easy' ? 1 : 0) }));
        if (value === 'again') setErrors(e => [...e, item]);
        setQueue(q => q.slice(1));
        setRevealed(false);
        setAnswer('');
    }
    const write = item?.kind === 'write';
    const source = item && <small className="session-source">Syllabus p. {item.page}{item.levelNote && item.levelNote !== String(item.level) ? ` · source level notation: ${item.levelNote} (additional uses at later levels)` : ''} · Dictionary glosses may include senses beyond this level.</small>;

    return <SessionShell label="Study session" exitLabel="Back to plan" onExit={onClose} done={counts.total} total={items.length} cardKey={item?.id || 'done'}
        meta={item && <>{check ? <strong>{check.eyebrow}</strong> : levelLabel(item.level)} · {kinds[item.kind] || kinds.vocabulary}</>}
        revealed={revealed} onReveal={() => setRevealed(true)} onGrade={grade}
        hint={check?.guidance || (write ? 'Compare your strokes, then grade your first attempt.' : 'Grade your first attempt. New to you, or wrong? Choose Again.')}
        finish={item ? undefined : { label: 'Continue today’s plan', onClick: onClose }}>
        {item ? write ? <>
            <h2 className="session-task">Write the character from memory</h2>
            {item.context && <p>Missing character in <strong lang="zh" className="session-context">{item.context.split(item.hanzi).join('□')}</strong>{!revealed && ' · pronunciation and meaning are for the whole word'}</p>}
            <p className="study-pinyin">{item.pinyin || 'Pronunciation unavailable'}</p>
            <p className="session-meaning">{item.meaning || 'Use the answer to learn this character first; then choose Again to schedule a memory check.'}</p>
            <div className="session-write">
                {/* Writing from memory keeps the large pad; the rest follows the user's handwriting settings. */}
                <PracticeArea key={item.id} text="？" tracingMode={false} {...padProps(handwriting)} padSizeChoice="large" />
                {revealed && <div className="session-model" aria-live="polite"><strong lang="zh">{cleanHanzi(item.hanzi)}</strong>{item.context && <span lang="zh">{item.context}</span>}</div>}
            </div>
            {revealed && source}
        </> : <>
            <h2 className="session-task">Recall the pronunciation and meaning</h2>
            <div className="study-hanzi" lang="zh">{cleanHanzi(item.hanzi)}</div>
            {revealed ? <div className="session-reveal" aria-live="polite">
                <p className="study-pinyin">{item.context && <><span lang="zh">{item.context}</span> · </>}{item.pinyin}</p>
                <p className="session-meaning">{item.meaning || 'No English gloss is bundled for this entry. Check the meaning with your course dictionary before grading; pinyin alone does not verify meaning.'}</p>
                {answer && <p className="session-yours">You wrote: {answer}</p>}
                {source}
            </div> : <input className="session-notes" aria-label="Your recall (optional)" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Say it aloud, or type it (optional)" autoComplete="off" />}
        </> : <div aria-live="polite" className="session-summary">
            <span className="study-eyebrow">{check ? `${check.eyebrow} · COMPLETE` : 'SESSION COMPLETE'}</span>
            <h2>{counts.recalled} / {counts.total} recalled without help</h2>
            {check?.summary}
            <p>Your next reviews are scheduled. A later recall check is more useful than repeating an answer you just saw.</p>
            {errors.length > 0 && <><h3>Repair these mistakes</h3><p>Compare the answer, explain the confusion, and make one personal example. These items are due again in 10 minutes.</p><ul>{errors.map(e => <li key={e.id}><span lang="zh">{cleanHanzi(e.hanzi)}</span> · {e.pinyin}</li>)}</ul></>}
        </div>}
    </SessionShell>;
}
