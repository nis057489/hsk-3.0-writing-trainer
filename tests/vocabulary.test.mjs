import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { definitionForReading, readingKey } from '../src/lib/reading.mjs';

const read = file => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const cards = read('hsk.json');
const source = read('source.json');
const syllabus = read('syllabus.json');
const dictionary = new Map(cards.filter(c => !c.level.includes('radical')).map(c => [c.hanzi, c]));
const meaning = (hanzi, pinyin) => definitionForReading(dictionary.get(hanzi), pinyin)?.meaning;

test('every original card ID and radical ID remains attached to the same characters', () => {
    assert.equal(cards.length, source.length + new Set(source.map(e => e.radical).filter(Boolean)).size);
    source.forEach((entry, index) => {
        assert.equal(cards[index].id, `hsk-${String(index).padStart(5, '0')}`);
        assert.equal(cards[index].hanzi, entry.simplified);
    });
    [...new Set(source.map(e => e.radical).filter(Boolean))].forEach((hanzi, index) => {
        assert.equal(cards[source.length + index].id, `radical-${String(index).padStart(3, '0')}`);
        assert.equal(cards[source.length + index].hanzi, hanzi);
    });
});

test('ordinary learner meanings take priority over titles, names and rare readings', () => {
    for (const [hanzi, pinyin, expected] of [
        ['大学', 'dàxué', /^university/], ['大门', 'dàmén', /^entrance/],
        ['东西', 'dōngxi', /^thing/], ['故事', 'gùshi', /story/],
        ['鸟', 'niǎo', /^bird$/], ['便宜', 'piányi', /^cheap/],
        ['大夫', 'dàifu', /^doctor/], ['孙子', 'sūnzi', /^grandson/],
        ['百', 'bǎi', /^hundred/], ['钱', 'qián', /money/],
        ['家', 'jiā', /^home/], ['药', 'yào', /^medicine/],
        ['后', 'hòu', /^after/], ['台风', 'táifēng', /^typhoon/],
        ['只', 'zhī', /^classifier/], ['咸', 'xián', /^salty/],
        ['万', 'wàn', /^ten thousand/], ['先生', 'xiānsheng', /^Mr\./],
        ['离谱儿', 'lípǔr', /^absurd/], ['贪玩儿', 'tānwánr', /fond of playing/],
    ]) {
        assert.equal(readingKey(dictionary.get(hanzi).pinyin), pinyin, hanzi);
        assert.match(meaning(hanzi, pinyin), expected, hanzi);
    }
});

test('homographs keep their distinct pronunciation-specific definitions', () => {
    for (const [hanzi, pinyin, expected] of [
        ['干', 'gān', /^dry/], ['干', 'gàn', /^to do/],
        ['行', 'háng', /^row/], ['行', 'xíng', /^to walk/],
        ['地', 'de', /particle/], ['地', 'dì', /^earth/],
        ['系', 'jì', /^to tie/], ['系', 'xì', /^system/],
        ['数', 'shǔ', /^to count/], ['数', 'shù', /^number/],
        ['精神', 'jīngshen', /vigor|energy/], ['精神', 'jīngshén', /spirit|mind/],
        ['好处', 'hǎochù', /benefit/], ['分量', 'fènliàng', /weight/],
    ]) assert.match(meaning(hanzi, pinyin), expected, `${hanzi} ${pinyin}`);
    assert.equal(meaning('大学', 'dàxuě'), undefined, 'unknown tones must not borrow another definition');
    assert.equal(definitionForReading(undefined, 'dàxué'), undefined);
});

test('every dictionary-backed syllabus word has a matching reading, including tone sandhi', () => {
    const missing = [];
    for (const word of syllabus.vocabulary) {
        const card = dictionary.get(word.hanzi.replace(/[0-9]/g, ''));
        if (card && !definitionForReading(card, word.pinyin)) missing.push(`${word.hanzi} ${word.pinyin}`);
    }
    assert.deepEqual(missing, []);
    assert.match(meaning('一起', 'yìqǐ'), /together/);
    assert.match(meaning('不要', 'búyào'), /don't/);
    assert.match(meaning('学生', 'xuéshēng'), /student/);
    assert.match(meaning('谁', 'shéi/shuí'), /who/);
    assert.match(meaning('起来', 'qǐlái'), /stand up/);
});

test('broken pinyin and unresolved variant references do not reach primary learner cards', () => {
    for (const card of cards) {
        for (const reading of [card, ...(card.readings || [])]) assert.doesNotMatch(reading.pinyin, /[0-9:]/, card.hanzi);
        assert.doesNotMatch(card.meaning, /^(?:(?:old|archaic|erhua) )?variant of |^surname [A-Z]/, card.hanzi);
    }
    assert.equal(dictionary.get('女人').pinyin, 'nǚ rén');
    assert.equal(dictionary.get('旅游').pinyin, 'lǚ yóu');
    assert.equal(meaning('女孩儿', 'nǚháir'), 'girl');
    assert.equal(meaning('好玩儿', 'hǎowánr'), 'fun; amusing; enjoyable');
});

test('reviewed learner glosses are applied, with register notes where needed', () => {
    for (const [key, gloss] of Object.entries(read('learner-glosses.json'))) {
        const [hanzi, pinyin] = key.split('|');
        assert.equal(meaning(hanzi, pinyin), typeof gloss === 'string' ? gloss : gloss.meaning, key);
    }
    assert.equal(meaning('绿茶', 'lǜchá'), 'green tea');
    assert.equal(meaning('玻璃', 'bōli'), 'glass (material)');
    assert.match(meaning('小姐', 'xiǎojiě'), /Usage:/);
    assert.match(meaning('同志', 'tóngzhì'), /LGBTQ contexts/);
});
