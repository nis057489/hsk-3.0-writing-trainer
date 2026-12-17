import { Component, lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AppearanceProvider } from './lib/appearance';
import { PreferencesProvider } from './lib/preferences';
import { SettingsDrawer } from './components/SettingsDrawer';
import { loadVocabulary } from './lib/vocabulary';
import { SettingsOpener } from './lib/settingsOpener';

const Study = lazy(async () => {
    const [{ StudyPlan }, { loadStudyData }] = await Promise.all([import('./components/StudyPlan'), import('./lib/studyData')]);
    const data = await loadStudyData();
    return { default: () => <StudyPlan data={data} /> };
});
const Practice = lazy(async () => {
    const [{ default: FreePractice }, cards] = await Promise.all([import('./FreePractice'), loadVocabulary()]);
    return { default: () => <FreePractice cards={cards} /> };
});
const Modern = lazy(() => import('./components/ModernChinese'));
class WorkspaceBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        return this.state.failed ? <section className="study-panel" role="alert"><h1>This workspace couldn’t load</h1><p>Your saved study progress is still on this device. Reconnect if you’re offline, then reload to try again.</p><button onClick={() => window.location.reload()}>Reload app</button></section> : this.props.children;
    }
}
function Workspace() {
    const [workspace, setWorkspace] = useState<'study' | 'practice' | 'modern'>('study');
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [online, setOnline] = useState(navigator.onLine);
    const [offlineReady, setOfflineReady] = useState(false);
    useEffect(() => {
        const update = () => setOnline(navigator.onLine);
        const ready = () => setOfflineReady(!!navigator.serviceWorker?.controller);
        update(); ready();
        window.addEventListener('online', update); window.addEventListener('offline', update);
        navigator.serviceWorker?.addEventListener('controllerchange', ready);
        return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); navigator.serviceWorker?.removeEventListener('controllerchange', ready); };
    }, []);
    const openSettings = useCallback(() => setSettingsOpen(true), []);
    function navigate(next: typeof workspace) {
        setWorkspace(next);
        document.querySelector('.app')?.scrollTo({ top: 0 });
    }
    return <div className="app app--scroll">
        <a className="skip-link" href="#workspace">Skip to study content</a>
        <nav className="workspace-nav" aria-label="Workspace">
            <a href="#workspace" className="workspace-brand" onClick={() => navigate('study')}>汉 <span>HSK study studio</span></a>
            <div>
                <button aria-pressed={workspace === 'study'} onClick={() => navigate('study')}>Study plan</button>
                <button aria-pressed={workspace === 'practice'} onClick={() => navigate('practice')}>Free practice</button>
                <button aria-pressed={workspace === 'modern'} onClick={() => navigate('modern')}>Modern Chinese</button>
            </div>
            <button className="settings-button" aria-haspopup="dialog" onClick={openSettings}><span aria-hidden="true">⚙</span><span className="settings-label"> Settings</span></button>
        </nav>
        <SettingsDrawer isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <p className="connection-status" role="status">{!online ? 'You’re offline · saved study is available on this device' : offlineReady ? 'Ready for offline study' : import.meta.env.PROD ? 'Preparing offline study…' : 'Local development preview'}</p>
        <div id="workspace" tabIndex={-1}><SettingsOpener.Provider value={openSettings}>
            <WorkspaceBoundary key={workspace}><Suspense fallback={<section className="study-panel" role="status">Loading your {workspace === 'study' ? 'syllabus and study plan' : workspace === 'modern' ? 'modern Chinese collections' : 'writing workspace'}…</section>}>
                {workspace === 'study' ? <Study /> : workspace === 'modern' ? <Modern /> : <Practice />}
            </Suspense></WorkspaceBoundary>
        </SettingsOpener.Provider></div>
    </div>;
}
export default function App() { return <AppearanceProvider><PreferencesProvider><Workspace /></PreferencesProvider></AppearanceProvider>; }
