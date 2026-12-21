# Visualizer surface brief

## Scope

One-page Operate-mode configuration tool at `visualizer/index.html`; no changes to plugin runtime behavior.

## Audience and job

Developers configuring ESLint flat config. They need to compare ordered spacing entries, see real autofix output, and copy a valid snippet.

## Proof

Chromium executes the actual local plugin with ESLint Linter. Three shorter syntax-highlighted sample tabs collectively cover every keyword/form category, and the UI exposes validation and remaining diagnostics. Four source-of-truth presets and Add all supported are available in the preset picker. Unchanged presets export their named plugin config. Rule enabled and expanded states are independent; preset cards start collapsed and newly added cards start enabled and expanded.

## Direction contract

**THESIS:** Spacing becomes tangible through a quiet editorial workbench and labeled blank-line gaps, not a generic dashboard.

**OWN-WORLD:** Paper-neutral surfaces, deep green code panels, one deep-green action color, fine rules, native controls, system sans for UI and monospace only for code/measurements. Added gaps use a dashed lime marker; removed gaps use a muted rust marker.

**STORY:** A developer picks a preset or scans ordered controls, uses Reset beside separate bulk expand/collapse buttons to edit cards without changing enabled state, switches among three highlighted blank-line-free source files to see real reflow with numeric gutters and optional code-aligned dashes on every inserted blank line, reads explicit badges for minimum, maximum, and range constraints directly on affected gaps, with zero-minimum ranges shown as one `↳`-marked illustrative dashed row and a normally placed pill, while nonzero ranges retain their real minimum-count rows; decorations hide together with dashes, then copies the matching flat config with a small celebratory animation and inline Copied feedback.

**FIRST VIEWPORT:** A branded header with a 96px icon and short editorial introduction; desktop controls and a separate plugin-options panel sit on the left beside a large tabbed code workspace, with compact config below. On phones the same DOM stacks controls and settings first, then preview, then config. Primary action is the Copy config button beside the generated snippet.

**FORM:** Pinned whole by the brief: `seed: none (pinned)` — “modern minimalistic,” “Left-side controls on desktop, controls at top on phones; read-only code preview on the right/below,” and “propose then build.”

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints and open decisions

Static Vite build with `base: "./"`; GitHub Pages workflow publishes `visualizer/dist`. Local folder has no Git metadata, so the actual remote, default branch, and Pages setting remain unverified. No deployment or push is performed. Browser compatibility uses ESLint's browser-oriented `eslint/universal` export because the main entry includes Node-only modules; this is disclosed in the documentation. Construct checkboxes are multi-select only for `around`, matching the plugin schema; other positions use single-select checkboxes with an explicit “Choose one construct” explanation.
