import type { Card, Reading } from './types';
export function readingKey(pinyin: string): string;
export function definitionForReading(card: Card | undefined, pinyin: string): Reading | undefined;
