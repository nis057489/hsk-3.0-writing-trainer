import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import charactersUrl from '../data/hanzi/characters.json?url';
import { buildCurriculum } from './curriculum';
import type { Curriculum, CurriculumJson } from './curriculum';
import { LEARN_KEY, LEGACY_KEY, loadLearner } from './learner';
import type { LearnerState } from './learner';
import { readStorage, writeStorage } from './storage';
import { prefetchStrokes, setStrokeIndex } from './strokes';

let pending: Promise<Curriculum> | undefined;
export function loadCurriculum(): Promise<Curriculum> {
    return pending ??= fetch(charactersUrl).then(r => {
        if (!r.ok) throw new Error('Could not load the character data. Reconnect and reload to try again.');
        return r.json() as Promise<CurriculumJson>;
    }).then(json => { const cur = buildCurriculum(json); setStrokeIndex(cur); return cur; })
        .catch(error => { pending = undefined; throw error; });
}

type Store = {
    cur: Curriculum; state: LearnerState;
    update: (change: (s: LearnerState) => LearnerState) => void;
    replace: (s: LearnerState) => void;
    saveError: boolean;
};
const Ctx = createContext<Store | null>(null);

export function LearnerProvider({ cur, children }: { cur: Curriculum; children: ReactNode }) {
    const [state, setState] = useState(() => loadLearner(readStorage(LEARN_KEY), readStorage(LEGACY_KEY), cur));
    const [saveError, setSaveError] = useState(false);
    useEffect(() => {
        // Persist immediately, including a fresh migration, so v1 is never re-read over newer progress.
        setSaveError(!writeStorage(LEARN_KEY, JSON.stringify(state)));
    }, [state]);
    useEffect(() => { void prefetchStrokes(state.settings.level); }, [state.settings.level]);
    const update = useCallback((change: (s: LearnerState) => LearnerState) => setState(change), []);
    const value = useMemo(() => ({ cur, state, update, replace: setState, saveError }), [cur, state, update, saveError]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useLearner() {
    const value = useContext(Ctx);
    if (!value) throw new Error('LearnerProvider is missing');
    return value;
}
