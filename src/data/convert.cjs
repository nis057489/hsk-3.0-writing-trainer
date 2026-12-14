const fs = require('node:fs');
const path = require('node:path');

// Stable source ordering and card IDs preserve existing review history.
async function convert() {
    const { readingKey } = await import('../lib/reading.mjs');
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'source.json'), 'utf8'));
    const syllabus = JSON.parse(fs.readFileSync(path.join(__dirname, 'syllabus.json'), 'utf8'));
    const glosses = JSON.parse(fs.readFileSync(path.join(__dirname, 'learner-glosses.json'), 'utf8'));
    const official = new Map();
    for (const word of syllabus.vocabulary) {
        const hanzi = word.hanzi.replace(/[0-9]/g, '');
        if (!official.has(hanzi)) official.set(hanzi, []);
        official.get(hanzi).push(word);
    }
    const toneMarks = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
    function pinyinFor(form, hanzi) {
        let pinyin = form.transcriptions.pinyin;
        // Some upstream transcriptions mix tone marks with u:3 / lu:è / erhua r5.
        pinyin = pinyin.replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
        pinyin = pinyin.replace(/([a-zü]+)([1-5])/gi, (_, syllable, tone) => {
            if (tone === '5') return syllable;
            const lower = syllable.toLowerCase();
            const index = lower.includes('a') ? lower.indexOf('a') : lower.includes('e') ? lower.indexOf('e') : lower.includes('ou') ? lower.indexOf('o') : Math.max(...[...lower].map((c, i) => toneMarks[c] ? i : -1));
            if (index < 0) return syllable;
            let marked = toneMarks[lower[index]][Number(tone) - 1];
            if (syllable[index] !== lower[index]) marked = marked.toUpperCase();
            return syllable.slice(0, index) + marked + syllable.slice(index + 1);
        }).replace(/5/g, '');
        // This upstream erhua entry also has the wrong tone on 会.
        if (hanzi === '不一会儿') pinyin = 'bù yī huìr';
        return pinyin.normalize('NFC');
    }
    function score(form, expected) {
        const meaning = form.meanings.join('; ');
        let value = 0;
        if (/^(?:(?:old|archaic|erhua|unofficial) )?variant of /i.test(meaning)) value += 100;
        const upper = /^[A-ZĀÁǍÀĒÉĚÈŌÓǑÒ]/.test(form.pinyin);
        const wantsUpper = expected && /^[A-ZĀÁǍÀĒÉĚÈŌÓǑÒ]/.test(expected);
        if (/^surname /i.test(meaning) && !wantsUpper) value += 50;
        if (upper && !wantsUpper) value += 20;
        if (!upper && wantsUpper) value += 20;
        return value;
    }
    const formsByWord = new Map();
    // Some source entries repeat a word; combine their forms for pronunciation lookup.
    for (const entry of data) {
        const forms = formsByWord.get(entry.simplified) || [];
        forms.push(...entry.forms.map(form => ({ ...form, pinyin: pinyinFor(form, entry.simplified) })));
        formsByWord.set(entry.simplified, forms);
    }
    const definitions = new Map();
    for (const [hanzi, forms] of formsByWord) {
        const byReading = new Map();
        for (const form of forms) {
            const key = readingKey(form.pinyin);
            const expected = official.get(hanzi)?.find(word => word.pinyin.split('/').some(p => readingKey(p) === key))?.pinyin;
            const current = byReading.get(key);
            if (!current || score(form, expected) < score(current, expected)) byReading.set(key, form);
        }
        definitions.set(hanzi, [...byReading.values()].map(form => {
            const gloss = glosses[`${hanzi}|${readingKey(form.pinyin)}`];
            return {
                traditional: (typeof gloss === 'object' && gloss.traditional) || form.traditional || hanzi,
                pinyin: form.pinyin,
                meaning: (typeof gloss === 'string' ? gloss : gloss?.meaning) || form.meanings.join('; '),
                score: score(form),
            };
        }));
    }
    // Resolve erhua cross-references to the actual base word, not the upstream
    // references that sometimes incorrectly drop the first character (e.g. 好玩儿).
    for (const [hanzi, readings] of definitions) {
        if (!hanzi.endsWith('儿')) continue;
        for (const reading of readings) {
            if (!/^erhua variant of /i.test(reading.meaning)) continue;
            const base = definitions.get(hanzi.slice(0, -1))?.find(r => readingKey(r.pinyin) === readingKey(reading.pinyin).replace(/r$/, ''));
            if (base) reading.meaning = base.meaning;
        }
    }
    // The syllabus writes 一/不 tone sandhi and some optional neutral tones
    // differently from CC-CEDICT. Materialize unambiguous pronunciation aliases
    // at build time; runtime lookup stays exact and tone-sensitive.
    function comparable(pinyin, hanzi) {
        let key = readingKey(pinyin);
        if (hanzi.includes('一')) key = key.replace(/y[īíì]/g, 'yi');
        if (hanzi.includes('不')) key = key.replace(/b[ùúu]/g, 'bu');
        return key;
    }
    const untone = char => char.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC');
    function compatible(a, b, hanzi) {
        a = comparable(a, hanzi);
        b = comparable(b, hanzi);
        return a.length === b.length && [...a].every((char, i) => char === b[i] ||
            (untone(char) === untone(b[i]) && (char === untone(char) || b[i] === untone(b[i]))));
    }
    const pronunciationAliases = { '血|xiě': 'xuè', '壳|ké': 'qiào', '嗯|ǹg': 'èn', '起来|qǐlái': 'qǐ lai', '下载|xiàzài': 'xià zǎi', '泄露|xièlòu': 'xiè lù' };
    for (const [hanzi, words] of official) {
        const readings = definitions.get(hanzi);
        if (!readings) continue;
        const originals = [...readings];
        for (const word of words) for (const pinyin of word.pinyin.split('/')) {
            if (readings.some(r => readingKey(r.pinyin) === readingKey(pinyin))) continue;
            const gloss = glosses[`${hanzi}|${readingKey(pinyin)}`];
            if (gloss) {
                readings.push({ traditional: (typeof gloss === 'object' && gloss.traditional) || originals[0].traditional, pinyin, meaning: typeof gloss === 'string' ? gloss : gloss.meaning, score: 0 });
                continue;
            }
            const alias = pronunciationAliases[`${hanzi}|${readingKey(pinyin)}`];
            const candidates = originals.filter(r => alias ? readingKey(r.pinyin) === readingKey(alias) : compatible(r.pinyin, pinyin, hanzi));
            if (candidates.length === 1) readings.push({ ...candidates[0], pinyin });
        }
    }
    const cards = data.map((entry, index) => {
        const readings = definitions.get(entry.simplified);
        const expected = official.get(entry.simplified)?.[0]?.pinyin.split('/').map(readingKey);
        const primary = readings.find(r => expected?.includes(readingKey(r.pinyin))) || [...readings].sort((a, b) => a.score - b.score)[0];
        const { score: _score, ...definition } = primary;
        const alternatives = readings.filter(r => r !== primary).map(({ score: _score, ...r }) => r);
        return {
            id: `hsk-${String(index).padStart(5, '0')}`,
            hanzi: entry.simplified,
            ...definition,
            ...(alternatives.length ? { readings: alternatives } : {}),
            ...(typeof entry.frequency === 'number' ? { frequency: entry.frequency } : {}),
            level: entry.level || [],
            pos: entry.pos || [],
        };
    });
    const radicals = [...new Set(data.map(entry => entry.radical).filter(Boolean))].map((hanzi, index) => {
        const card = cards.find(c => c.hanzi === hanzi);
        return { id: `radical-${String(index).padStart(3, '0')}`, hanzi, traditional: card?.traditional || hanzi,
            pinyin: card?.pinyin || '', meaning: card ? `${card.meaning} (Radical)` : 'Radical', level: ['radical'], pos: [] };
    });
    const output = JSON.stringify([...cards, ...radicals], null, 2);
    const outputPath = path.join(__dirname, 'hsk.json');
    if (process.argv.includes('--check')) {
        if (fs.readFileSync(outputPath, 'utf8') !== output) throw new Error('Vocabulary is stale. Run npm run vocab:build.');
    } else fs.writeFileSync(outputPath, output);
    console.log(`${process.argv.includes('--check') ? 'Validated' : 'Converted'} ${cards.length} words and ${radicals.length} radicals.`);
}
convert().catch(error => { console.error(error); process.exitCode = 1; });
