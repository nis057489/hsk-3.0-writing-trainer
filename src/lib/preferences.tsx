import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ensureI18nLanguageLoaded } from '../i18n';
import { readStorage, writeStorage } from './storage';

export type PadSizeChoice = 'xs' | 'small' | 'medium' | 'large';
export type FontChoice = 'handwritten' | 'kai' | 'yshi' | 'system';
export type GridStyleChoice = 'rice' | 'field' | 'none';
export type BrushType = 'pencil' | 'fountain' | 'brush';

/** Applies to every handwriting pad in the app, not only Free practice. */
export type Handwriting = {
    leftHanded: boolean;
    showHoverIndicator: boolean;
    padSizeChoice: PadSizeChoice;
    traceFont: FontChoice;
    gridStyle: GridStyleChoice;
    gridVerticalShift: boolean;
    brushType: BrushType;
    strokeColor: string;
};
/** An empty language means "not chosen": keep what the browser language detector picked. */
export type GlobalPrefs = Handwriting & { language: string };

// Global and Free practice preferences share one stored object, so existing saves keep working.
const PREFS_KEY = 'prefs.state';

/** Read the stored fields named in `fallback`, keeping only values of the expected type. */
export function readPrefs<T extends object>(fallback: T): T {
    try {
        const parsed = JSON.parse(readStorage(PREFS_KEY) || 'null');
        const clean = { ...fallback } as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') for (const [name, value] of Object.entries(fallback)) {
            const stored = parsed[name];
            if (Array.isArray(value)) {
                if (Array.isArray(stored) && stored.every(v => typeof v === 'string')) clean[name] = stored;
            } else if (typeof stored === typeof value && (typeof stored !== 'number' || Number.isFinite(stored))) clean[name] = stored;
        }
        return clean as T;
    } catch {
        return fallback;
    }
}
/** Write only these fields, leaving the other owner's fields in the shared object untouched. */
export function writePrefs(patch: object) {
    let current: Record<string, unknown> = {};
    try {
        const parsed = JSON.parse(readStorage(PREFS_KEY) || 'null');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) current = parsed;
    } catch { /* Replace an unreadable object. */ }
    writeStorage(PREFS_KEY, JSON.stringify({ ...current, ...patch }));
}

export function normalizeFontChoice(value: unknown): FontChoice {
    if (value === 'handwritten' || value === 'kai' || value === 'yshi' || value === 'system') return value;
    return value === 'cursive' ? 'handwritten' : 'system';
}
function normalizeGridStyle(value: unknown): GridStyleChoice {
    if (value === 'field' || value === 'rice' || value === 'none') return value;
    return value === 'cross' ? 'field' : 'rice';
}
const PAD_SIZES: PadSizeChoice[] = ['xs', 'small', 'medium', 'large'];
const BRUSHES: BrushType[] = ['pencil', 'fountain', 'brush'];

export function loadGlobalPrefs(): GlobalPrefs {
    const raw = readPrefs<GlobalPrefs>({
        language: '', leftHanded: false, showHoverIndicator: false, padSizeChoice: 'small', traceFont: 'system',
        gridStyle: 'rice', gridVerticalShift: false, brushType: 'pencil', strokeColor: '#111',
    });
    return {
        ...raw,
        traceFont: normalizeFontChoice(raw.traceFont),
        gridStyle: normalizeGridStyle(raw.gridStyle),
        padSizeChoice: PAD_SIZES.includes(raw.padSizeChoice) ? raw.padSizeChoice : 'small',
        brushType: BRUSHES.includes(raw.brushType) ? raw.brushType : 'pencil',
    };
}

/** The PracticeArea props that come from the user's handwriting settings. */
export function padProps(h: Handwriting) {
    return {
        padSizeChoice: h.padSizeChoice, showHoverIndicator: h.showHoverIndicator, traceFont: h.traceFont, gridStyle: h.gridStyle,
        gridVerticalShift: h.gridVerticalShift, brushType: h.brushType, strokeColor: h.strokeColor, alignRight: h.leftHanded,
    };
}

type Context = GlobalPrefs & { setPref: <K extends keyof GlobalPrefs>(key: K, value: GlobalPrefs[K]) => void };
const Preferences = createContext<Context | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
    const { i18n } = useTranslation();
    const [prefs, setPrefs] = useState(loadGlobalPrefs);
    useEffect(() => { writePrefs(prefs); }, [prefs]);
    useEffect(() => {
        if (!prefs.language) return;
        let cancelled = false;
        void ensureI18nLanguageLoaded(prefs.language).then(loaded => { if (!cancelled) void i18n.changeLanguage(loaded); });
        return () => { cancelled = true; };
    }, [prefs.language, i18n]);
    const setPref: Context['setPref'] = (key, value) => setPrefs(p => ({ ...p, [key]: value }));
    return <Preferences.Provider value={{ ...prefs, setPref }}>{children}</Preferences.Provider>;
}
export function usePreferences() {
    const value = useContext(Preferences);
    if (!value) throw new Error('PreferencesProvider is missing');
    return value;
}
