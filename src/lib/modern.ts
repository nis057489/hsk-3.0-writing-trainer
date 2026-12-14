import { modernWords, modernTopics } from '../data/modernVocabulary.ts';
import type { ModernWord } from '../data/modernVocabulary.ts';
import { dateKey, isRecall } from './study.ts';
import type { Recall } from './study.ts';

export const MODERN_KEY = 'hsk3.modern.v1';
export type ModernProgress = Record<string, Recall>;
const knownIds = new Set(modernWords.map(word => word.id));
export function loadModern(raw: string | null): ModernProgress {
    try {
        const value = JSON.parse(raw || 'null');
        if (value?.version !== 1 || !value.reviews || typeof value.reviews !== 'object' || Array.isArray(value.reviews)) return {};
        return Object.fromEntries(Object.entries(value.reviews).filter(([id, recall]) => knownIds.has(id) && isRecall(recall))) as ModernProgress;
    } catch { return {}; }
}
export function modernAllowance(reviews: ModernProgress, now = Date.now()): number {
    const today = dateKey(new Date(now));
    return Math.max(0, 5 - Object.values(reviews).filter(r => r.firstDay === today).length);
}
export function buildModernSession(pool: ModernWord[], reviews: ModernProgress, now = Date.now()): ModernWord[] {
    const due = pool.filter(word => reviews[word.id]?.due <= now).sort((a, b) => reviews[a.id].due - reviews[b.id].due).slice(0, 10);
    const groups = modernTopics.map(topic => pool.filter(word => word.topic === topic.id && !reviews[word.id]));
    // Interleave interests in a mixed session; due reviews always come first.
    const unseen: ModernWord[] = [];
    for (let i = 0; i < Math.max(0, ...groups.map(group => group.length)); i++) {
        for (const group of groups) if (group[i]) unseen.push(group[i]);
    }
    return [...due, ...unseen.slice(0, Math.min(10 - due.length, modernAllowance(reviews, now)))];
}
