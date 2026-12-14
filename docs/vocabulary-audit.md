# Vocabulary audit — 14 December 2026

The importer previously used `forms[0]` for every word. Dictionary order is not a
teaching sequence: that first entry could be a surname, classical title, obsolete
traditional form, or an entirely different pronunciation. The study workspace
then attached definitions by characters alone, even when the syllabus specified
a different reading.

## Examples corrected

| Word | Previous learner answer | Current primary answer |
| --- | --- | --- |
| 大学 dàxué | The Great Learning (Confucian classic) | university; college |
| 鸟 niǎo | diǎo; variant of 屌; penis | bird |
| 东西 dōngxi | east and west | thing; stuff |
| 故事 gùshi | old practice | story; narrative |
| 便宜 piányi | biànyí; convenient | cheap; inexpensive |
| 大夫 dàifu | dàfū; imperial official | doctor; physician |
| 孙子 sūnzi | Sun Tzu biography | grandson |
| 大门 dàmén | The Doors (rock band) | entrance; door; gate |
| 后 hòu | empress; queen | after; behind; later |
| 家 jiā | used in 家伙 and 家俱 | home; family |
| 药 yào | leaf of the iris | medicine |
| 只 zhī | grain that has begun to ripen | classifier for birds, animals and objects |
| 台风 táifēng | stage presence | typhoon |
| 百 bǎi / 钱 qián | surname Bai / surname Qian | hundred / money |
| 离谱儿 lípǔr | Scientific | absurd; outrageous |
| 女孩儿 nǚháir | malformed pinyin; variant of 孩 | girl |

These corrections do not imply that every previous meaning was false. Several
are legitimate meanings of another reading or historical/traditional form, but
were inappropriate primary answers for the learner's syllabus item.

## Scope and implementation

- Across 11,494 existing word cards, 950 primary answers changed: 647 meanings
  and 752 pinyin strings (overlapping counts). Many pronunciation changes are
  casing, neutral-tone or syllabus tone-sandhi alignment, not a different word.
- Added 103 pronunciation-specific learner glosses. Ordinary study senses take
  priority over incidental vulgar/derogatory slang for words such as 鸡, 绿茶,
  玻璃 and 奶奶. 小姐 has a usage note; 同志 retains its LGBTQ context. This is a
  learner glossary, not an exhaustive dictionary or a blanket removal of sexual
  vocabulary. Unabridged upstream forms remain in `src/data/source.json`.
- Corrected all 90 primary pinyin strings containing stray tone numbers or `u:`.
- Retained distinct readings, including 干 gān/gàn, 行 háng/xíng, 地 de/dì,
  数 shǔ/shù and 精神 jīngshen/jīngshén. Study lookup matches both the word and
  its pronunciation. Unknown readings return no gloss instead of a wrong one.
- At build time, unambiguous neutral-tone and 一/不 tone-sandhi equivalents receive
  explicit aliases. Known alternative pronunciations use a small explicit map.
  Lookup does not remove tones. All 10,161 syllabus rows whose characters occur
  in the existing dictionary now resolve to a matching reading.
- Original IDs, source ordering, level tags and radical IDs are preserved. Saved
  reviews remain attached to the same words; no progress reset is required.

## Sources and limits

The supplied syllabus is authoritative for vocabulary, pinyin and levels, but does
not supply these English definitions. Corrections draw on the bundled dictionary
forms, focused learner glosses and checks against dictionary references:

- [MDBG / CC-CEDICT: 大学](https://www.mdbg.net/chinese/dictionary?wdqb=%E5%A4%A7%E5%AD%A6)
  distinguishes the classical title from university.
- [MDBG / CC-CEDICT: 鸟](https://www.mdbg.net/chinese/dictionary?wdqb=%E9%B8%9F)
  separates niǎo from the vulgar diǎo reading.
- [CC-CEDICT format](https://cc-cedict.org/wiki/syntax?redirect=1) describes the
  dictionary representation, including capitalization and variant references.
- [Taiwan Ministry of Education: 一晃](https://dict.revised.moe.edu.tw/dictView.jsp?ID=149353&la=0&powerMode=0)
  distinguishes its readings and supports the time-passing sense for huàng.

This was a systematic import audit plus targeted editorial corrections, not a
complete expert review of every sense. Other dictionary entries may still include
rare or dated secondary senses. Numbered syllabus entries with the same spelling
and pronunciation can still share a broad gloss; they are not automatically
separated by grammatical sense. The 839 syllabus rows outside the source
dictionary still rely on the existing small supplement or display an explicit
missing-gloss message. Traditional spellings shown on cards follow the primary
sense; another sense may use a different traditional character.

## Maintenance and regression checks

Edit `src/data/learner-glosses.json` for focused corrections, then run
`npm run vocab:build`. The original source dictionary stays untouched.
`npm run vocab:validate` checks reproducibility and runs in CI.

Tests cover representative corrections, distinct readings, all dictionary-backed
syllabus pronunciation matches, malformed pinyin, unresolved primary variant
references, correction application, and stable word/radical IDs. A browser test
checks the rendered syllabus search, including both 干 readings.
