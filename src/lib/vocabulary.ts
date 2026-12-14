import vocabularyUrl from '../data/hsk.json?url';
import type { Card } from './types';
let pending: Promise<Card[]> | undefined;
export function loadVocabulary(): Promise<Card[]> {
    return pending ??= fetch(vocabularyUrl).then(response => {
        if (!response.ok) throw new Error('Could not load the vocabulary. Reconnect and reload to try again.');
        return response.json() as Promise<Card[]>;
    }).catch(error => { pending = undefined; throw error; });
}
