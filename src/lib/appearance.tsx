import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { readStorage, writeStorage } from './storage';
export type ThemeChoice = 'system' | 'light' | 'dark' | 'contrast';
const Appearance = createContext<{ theme: ThemeChoice; setTheme: (theme: ThemeChoice) => void } | null>(null);
export function AppearanceProvider({ children }: { children: ReactNode }) {
    const [theme, setTheme] = useState<ThemeChoice>(() => {
        const stored = readStorage('theme');
        return stored === 'light' || stored === 'dark' || stored === 'contrast' ? stored : 'system';
    });
    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const apply = () => { document.body.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme; };
        apply(); writeStorage('theme', theme);
        media.addEventListener('change', apply);
        return () => media.removeEventListener('change', apply);
    }, [theme]);
    return <Appearance.Provider value={{ theme, setTheme }}>{children}</Appearance.Provider>;
}
export function useAppearance() {
    const value = useContext(Appearance);
    if (!value) throw new Error('AppearanceProvider is missing');
    return value;
}
