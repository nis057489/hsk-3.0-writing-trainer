import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { normalizeFontChoice, padProps, readPrefs, usePreferences, writePrefs } from "./lib/preferences";
import type { FontChoice } from "./lib/preferences";
import { Flashcard } from "./components/Flashcard";
import { Toolbar } from "./components/Toolbar";
import { Drawer } from "./components/Drawer";
import { PracticeArea } from "./components/PracticeArea";
import { PracticeSettings } from "./components/drawer/PracticeSettings";
import { DrawerPosHelp } from "./components/drawer/DrawerPosHelp";

import frequencyTop from "./data/frequencyTop.json";
import { Card, CardState, Grade } from "./lib/types";
import { ensureState, loadProgress, nextState, saveProgress } from "./lib/scheduler";

// Map detailed POS codes to simple categories (module-level to avoid recreating each render)
const POS_MAPPING: Record<string, string[]> = {
    "n": ["n", "ng", "nr", "ns", "nt", "nx", "nz"],
    "v": ["v", "vd", "vg", "vn"],
    "a": ["a", "ad", "ag", "an", "b"],
    "d": ["d", "dg"],
    "r": ["r", "rg"],
    "c": ["c"],
    "i": ["i", "j"],
    "l": ["l"],
    "m": ["m", "mg"],
    "t": ["t", "tg"],
    "e": ["e"],
    "f": ["f"],
    "g": ["g"],
    "h": ["h"],
    "k": ["k"],
    "o": ["o"],
    "p": ["p"],
    "q": ["q"],
    "s": ["s"],
    "u": ["u"],
    "w": ["w"],
    "x": ["x"],
    "y": ["y"],
    "z": ["z"],
};

// Reverse mapping for simple POS mode.
// Example: "nz" -> "n" so we can compute availability in one pass.
const DETAILED_TO_SIMPLE_POS: Record<string, string> = (() => {
    const out: Record<string, string> = {};
    for (const simple of Object.keys(POS_MAPPING)) {
        for (const detailed of POS_MAPPING[simple] ?? []) {
            out[detailed] = simple;
        }
    }
    return out;
})();



type CommonWordsChoice = "all" | "top1000" | "top3000" | "top5000" | "bottom1000" | "bottom3000" | "bottom5000";

/** Free practice's own options; handwriting and language are app-wide (lib/preferences). */
type Prefs = {
    selectedLevels: string[];
    selectedPos: string[];
    commonWords: CommonWordsChoice;
    characterMode: 'simplified' | 'traditional';
    tracingMode: boolean;
    mode: 'flashcard' | 'sentence';
    randomizeNext: boolean;
    orderByFrequency: boolean;
    reviewGrades: Grade[];
    includeNewCards: boolean;
    showDetailsDefault: boolean;
    promptFont: FontChoice;
    advancedPosFilter: boolean;
    subsetDrillingEnabled: boolean;
    subsetDrillingCount: number;
};

const PREF_DEFAULTS: Prefs = {
    selectedLevels: ["new-1"],
    selectedPos: [],
    commonWords: "all",
    characterMode: 'simplified',
    tracingMode: false,
    mode: 'flashcard',
    randomizeNext: false,
    orderByFrequency: false,
    reviewGrades: [],
    includeNewCards: false,
    showDetailsDefault: false,
    promptFont: "system",
    advancedPosFilter: false,
    subsetDrillingEnabled: false,
    subsetDrillingCount: 20
};

function pickDue(cards: Card[], progressMap: Record<string, any>) {
    const now = Date.now();
    const due = cards.filter(c => ensureState(c.id, progressMap).due <= now);
    return due.length ? due : cards;
}

function applyReviewFilter(
    cards: Card[],
    progressMap: Record<string, CardState>,
    reviewGradesSet: Set<Grade>,
    includeNewCards: boolean
): Card[] {
    const out: Card[] = [];
    for (const card of cards) {
        const state = ensureState(card.id, progressMap);
        const isNew = !state.lastGrade;
        const matches =
            (includeNewCards && isNew) ||
            (!!state.lastGrade && reviewGradesSet.has(state.lastGrade));
        if (matches) out.push(card);
    }
    return out;
}

