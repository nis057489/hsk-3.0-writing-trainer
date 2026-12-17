import { createContext, useContext } from 'react';

/** Lets a focused session open the app settings while the workspace nav is hidden. */
export const SettingsOpener = createContext<(() => void) | null>(null);
export const useSettingsOpener = () => useContext(SettingsOpener);
