import { useEffect, useMemo, useState } from 'react';
import { modernWords, modernTopics, modernReferences } from '../data/modernVocabulary';
import type { ModernTopic, ModernWord } from '../data/modernVocabulary';
import { buildModernSession, loadModern, modernAllowance, MODERN_KEY } from '../lib/modern';
import { isRetained, normalizeSearch, scheduleRecall } from '../lib/study';
import { readStorage, writeStorage } from '../lib/storage';
import type { Grade } from '../lib/types';

function WordContext({ word }: { word: ModernWord }) {
    return <div className="modern-context">
        <p className="modern-example" lang="zh">{word.example.hanzi}</p>
        <p>{word.example.pinyin}</p>
        <p>{word.example.meaning}</p>
        <p className="modern-usage"><strong>Use it well.</strong> {word.note}</p>
    </div>;
}

function ModernSession({ words, onGrade, onClose }: { words: ModernWord[]; onGrade: (id: string, grade: Grade) => void; onClose: () => void }) {
    const [index, setIndex] = useState(0);
    const [revealed, setRevealed] = useState(false);
    const [answer, setAnswer] = useState('');
    const [mistakes, setMistakes] = useState<ModernWord[]>([]);
    const [recalled, setRecalled] = useState(0);
    const word = words[index];
    function grade(value: Grade) {
        if (!word || !revealed) return;
        onGrade(word.id, value);
        if (value === 'again') setMistakes(items => [...items, word]);
        if (value === 'good' || value === 'easy') setRecalled(count => count + 1);
        setIndex(i => i + 1); setRevealed(false); setAnswer('');
    }
    return <section className="study-panel study-session modern-session" aria-label="Modern Chinese session">
        <div className="study-row"><span className="study-eyebrow">A LITTLE CHINESE FOR YOUR WORLD</span><button onClick={onClose}>Back to collections</button></div>
        {word ? <>
            <p>{index + 1} of {words.length} · {modernTopics.find(t => t.id === word.topic)?.label} · {word.register}</p>
            <h1>Say it. Explain it. Make it yours.</h1>
            <p>Recall the pronunciation and meaning before checking.</p>
            <div className="study-hanzi modern-prompt" lang="zh">{word.hanzi}</div>
            <label className="study-answer">Your recall (optional)<textarea value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Say it aloud, or type your answer here." /></label>
            {!revealed ? <button className="study-primary" onClick={() => setRevealed(true)}>Reveal & check</button> : <>
                <div className="study-feedback" aria-live="polite">
                    <p className="study-pinyin">{word.pinyin}</p><p><strong>{word.meaning}</strong></p>
                    <WordContext word={word} />
                </div>
                <p>Now make one sentence about your own life. Grade your <strong>first recall</strong>, before you saw the answer.</p>
                <div className="study-grades">
                    <button onClick={() => grade('again')}>Again<small>New or missed · 10 min</small></button>
                    <button onClick={() => grade('hard')}>Hard<small>Hesitant · 1 day</small></button>
                    <button onClick={() => grade('good')}>Good<small>Correct, unaided</small></button>
                    <button onClick={() => grade('easy')}>Easy<small>Immediate recall</small></button>
                </div>
            </>}
        </> : <div aria-live="polite">
            <span className="study-eyebrow">SESSION COMPLETE</span><h1>{recalled} / {words.length} recalled without help</h1>
            <p>Your next reviews are scheduled. Send your study partner a sentence using one of today’s words and ask them a question with it.</p>
            {mistakes.length > 0 && <><h2>One more look before you go</h2><p>Explain what confused you. These words return for a recall check in 10 minutes.</p><ul>{mistakes.map(item => <li key={item.id}><span lang="zh">{item.hanzi}</span> · {item.pinyin} · {item.meaning}</li>)}</ul></>}
            <button className="study-primary" onClick={onClose}>Explore the collections</button>
        </div>}
    </section>;
}

