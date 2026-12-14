import { useTranslation } from "react-i18next";
import { Grade } from "../../lib/types";
import type { FontChoice } from "../../lib/preferences";

type CommonWordsChoice = "all" | "top1000" | "top3000" | "top5000" | "bottom1000" | "bottom3000" | "bottom5000";

interface PracticeSettingsProps {
    randomizeNext: boolean;
    setRandomizeNext: (value: boolean) => void;
    orderByFrequency: boolean;
    setOrderByFrequency: (value: boolean) => void;
    reviewGrades: Grade[];
    setReviewGrades: (value: Grade[]) => void;
    includeNewCards: boolean;
    setIncludeNewCards: (value: boolean) => void;
    levels: Array<{ id: string; label: string }>;
    selectedLevels: string[];
    toggleLevel: (id: string) => void;
    commonWords: CommonWordsChoice;
    setCommonWords: (value: CommonWordsChoice) => void;
    posGroups: Array<{ id: string; label: string }>;
    selectedPos: string[];
    togglePos: (id: string) => void;
    advancedPosFilter: boolean;
    setAdvancedPosFilter: (value: boolean) => void;
    tracingMode: boolean;
    setTracingMode: (value: boolean) => void;
    showDetailsDefault: boolean;
    setShowDetailsDefault: (value: boolean) => void;
    promptFont: FontChoice;
    setPromptFont: (value: FontChoice) => void;
    characterMode: 'simplified' | 'traditional';
    setCharacterMode: (value: 'simplified' | 'traditional') => void;
    subsetDrillingEnabled: boolean;
    setSubsetDrillingEnabled: (value: boolean) => void;
    subsetDrillingCount: number;
    setSubsetDrillingCount: (value: number) => void;
    filteredCardsCount: number;
    onPosHelp: () => void;
}

