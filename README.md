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
mastery of the new syllabus. Exports can be restored or merged from the study footer. The preview shows how
many items will be merged; newer reviews win, practice logs are combined, and
your current goal is kept unless you explicitly restore the backup settings. Browser storage is device-local.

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
alongside the extracted content. Offline PDF viewing requires opening it online once. Core study data is fetched as separate JSON assets and cached for offline use.

### Learning methods and validation

Retrieval before reveal, feedback, and practice spaced over time follow the
practice-testing and distributed-practice principles described in
[John Dunlosky's research summary](https://www.aft.org/sites/default/files/dunlosky_0.pdf).
The particular scheduler, time estimates and stretch thresholds are app heuristics;
retention indicators are not exam readiness scores or guarantees. Checkboxes log
practice, not assessed skill mastery. A committed learner still needs realistic
listening, speaking and exam-format practice.

Use Node 24 LTS (`.nvmrc`; Node 22.12+ is also supported) and install with `npm ci`.
Run `npm run check` for unit tests, vocabulary/translation validation and a production build.
For browser tests, run `npx playwright install chromium`, then `npm run test:browser`
after a build. Browser tests use the production app on port 4173. Automated tests
cover cumulative scope, review priority, persistent daily limits, backlogs,
retention across days, stretch boundaries, date handling, storage recovery, source
counts and grammar boundaries. CI runs these alongside the existing build checks.


## Study partner check-ins — no accounts or server

Open **Study together** in the study dashboard, optionally enter a nickname, and
choose **Create my check-in**. Review the snapshot, then copy its link or use the
device share sheet. Send it through your usual chat app. Your partner can open it
on GitHub Pages and choose **Save partner check-in** to compare your progress
with theirs and get a suggested joint exercise. Ask them to send a link back.

The link contains a small, versioned, UTF-8/base64url JSON payload in
`#checkin=…`. URL fragments are not sent in HTTP requests, so this works on a
static GitHub Pages deployment with no login, backend or database. The app does
not upload the snapshot. This is encoding, not encryption: anyone with the link
can read the nickname, target level, goal date, item counts and seven-day activity
summary. Individual answers, vocabulary records and full review histories are
excluded. All figures are self-reported learning indicators, not verified scores.

Check-ins are **snapshots, not live sync**. Create and exchange a new one each
week. A newer check-in from the same browser profile replaces that partner's
saved snapshot; older links cannot overwrite newer ones. Up to six partners are
kept locally. Links over a week old are marked as stale. Changing devices or
clearing storage creates a new local sharing identity; remove the old entry if
needed. Study backups contain your own progress, not saved partners or sharing
identity. Review-only days from older versions may be undercounted because those
versions did not keep a daily recall log.

## App maintenance and performance

- React 19, Vite 8 and TypeScript 7, with current i18next packages and a locked
  dependency tree. CI and Docker use Node 24 and reproducible `npm ci` installs.
- The initial JavaScript entry is approximately 288 kB uncompressed (previously
  3.9 MB). Workspaces load on demand; the full syllabus and dictionary still need
  to download as JSON assets. CSS is separate and font paths honor the Pages base.
- Study search ignores pinyin tones, case and spacing. Study queues stop building
  once they have enough items; overview counts use a single pass through the data.
- The production build generates a revisioned offline asset list, including lazy
  workspace chunks and JSON. The UI reports offline readiness only after the
  service worker controls the page. Installation fails safely if a required
  asset cannot be cached, and another app's caches on the same origin are untouched.
- Appearance is available in both workspaces. Browser zoom and text selection work
  outside drawing pads. The settings dialog supports Escape, trapped focus and
  returning focus to its opener. Pen input ignores unrelated pointers and includes
  the final stroke segment; whitespace-only sentence practice is supported.

Browser regression tests cover two-device partner exchange, invalid links,
backup merging, themes, mobile layout, offline navigation between workspaces,
keyboard settings, and multi-pointer handwriting. `npm audit` reported zero
advisories after this dependency refresh; recheck periodically as advisories change.

## Vocabulary quality

The dictionary importer prioritizes the syllabus pronunciation and ordinary word
meanings over surname, classical-title and obsolete-variant entries. Separate
readings are retained for words such as 干 (gān / gàn); syllabus glosses are matched
by both characters and pronunciation. Explicit aliases handle syllabus tone sandhi
and neutral-tone conventions. Unknown readings do not silently borrow a gloss.

`src/data/learner-glosses.json` contains focused corrections and learner-friendly
meanings, including register notes where needed. The original source dictionary
remains unchanged. Run `npm run vocab:build` after editing the source or corrections;
`npm run vocab:validate` checks that committed output is reproducible. Existing
card IDs and study records remain compatible. See [the vocabulary audit](docs/vocabulary-audit.md)
for examples, sources and remaining limits.

## Modern Chinese collections

Open **Modern Chinese** for 48 optional words across technology, AI, robotics,
art/design, culture, and slang/social life. Each entry has tone-marked pinyin,
an English gloss, an original example with pinyin and translation, and a usage
note. Topic filters and tone-insensitive search also define the practice selection.
Slang is marked by register, with context for expressions that can sound teasing
or dismissive. Source links and the usage-review date appear in the workspace.

Short recall sessions prioritize due reviews, introduce at most five new words
per calendar day across all collections, and contain at most ten words. Mixed
sessions interleave topics. Reveal the answer, make a personal sentence, and grade
the first recall; mistakes return in ten minutes. Each collection also has a
study-partner conversation prompt. The scheduler and retention indicator reuse
the study workspace's spaced-practice rules, not an exam-readiness score.

These are interest collections, not claimed HSK levels. Some terms overlap the
syllabus, but modern reviews use separate `modern-*` IDs and `hsk3.modern.v1`
browser storage. They do not change HSK progress, study backups or partner check-in
totals. Modern reviews are currently local to this browser and not included in
backup exports. The collection loads on demand and is cached for offline use.

Edit `src/data/modernVocabulary.ts` to add or refine entries. Keep IDs stable and
provide meaning, register, usage context, and a complete example. Definitions and
examples are authored learning aids, with mainland Mandarin usage in mind;
slang varies by community and should be revisited over time.