function shuffleInPlace<T>(arr: T[]) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
}


export default function FreePractice({ cards: allCards }: { cards: Card[] }) {
    const { t } = useTranslation();
    const handwriting = usePreferences();

    // Optional, data-driven performance logging. Enable via ?perf=1.
    // This is intentionally off by default to avoid adding background work.
    useEffect(() => {
        const enabled = (() => {
            try {
                const params = new URLSearchParams(window.location.search);
                return params.get("perf") === "1";
            } catch {
                return false;
            }
        })();
        if (!enabled) return;

        let longTaskCount = 0;
        let observer: PerformanceObserver | null = null;

        if (typeof PerformanceObserver !== "undefined") {
            try {
                observer = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        // longtask duration is in ms
                        if (entry.duration >= 50) longTaskCount++;
                    }
                });
                // @ts-ignore - longtask is supported in most modern browsers; harmless if unsupported.
                observer.observe({ entryTypes: ["longtask"] });
            } catch {
                observer = null;
            }
        }

        const id = window.setInterval(() => {
            // Keep the output tiny so it doesn't flood logs.
            // If this stays non-zero while idle, we still have background work.
            // eslint-disable-next-line no-console
            console.log(`[perf] longtasks>=50ms in last 5s: ${longTaskCount}`);
            longTaskCount = 0;
        }, 5000);

        // eslint-disable-next-line no-console
        console.log("[perf] enabled (?perf=1)");

        return () => {
            window.clearInterval(id);
            observer?.disconnect();
        };
    }, []);

    // Read prefs once (localStorage is synchronous and expensive if done every render).
    const [storedPrefs] = useState<Prefs>(() => {
        const raw = readPrefs<Prefs>(PREF_DEFAULTS);
        return { ...raw, promptFont: normalizeFontChoice(raw.promptFont) };
    });

    // Keep progress in a ref to avoid forcing global re-renders on each grade.
    // We only trigger recomputation when a UI feature actually depends on progress.
    const [initialProgress] = useState(loadProgress);
    const progressRef = useRef<Record<string, CardState>>(initialProgress);

    // Debounce progress persistence to avoid repeatedly JSON-stringifying a large map.
    const saveProgressTimeoutRef = useRef<number | null>(null);

    const flushProgressSave = useCallback(() => {
        if (saveProgressTimeoutRef.current != null) {
            window.clearTimeout(saveProgressTimeoutRef.current);
            saveProgressTimeoutRef.current = null;
        }
        try {
            saveProgress(progressRef.current);
        } catch {
            // ignore storage errors
        }
    }, []);

    const scheduleProgressSave = useCallback((delayMs = 300) => {
        if (saveProgressTimeoutRef.current != null) {
            window.clearTimeout(saveProgressTimeoutRef.current);
        }
        saveProgressTimeoutRef.current = window.setTimeout(() => {
            saveProgressTimeoutRef.current = null;
            try {
                saveProgress(progressRef.current);
            } catch {
                // ignore storage errors
            }
        }, delayMs);
    }, []);

    useEffect(() => {
        const onVisibility = () => {
            if (document.visibilityState === "hidden") flushProgressSave();
        };
        const onPageHide = () => flushProgressSave();

        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", onPageHide);

        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", onPageHide);
            flushProgressSave();
        };
    }, [flushProgressSave]);

    // Filters
    const [selectedLevels, setSelectedLevels] = useState<string[]>(storedPrefs.selectedLevels || ["new-1"]);
    const [selectedPos, setSelectedPos] = useState<string[]>(storedPrefs.selectedPos || []);
    const [commonWords, setCommonWords] = useState<CommonWordsChoice>(storedPrefs.commonWords || "all");
    const [advancedPosFilter, setAdvancedPosFilter] = useState<boolean>(storedPrefs.advancedPosFilter ?? false);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [characterMode, setCharacterMode] = useState<'simplified' | 'traditional'>(storedPrefs.characterMode || 'simplified');
    const [drawerView, setDrawerView] = useState<'menu' | 'pos-help'>('menu');

    // Flashcard filtering by last review result (Anki-like grades)
    const [reviewGrades, setReviewGrades] = useState<Grade[]>(storedPrefs.reviewGrades || []);
    const [includeNewCards, setIncludeNewCards] = useState<boolean>(storedPrefs.includeNewCards ?? false);
    const [orderByFrequency, setOrderByFrequency] = useState<boolean>(storedPrefs.orderByFrequency ?? false);

    const reviewFilteringActive = reviewGrades.length > 0;

    const selectedLevelsSet = useMemo(() => new Set(selectedLevels), [selectedLevels]);
    const selectedPosSet = useMemo(() => new Set(selectedPos), [selectedPos]);
    const reviewGradesSet = useMemo(() => new Set(reviewGrades), [reviewGrades]);

    const commonWordsIdSet = useMemo(() => {
        if (commonWords === "all") return null;
        const list =
            commonWords === "top1000"
                ? (frequencyTop as any).top1000
                : commonWords === "top3000"
                    ? (frequencyTop as any).top3000
                    : commonWords === "top5000"
                        ? (frequencyTop as any).top5000
                        : commonWords === "bottom1000"
                            ? (frequencyTop as any).bottom1000
                            : commonWords === "bottom3000"
                                ? (frequencyTop as any).bottom3000
                                : (frequencyTop as any).bottom5000;
        return new Set<string>(Array.isArray(list) ? list : []);
    }, [commonWords]);

    const levelFilteredCards = useMemo(() => {
        if (selectedLevels.length === 0) return allCards;
        return allCards.filter((card) =>
            !!card.level && card.level.some((l) => selectedLevelsSet.has(l))
        );
    }, [selectedLevels.length, selectedLevelsSet]);

    const commonFilteredCards = useMemo(() => {
        if (!commonWordsIdSet) return levelFilteredCards;
        return levelFilteredCards.filter((card) => commonWordsIdSet.has(card.id));
    }, [levelFilteredCards, commonWordsIdSet]);

    // In simple POS mode, build a set of allowed detailed tags (union of the selected categories).
    const allowedDetailedPosSet = useMemo(() => {
        if (selectedPos.length === 0) return null;
        if (advancedPosFilter) return null;
        const set = new Set<string>();
        for (const simple of selectedPos) {
            const mapped = POS_MAPPING[simple] || [simple];
            for (const detailed of mapped) set.add(detailed);
        }
        return set;
    }, [selectedPos, advancedPosFilter]);

    // Filtered pool
    // Base filtered pool (level + POS only). Review-grade filtering is applied when
    // (re)building the session queue to avoid re-filtering the whole pool on every grade.
    const baseFilteredCards = useMemo(() => {
        return commonFilteredCards.filter((card) => {
            let posMatch = true;
            if (selectedPos.length > 0 && card.pos) {
                if (advancedPosFilter) {
                    posMatch = card.pos.some((p) => selectedPosSet.has(p));
                } else if (allowedDetailedPosSet) {
                    posMatch = card.pos.some((p) => allowedDetailedPosSet.has(p));
                }
            }
            return posMatch;
        });
    }, [
        commonFilteredCards,
        selectedPos.length,
        advancedPosFilter,
        selectedPosSet,
        allowedDetailedPosSet
    ]);

    const levels = useMemo(() => ([
        { id: "radical", label: t("levels.radical") },
        { id: "new-1", label: t("levels.hsk1") },
        { id: "new-2", label: t("levels.hsk2") },
        { id: "new-3", label: t("levels.hsk3") },
        { id: "new-4", label: t("levels.hsk4") },
        { id: "new-5", label: t("levels.hsk5") },
        { id: "new-6", label: t("levels.hsk6") },
        { id: "new-7+", label: t("levels.hsk7") }
    ]), [t]);

    const simplePosGroups = useMemo(() => ([
        { id: "n", label: t("pos.n") },
        { id: "v", label: t("pos.v") },
        { id: "a", label: t("pos.a") },
        { id: "d", label: t("pos.d") },
        { id: "r", label: t("pos.r") },
        { id: "c", label: t("pos.c") },
        { id: "i", label: t("pos.i") },
        { id: "l", label: t("pos.l") },
        { id: "m", label: t("pos.m") },
        { id: "t", label: t("pos.t") },
        { id: "p", label: t("pos.p") },
        { id: "q", label: t("pos.q") },
        { id: "e", label: t("pos.e") },
        { id: "u", label: t("pos.u") },
        { id: "y", label: t("pos.y") }
    ]), [t]);

    const advancedPosGroups = useMemo(() => ([
        { id: "a", label: t("pos.a") },
        { id: "ad", label: t("pos.ad") },
        { id: "ag", label: t("pos.ag") },
        { id: "an", label: t("pos.an") },
        { id: "b", label: t("pos.b") },
        { id: "c", label: t("pos.c") },
        { id: "d", label: t("pos.d") },
        { id: "dg", label: t("pos.dg") },
        { id: "e", label: t("pos.e") },
        { id: "f", label: t("pos.f") },
        { id: "g", label: t("pos.g") },
        { id: "h", label: t("pos.h") },
        { id: "i", label: t("pos.i") },
        { id: "j", label: t("pos.j") },
        { id: "k", label: t("pos.k") },
        { id: "l", label: t("pos.l") },
        { id: "m", label: t("pos.m") },
        { id: "mg", label: t("pos.mg") },
        { id: "n", label: t("pos.n") },
        { id: "ng", label: t("pos.ng") },
        { id: "nr", label: t("pos.nr") },
        { id: "ns", label: t("pos.ns") },
        { id: "nt", label: t("pos.nt") },
        { id: "nx", label: t("pos.nx") },
        { id: "nz", label: t("pos.nz") },
        { id: "o", label: t("pos.o") },
        { id: "p", label: t("pos.p") },
        { id: "q", label: t("pos.q") },
        { id: "r", label: t("pos.r") },
        { id: "rg", label: t("pos.rg") },
        { id: "s", label: t("pos.s") },
        { id: "t", label: t("pos.t") },
        { id: "tg", label: t("pos.tg") },
        { id: "u", label: t("pos.u") },
        { id: "v", label: t("pos.v") },
        { id: "vd", label: t("pos.vd") },
        { id: "vg", label: t("pos.vg") },
        { id: "vn", label: t("pos.vn") },
        { id: "w", label: t("pos.w") },
        { id: "x", label: t("pos.x") },
        { id: "y", label: t("pos.y") },
        { id: "z", label: t("pos.z") }
    ]), [t]);

    // Filter POS groups to only show categories with available cards
    // (one pass over levelFilteredCards instead of nested some() loops)
    const availablePosSet = useMemo(() => {
        const set = new Set<string>();
        for (const card of commonFilteredCards) {
            if (!card.pos) continue;
            for (const tag of card.pos) {
                if (advancedPosFilter) {
                    set.add(tag);
                } else {
                    set.add(DETAILED_TO_SIMPLE_POS[tag] || tag);
                }
            }
        }
        return set;
    }, [commonFilteredCards, advancedPosFilter]);

    const posGroups = useMemo(() => {
        const groups = advancedPosFilter ? advancedPosGroups : simplePosGroups;
        return groups.filter((g: { id: string }) => availablePosSet.has(g.id));
    }, [advancedPosFilter, advancedPosGroups, simplePosGroups, availablePosSet]);

    const [queue, setQueue] = useState<Card[]>([]);
    const [idx, setIdx] = useState(0);
    const [tracingMode, setTracingMode] = useState(storedPrefs.tracingMode ?? false);
    const [mode, setMode] = useState<'flashcard' | 'sentence'>(storedPrefs.mode || 'flashcard');
    const [randomizeNext, setRandomizeNext] = useState<boolean>(storedPrefs.randomizeNext ?? false);
    const [sentenceText, setSentenceText] = useState("");
    const [showDetailsDefault, setShowDetailsDefault] = useState<boolean>(storedPrefs.showDetailsDefault ?? false);
    const [promptFont, setPromptFont] = useState<FontChoice>(storedPrefs.promptFont);
    const [subsetDrillingEnabled, setSubsetDrillingEnabled] = useState<boolean>(storedPrefs.subsetDrillingEnabled ?? false);
    const [subsetDrillingCount, setSubsetDrillingCount] = useState<number>(storedPrefs.subsetDrillingCount ?? 20);
    const [reveal, setReveal] = useState(showDetailsDefault);

    // Only compute the count when the drawer is open (it can require scanning the pool).
    const filteredCardsCount = useMemo(() => {
        if (!isDrawerOpen || drawerView !== 'menu') return 0;
        const progressMap = progressRef.current;
        if (!reviewFilteringActive) return baseFilteredCards.length;
        return applyReviewFilter(baseFilteredCards, progressMap, reviewGradesSet, includeNewCards).length;
    }, [isDrawerOpen, drawerView, baseFilteredCards, reviewFilteringActive, reviewGradesSet, includeNewCards]);

    // Initialize queue when filters change
    useEffect(() => {
        const progressMap = progressRef.current;
        const pool = reviewFilteringActive
            ? applyReviewFilter(baseFilteredCards, progressMap, reviewGradesSet, includeNewCards)
            : baseFilteredCards;

        const sortedPool = orderByFrequency
            ? pool.slice().sort((a, b) => {
                const aIsRadical = (a.level ?? []).includes("radical");
                const bIsRadical = (b.level ?? []).includes("radical");
                if (aIsRadical !== bIsRadical) return aIsRadical ? 1 : -1;
                return (a.frequency ?? Number.POSITIVE_INFINITY) - (b.frequency ?? Number.POSITIVE_INFINITY);
            })
            : pool;

        const picked = pickDue(sortedPool, progressMap);
        let finalQueue = picked;

        // If subset drilling is enabled, select a random subset and repeat it indefinitely
        if (subsetDrillingEnabled && picked.length > 0) {
            const subsetSize = Math.min(subsetDrillingCount, picked.length);
            const shuffled = picked.slice();
            shuffleInPlace(shuffled);
            finalQueue = shuffled.slice(0, subsetSize);
        }

        setQueue(finalQueue);
        setIdx(0);
        setReveal(showDetailsDefault);
    }, [baseFilteredCards, reviewFilteringActive, reviewGradesSet, includeNewCards, orderByFrequency, showDetailsDefault, subsetDrillingEnabled, subsetDrillingCount]);

    // If the session queue is exhausted, refill it from the currently filtered pool.
    // This keeps the behavior Anki-like within a session, while still allowing continued practice.
    // In subset drilling mode, refill with a new random subset.
    useEffect(() => {
        if (mode !== 'flashcard') return;
        if (queue.length !== 0) return;
        if (baseFilteredCards.length === 0) return;

        const progressMap = progressRef.current;
        const pool = reviewFilteringActive
            ? applyReviewFilter(baseFilteredCards, progressMap, reviewGradesSet, includeNewCards)
            : baseFilteredCards;
        if (pool.length === 0) return;

        const sortedPool = orderByFrequency
            ? pool.slice().sort((a, b) => {
                const aIsRadical = (a.level ?? []).includes("radical");
                const bIsRadical = (b.level ?? []).includes("radical");
                if (aIsRadical !== bIsRadical) return aIsRadical ? 1 : -1;
                return (a.frequency ?? Number.POSITIVE_INFINITY) - (b.frequency ?? Number.POSITIVE_INFINITY);
            })
            : pool;

        const picked = pickDue(sortedPool, progressMap);
        let finalQueue = picked;

        // If subset drilling is enabled, create a new random subset
        if (subsetDrillingEnabled && picked.length > 0) {
            const subsetSize = Math.min(subsetDrillingCount, picked.length);
            const shuffled = picked.slice();
            shuffleInPlace(shuffled);
            finalQueue = shuffled.slice(0, subsetSize);
        }

        setQueue(finalQueue);
        setIdx(0);
        setReveal(showDetailsDefault);
    }, [mode, queue.length, baseFilteredCards, reviewFilteringActive, reviewGradesSet, includeNewCards, orderByFrequency, showDetailsDefault, subsetDrillingEnabled, subsetDrillingCount]);

    useEffect(() => {
        setReveal(showDetailsDefault);
    }, [showDetailsDefault]);

    // Persist Free practice's own preferences (the shared object also holds app-wide ones).
    useEffect(() => {
        const payload: Prefs = {
            selectedLevels,
            selectedPos,
            commonWords,
            characterMode,
            tracingMode,
            mode,
            randomizeNext,
            orderByFrequency,
            reviewGrades,
            includeNewCards,
            showDetailsDefault,
            promptFont,
            advancedPosFilter,
            subsetDrillingEnabled,
            subsetDrillingCount
        };
        writePrefs(payload);
    }, [selectedLevels, selectedPos, commonWords, characterMode, tracingMode, mode, randomizeNext, orderByFrequency, reviewGrades, includeNewCards, showDetailsDefault, promptFont, advancedPosFilter, subsetDrillingEnabled, subsetDrillingCount]);

    const handwritingProps = padProps(handwriting);
    const card = queue[idx % Math.max(queue.length, 1)];
    const remaining = queue.length;
    const displayHanzi = card ? (characterMode === 'traditional' ? (card.traditional || card.hanzi) : card.hanzi) : "";

    const pickRandomIndex = (len: number, avoid: number) => {
        if (len <= 1) return 0;
        const base = Math.floor(Math.random() * len);
        return base === avoid ? (base + 1) % len : base;
    };

    const advance = useCallback(() => {
        setReveal(showDetailsDefault);
        setIdx((i: number) => (i + 1) % queue.length);
    }, [queue.length, showDetailsDefault]);

    const advanceRandom = useCallback(() => {
        setReveal(showDetailsDefault);
        setIdx((i: number) => pickRandomIndex(queue.length, i % Math.max(queue.length, 1)));
    }, [queue.length, showDetailsDefault]);

    const advanceNext = useCallback(() => {
        if (randomizeNext) {
            advanceRandom();
        } else {
            advance();
        }
    }, [randomizeNext, advanceRandom, advance]);

    const grade = useCallback((g: Grade) => {
        if (!card) return;

        const cur = ensureState(card.id, progressRef.current);
        const updated = nextState(cur, g, Date.now(), { practicedWriting: !tracingMode });

        // Mutate the progress map in-place to avoid allocating/copying on every grade.
        const map = progressRef.current;
        map[card.id] = updated;
        scheduleProgressSave();

        setReveal(showDetailsDefault);

        // In review-filter mode, if this grade no longer matches the filter,
        // drop the card from the session queue without re-filtering the whole pool.
        if (reviewFilteringActive && !reviewGradesSet.has(g)) {
            setQueue((q: Card[]) => {
                if (q.length === 0) return q;
                const currentIndex = idx % q.length;
                const copy = q.slice();
                copy.splice(currentIndex, 1);

                if (copy.length === 0) {
                    setIdx(0);
                } else if (randomizeNext) {
                    setIdx(() => pickRandomIndex(copy.length, Math.min(currentIndex, copy.length - 1)));
                } else {
                    setIdx(() => Math.min(currentIndex, copy.length - 1));
                }

                return copy;
            });
            return;
        }

        if (g === "again") {
            setQueue((q: Card[]) => {
                if (q.length <= 1) {
                    setIdx(0);
                    return q;
                }

                const currentIndex = idx % q.length;
                const copy = q.slice();
                const [removed] = copy.splice(currentIndex, 1);
                const insertAt = Math.min(copy.length, currentIndex + 3);
                copy.splice(insertAt, 0, removed);

                if (randomizeNext) {
                    setIdx(() => pickRandomIndex(copy.length, Math.min(currentIndex, copy.length - 1)));
                } else {
                    // Keep the next card in the same visual position.
                    setIdx(() => Math.min(currentIndex, copy.length - 1));
                }

                return copy;
            });
            return;
        }

        // In subset drilling mode, only remove "easy" cards from the subset.
        // "hard" and "good" keep cycling in the subset
        if (subsetDrillingEnabled && (g === "hard" || g === "good" || g === "easy")) {
            setQueue((q: Card[]) => {
                if (q.length === 0) return q;

                const currentIndex = idx % q.length;
                const copy = q.slice();

                if (g === "easy") {
                    // Remove the card from the subset when marked easy
                    copy.splice(currentIndex, 1);

                    if (copy.length === 0) {
                        setIdx(0);
                    } else if (randomizeNext) {
                        setIdx(() => pickRandomIndex(copy.length, Math.min(currentIndex, copy.length - 1)));
                    } else {
                        setIdx(() => Math.min(currentIndex, copy.length - 1));
                    }
                } else {
                    // For hard/good, just advance to the next card in the subset (card stays in subset)
                    if (randomizeNext) {
                        setIdx(() => pickRandomIndex(copy.length, Math.min(currentIndex, copy.length - 1)));
                    } else {
                        setIdx(() => (currentIndex + 1) % copy.length);
                    }
                }

                return copy;
            });
            return;
        }

        // hard/good/easy (non-subset mode): card is scheduled into the future, so remove it from the current session queue.
        setQueue((q: Card[]) => {
            if (q.length === 0) return q;

            const currentIndex = idx % q.length;
            const copy = q.slice();
            copy.splice(currentIndex, 1);

            if (copy.length === 0) {
                setIdx(0);
            } else if (randomizeNext) {
                setIdx(() => pickRandomIndex(copy.length, Math.min(currentIndex, copy.length - 1)));
            } else {
                setIdx(() => Math.min(currentIndex, copy.length - 1));
            }

            return copy;
        });
    }, [card, idx, randomizeNext, showDetailsDefault, reviewFilteringActive, reviewGradesSet, subsetDrillingEnabled, scheduleProgressSave, tracingMode]);

    const toggleLevel = (id: string) => {
        setSelectedLevels((prev: string[]) =>
            prev.includes(id) ? prev.filter((l: string) => l !== id) : [...prev, id]
        );
    };

    const togglePos = (id: string) => {
        setSelectedPos((prev: string[]) =>
            prev.includes(id) ? prev.filter((p: string) => p !== id) : [...prev, id]
        );
    };

    const settingsSummary = selectedLevels.length === 0 || selectedLevels.length === levels.length
        ? t("practice.allLevels")
        : levels.filter(l => selectedLevelsSet.has(l.id)).map(l => l.label).join(", ");
    const extraFilters = (commonWords !== "all" ? 1 : 0) + (selectedPos.length > 0 ? 1 : 0) + (reviewFilteringActive ? 1 : 0) + (subsetDrillingEnabled ? 1 : 0);

    return (
        <div className="free-practice">
            <div className="practice-bar">
                <div className="practice-mode" role="group" aria-label={t("mode.title")}>
                    <button aria-pressed={mode === 'flashcard'} onClick={() => setMode('flashcard')}>{t("mode.flashcard")}</button>
                    <button aria-pressed={mode === 'sentence'} onClick={() => setMode('sentence')}>{t("mode.sentence")}</button>
                </div>
                <button className="practice-settings-button" onClick={() => { setDrawerView('menu'); setIsDrawerOpen(true); }} aria-haspopup="dialog">
                    <span aria-hidden="true">⚙</span> {t("practice.settings")}
                    <span className="practice-settings-summary">{mode === 'flashcard' ? `${settingsSummary}${extraFilters ? ` · ${t("practice.moreFilters", { count: extraFilters })}` : ""}` : (tracingMode ? t("options.tracing") : "")}</span>
                </button>
            </div>

            <Drawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                title={drawerView === 'pos-help' ? t("app.posGuide") : t("practice.settings")}
            >
                {drawerView === 'menu' && (
                    <PracticeSettings
                        randomizeNext={randomizeNext}
                        setRandomizeNext={setRandomizeNext}
                        orderByFrequency={orderByFrequency}
                        setOrderByFrequency={setOrderByFrequency}
                        reviewGrades={reviewGrades}
                        setReviewGrades={setReviewGrades}
                        includeNewCards={includeNewCards}
                        setIncludeNewCards={setIncludeNewCards}
                        levels={levels}
                        selectedLevels={selectedLevels}
                        toggleLevel={toggleLevel}
                        commonWords={commonWords}
                        setCommonWords={setCommonWords}
                        posGroups={posGroups}
                        selectedPos={selectedPos}
                        togglePos={togglePos}
                        advancedPosFilter={advancedPosFilter}
                        setAdvancedPosFilter={setAdvancedPosFilter}
                        tracingMode={tracingMode}
                        setTracingMode={setTracingMode}
                        showDetailsDefault={showDetailsDefault}
                        setShowDetailsDefault={setShowDetailsDefault}
                        promptFont={promptFont}
                        setPromptFont={setPromptFont}
                        characterMode={characterMode}
                        setCharacterMode={setCharacterMode}
                        subsetDrillingEnabled={subsetDrillingEnabled}
                        setSubsetDrillingEnabled={setSubsetDrillingEnabled}
                        subsetDrillingCount={subsetDrillingCount}
                        setSubsetDrillingCount={setSubsetDrillingCount}
                        filteredCardsCount={filteredCardsCount}
                        onPosHelp={() => setDrawerView('pos-help')}
                    />
                )}
                {drawerView === 'pos-help' && <DrawerPosHelp onBack={() => setDrawerView('menu')} />}
            </Drawer>

            <p className="practice-source-note">Free practice uses the original vocabulary collection. For the supplied 2025 syllabus and cumulative targets, open Study plan.</p>
            {mode === 'flashcard' ? (
                <div className="practice-container writing-first">
                    {card ? (
                        <>
                            <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
                                <div style={{ flex: "1 1 320px", minWidth: 280, maxWidth: 640 }}>
                                    <Flashcard
                                        card={{
                                            ...card,
                                            hanzi: displayHanzi
                                        }}
                                        reveal={reveal}
                                        onToggleReveal={() => setReveal((r: boolean) => !r)}
                                        promptFont={promptFont}
                                    />
                                </div>
                                <div style={{ flex: "0 0 auto", minWidth: 220 }}>
                                    <Toolbar onGrade={grade} onNext={advanceNext} remaining={remaining} />
                                </div>
                            </div>

                            <div className="card" style={{ padding: 16 }}>
                                <PracticeArea text={displayHanzi} tracingMode={tracingMode} {...handwritingProps} />
                            </div>
                        </>
                    ) : (
                        <div className="card" style={{ textAlign: "center", padding: 40, width: "100%" }}>
                            <h3>{t("nocards.title")}</h3>
                            <p>{t("nocards.desc")}</p>
                        </div>
                    )}
                </div>
            ) : (
                <div style={{ maxWidth: 900, margin: "0 auto" }}>
                    <div className="card" style={{ marginBottom: 24 }}>
                        <input
                            value={sentenceText}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setSentenceText(e.target.value)
                            }
                            placeholder={t("sentence.placeholder")}
                            style={{
                                width: "100%",
                                padding: 16,
                                fontSize: 20,
                                borderRadius: 8,
                                border: "2px solid var(--border)",
                                outline: "none",
                                background: "var(--surface)",
                                color: "var(--text)"
                            }}
                        />
                    </div>

                    {sentenceText.length === 0 ? (
                        <div style={{ textAlign: "center", color: "var(--muted)", padding: 40 }}>
                            {t("sentence.empty")}
                        </div>
                    ) : (
                        <PracticeArea text={sentenceText} tracingMode={tracingMode} {...handwritingProps} />
                    )}
                </div>
            )}

        </div>
    );
}