/** Free practice only: which cards to study and how they are shown. App-wide options are in SettingsDrawer. */
export function PracticeSettings(props: PracticeSettingsProps) {
    const { t } = useTranslation();

    const commonOptions: Array<{ value: CommonWordsChoice; label: string }> = [
        { value: "all", label: t("common.all") },
        { value: "top1000", label: t("common.top1000") },
        { value: "top3000", label: t("common.top3000") },
        { value: "top5000", label: t("common.top5000") },
        { value: "bottom1000", label: t("common.bottom1000") },
        { value: "bottom3000", label: t("common.bottom3000") },
        { value: "bottom5000", label: t("common.bottom5000") }
    ];

    const toggleGrade = (g: Grade) => {
        if (props.reviewGrades.includes(g)) {
            props.setReviewGrades(props.reviewGrades.filter(x => x !== g));
        } else {
            props.setReviewGrades([...props.reviewGrades, g]);
        }
    };

    const promptFontOptions: { value: FontChoice; label: string }[] = [
        { value: "handwritten", label: t("options.traceFontHandwritten") },
        { value: "kai", label: t("options.traceFontKai") },
        { value: "yshi", label: t("options.traceFontYShi") },
        { value: "system", label: t("options.traceFontSystem") }
    ];

    return (
        <>
            <div className="filter-section">

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                    <input
                        type="checkbox"
                        checked={props.subsetDrillingEnabled}
                        onChange={(e) => props.setSubsetDrillingEnabled(e.target.checked)}
                    />
                    {t("options.subsetDrilling")}
                </label>

                {props.subsetDrillingEnabled && (
                    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, paddingLeft: 28 }}>
                        <span style={{ color: "var(--muted)" }}>{t("options.subsetDrillingCount")}</span>
                        <input
                            type="number"
                            value={props.subsetDrillingCount}
                            onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value) || 1);
                                props.setSubsetDrillingCount(val);
                            }}
                            min="1"
                            max="999"
                            style={{
                                padding: "8px 10px",
                                borderRadius: 8,
                                border: "1px solid var(--border)",
                                background: "var(--surface)",
                                color: "var(--text)",
                                fontSize: 14
                            }}
                            aria-label={t("options.subsetDrillingCount")}
                        />
                    </label>
                )}
            </div>

            <div className="filter-section">
                <h3>{t("levels.title")}</h3>
                <div className="filter-group" role="list">
                    {props.levels.map(l => (
                        <div
                            key={l.id}
                            role="button"
                            tabIndex={0}
                            aria-pressed={props.selectedLevels.includes(l.id)}
                            className={`filter-chip ${props.selectedLevels.includes(l.id) ? 'active' : ''}`}
                            onClick={() => props.toggleLevel(l.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.toggleLevel(l.id); }}
                        >
                            {l.label}
                        </div>
                    ))}
                </div>
            </div>

            <div className="filter-section">
                <h3>{t("common.title")}</h3>
                <div className="filter-group" role="list">
                    {commonOptions.map(opt => (
                        <div
                            key={opt.value}
                            role="button"
                            tabIndex={0}
                            aria-pressed={props.commonWords === opt.value}
                            className={`filter-chip ${props.commonWords === opt.value ? 'active' : ''}`}
                            onClick={() => props.setCommonWords(opt.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.setCommonWords(opt.value); }}
                        >
                            {opt.label}
                        </div>
                    ))}
                </div>
            </div>

            <div className="filter-section">
                <h3>{t("pos.title")}</h3>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer", marginBottom: 12 }}>
                    <input
                        type="checkbox"
                        checked={props.advancedPosFilter}
                        onChange={(e) => props.setAdvancedPosFilter(e.target.checked)}
                    />
                    {t("options.advancedPosFilter")}
                </label>
                <div className="filter-group" role="list">
                    {props.posGroups.map(p => (
                        <div
                            key={p.id}
                            role="button"
                            tabIndex={0}
                            aria-pressed={props.selectedPos.includes(p.id)}
                            className={`filter-chip ${props.selectedPos.includes(p.id) ? 'active' : ''}`}
                            onClick={() => props.togglePos(p.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.togglePos(p.id); }}
                        >
                            {p.label}
                        </div>
                    ))}
                </div>
                <button className="settings-link" style={{ marginTop: 12 }} onClick={props.onPosHelp}><span>{t("help.posAbbrev")}</span><span aria-hidden="true">→</span></button>
            </div>

            <div className="filter-section">
                <h3>{t("options.reviewGrades")}</h3>
                <div className="filter-group" role="list">
                    <div
                        role="button"
                        tabIndex={0}
                        aria-pressed={props.includeNewCards}
                        className={`filter-chip ${props.includeNewCards ? 'active' : ''}`}
                        onClick={() => props.setIncludeNewCards(!props.includeNewCards)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.setIncludeNewCards(!props.includeNewCards); }}
                    >
                        {t("options.includeNewCards")}
                    </div>
                    {(["again", "hard", "good", "easy"] as Grade[]).map(g => (
                        <div
                            key={g}
                            role="button"
                            tabIndex={0}
                            aria-pressed={props.reviewGrades.includes(g)}
                            className={`filter-chip ${props.reviewGrades.includes(g) ? 'active' : ''}`}
                            onClick={() => toggleGrade(g)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') toggleGrade(g); }}
                        >
                            {t(`toolbar.${g}`)}
                        </div>
                    ))}
                </div>
            </div>

            <div className="filter-section">
                <h3>{t("options.title")}</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={props.randomizeNext}
                            onChange={(e) => props.setRandomizeNext(e.target.checked)}
                        />
                        {t("options.randomizeNext")}
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={props.orderByFrequency}
                            onChange={(e) => props.setOrderByFrequency(e.target.checked)}
                        />
                        {t("options.orderByFrequency")}
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={props.tracingMode}
                            onChange={(e) => props.setTracingMode(e.target.checked)}
                        />
                        {t("options.tracing")}
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={props.showDetailsDefault}
                            onChange={(e) => props.setShowDetailsDefault(e.target.checked)}
                        />
                        {t("options.showDetailsDefault")}
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                        <span style={{ color: "var(--muted)" }}>{t("options.promptFont")}</span>
                        <select
                            value={props.promptFont}
                            onChange={(e) => props.setPromptFont(e.target.value as FontChoice)}
                            style={{
                                padding: "8px 10px",
                                borderRadius: 8,
                                border: "1px solid var(--border)",
                                background: "var(--surface)",
                                color: "var(--text)",
                                fontSize: 14
                            }}
                            aria-label={t("options.promptFont")}
                        >
                            {promptFontOptions.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>
                    </label>

                    <div style={{ display: "flex", gap: 8, background: "var(--surface-strong)", padding: 4, borderRadius: 8, border: "1px solid var(--border)" }}>
                        <button
                            onClick={() => props.setCharacterMode('simplified')}
                            aria-pressed={props.characterMode === 'simplified'}
                            style={{
                                flex: 1,
                                border: "none",
                                background: props.characterMode === 'simplified' ? "var(--surface)" : "transparent",
                                boxShadow: props.characterMode === 'simplified' ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                                borderRadius: 6,
                                padding: "6px 0",
                                fontSize: 13,
                                cursor: "pointer",
                                fontWeight: props.characterMode === 'simplified' ? "bold" : "normal",
                                color: props.characterMode === 'simplified' ? "var(--accent)" : "var(--text)"
                            }}
                        >
                            {t("options.simplified")}
                        </button>
                        <button
                            onClick={() => props.setCharacterMode('traditional')}
                            aria-pressed={props.characterMode === 'traditional'}
                            style={{
                                flex: 1,
                                border: "none",
                                background: props.characterMode === 'traditional' ? "var(--surface)" : "transparent",
                                boxShadow: props.characterMode === 'traditional' ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                                borderRadius: 6,
                                padding: "6px 0",
                                fontSize: 13,
                                cursor: "pointer",
                                fontWeight: props.characterMode === 'traditional' ? "bold" : "normal",
                                color: props.characterMode === 'traditional' ? "var(--accent)" : "var(--text)"
                            }}
                        >
                            {t("options.traditional")}
                        </button>
                    </div>

                </div>
            </div>

            <div style={{ marginTop: 24, fontSize: 13, color: "var(--muted)" }}>
                {t("stats.available", { count: props.filteredCardsCount })}
            </div>
        </>
    );
}
