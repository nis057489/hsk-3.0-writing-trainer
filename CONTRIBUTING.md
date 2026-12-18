## Run locally (Docker)

```bash
docker compose up --build
```

Open <http://localhost:5173>. Everything runs inside Docker—no local Node install needed.

## Build / preview (Node)

```bash
npm install
npm run dev      # localhost:5173
npm run build    # outputs dist/
npm run preview  # serves the built app
```

## Deploy free on GitHub Pages

Yes. Vite builds a static site you can host on GitHub Pages for free. Minimal steps:

1) `npm install && npm run build` (or run inside CI).  
2) Publish the `dist/` folder to GitHub Pages (e.g., a `gh-pages` branch or the official Pages GitHub Action).  

- Using Actions: enable Pages → GitHub Actions in repo settings, then add a workflow that runs `npm ci`, `npm run build`, and uploads `dist/` with `actions/upload-pages-artifact` followed by `actions/deploy-pages`.  

1) If serving from a subpath, set `base` in `vite.config.ts` (e.g., `base: "/your-repo/"`).

## Data

- The official syllabus (`src/data/syllabus.json`) decides levels, the reading and handwriting lists, and the vocabulary. Don't change levels to match other lists.
- Better English glosses go in `src/data/learner-glosses.json`. Then run `npm run vocab:build` and `npm run hanzi:build`.
- Foundation lessons (strokes, order rules, structures, components, look-alikes) are in `src/data/foundations.ts`. Use example characters from the syllabus. `npm run hanzi:build` checks every stroke index, direction, component and structure against the data. Don't add etymologies without a reliable source.
- `npm run hanzi:check` (part of `npm run check`) fails if the generated files are out of date.

## Contributing

Thanks for helping improve the HSK Writing Trainer! This file explains the most common ways to contribute: bug reports, feature requests, fixes and data corrections.

### Found a bug or missing content?

- Open an issue using the repo Issues tab. Provide a short summary, steps to reproduce, your device/browser (e.g., iPad Pro M2, Safari iPadOS 17), and a screenshot if helpful.

### Want to submit a fix or feature?

1. Fork the repo and create a topic branch from `main` (e.g., `fix/stroke-feedback` or `feat/component-lesson`).
2. Run the app locally and verify your change.

Run in Docker (no Node install required):

```bash
docker compose up --build
```

Or run locally with Node:

```bash
npm install
npm run dev
```

1. Keep changes focused and include a clear PR description explaining what you changed and why.

### UI / Theming

- Use CSS theme tokens in `src/index.css` (`--bg`, `--surface`, `--text`, `--accent`, `--focus`) when adding components or styles to keep themes consistent.

### Tests & Linting

- `npm run check` runs the unit tests (`tests/*.test.mjs`), the data checks and the production build.
- `npm run test:browser` runs Playwright against the production build. It draws real strokes; see `tests/browser/helpers.ts`.
- Keep scheduling, curriculum and feedback logic in `src/lib/` as plain TypeScript, so it can be unit-tested without a browser.

### Deploying / Pages

- The app builds to static files via Vite (`dist/`) and can be deployed to GitHub Pages. We include a `.github/workflows/pages.yml` action that builds `dist/` and publishes it.

### PR checklist

- [ ] Follows existing code style
- [ ] Runs locally (Docker or `npm run dev`)
- [ ] `npm run check` and `npm run test:browser` pass
- [ ] Short description in PR body and reference to any related issue

Thanks — we love help from learners. If you want mentorship for your first PR, open an issue and tag it `help wanted`.
