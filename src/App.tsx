import { Component, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AppearanceProvider } from './lib/appearance';
import { LearnerProvider, loadCurriculum, useLearner } from './lib/store';
import type { Curriculum } from './lib/curriculum';
import type { Step } from './lib/planner';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SessionStarter } from './components/common';
import { Today } from './components/Today';
import { Learn } from './components/Learn';
import { Handwriting } from './components/Handwriting';
import { Progress } from './components/Progress';
import { Session } from './components/Session';
import { CharacterPage } from './components/CharacterPage';

type Section = 'today' | 'learn' | 'handwriting' | 'progress';
const SECTIONS: Array<[Section, string, string]> = [['today', 'Today', '今'], ['learn', 'Learn', '学'], ['handwriting', 'Handwriting', '写'], ['progress', 'Progress', '进']];

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        return this.state.failed ? <section className="panel" role="alert"><h1>Something went wrong</h1><p>Your progress is saved on this device. Reload to continue.</p><button type="button" onClick={() => window.location.reload()}>Reload</button></section> : this.props.children;
    }
}

function Shell() {
    const { cur } = useLearner();
    const [section, setSection] = useState<Section>('today');
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [session, setSession] = useState<{ steps: Step[]; title: string; id: number } | null>(null);
    const [char, setChar] = useState<string | null>(null);
    const [online, setOnline] = useState(navigator.onLine);
    useEffect(() => {
        const update = () => setOnline(navigator.onLine);
        window.addEventListener('online', update); window.addEventListener('offline', update);
        return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
    }, []);
    const start = useCallback((steps: Step[], title: string) => { setSession({ steps, title, id: Date.now() }); window.scrollTo({ top: 0 }); }, []);
    const openChar = useCallback((c: string) => { setChar(c); window.scrollTo({ top: 0 }); }, []);
    const starter = useMemo(() => ({ start, openChar }), [start, openChar]);
    const go = (s: Section) => { setSection(s); setChar(null); window.scrollTo({ top: 0 }); };
    const info = char ? cur.byChar.get(char) : undefined;

    return <SessionStarter.Provider value={starter}>
        <div className={`app${session ? ' focus' : ''}`}>
            <a className="skip-link" href="#main">Skip to content</a>
            {!session && <header className="topbar">
                <span className="brand" aria-hidden="true" lang="zh">汉</span>
                <nav className="sections" aria-label="Sections">{SECTIONS.map(([id, label, mark]) => <button type="button" key={id} aria-current={section === id && !char ? 'page' : undefined} onClick={() => go(id)}><span aria-hidden="true" lang="zh">{mark}</span>{label}</button>)}</nav>
                <button type="button" className="icon settings-button" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)} aria-label="Settings" title="Settings">⚙</button>
            </header>}
            {!online && !session && <p className="offline" role="status">Offline · your progress and downloaded characters still work</p>}
            <SettingsDrawer isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
            <div id="main" tabIndex={-1}>
                <Boundary key={session?.id ?? `${section}:${char ?? ''}`}>
                    {session ? <Session key={session.id} steps={session.steps} title={session.title} onExit={() => { setSession(null); window.scrollTo({ top: 0 }); }} />
                        : info ? <CharacterPage key={info.c} c={info} onClose={() => setChar(null)} />
                            : section === 'today' ? <Today /> : section === 'learn' ? <Learn /> : section === 'handwriting' ? <Handwriting /> : <Progress />}
                </Boundary>
            </div>
        </div>
    </SessionStarter.Provider>;
}

function Loader() {
    const [cur, setCur] = useState<Curriculum | null>(null);
    const [error, setError] = useState('');
    useEffect(() => { loadCurriculum().then(setCur).catch(e => setError(e instanceof Error ? e.message : String(e))); }, []);
    if (error) return <div className="app"><section className="panel" role="alert"><h1>Could not load the characters</h1><p>{error}</p><button type="button" onClick={() => window.location.reload()}>Reload</button></section></div>;
    if (!cur) return <div className="app"><p className="loading" role="status">Loading characters…</p></div>;
    return <LearnerProvider cur={cur}><Shell /></LearnerProvider>;
}

export default function App() { return <AppearanceProvider><Loader /></AppearanceProvider>; }
