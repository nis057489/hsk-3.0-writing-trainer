# HSK 3.0 Writing & Vocabulary Trainer

<!-- markdownlint-disable MD033 -->
<p align="center">
  <img src="public/icon.svg" width="128" height="128" alt="HSK Writing Trainer Icon">
</p>
<!-- markdownlint-enable MD033 -->

Master Chinese handwriting for the HSK.

## Link

Access it here: <https://nis057489.github.io/hsk-3.0-writing-trainer/>

Tip: install it for offline use (see below)

## Screenshots

![Home](img/1.PNG)
![Flashcard + Pad](img/2.PNG)
![Sentence Practice](img/3.PNG)

## Features

- Spaced repetition flashcards plus sentence tracing to mimic HSK writing prompts
- Character tracing, grid paper (rice, field, none), granular filtering
- Multi-language UI (30 languages) — see Supported languages below
- Themes: Light, Dark, High Contrast, or follow system
- Works offline (install as PWA - see below)
- $0.00, 0 ads, 0 tracking, 0 notifications :)

## How to use

1) Open the menu (☰) → choose Flashcard or Sentence mode.  
2) Flashcard mode: tap a card to reveal pinyin/meaning, then grade (Again/Hard/Good/Easy). Spaced repetition will happen automatically as you go. Filter the words you want to see in the Settings.
3) Sentence mode: paste/type characters and write or trace each box.  
4) Toggle tracing mode for a light character watermark, and switch Simplified/Traditional display.  
5) Set left-handed layout if you hold the iPad/Pencil on the left.

## Install for Offline Use (recommended)

For the best tablet experience (no browser chrome, better fullscreen), add the site to your Home Screen. It is a progressive web app (PWA), so when added to the home screen it feels like a regular app and works offline.

**iPad (Safari):**

1. Tap the Share button (square with arrow).
2. Choose "Add to Home Screen".
3. Tap "Add".

**Android (Chrome):**

1. Tap the menu icon (three dots).
2. Choose "Add to Home screen" or "Install app".
3. Follow the prompts.

Note: Certain Apple Pencil hover features require Safari and recent iPad hardware (e.g., M2 iPad Pro + Apple Pencil 2).

![Share and add to Home Screen](img/4.PNG)
![Adding as Web App](img/5.PNG)

## Supported languages

Translations of word meanings are welcome via PR's - see CONTRIBUTING.md for details!

UI translations are available for:

- 简体中文 (zh)
- 繁體中文 (zh-Hant)
- العربية (ar)
- বাংলা (bn)
- བོད་སྐད་ / Tibetan (bo)
- Deutsch (de)
- English (en)
- Español (es)
- فارسی (fa)
- Filipino (fil)
- Français (fr)
- עברית (he)
- हिन्दी (hi)
- Bahasa Indonesia (id)
- Italiano (it)
- 日本語 (ja)
- 한국어 (ko)
- Монгол (mn)
- Bahasa Melayu (ms)
- Nederlands (nl)
- Polski (pl)
- Português (pt)
- Русский (ru)
- Svenska (sv)
- ไทย (th)
- Türkçe (tr)
- ئۇيغۇرچە (ug)
- Українська (uk)
- اردو (ur)
- Tiếng Việt (vi)

## Meaning translations

The vocabulary meanings are English by default. Community translations can be added via PRs in `src/data/meanings/<lang>.json`. See CONTRIBUTING.md for details!

## Credits

