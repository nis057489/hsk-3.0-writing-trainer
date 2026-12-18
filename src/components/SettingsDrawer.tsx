import { useState } from 'react';
import { Drawer } from './Drawer';
import { useAppearance } from '../lib/appearance';
import type { ThemeChoice } from '../lib/appearance';
import { useLearner } from '../lib/store';
import { LEVELS, levelLabel } from '../lib/curriculum';
import type { Level } from '../lib/curriculum';
import { MINUTES } from '../lib/learner';
import type { Minutes, Settings } from '../lib/learner';

const base = import.meta.env.BASE_URL;
export function SettingsDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const { theme, setTheme } = useAppearance();
    const { state, update } = useLearner();
    const [view, setView] = useState<'menu' | 'help' | 'credits'>('menu');
    const set = (patch: Partial<Settings>) => update(s => ({ ...s, settings: { ...s.settings, ...patch } }));
    const close = () => { onClose(); setView('menu'); };
    return <Drawer isOpen={isOpen} onClose={close} title={view === 'help' ? 'How it works' : view === 'credits' ? 'Credits and licences' : 'Settings'}>
        {view === 'menu' ? <div className="settings">
            <label className="field">Goal<select value={state.settings.level} onChange={e => set({ level: Number(e.target.value) as Level })}>{LEVELS.map(l => <option key={l} value={l}>{levelLabel(l)} (includes all lower levels)</option>)}</select></label>
            <label className="field">Daily time<select value={state.settings.minutes} onChange={e => set({ minutes: Number(e.target.value) as Minutes })}>{MINUTES.map(m => <option key={m} value={m}>{m} minutes</option>)}</select></label>
            <label className="check"><input type="checkbox" checked={state.settings.writeAll} onChange={e => set({ writeAll: e.target.checked })} /> Also learn to write reading-only characters</label>
            <p className="note">The syllabus requires handwriting only for its handwriting list. Other characters are taught for reading.</p>
            <label className="field">Writing grid<select value={state.settings.grid} onChange={e => set({ grid: e.target.value as 'mi' | 'tian' })}><option value="mi">米字格 (with diagonals)</option><option value="tian">田字格 (cross only)</option></select></label>
            <label className="check"><input type="checkbox" checked={state.settings.fonts} onChange={e => set({ fonts: e.target.checked })} /> Vary fonts in reviews of known characters</label>
            <label className="field">Theme<select value={theme} onChange={e => setTheme(e.target.value as ThemeChoice)}><option value="system">Match device</option><option value="light">Light</option><option value="dark">Dark</option><option value="contrast">High contrast</option></select></label>
            <button type="button" className="menu-link" onClick={() => setView('help')}>How it works <span aria-hidden="true">›</span></button>
            <button type="button" className="menu-link" onClick={() => setView('credits')}>Credits and licences <span aria-hidden="true">›</span></button>
        </div> : <div className="drawer-text">
            <button type="button" className="link" onClick={() => setView('menu')}>← Settings</button>
            {view === 'help' ? <>
                <h3>Teach first, then test</h3>
                <p>A new character is introduced (meaning, sound, parts, words), its stroke order is shown, and then you write it with less and less help: guided tracing, tracing, copying, and finally from memory. If you trace accurately, guided steps are skipped. If you already know a character, say so and you will be checked instead.</p>
                <h3>Separate skills</h3>
                <p>Recognition, pronunciation, handwriting and words each have their own review schedule (FSRS). A forgotten item returns within minutes; one you recall returns after a growing interval. Tracing never counts as handwriting; only writing from memory on a later day does.</p>
                <h3>Writing</h3>
                <p>Write with a finger, mouse or stylus. Each stroke is checked for order, direction and position with tolerance for natural handwriting. A wrong stroke gets a specific correction; the dot and arrow show where to start.</p>
                <h3>Daily practice</h3>
                <p>Pick 10, 20, 30 or 45 minutes. Today’s practice puts due reviews first, then repairs weak characters, then teaches new ones. If reviews pile up or accuracy drops, fewer new characters are added.</p>
            </> : <>
                <h3>Official syllabus</h3>
                <p>Levels, character lists and vocabulary come from the HSK 考试大纲 (2025, effective July 2026) supplied with this project. The 2021 proposed standard and HSK 2.0 levels in the legacy word list are not used.</p>
                <h3>Hanzi Writer</h3>
                <p>Stroke animation and quizzes by Hanzi Writer, © David Chanin, MIT License.</p>
                <h3>Stroke data</h3>
                <p>hanzi-writer-data, derived from Make Me a Hanzi graphics, derived from Arphic PL KaitiM GB and Arphic PL UKai. <a href={`${base}licenses/ARPHICPL.TXT`} target="_blank" rel="noreferrer">Arphic Public License</a>.</p>
                <h3>Character decomposition</h3>
                <p>Make Me a Hanzi dictionary data (derived from Unihan and CJKlib), <a href={`${base}licenses/LGPL-3.0.txt`} target="_blank" rel="noreferrer">GNU LGPL v3</a> (with the <a href={`${base}licenses/GPL-3.0.txt`} target="_blank" rel="noreferrer">GNU GPL v3</a>); <a href={`${base}licenses/makemeahanzi-COPYING.txt`} target="_blank" rel="noreferrer">notice</a>. Unmodified source: data-sources/makemeahanzi in this project’s repository.</p>
                <h3>Word glosses</h3>
                <p>complete-hsk-vocabulary by drkameleon, with English meanings from CC-CEDICT (CC BY-SA 4.0), plus learner glosses written for this project.</p>
                <h3>Fonts</h3>
                <p>Ma Shan Zheng (SIL Open Font License 1.1) and YShi-Written by Steve-Yuu, used for recognition practice in varied styles.</p>
                <h3>This app</h3>
                <p>© 2025 The HSK Writing Trainer Authors and Yanis Zafirópulos. MIT License.</p>
            </>}
        </div>}
    </Drawer>;
}
