import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer } from './Drawer';
import { DrawerHelp } from './drawer/DrawerHelp';
import { DrawerTips } from './drawer/DrawerTips';
import { DrawerLicenses } from './drawer/DrawerLicenses';
import { useAppearance } from '../lib/appearance';
import type { ThemeChoice } from '../lib/appearance';
import { usePreferences } from '../lib/preferences';
import type { BrushType, FontChoice, GridStyleChoice, PadSizeChoice } from '../lib/preferences';
import { setMeaningTranslationsOptIn } from '../lib/meaningTranslations';

const LANGUAGES = [
    ['en', 'English'], ['zh', '中文'], ['zh-Hant', '繁體中文'], ['es', 'Español'], ['fr', 'Français'], ['vi', 'Tiếng Việt'],
    ['fil', 'Filipino'], ['ko', '한국어'], ['ar', 'العربية'], ['ru', 'Русский'], ['tr', 'Türkçe'], ['hi', 'हिन्दी'], ['fa', 'فارسی'],
    ['pt', 'Português'], ['de', 'Deutsch'], ['it', 'Italiano'], ['ja', '日本語'], ['id', 'Bahasa Indonesia'], ['ms', 'Bahasa Melayu'],
    ['th', 'ไทย'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['uk', 'Українська'], ['sv', 'Svenska'], ['he', 'עברית'], ['bn', 'বাংলা'],
    ['ur', 'اردو'], ['ug', 'ئۇيغۇرچە'], ['mn', 'Монгол'], ['bo', 'བོད་ཡིག'],
];
const INKS = [['#161718', 'colors.ink'], ['#A63D40', 'colors.maroon'], ['#2B7A41', 'colors.jade'], ['#446CCF', 'colors.hanBlue']];

type View = 'menu' | 'help' | 'tips' | 'licenses';

/** App-wide settings: appearance, every handwriting pad, and help. Workspace options live in each workspace. */
export function SettingsDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const { t, i18n } = useTranslation();
    const { theme, setTheme } = useAppearance();
    const prefs = usePreferences();
    const [view, setView] = useState<View>('menu');
    const close = () => { onClose(); setView('menu'); };
    const titles: Record<View, string> = { menu: t('settings.title'), help: t('app.strokeGuide'), tips: t('app.deviceTips'), licenses: t('app.licenses') };
    const select = <T extends string>(label: string, value: T, set: (v: T) => void, options: [T, string][]) =>
        <label className="settings-field"><span>{label}</span>
            <select value={value} onChange={e => set(e.target.value as T)}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
        </label>;
    const check = (label: string, checked: boolean, set: (v: boolean) => void) =>
        <label className="settings-check"><input type="checkbox" checked={checked} onChange={e => set(e.target.checked)} />{label}</label>;
    const fonts: [FontChoice, string][] = [['handwritten', t('options.traceFontHandwritten')], ['kai', t('options.traceFontKai')], ['yshi', t('options.traceFontYShi')], ['system', t('options.traceFontSystem')]];

    return <Drawer isOpen={isOpen} onClose={close} title={titles[view]}>
        {view === 'help' && <DrawerHelp onBack={() => setView('menu')} />}
        {view === 'tips' && <DrawerTips onBack={() => setView('menu')} />}
        {view === 'licenses' && <DrawerLicenses onBack={() => setView('menu')} />}
        {view === 'menu' && <>
            <section className="filter-section settings-section">
                <h3>{t('settings.appearance')}</h3>
                {select(t('options.theme'), theme, setTheme, [['system', t('options.themeSystem')], ['light', t('options.themeLight')], ['dark', t('options.themeDark')], ['contrast', t('options.themeContrast')]] as [ThemeChoice, string][])}
                {select(t('options.language'), prefs.language || i18n.resolvedLanguage || 'en', (v: string) => {
                    // Only download optional meaning translations after the user explicitly chooses a language.
                    setMeaningTranslationsOptIn();
                    prefs.setPref('language', v);
                }, LANGUAGES as [string, string][])}
                <p className="settings-note">{t('settings.languageNote')}</p>
            </section>
            <section className="filter-section settings-section">
                <h3>{t('settings.handwriting')}</h3>
                <p className="settings-note">{t('settings.handwritingNote')}</p>
                {select(t('options.brushType'), prefs.brushType, v => prefs.setPref('brushType', v), [['pencil', t('options.brushPencil')], ['fountain', t('options.brushFountain')], ['brush', t('options.brushCalligraphy')]] as [BrushType, string][])}
                <div className="settings-field"><span>{t('options.strokeColor')}</span>
                    <div className="settings-inks">
                        {INKS.map(([color, key]) => <button key={color} className="settings-ink" style={{ backgroundColor: color }} aria-pressed={prefs.strokeColor === color} aria-label={t(key)} title={t(key)} onClick={() => prefs.setPref('strokeColor', color)} />)}
                        <label className="settings-ink settings-ink-custom" title={t('colors.custom')}><span className="sr-only">{t('colors.custom')}</span><input type="color" value={prefs.strokeColor} onChange={e => prefs.setPref('strokeColor', e.target.value)} /></label>
                    </div>
                </div>
                {select(t('options.padSize'), prefs.padSizeChoice, v => prefs.setPref('padSizeChoice', v), [['xs', t('options.padSizeXs')], ['small', t('options.padSizeSmall')], ['medium', t('options.padSizeMedium')], ['large', t('options.padSizeLarge')]] as [PadSizeChoice, string][])}
                {select(t('options.traceFont'), prefs.traceFont, v => prefs.setPref('traceFont', v), fonts)}
                {select(t('options.gridStyle'), prefs.gridStyle, v => prefs.setPref('gridStyle', v), [['rice', t('options.gridStyleRice')], ['field', t('options.gridStyleField')], ['none', t('options.gridStyleNone')]] as [GridStyleChoice, string][])}
                {check(t('options.gridVerticalShift'), prefs.gridVerticalShift, v => prefs.setPref('gridVerticalShift', v))}
                {check(t('options.hoverIndicator'), prefs.showHoverIndicator, v => prefs.setPref('showHoverIndicator', v))}
                {check(t('layout.leftHanded'), prefs.leftHanded, v => prefs.setPref('leftHanded', v))}
            </section>
            <section className="filter-section settings-section">
                <h3>{t('help.title')}</h3>
                <button className="settings-link" onClick={() => setView('help')}><span>{t('help.stroke')}</span><span aria-hidden="true">→</span></button>
                <button className="settings-link" onClick={() => setView('tips')}><span>{t('help.tips')}</span><span aria-hidden="true">→</span></button>
                <button className="settings-link" onClick={() => setView('licenses')}><span>{t('app.licenses')}</span><span aria-hidden="true">→</span></button>
            </section>
        </>}
    </Drawer>;
}
