# Contributing

## Setup

Use Node.js `^20.19.0`, `^22.13.0`, or `>=24.0.0`. Install dependencies from the lockfile:

```sh
npm ci
```

## Development

- `rules/spacing.js` implements the rule; `index.js` exports the plugin and presets.
- Add focused tests in `tests/spacing.test.js` or `visualizer/tests/` for behavior changes.
- The visualizer in `visualizer/src/` runs the real rule through ESLint's browser export. Keep it behaviorally aligned with the plugin.
- Edit `visualizer/src/`, not generated `visualizer/dist/`. Keep browser compatibility changes in the visualizer shims and Vite config.
- Follow nearby JavaScript and ESM style. Update `README.md` for public rule behavior, options, or presets; keep it consumer-focused.

## Checks

Run the smallest relevant check:

```sh
npm run lint-check
npm run lint-fix
npm run test-plugin
npm run test-visualizer
npm run visualizer-build
npx playwright install chromium  # once, before browser tests
npm run test-visualizer-e2e
npm run test-ci
npm pack --dry-run
```

`npm run test-plugin` runs the plugin unit tests, and `npm run test-visualizer` runs the visualizer unit tests. `npm run test-visualizer-e2e` runs the visualizer's end-to-end tests with Playwright. `npm run test-ci` runs both unit test suites, builds the visualizer, and runs its end-to-end tests; Chromium must be installed first. CI also checks the packed package with `npm pack --dry-run`.

## Versioning and releases

- Every commit pushed to `master` needs exactly one patch version update. A squashed PR needs one; each commit in a rebased PR needs one. Visualizer-only changes are patch releases.
- `npm run version-patch` updates the package version and lockfile without committing or tagging.
- Run `npm run release-minor` or `npm run release-major` from a clean, up-to-date `master`. They ask for confirmation, create a version commit and annotated tag, then push `master` and the tag directly; branch protection must allow this.
- A version update on `master` triggers the Pages pipeline. The matching version tag triggers the release pipeline, which publishes to npm and creates a GitHub release after shared CI succeeds.
