# AGENTS.md

## Project

This repository contains an ESM ESLint plugin and a static Vite visualizer.

- `rules/spacing.js` implements the rule; `index.js` exports the plugin and presets.
- `tests/spacing.test.js` covers the plugin.
- `visualizer/src/` contains the browser app; `visualizer/tests/` contains its unit and Playwright tests.
- The visualizer runs the real rule through ESLint's browser-oriented `eslint/universal` export. Keep it behaviorally aligned with the plugin rather than simulating rule results.

## Working rules

- Follow the nearby JavaScript style and existing ESM patterns.
- Add or update focused tests for behavior changes. Update `README.md` when changing public rule behavior, supported options, or presets.
- Keep browser compatibility work in the visualizer's existing shims and Vite configuration; do not change the plugin rule just to accommodate the browser bundle.
- `visualizer/dist/` is generated output; edit `visualizer/src/` instead.
- Keep `README.md` consumer-focused; document contributor and release workflows in `CONTRIBUTING.md`.
- Use `npm run lint-check` to check spacing and `npm run lint-fix` to apply fixes.

## Build and test

The supported Node.js versions are `^20.19.0`, `^22.13.0`, and `>=24.0.0`.

- Run `npm ci` to install dependencies from the lockfile when needed.
- Run `npm run test-plugin` for the plugin unit tests and `npm run test-visualizer` for the visualizer unit tests.
- Run `npm run visualizer-build` to build the static visualizer.
- For visualizer end-to-end tests, build first, install Playwright's Chromium once with `npx playwright install chromium`, then run `npm run test-visualizer-e2e`.
- Run `npm run test-ci` for the combined Node.js tests, visualizer build, and browser tests; Chromium must already be installed. CI also checks the packed package with `npm pack --dry-run`.

Prefer the smallest relevant test for a change; run the combined checks when changes cross the plugin and visualizer boundary.
