import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Grade } from '../lib/types';
import type { StudyItem } from '../lib/study';
import { levelLabel } from '../lib/study';
import { cleanHanzi } from '../lib/studyData';
import { PracticeArea } from './PracticeArea';
import { padProps, usePreferences } from '../lib/preferences';

type Check = { eyebrow: string; guidance: string; summary: ReactNode };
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
    return <section className="study-session study-panel" aria-label="Study session">
        <div className="study-row"><span className="study-eyebrow">{check?.eyebrow || 'RECALL → CHECK → REVIEW'}</span><button onClick={onClose}>Back to plan</button></div>
        {item ? <>
            <p>{counts.total + 1} of {items.length} · {levelLabel(item.level)} · {item.kind === 'write' ? 'Handwriting from memory' : item.kind === 'recognize' ? 'Character recognition' : 'Vocabulary recall'}</p>
            <h2>{item.kind === 'write' ? 'Write the character before revealing it' : 'Recall the pronunciation and meaning'}</h2>
            {item.kind === 'write' ? <>
                {item.context && <p>Write the missing character in <strong lang="zh">{item.context.split(item.hanzi).join('□')}</strong>. The pronunciation and meaning below are for this whole word.</p>}
                <p className="study-pinyin">{item.pinyin || 'Pronunciation unavailable'}</p>
                <p>{item.meaning || 'Use the answer to learn this character first; then choose Again to schedule a memory check.'}</p>
                {/* Writing from memory keeps the large pad; the rest follows the user's handwriting settings. */}
                <PracticeArea key={item.id} text="？" tracingMode={false} {...padProps(handwriting)} padSizeChoice="large" />
            </> : <div className="study-hanzi" lang="zh">{cleanHanzi(item.hanzi)}</div>}
            <label className="study-answer">Your recall / notes (optional)
                <textarea value={answer} onChange={e => setAnswer(e.target.value)} placeholder={item.kind === 'write' ? 'Or write on paper; compare after revealing.' : 'Say your answer aloud or type it here before checking.'} />
            </label>
            {!revealed ? <button className="study-primary" onClick={() => setRevealed(true)}>Reveal & check</button> : <>
                <div className="study-feedback" aria-live="polite">
                    <strong lang="zh" className="study-answer-hanzi">{cleanHanzi(item.hanzi)}</strong>
                    <p>{item.context && <><span lang="zh">{item.context}</span> (context word) · </>}{item.pinyin}</p>
                    <p>{item.meaning || 'No English gloss is bundled for this entry. Check the meaning with your course dictionary before grading; pinyin alone does not verify meaning.'}</p>
                    <small>Syllabus p. {item.page}{item.levelNote && item.levelNote !== String(item.level) ? ` · source level notation: ${item.levelNote} (additional uses at later levels)` : ''}. Dictionary glosses may include senses beyond this level.</small>
                </div>
                <p>{check?.guidance || 'Grade your first attempt, before seeing the answer. For a new item or a mistake, study the answer and choose Again.'}</p>
                <div className="study-grades">
                    <button onClick={() => grade('again')}>Again <small>Not recalled · 10 min</small></button>
                    <button onClick={() => grade('hard')}>Hard <small>Hesitant · 1 day</small></button>
                    <button onClick={() => grade('good')}>Good <small>Correct, unaided</small></button>
                    <button onClick={() => grade('easy')}>Easy <small>Immediate recall</small></button>
                </div>
            </>}
        </> : <div aria-live="polite">
            <span className="study-eyebrow">SESSION COMPLETE</span>
            <h2>{counts.recalled} / {counts.total} recalled without help</h2>
            {check?.summary}
            <p>Your next reviews are scheduled. A later recall check is more useful than repeating an answer you just saw.</p>
            {errors.length > 0 && <><h3>Repair these mistakes</h3><p>Compare the answer, explain the confusion, and make one personal example. These items are due again in 10 minutes.</p><ul>{errors.map(e => <li key={e.id}><span lang="zh">{cleanHanzi(e.hanzi)}</span> · {e.pinyin}</li>)}</ul></>}
            <button className="study-primary" onClick={onClose}>Continue today’s plan</button>
        </div>}
    </section>;
}
