import syllabusUrl from '../data/syllabus.json?url';
import type syllabusSource from '../data/syllabus.json';
import type { Card } from './types';
import { definitionForReading } from './reading.mjs';
import { loadVocabulary } from './vocabulary';
import { normalizeSearch } from './study';
import type { StudyItem } from './study';

export const cleanHanzi = (text: string) => text.replace(/[0-9]/g, '');
export type StudyData = { syllabus: typeof syllabusSource; studyItems: StudyItem[] };
function buildData(syllabus: typeof syllabusSource, vocabulary: Card[]): StudyData {
const dictionary = new Map(vocabulary.filter(v => !v.level?.includes('radical') && v.pinyin).map(v => [v.hanzi, v]));
type Definition = { hanzi: string; pinyin: string; meaning: string };
const officialWords: Definition[] = syllabus.vocabulary.map(v => ({ hanzi: cleanHanzi(v.hanzi), pinyin: v.pinyin, meaning: '' }));
const officialDictionary = new Map(officialWords.map(v => [v.hanzi, v]));
const characterContexts = new Map<string, Definition>();
for (const word of [...vocabulary].sort((a, b) => a.hanzi.length - b.hanzi.length)) {
    if (word.level?.includes('radical')) continue;
    for (const char of word.hanzi) if (!characterContexts.has(char)) characterContexts.set(char, word);
}
for (const word of officialWords) {
    for (const char of word.hanzi) if (!characterContexts.has(char)) characterContexts.set(char, word);
}
const extraGlosses: Record<string, string> = { '没事': 'it is all right; nothing is wrong', '哪个': 'which one', '那个': 'that one', '你好': 'hello', '一下': 'once; a little while', '这个': 'this one', '冰激凌': 'ice cream', '电子书': 'e-book', '红绿灯': 'traffic lights', '检票': 'to check tickets' };
const studyItems: StudyItem[] = [
    ...syllabus.vocabulary.map(v => ({ ...v, kind: 'vocabulary' as const, meaning: extraGlosses[cleanHanzi(v.hanzi)] || definitionForReading(dictionary.get(cleanHanzi(v.hanzi)), v.pinyin)?.meaning || '' })),
    ...syllabus.characters.map(c => {
        const exact = dictionary.get(c.hanzi) || officialDictionary.get(c.hanzi);
        const context = exact ? undefined : characterContexts.get(c.hanzi);
        return { ...c, kind: c.kind as 'recognize' | 'write', pinyin: (exact || context)?.pinyin || '', meaning: (exact || context)?.meaning || '', context: context?.hanzi };
    }),
];
for (const item of studyItems) item.searchText = normalizeSearch(`${item.hanzi} ${item.pinyin} ${item.meaning}`);
return { syllabus, studyItems };

}
let pending: Promise<StudyData> | undefined;
export function loadStudyData(): Promise<StudyData> {
    return pending ??= Promise.all([
        fetch(syllabusUrl).then(response => {
            if (!response.ok) throw new Error('Could not load the syllabus. Reconnect and reload to try again.');
            return response.json() as Promise<typeof syllabusSource>;
        }),
        loadVocabulary(),
    ]).then(([syllabus, vocabulary]) => buildData(syllabus, vocabulary)).catch(error => { pending = undefined; throw error; });
}