export default function ModernChinese() {
    const [topic, setTopic] = useState<ModernTopic | 'all'>('all');
    const [query, setQuery] = useState('');
    const [reviews, setReviews] = useState(() => loadModern(readStorage(MODERN_KEY)));
    const [session, setSession] = useState<ModernWord[] | null>(null);
    const [saveError, setSaveError] = useState(false);
    const [now, setNow] = useState(Date.now);
    useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
    useEffect(() => { setSaveError(!writeStorage(MODERN_KEY, JSON.stringify({ version: 1, reviews }))); }, [reviews]);
    const pool = useMemo(() => modernWords.filter(word => (topic === 'all' || word.topic === topic) && normalizeSearch(`${word.hanzi} ${word.pinyin} ${word.meaning} ${word.note}`).includes(normalizeSearch(query))), [topic, query]);
    const queue = buildModernSession(pool, reviews, now);
    const allowance = modernAllowance(reviews, now);
    const due = pool.filter(word => reviews[word.id]?.due <= now).length;
    const future = pool.map(word => reviews[word.id]?.due).filter((time): time is number => time !== undefined && time > now);
    const selectedTopic = modernTopics.find(t => t.id === topic);
    const notice = saveError && <p role="alert" className="study-notice">Your browser could not save this progress. You can keep practicing, but these reviews may be lost when you close the page.</p>;
    return <main className="study modern-workspace">
        {notice}
        {session ? <ModernSession words={session} onClose={() => { setSession(null); setNow(Date.now()); }} onGrade={(id, grade) => { const time = Date.now(); setNow(time); setReviews(previous => ({ ...previous, [id]: scheduleRecall(previous[id], grade, time) })); }} /> : <>
            <header className="modern-hero">
                <div><span className="study-eyebrow">BEYOND THE SYLLABUS · {modernWords.length} WORDS · {modernTopics.length} WORLDS</span><h1>Chinese for what<br />you’re into.</h1><p>Build a robot. Talk about art. Find your <span lang="zh">学习搭子</span>.<br />Useful words for the conversations you actually want to have.</p></div>
                <div className="modern-hero-type" lang="zh" aria-hidden="true">智<span>艺</span>潮</div>
            </header>
            <p className="modern-scope">Optional interest collections with their own review history. Some words overlap HSK; practice here does not change your exam progress or partner check-in totals.</p>
            <div className="modern-topics" role="group" aria-label="Modern Chinese topics">
                <button aria-pressed={topic === 'all'} onClick={() => setTopic('all')}><span aria-hidden="true">∞</span>All interests<small>Mix it up</small></button>
                {modernTopics.map(item => <button key={item.id} aria-pressed={topic === item.id} onClick={() => setTopic(item.id)}><span lang="zh" aria-hidden="true">{item.mark}</span>{item.label}<small>{modernWords.filter(w => w.topic === item.id).length} words</small></button>)}
            </div>
            <section className="study-panel modern-practice" aria-label="Modern practice">
                <div><span className="study-eyebrow">SMALL DOSE. REAL CONVERSATION.</span><h2>{selectedTopic ? selectedTopic.label : 'Follow your curiosity'}</h2><p>{selectedTopic?.description || 'Mix interests, retrieve what you know, then put it into a sentence.'}</p>
                    <p className="study-muted">{Object.keys(reviews).length} / {modernWords.length} introduced · {Object.values(reviews).filter(isRetained).length} retained across days · {due} due in this selection</p>
                </div>
                <div><button className="study-primary" disabled={!queue.length} onClick={() => setSession(buildModernSession(pool, reviews, Date.now()))}>Practice this selection{queue.length ? ` · ${queue.length} words` : ''}</button><p className="study-muted">Due reviews first · up to 10 per session<br />{allowance} of 5 new words left today across all collections</p></div>
                {!queue.length && <p role="status">{!pool.length ? 'No matching words. Clear your search or try another topic.' : allowance === 0 ? 'Today’s new-word allowance is complete. Due reviews will appear here; new words return tomorrow.' : 'You’re up to date for this selection. Try another collection or return for a later recall check.'}{future.length > 0 && ` Next review in this selection: ${new Date(Math.min(...future)).toLocaleString()}.`}</p>}
            </section>
            <div className="study-row modern-search"><label>Find a modern word<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Chinese, pinyin or English" /></label><span role="status">{pool.length} words</span></div>
            <div className="modern-grid">
                {pool.map(word => <article key={word.id} className="modern-word">
                    <div className="study-row"><span className="study-eyebrow">{modernTopics.find(t => t.id === word.topic)?.label}</span><span className="modern-register">{word.register}</span></div>
                    <h2 lang="zh">{word.hanzi}</h2><p className="modern-word-pinyin">{word.pinyin}</p><p>{word.meaning}</p>
                    <details><summary>Example & usage</summary><WordContext word={word} /></details>
                    <small className="modern-word-status">{!reviews[word.id] ? 'New' : isRetained(reviews[word.id]) ? 'Retained across days' : 'Learning'}</small>
                </article>)}
            </div>
            {!pool.length && <p>No matching words. Try a different topic or search.</p>}
            <section className="study-panel modern-challenge"><span className="study-eyebrow">TRY IT WITH YOUR STUDY PARTNER</span><h2>A two-minute conversation</h2><p>{selectedTopic?.challenge || 'Each choose a word from a different collection. Make a sentence connecting them, then ask each other a follow-up question.'}</p><p className="study-muted">Start with simple Chinese. Check the usage notes, especially before using slang with someone you don’t know well.</p></section>
            <footer className="study-panel study-footer"><h2>Words in context</h2><p>Authored examples and learner glosses, with mainland Mandarin usage in mind. Slang varies by community and changes over time. Pinyin uses dictionary tones; 一 and 不 may change tone in speech. This is enrichment, not an official HSK list.</p><details><summary>Usage references · checked 14 December 2026</summary><ul>{modernReferences.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a></li>)}</ul></details><p>Saved on this browser only. Modern vocabulary reviews are separate from HSK study backups.</p></footer>
        </>}
    </main>;
}
