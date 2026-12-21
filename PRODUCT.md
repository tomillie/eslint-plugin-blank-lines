# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

The visualizer is a static, client-side Vite app written in vanilla JavaScript. It accompanies the ESM ESLint plugin and needs no backend.

## Users

Developers configuring ESLint flat config who want to understand spacing options, preview their effect, and copy a working configuration. The primary audience is comfortable with JavaScript and ESLint.

## Product Purpose

Make every supported `blank-lines/spacing` entry configurable, show the real rule's autofix result on a fixed sample, and produce a copyable flat-config snippet. Success means a user can move from a spacing question to a valid config without hand-simulating rule behavior.

## Positioning

The preview executes the actual plugin rule through ESLint's `Linter.verifyAndFix`; it is not a visual approximation.

## Operating Context

A one-page, client-side tool served as static files, including from a GitHub Pages project subpath. No account, backend, or source upload is required.

## Capabilities and Constraints

- Four named presets can be selected in the visualizer or preselected with `?preset=<name>`; unknown names leave the default empty state. Built-in presets use warning severity, while custom rules can choose their own severity.
- Ordered, repeatable entries preserve first-match precedence; each entry can be unset or removed.
- Supported forms are limited to the plugin's actual keyword/form matrix; `around` supports multiple keywords and `anything` supports max only.
- Counts are non-negative integers using exact, min, max, or min+max; invalid ranges and global-maximum contradictions are reported.
- The three sample sources are fixed, read-only, and blank-line-free. The preview and config update automatically; numeric empty-line gutters remain visible when gap dashes are hidden.
- Minimum, maximum, and range rules disclose their effective constraints directly on affected preview gaps (`≥ N`, `0–N`, or `min–max`). Zero-minimum ranges show one clearly marked illustrative dashed row with the pill; nonzero ranges retain their real lower-bound rows. A separate ESLint probe identifies winning rules without changing real autofix output. Current samples can only gain lines, never lose them.
- The second options object is optional; customized test call names are emitted only when enabled.
- Accessibility, keyboard operation, responsive layouts, and reduced motion are required.

## Product Principles

- Show real behavior before abstract explanation.
- Make unset and ordered states explicit.
- Keep the tool quiet, native, and keyboard-friendly.
- Never emit a config known to be invalid.

## Accessibility & Inclusion

Semantic native controls, visible labels, accessible validation announcements, visible focus, 24px minimum targets (44px on coarse pointers), and layouts usable at 320 CSS pixels and with text scaling.
