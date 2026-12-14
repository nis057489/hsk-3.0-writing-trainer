// Keep tones: stripping them would confuse gān (dry) with gàn (to do).
export function readingKey(pinyin) {
    return pinyin.normalize('NFC').toLowerCase().replace(/[\s'’·-]/g, '');
}

export function definitionForReading(card, pinyin) {
    if (!card) return undefined;
    const alternatives = pinyin.split('/').map(readingKey);
    return [card, ...(card.readings || [])].find(definition => alternatives.includes(readingKey(definition.pinyin)));
}
