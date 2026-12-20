# HSK 3.0 Hanzi Trainer

<!-- markdownlint-disable MD033 -->
<p align="center">
  <img src="public/icon.svg" width="128" height="128" alt="HSK Hanzi Trainer icon">
</p>
<!-- markdownlint-enable MD033 -->

Learn to read and write the characters of the official HSK 3.0 syllabus. Each
character is taught before it is tested. Handwriting is checked stroke by stroke,
with specific corrections. Reviews are scheduled for you.

**Open it:** <https://nis057489.github.io/hsk-3.0-writing-trainer/>. It works offline once installed (see below).

$0, no accounts, no ads, no tracking. Progress stays in your browser.

## How it works

Pick a goal level and a daily time (10, 20, 30 or 45 minutes), then press
**Start today’s practice**. Each session puts due reviews first, then repairs
weak characters, then teaches new ones. It teaches fewer new characters when
reviews pile up or accuracy drops.

A new character goes through six stages:

1. **Introduction**: the character, its pronunciation, a concise meaning, its
   components (highlighted in place, with their share of the box) and common words.
2. **Demonstration**: an animated stroke order, which you can step through stroke by stroke.
3. **Guided tracing**: a start dot and a direction arrow for each stroke. A wrong
   stroke gets a specific correction ("Right place, wrong direction…", "This
   stroke starts higher…", "That is stroke 4; stroke 3 comes first").
4. **Independent tracing** over a faint outline.
5. **Copying** from a model beside an empty box.
6. **Writing from memory**, prompted by pinyin, meaning and a word with the character blanked out (□子).

The amount of help adapts. Accurate tracers skip guided steps, and a stage with
many mistakes is repeated. If you already know a character, choose "I already know it"
and you will be tested instead. Characters that are on the syllabus for reading
only get a shorter route with no writing stages, unless you turn writing on for them in Settings.

### Foundations

The six basic strokes come before the first character. Compound strokes,
stroke-order rules and exceptions, structures (左右, 上下, 包围…) and common
components are each introduced just before the first character that needs them.
For example, 亻 is introduced before 你, 他, 们, 住 and 休. There's no need to learn
all 214 radicals up front. The **Learn** section has every lesson for browsing.

### Separate skills

Recognition (meaning), pronunciation, handwriting and words each have their own
review schedule, using [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) with immediate relearning.
Progress shows three states for each skill:

- **Introduced**: taught, but not yet recalled on a later day.
- **Acquired**: recalled correctly on a later day.
- **Retained**: stable for three weeks or more.

Tracing and copying never count as handwriting mastery; only writing from memory
does. Look-alike drills (土/士, 未/末, 人/入, 日/目, 已/己/巳 …) start when you confuse a pair.
Reviews of known characters can switch between fonts.

### Sections

- **Today**: one button, a plain summary of what's planned, and the daily time choice.
- **Learn**: what's coming next, the foundation lessons, and every syllabus character by level.
- **Handwriting**: due writing tests, repair of weak characters, free practice for any
  character (not scored), and 米字格/田字格 worksheets to write on
  screen (finger or stylus, not scored or saved) or print.
- **Progress**: coverage per level and per skill, weak areas, two weeks of activity, and backup.

Input works with a finger, mouse or stylus. Matching is tolerant: strokes need the
right order, direction and rough placement, not a pixel-perfect copy.

## Install for offline use

Add the site to your home screen. It is a progressive web app.

- **iPad / iPhone (Safari):** Share → Add to Home Screen → Add.
- **Android (Chrome):** menu (⋮) → Install app.

Code, the character index and stroke data for HSK 1–3 are cached on install.
Stroke data for higher levels is downloaded in the background, up to your goal level.

![Share and add to Home Screen](img/4.PNG)
![Adding as Web App](img/5.PNG)

## Backups and migration

**Progress → Export progress** saves a JSON file. **Import or merge…** combines
a backup with this device: for each skill, the most recent review wins. You can
also replace this device's progress with the backup instead.

Progress from the earlier study-plan version (`hsk3.study.v1`) is migrated once,
automatically. Reading-character reviews seed recognition and pronunciation,
handwriting reviews seed handwriting, and vocabulary reviews keep their syllabus
IDs. Migrated characters are not taught again. The old record is left untouched, and old backup files can still be imported.

## Data and sources

- **Syllabus (authoritative):** `H_DG_1110.pdf`, the HSK 考试大纲, published
  November 2025 and effective July 2026, extracted to `src/data/syllabus.json`.
  It contains 11,000 words, 3,088 reading characters and 1,200 handwriting
  characters, with levels and page references. Each character is modelled once,
  with a reading level and, if it has one, a handwriting level. Older standards
  (HSK 2.0, the 2021 proposal) are not used for levels. See
  [the data audit](docs/data-audit.md) for coverage and the discrepancies found.
- **Glosses:** concise English meanings from
  [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary)
  (CC-CEDICT, CC BY-SA 4.0), plus learner glosses in `src/data/learner-glosses.json`.
- **Stroke order and animation:** [Hanzi Writer](https://hanziwriter.org) (MIT).
  Stroke data from `hanzi-writer-data` / Make Me a Hanzi, derived from Arphic
  fonts (Arphic Public License), bundled locally.
- **Components and structure:** the [Make Me a Hanzi](https://github.com/skishore/makemeahanzi)
  dictionary (LGPL-3.0), unmodified in `data-sources/makemeahanzi/`. Its etymologies are not used.
- **Foundations curriculum** (`src/data/foundations.ts`) was written for this project.
- **Fonts:** YShi-Written by [@Steve-Yuu](https://github.com/Steve-Yuu/YShi-Written), Ma Shan Zheng (OFL).

The licence texts are in `public/licenses/` and are linked from Settings → Credits.

## Development

Use Node 24 (`.nvmrc`) and `npm ci`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run check` | Unit tests, data checks, production build |
| `npm run test:browser` | Playwright tests against the production build (run `npx playwright install chromium` once) |
| `npm run hanzi:build` | Regenerates `src/data/hanzi/*` and `docs/data-audit.md` from the syllabus, glosses, stroke data and decompositions |
| `npm run syllabus:build` | Re-extracts the syllabus from the PDF (needs Python 3 and Poppler) |

The code is split into layers:

- **Curriculum:** `src/lib/curriculum.ts` and `src/data/`.
- **Learner state and scheduling:** `src/lib/learner.ts`, `srs.ts` and `planner.ts`.
- **Handwriting feedback:** `src/lib/feedback.ts`.
- **Presentation:** `src/components/`.

The library modules are plain TypeScript, tested directly with Node's test runner
(`tests/learning.test.mjs`). The browser tests draw real strokes with the mouse.
They cover the full beginner route, v1 migration, backup merging, the layout on
phone, tablet and desktop, and offline use.