Shout out to @drkameleon for the JSON vocabulary source: [@drkameleon’s HSK lists](https://github.com/drkameleon/complete-hsk-vocabulary/tree/main) and @Steve-yuu for the font [YShi-Written](https://github.com/Steve-Yuu/YShi-Written). Thanks!

## Structured HSK 3.0 study

The **Study plan** workspace opens by default. Choose a cumulative target (HSK 1–6
or the syllabus's combined 7–9 band), exam date, daily time budget and study days
per week. The default goal is six calendar months away. **Free practice** retains
the original writing tools and older vocabulary tags.

The plan includes:

- All vocabulary and character requirements up to the target level, with separate
  recognition and handwriting objectives. New items are interleaved by objective
  within each level; due reviews take priority over new material.
- Daily retrieval sessions with answers hidden until revealed, self-grading,
  error repair, and subsequent reviews. Repeated grading on one day cannot earn
  the retention indicator. No automatic handwriting or pronunciation scoring.
- Listening, speaking, reading, writing and grammar routines, a phased roadmap,
  and a weekly checkpoint. The seven starter grammar lessons are authored examples,
  not a complete course; use the full grammar reference and course materials to
  extend them. Audio, graded texts, official sample papers and teacher feedback
  are supplied by the learner.
- Next-level practice capped at five new items per day, unlocked at 80% core
  retention once due core reviews and the daily introduction allowance are handled.
  Advanced learners get synthesis/translation goals within the shared 7–9 band.
- A searchable syllabus reference with original PDF page links, self-reported
  source-page practice checklists, local progress and a JSON export.

The new study UI is English, with the original Chinese syllabus text. Existing
free-practice UI translations remain available. Study progress uses the separate
`hsk3.study.v1` localStorage key; old vocabulary grades are not silently treated as
mastery of the new syllabus. The JSON export is for external archival; there is
currently no in-app import. Browser storage is device-local.

### Syllabus provenance

`H_DG_1110.pdf` is the supplied **HSK 考试大纲**, published November 2025,
with July 2026 printed as the implementation date. `src/data/syllabus.json`
contains its SHA-256, 11,000 numbered vocabulary entries, the full reading and
writing character lists, and extracted task/topic/grammar pages. Printed pages
are three pages behind PDF viewer page numbers. The original PDF is authoritative
for layout, homograph markers, parts of speech and later-level senses.

| Target | Cumulative vocabulary | Reading characters | Writing characters |
| --- | ---: | ---: | ---: |
| 1 | 300 | 246 | 100 |
| 2 | 500 | 371 | 100 |
| 3 | 1,000 | 655 | 250 |
| 4 | 2,000 | 1,096 | 400 |
| 5 | 3,600 | 1,527 | 550 |
| 6 | 5,400 | 1,940 | 700 |
| 7–9 | 11,000 | 3,088 | 1,200 |

Levels 1–2 share a writing list; these are foundations, not a claim that HSK 1
has a written-production exam section. Vocabulary English glosses come from the
existing dictionary and a small authored supplement, not from the syllabus.
Entries without glosses are explicitly identified. Character prompts may use a
masked dictionary word as context; its pinyin and gloss describe the whole word.

To regenerate, install Python 3 and Poppler (`pdftotext`), keep the source PDF in
the repository root, and run `npm run syllabus:build`. The extractor removes large
diagonal watermarks using bounding boxes and asserts continuous vocabulary and
character numbering plus exact per-level vocabulary counts. The generated JSON
is committed data; regular app builds do not need Python or Poppler. When present locally, the PDF is bundled by Vite for original-page links;
when omitted from a checkout, the app still builds and shows printed page references
alongside the extracted content. Offline PDF viewing requires opening it online once. Core study data is included in the cached app bundle.

### Learning methods and validation

Retrieval before reveal, feedback, and practice spaced over time follow the
practice-testing and distributed-practice principles described in
[John Dunlosky's research summary](https://www.aft.org/sites/default/files/dunlosky_0.pdf).
The particular scheduler, time estimates and stretch thresholds are app heuristics;
retention indicators are not exam readiness scores or guarantees. Checkboxes log
practice, not assessed skill mastery. A committed learner still needs realistic
listening, speaking and exam-format practice.

Run `npm test`, `npm run meanings:validate`, and `npm run build`. Automated tests
cover cumulative scope, review priority, persistent daily limits, backlogs,
retention across days, stretch boundaries, date handling, storage recovery, source
counts and grammar boundaries. CI runs these alongside the existing build checks.
