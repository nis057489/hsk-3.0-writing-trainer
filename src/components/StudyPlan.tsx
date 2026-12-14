import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { buildSession, dateKey, dayNumber, defaultPlan, isRetained, levelLabel, loadStudy, scheduleRecall, STUDY_KEY, studyStats, normalizeSearch, mergeStudyBackup, placementSample, placeLevel, placementPassMark, isPlacementPass, placementPerDay, PLACEMENT_SAMPLE, PLACEMENT_MIN_UNSEEN } from '../lib/study';
import type { StudyItem, StudyLevel, StudyPlan as Plan } from '../lib/study';
import type { StudyData } from '../lib/studyData';
import { lessons } from '../data/studyLessons';
import { PartnerExchange } from './PartnerExchange';
import { StudyBackup } from './StudyBackup';
import { StudySession } from './StudySession';
import type { ReactNode } from 'react';
import type { Grade } from '../lib/types';

// The user may keep the source PDF untracked. Clean checkouts still build.
const localPdfs = import.meta.glob('../../H_DG_1110.pdf', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const pdfUrl = Object.values(localPdfs)[0];

const bands: StudyLevel[] = [1, 2, 3, 4, 5, 6, 7];
function SourceLink({ page, children }: { page: number; children: ReactNode }) {
    return pdfUrl ? <a href={`${pdfUrl}#page=${page + 3}`} target="_blank" rel="noreferrer">{children}</a> : <span>Source PDF · p. {page}</span>;
}
type Placement = { level: StudyLevel; ids: string[]; grades: Record<string, Grade>; placed?: number };
const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function StudyPlan({ data: { studyItems, syllabus } }: { data: StudyData }) {
    const [state, setState] = useState(() => {
        try { return loadStudy(localStorage.getItem(STUDY_KEY)); }
        catch { return loadStudy(null); }
    });
    const knownIds = useMemo(() => new Set(studyItems.map(i => i.id)), [studyItems]);
    const [storageError, setStorageError] = useState(false);
    const [draft, setDraft] = useState<Plan>(state.plan);
    const [editing, setEditing] = useState(false);
    const [now, setNow] = useState(Date.now());
    const [session, setSession] = useState<StudyItem[] | null>(null);
    const [placement, setPlacement] = useState<Placement | null>(null);
    const [grammarAnswer, setGrammarAnswer] = useState(false);
    const [section, setSection] = useState<'vocabulary' | 'recognize' | 'write' | 'grammar' | 'topics' | 'tasks'>('vocabulary');
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(normalizeSearch(query));
    const [pageIndex, setPageIndex] = useState(0);
    const [sourceLevel, setSourceLevel] = useState(0);
    const today = dateKey(new Date(now));
    const stats = useMemo(() => studyStats(studyItems, state, now), [state, now]);
    const week = Math.max(1, Math.floor((dayNumber(today) - dayNumber(state.plan.start)) / 7) + 1);
    const lesson = lessons[state.plan.level - 1];
    // Revisit a foundation level every third study day; do not silently exempt lower levels.
    const elapsed = Math.max(0, dayNumber(today) - dayNumber(state.plan.start));
    const grammarLevel = elapsed % 3 === 2 ? 1 + Math.floor(elapsed / 3) % state.plan.level : state.plan.level;
    const grammar = lessons[grammarLevel - 1];
    const topic = lesson.topics[(week - 1) % lesson.topics.length];
    const completed = state.activities[today] || [];
    const queue = useMemo(() => buildSession(studyItems, state, now), [state, now]);
    const stretchQueue = useMemo(() => buildSession(studyItems, state, now, true), [state, now]);
    const stretchUnlocked = state.plan.stretch && state.plan.level < 7 && stats.due === 0 && stats.introducedToday >= Math.min(stats.requiredNew, stats.capacity) && stats.retained >= stats.core.length * .8;
    const duration = Math.max(1, dayNumber(state.plan.exam) - dayNumber(state.plan.start));
    const progress = Math.min(1, elapsed / duration);
    const phase = progress < .15 ? 0 : progress < .65 ? 1 : progress < .85 ? 2 : 3;
    const skillMinutes = Math.max(2, Math.floor(state.plan.minutes * .5 / 5));
    const filteredItems = useMemo(() => studyItems.filter(i => i.level <= state.plan.level && (!sourceLevel || i.level === sourceLevel) && i.kind === section && (i.searchText || '').includes(deferredQuery)), [studyItems, state.plan.level, sourceLevel, section, deferredQuery]);
    const sourcePages = section === 'tasks' || section === 'topics' || section === 'grammar'
        ? syllabus.sections[section].filter(p => p.level <= state.plan.level && (!sourceLevel || p.level === sourceLevel) && normalizeSearch(p.text).includes(deferredQuery)) : [];
    const sourceCount = ['vocabulary', 'recognize', 'write'].includes(section) ? filteredItems.length : sourcePages.length;
    const chunk = ['vocabulary', 'recognize', 'write'].includes(section) ? 30 : 1;
    const safePage = Math.min(pageIndex, Math.max(0, Math.ceil(sourceCount / chunk) - 1));

    useEffect(() => {
        try { localStorage.setItem(STUDY_KEY, JSON.stringify(state)); setStorageError(false); }
        catch { setStorageError(true); }
    }, [state]);
    useEffect(() => {
        const refresh = () => setNow(Date.now());
        const timer = window.setInterval(refresh, 30000);
        window.addEventListener('focus', refresh);
        return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
    }, []);
    useEffect(() => { setPageIndex(0); }, [section, query, sourceLevel, state.plan.level]);
    useEffect(() => { setGrammarAnswer(false); }, [grammarLevel]);
    function toggleActivity(id: string) {
        setState(s => {
            const current = s.activities[today] || [];
            return { ...s, activities: { ...s.activities, [today]: current.includes(id) ? current.filter(x => x !== id) : [...current, id] } };
        });
    }
    function exportProgress() {
        const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = `hsk-study-${today}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    function startCheck(level: StudyLevel) {
        const sample = placementSample(studyItems, state, level);
        setPlacement({ level, ids: sample.map(i => i.id), grades: {} });
        setSession(sample);
    }
    function checkSummary(p: Placement) {
        const passed = p.ids.filter(id => isPlacementPass(p.grades[id])).length;
        const mark = placementPassMark(p.ids.length);
        if (p.placed === undefined) return <div className="study-feedback"><p><strong>{levelLabel(p.level)} not placed:</strong> {passed} of {p.ids.length} recalled; the pass mark is {mark}.</p><p>Keep learning this level through daily practice. Items you recalled are already scheduled for review, so the next check draws a fresh sample.</p></div>;
        const last = Math.max(...Object.values(state.reviews).filter(r => r.placed).map(r => r.due));
        return <div className="study-feedback"><p><strong>{levelLabel(p.level)} placed:</strong> {passed} of {p.ids.length} recalled (pass mark {mark}).</p>
            <p>The other {p.placed.toLocaleString()} new items skip introduction. Each one comes back once as a review: up to {placementPerDay(state.plan)} a day, finishing by {formatDate(dateKey(new Date(last)))}. Anything you miss goes back into normal learning.</p>
            <p>Placed items count as retained only after you recall them on separate days.</p></div>;
    }
    if (session) return <main className="study" lang="en"><StudySession items={session} onClose={() => { setSession(null); setPlacement(null); setNow(Date.now()); }} check={placement ? {
        eyebrow: `LEVEL CHECK · ${levelLabel(placement.level)}`,
        guidance: 'Grade strictly. Choose Good only if you recalled the whole answer unaided. A generous grade here skips practice you still need.',
        summary: placement.ids.every(id => placement.grades[id]) && checkSummary(placement),
    } : undefined} onGrade={(id, grade) => {
        const time = Date.now();
        let place: StudyLevel | undefined;
        if (placement?.ids.includes(id)) {
            const grades = { ...placement.grades, [id]: grade };
            const passed = placement.ids.filter(x => isPlacementPass(grades[x])).length;
            if (placement.ids.every(x => grades[x]) && passed >= placementPassMark(placement.ids.length)) place = placement.level;
            const placed = place && studyItems.filter(i => i.level === place && i.id !== id && !state.reviews[i.id]).length;
            setPlacement({ ...placement, grades, placed: place ? placed || 0 : undefined });
        }
        setState(s => {
            const day = dateKey(new Date(time));
            const activity = s.activities[day] || [];
            const next = { ...s, reviews: { ...s.reviews, [id]: scheduleRecall(s.reviews[id], grade, time) }, activities: { ...s.activities, [day]: activity.includes('recall') ? activity : [...activity, 'recall'] } };
            return place ? placeLevel(studyItems, next, place, time) : next;
        });
        setNow(time);
    }} />{storageError && <p role="alert">Your browser could not save progress. Keep this page open and export a backup from the plan.</p>}</main>;

    return <main className="study" lang="en">
        <header className="study-hero">
            <div><span className="study-eyebrow">YOUR HSK 3.0 STUDY PATH</span><h1>Small steps. Lasting Chinese.</h1><p>Prepare for <strong>{levelLabel(state.plan.level)}</strong>, including every level below it.</p></div>
            <div className="study-countdown"><strong>{Math.max(0, stats.daysLeft)}</strong><span>{stats.daysLeft < 0 ? 'days left · update your exam date' : 'days until your goal'}</span><small>{formatDate(state.plan.exam)}</small></div>
        </header>
        <PartnerExchange state={state} items={studyItems} />
        {storageError && <p className="study-notice" role="alert">Progress could not be saved in this browser. Export a backup before closing this page.</p>}
        <div className="study-row study-plan-bar"><span>{state.plan.minutes} min / study day · {state.plan.daysPerWeek} days / week · Week {week}</span><button onClick={() => { setDraft(state.plan); setEditing(!editing); }} aria-expanded={editing}>{editing ? 'Close settings' : 'Edit study plan'}</button></div>
        {editing && <form className="study-panel study-settings" onSubmit={e => {
            e.preventDefault();
            setState(s => ({ ...s, plan: draft })); setEditing(false); setSourceLevel(0);
        }}>
            <h2>Make the plan yours</h2><p>Your lower-level knowledge is checked through practice. Changing your goal keeps all review history.</p>
            <div className="study-fields">
                <label>Target level<select value={draft.level} onChange={e => setDraft({ ...draft, level: Number(e.target.value) as StudyLevel })}>{bands.map(l => <option key={l} value={l}>{levelLabel(l)} · cumulative</option>)}</select></label>
                <label>Exam / goal date<input type="date" required min={dateKey(new Date(now + 86400000))} value={draft.exam} onChange={e => setDraft({ ...draft, exam: e.target.value })} /></label>
                <label>Minutes per study day<input type="number" required min="15" max="240" step="5" value={draft.minutes} onChange={e => setDraft({ ...draft, minutes: Number(e.target.value) })} /></label>
                <label>Study days per week<select value={draft.daysPerWeek} onChange={e => setDraft({ ...draft, daysPerWeek: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n}>{n}</option>)}</select></label>
            </div>
            <label className="study-check"><input type="checkbox" checked={draft.stretch} onChange={e => setDraft({ ...draft, stretch: e.target.checked })} /> Include optional next-level stretch goals</label>
            <div className="study-actions"><button className="study-primary" type="submit">Save plan</button><button type="button" onClick={() => setDraft({ ...draft, exam: defaultPlan(new Date(now)).exam })}>Set date six months from today</button></div>
        </form>}

        <div className="study-metrics">
            <div><strong>{stats.reviewedToday}</strong><span>items practiced today</span></div>
            <div><strong>{stats.due}</strong><span>reviews due now</span></div>
            <div><strong>{stats.seen.toLocaleString()} / {stats.core.length.toLocaleString()}</strong><span>syllabus items introduced</span></div>
            <div><strong>{stats.retained.toLocaleString()}</strong><span>retained across days</span></div>
        </div>
        <div className="study-columns">
            <section className="study-panel study-today">
                <span className="study-eyebrow">TODAY · {formatDate(today)}</span><h2>Recall first. Then put it to use.</h2>
                <p>Start with {Math.min(stats.due, state.plan.minutes)} due reviews{stats.newLimit > 0 ? `, then up to ${stats.newLimit} new items` : ''}. Mix vocabulary, reading characters and handwriting. On rest days, a brief due-review session keeps the gaps manageable.</p>
                <button className="study-primary" disabled={!queue.length} onClick={() => setSession(queue)}>{queue.length ? `Start focused practice · ${queue.length} items` : 'Reviews complete for now'}</button>
                {!queue.length && <p className="study-muted" role="status">New items are capped by today’s budget. Continue the skill tasks below, or return when your next review is due.</p>}
                <p className="study-muted">About {Math.ceil(state.plan.minutes / 2)} minutes for recall; the rest for grammar and communication. This is a planning estimate, not a time guarantee.</p>
                {stats.requiredNew > stats.capacity && <div className="study-notice"><strong>Your current pace needs adjusting.</strong> Covering the unseen items before the final four review weeks needs about {stats.requiredNew} new items per study day. Today’s estimated capacity is {stats.capacity}, after due reviews. Increase study time, move the date, or lower the target; the plan keeps the daily load capped.</div>}
                {stats.daysLeft <= 28 && <p className="study-notice">Final review window: prioritize errors, timed work and official sample papers. Any unfinished syllabus coverage is still shown above.</p>}
            </section>
            <section className="study-panel">
                <span className="study-eyebrow">CUMULATIVE COVERAGE</span><h2>Build every layer</h2>
                {bands.filter(l => l <= state.plan.level).map(l => {
                    const items = stats.core.filter(i => i.level === l);
                    const retained = items.filter(i => isRetained(state.reviews[i.id])).length;
                    const placed = items.filter(i => state.reviews[i.id]?.placed).length;
                    const unseen = items.filter(i => !state.reviews[i.id]).length;
                    const words = items.filter(i => i.kind === 'vocabulary').length;
                    return <div className="study-level" key={l}><div className="study-row"><strong>{levelLabel(l)}</strong><span>{retained} / {items.length} retained</span></div><progress aria-label={`${levelLabel(l)} retained items`} max={items.length} value={retained} /><small>{words.toLocaleString()} vocabulary entries + {items.length - words} character objectives{placed > 0 && ` · ${placed.toLocaleString()} placed, awaiting first review`}</small>
                        {unseen >= PLACEMENT_MIN_UNSEEN && <button className="study-test-out" onClick={() => startCheck(l)}>Test out of {levelLabel(l)} · {PLACEMENT_SAMPLE} items</button>}</div>;
                })}
                <details><summary>How testing out works</summary><p>A level check is a random sample of {PLACEMENT_SAMPLE} new items from one level, mixing words, reading characters and handwriting. Recall {placementPassMark(PLACEMENT_SAMPLE)} or more and the rest of the level skips its introduction sessions. It is not marked as known: each item comes back once as a review, spread over the following weeks ({placementPerDay(state.plan)} a day at your current study time). Any item you miss goes back into normal learning. Below the pass mark, nothing is skipped. Items you recalled are scheduled, and you can take a fresh check later.</p></details>
                <p className="study-muted">“Retained” means at least three successful recall days and a review interval of seven days or more. It is a learning indicator, not an exam score. Word and character objectives are counted separately.</p>
            </section>
        </div>

        <section className="study-panel">
            <div className="study-row"><div><span className="study-eyebrow">WEEK {week} · {lesson.title.toUpperCase()}</span><h2>Use Chinese for {topic}</h2></div><SourceLink page={lesson.taskPage}>Syllabus tasks · p. {lesson.taskPage} ↗</SourceLink></div>
            <p>These are app-authored practice routines aligned to the syllabus. Use your course audio, graded texts, or a study partner for the source material. Rotate materials and consult the full syllabus below.</p>
            <div className="study-missions">
                {(['listening', 'speaking', 'reading', 'writing'] as const).map(skill => <article key={skill} className="study-mission">
                    <span className="study-eyebrow">{skill} · ~{skillMinutes} MIN</span><p>{lesson[skill]}</p>
                    <p className="study-muted">{skill === 'listening' ? 'Listen once unaided → check → listen again.' : skill === 'speaking' ? 'Record → listen back → correct → try again.' : skill === 'reading' ? 'Read → close the text → recall → check.' : 'Draft unaided → compare with a model or get feedback → revise.'}</p>
                    <label className="study-check"><input type="checkbox" checked={completed.includes(`${state.plan.level}-${skill}`)} onChange={() => toggleActivity(`${state.plan.level}-${skill}`)} /> Practiced and checked today</label>
                </article>)}
            </div>
            <div className="study-grammar">
                <span className="study-eyebrow">GRAMMAR RETRIEVAL · {levelLabel(grammarLevel)} · ~{skillMinutes} MIN</span>
                <h3>{grammar.pattern}</h3><p>{grammar.explanation}</p><p>{grammar.prompt}</p>
                <button onClick={() => setGrammarAnswer(!grammarAnswer)} aria-expanded={grammarAnswer}>{grammarAnswer ? 'Hide model answer' : 'I tried it — show a model answer'}</button>
                {grammarAnswer && <div className="study-feedback"><strong lang="zh">{grammar.answer}</strong><p>{grammar.pinyin}</p><p>Compare word order and the connection between ideas. Say a new personal example without looking; check it with a teacher or course model.</p><label className="study-check"><input type="checkbox" checked={completed.includes(`grammar-${grammarLevel}`)} onChange={() => toggleActivity(`grammar-${grammarLevel}`)} /> Recalled, compared and made my own example</label></div>}
                <p><SourceLink page={grammar.page}>Grammar syllabus · p. {grammar.page} ↗</SourceLink> · One starter pattern; use the full grammar checklist below for the complete level.</p>
            </div>
        </section>

        <section className="study-panel">
            <span className="study-eyebrow">YOUR ROAD TO {formatDate(state.plan.exam).toUpperCase()}</span><h2>A plan that changes as you improve</h2>
            <ol className="study-roadmap">{[
                ['Check foundations', 'Sample lower-level material, identify gaps, establish daily recall and pronunciation habits.', 0],
                ['Build & revisit', 'Introduce new material in small sets. Revisit errors and practise all four communication skills.', .15],
                ['Connect & transfer', 'Mix levels and topics. Explain new ideas, write connected responses and request corrective feedback.', .65],
                ['Rehearse & refine', 'Use official sample papers under their stated time limits. Log mistakes, repair them and check again days later.', .85],
            ].map(([title, desc, fraction], i) => <li key={String(title)} aria-current={phase === i ? 'step' : undefined} className={phase === i ? 'active' : ''}><span className="study-eyebrow">{formatDate(new Date((dayNumber(state.plan.start) + Math.floor(duration * Number(fraction))) * 86400000).toISOString().slice(0, 10))}</span><h3>{title}</h3><p>{desc}</p>{phase === i && <strong>You are here</strong>}</li>)}</ol>
            <details><summary>Weekly checkpoint · use your sixth study session</summary><p>Without notes, sample this week’s words and grammar alongside older material. Complete one listening, reading, spoken and written task. Compare with a transcript, answer key or teacher feedback. Record the mistakes and test them again on a later day. Use official samples for exam format and timing; this app does not calculate a pass probability.</p><label className="study-check"><input type="checkbox" checked={completed.includes('checkpoint')} onChange={() => toggleActivity('checkpoint')} /> Completed a checkpoint and reviewed the errors today</label></details>
        </section>

        {state.plan.stretch && <section className="study-panel study-stretch"><span className="study-eyebrow">LOOK ONE LEVEL AHEAD</span><h2>{state.plan.level === 7 ? 'Deepen your advanced skills' : `${levelLabel(state.plan.level)} → ${levelLabel(state.plan.level + 1)}`}</h2>
            {state.plan.level === 7 ? <p>The syllabus groups levels 7–9 together. Build range through synthesis, translation and precise argument; separate level 8 or 9 word lists are not supplied.</p> : <>
                <p>{lessons[state.plan.level].title}: {lessons[state.plan.level].speaking}</p>
                <p>Keep stretch work to five new items per day. It unlocks after 80% of your cumulative target items meet the retention indicator, today’s core new-item allowance is covered, and due core reviews are cleared.</p>
                <button disabled={!stretchUnlocked || !stretchQueue.length} onClick={() => setSession(stretchQueue)}>{stretchUnlocked ? (stretchQueue.length ? 'Start next-level stretch' : 'Stretch complete for now') : 'Build core retention to unlock practice'}</button>
                <p className="study-muted">Next band: {syllabus.vocabulary.filter(v => v.level === state.plan.level + 1).length.toLocaleString()} additional vocabulary entries. Stretch progress stays separate from your target totals.</p>
            </>}
        </section>}

        <section className="study-panel">
            <span className="study-eyebrow">THE ACTUAL SYLLABUS</span><h2>Know what you’re working towards</h2>
            <p>Extracted from your <SourceLink page={1}>HSK 考试大纲 PDF ↗</SourceLink> · published {syllabus.source.published} · implementation date printed on cover: {syllabus.source.effective}. Page references use the printed page numbers.</p>
            {!pdfUrl && <p className="study-muted">The original PDF is not bundled in this build. All extracted syllabus content is available below; page references refer to H_DG_1110.pdf.</p>}
            <p>Levels 1–2 share 100 handwriting characters. All earlier levels are included. Parenthesized level numbers on vocabulary entries describe additional uses at later levels. The original PDF is authoritative for table layout and fine detail.</p>
            <div className="study-fields">
                <label>Syllabus area<select value={section} onChange={e => setSection(e.target.value as typeof section)}><option value="vocabulary">Vocabulary</option><option value="recognize">Reading characters</option><option value="write">Writing characters</option><option value="grammar">Grammar</option><option value="tasks">Communication tasks</option><option value="topics">Topics</option></select></label>
                <label>Level<select value={sourceLevel} onChange={e => setSourceLevel(Number(e.target.value))}><option value="0">All levels up to my target</option>{bands.filter(l => l <= state.plan.level).map(l => <option key={l} value={l}>{levelLabel(l)}</option>)}</select></label>
                <label>Search<input type="search" placeholder="Chinese, pinyin or available English gloss" value={query} onChange={e => setQuery(e.target.value)} /></label>
            </div>
            <p className="study-muted">{sourceCount.toLocaleString()} matching {chunk === 1 ? 'source pages' : 'items'}</p>
            {chunk === 1 ? sourcePages.slice(safePage, safePage + 1).map(p => <article className="study-source" key={p.page}><div className="study-row"><h3>{levelLabel(p.level)} · {section} · p. {p.page}</h3><SourceLink page={p.page}>View original page ↗</SourceLink></div><pre lang="zh">{p.text}</pre><label className="study-check"><input type="checkbox" checked={Object.values(state.activities).some(ids => ids.includes(`source-${p.page}`))} onChange={() => {
                const id = `source-${p.page}`;
                const marked = Object.values(state.activities).some(ids => ids.includes(id));
                if (marked) setState(s => ({ ...s, activities: Object.fromEntries(Object.entries(s.activities).map(([day, ids]) => [day, ids.filter(x => x !== id)])) }));
                else toggleActivity(id);
            }} /> I have practiced the requirements on this page (self-reported)</label></article>) : <div className="study-table-wrap"><table className="study-table"><thead><tr><th>Entry</th><th>Level</th><th>Recall</th><th>Source</th></tr></thead><tbody>{filteredItems.slice(safePage * chunk, (safePage + 1) * chunk).map(i => <tr key={i.id}><td><strong lang="zh">{i.hanzi}</strong><small>{i.pinyin}{i.meaning ? ` · ${i.meaning}` : ' · English gloss not bundled'}</small></td><td>{i.levelNote || (i.kind === 'write' && i.level === 1 ? '1–2' : i.level === 7 ? '7–9' : i.level)}</td><td>{isRetained(state.reviews[i.id]) ? 'Retained' : state.reviews[i.id] ? 'Learning' : 'New'}</td><td><SourceLink page={i.page}>p. {i.page}</SourceLink></td></tr>)}</tbody></table></div>}
            {sourceCount === 0 && <p role="status">No matching entries. Try another search or include earlier levels.</p>}
            <div className="study-actions study-pagination"><button disabled={safePage === 0} onClick={() => setPageIndex(safePage - 1)}>Previous</button><span>Page {safePage + 1} of {Math.max(1, Math.ceil(sourceCount / chunk))}</span><button disabled={(safePage + 1) * chunk >= sourceCount} onClick={() => setPageIndex(safePage + 1)}>Next</button></div>
        </section>
        <footer className="study-panel study-footer"><h2>Practice built for remembering</h2><p>Try to retrieve an answer before revealing it, check mistakes, and return on later days. Practice testing and distributed practice have strong evidence for durable learning. <a href="https://www.aft.org/sites/default/files/dunlosky_0.pdf" target="_blank" rel="noreferrer">Read the research summary ↗</a></p><p>Review intervals, time budgets and stretch thresholds are app heuristics, not validated HSK score predictions. Listening, speaking and written responses need course materials or human feedback. New study screens are currently in English; original syllabus text is in Chinese.</p><div className="study-row"><span>Saved on this browser · {Object.keys(state.activities).filter(day => state.activities[day].length > 0).length} days with logged skill practice</span><button onClick={exportProgress}>Export study backup</button></div><StudyBackup knownIds={knownIds} onImport={(backup, usePlan) => { setState(s => mergeStudyBackup(s, backup, usePlan)); if (usePlan) setDraft(backup.plan); }} /></footer>
    </main>;
}
