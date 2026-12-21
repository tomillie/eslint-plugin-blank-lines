# eslint-plugin-blank-lines

Set consistent blank-line spacing with ESLint. Use a preset to get started, or define exactly where blank lines are required, allowed, or limited.

## Contents

- [Visualizer](#visualizer)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Presets](#presets)
- [Configuration](#configuration)
- [Rule behaviour](#rule-behaviour)
- [Compatibility with other formatting rules](#compatibility-with-other-formatting-rules)

## Visualizer

[Open the configuration visualizer](https://tomillie.github.io/eslint-plugin-blank-lines/) to compare presets, edit spacing rules, preview the result on JavaScript examples, and copy a flat config.

## Prerequisites

- ESLint 10 or higher
- Node.js `^20.19.0`, `^22.13.0`, or `>=24.0.0`

## Installation

```sh
npm install --save-dev eslint eslint-plugin-blank-lines
```

Or ask your coding agent:

```text
Install `eslint-plugin-blank-lines` as a development dependency from the npm registry, using this project's package manager.
Then guide me through configuration by asking about my preferred blank-line style, whether I want a built-in preset or custom rules, and the rule severity.
Wait for my answers before updating the existing ESLint flat config, leave its other rules and settings unchanged.
```

## Presets

Each built-in flat-config preset enables `blank-lines/spacing` at warning severity (`"warn"`). Add one to your ESLint flat config:

```js
import blankLines from "eslint-plugin-blank-lines";

export default [blankLines.configs.spacious];
```

Choose a style:

| Preset                                                                                    | Spacing style                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [spacious](https://tomillie.github.io/eslint-plugin-blank-lines/?preset=spacious)         | Two blank lines after imports, around functions, classes, and exports; one around blocks and before later returns. One or two between test calls, two between class methods, and at most one between top-level variables. |
| [conventional](https://tomillie.github.io/eslint-plugin-blank-lines/?preset=conventional) | One blank line after imports, around functions, classes, exports, and blocks, before later returns, and between test calls and class methods. Allows at most one blank line anywhere.                                     |
| [flexible](https://tomillie.github.io/eslint-plugin-blank-lines/?preset=flexible)         | One or two blank lines in those same major locations. Limits class fields and top-level variables to one, and all blank-line runs to two.                                                                                 |
| [minimal](https://tomillie.github.io/eslint-plugin-blank-lines/?preset=minimal)           | One blank line after imports, before later returns, and between class methods. Allows at most one blank line anywhere.                                                                                                    |

Presets are also available as arrays through the named `presets` export. Use these when you want to set a different severity or combine the preset entries with your own:

```js
import blankLines, { presets } from "eslint-plugin-blank-lines";

export default [
    {
        plugins: { "blank-lines": blankLines },
        rules: {
            "blank-lines/spacing": ["error", presets.spacious],
        },
    },
];
```

## Configuration

Add custom entries to the `blank-lines/spacing` rule in your flat config:

```js
import blankLines from "eslint-plugin-blank-lines";

const spacing = [
    { after: "imports", exact: 1 },
    { around: ["functions", "classes"], exact: 1 },
    { before: "returns", exact: 1 },
    { between: "test-calls", min: 1, max: 2 },
    { between: "anything", max: 2 },
];

export default [
    {
        plugins: { "blank-lines": blankLines },
        rules: {
            "blank-lines/spacing": ["warn", spacing],
        },
    },
];
```

Run ESLint with `--fix` to apply the spacing automatically, for example: `npx eslint . --fix`.

Each entry combines a position, a construct, and one spacing value:

- `exact: 2` requires exactly two blank lines.
- `min: 1` requires at least one blank line.
- `max: 2` allows at most two blank lines.
- `min: 1, max: 2` allows an inclusive range.

Counts must be non-negative integers, and `min` cannot exceed `max`.

| Construct             | Position                  | What it matches                                                                                                                                             |
| --------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `imports`             | `after`, `between`        | The gap after the initial import section, or between adjacent imports.                                                                                      |
| `exports`             | `around`, `between`       | Export declarations, or adjacent exports.                                                                                                                   |
| `functions`           | `around`                  | Function declarations and variables initialized with functions or arrow functions, including in nested statement lists. Excludes exports and class methods. |
| `classes`             | `around`                  | Class declarations and variables initialized with classes, including in nested statement lists. Excludes exports.                                           |
| `blocks`              | `around`                  | `if`, `switch`, loops, and `try` statements.                                                                                                                |
| `returns`             | `before`                  | Returns in their immediate containing body.                                                                                                                 |
| `constructor`         | `before`                  | A constructor when another class member comes before it.                                                                                                    |
| `test-calls`          | `between`                 | Adjacent recognized test calls at the top level or directly inside test callbacks.                                                                          |
| `class-methods`       | `between`                 | Adjacent non-constructor methods in a class.                                                                                                                |
| `class-fields`        | `between`                 | Adjacent fields in a class; methods and constructors are excluded.                                                                                          |
| `top-level-variables` | `between`                 | Adjacent top-level `const`, `let`, or `var` declarations; exports are excluded.                                                                             |
| `anything`            | `between` with `max` only | A maximum for every blank-line run in the file.                                                                                                             |

`around` accepts one construct or an array. It checks the gaps on both sides of matching constructs. `between` checks only adjacent constructs of the same kind; for example, `between: "class-methods"` does not check gaps between methods and fields.

Test calls default to `describe`, `it`, and `test`. Set custom names with the optional second rule option:

```js
"blank-lines/spacing": [
    "warn",
    [{ between: "test-calls", exact: 1 }],
    { testCallNames: ["spec", "suite"] },
]
```

## Rule behaviour

- Entries are checked in order; the first matching entry controls a gap.
- `between: "anything"` is an independent file-wide maximum. Use at most one, and do not require more blank lines in a specific entry than the maximum allows.
- There are no implicit spacing defaults. An empty entries array disables the rule's checks.
- When `before: "returns"` is configured, a return that starts its containing body requires zero blank lines after the opening brace or switch-case colon. For later returns, the first matching entry controls the gap, including an earlier `around` entry.
- `before: "constructor"` applies only when another class member comes first. The first class member cannot be a spaced constructor.
- Comments between statements count as content. Blank-looking lines inside comments, strings, templates, and other tokens are not treated as spacing.
- Autofix changes whitespace only and preserves comments and existing line endings. Diagnostics point to an excess blank line or the next construct when lines are missing.

## Compatibility with other formatting rules

Only one tool should control each blank-line gap. If two tools require different spacing, autofix can leave diagnostics behind or report circular fixes.

| Tool or rule family                                                      | Common conflicts                                                                                                                                                                                             | Recommendation                                                                                                                                                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint core formatting rules                                             | `no-multiple-empty-lines`, `padding-line-between-statements`, `padded-blocks`, `newline-before-return`, `newline-after-var`, `lines-between-class-members`, `lines-around-comment`, `lines-around-directive` | Disable overlapping rules or align their options. Make sure `no-multiple-empty-lines` allows any required minimum.                                                                                   |
| `@stylistic` and style configs such as Airbnb, Standard, and Neostandard | Similar padding rules; recommended settings may cap blank-line runs at one.                                                                                                                                  | Avoid combining one-line maximums with `spacious` or custom requirements for two or more lines. Disable or override overlapping rules.                                                               |
| Prettier                                                                 | Collapses multiple blank lines to one.                                                                                                                                                                       | Use a one-line style such as `conventional` or `minimal`, or use `flexible` when one or two lines are acceptable. `eslint-config-prettier` does not change Prettier's output or disable this plugin. |
| Import and export sorters                                                | `import/newline-after-import`, `import/order`, `simple-import-sort`, and Perfectionist grouping can add or remove gaps.                                                                                      | Align sorter grouping and newline settings with your import and export entries.                                                                                                                      |
| Jest, Vitest, and test formatters                                        | `padding-around-*` rules may disagree with spacing entries, especially zero-line requirements.                                                                                                               | Align the rules or disable one of the overlapping checks.                                                                                                                                            |

### Opt in to exclusive spacing

`blankLines.configs.exclusive` disables a fixed set of ESLint formatting rules. It does **not** enable `blank-lines/spacing`; combine it with a spacing preset when you want both:

```js
import blankLines from "eslint-plugin-blank-lines";

export default [blankLines.configs.spacious, blankLines.configs.exclusive];
```

The exclusive config disables these rules:

| Rule namespace                           | Disabled rules                                                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ESLint core and ESLint 10 `@/` aliases   | `lines-around-comment`, `lines-around-directive`, `lines-between-class-members`, `newline-after-var`, `newline-before-return`, `no-multiple-empty-lines`, `padded-blocks`, `padding-line-between-statements` |
| `@stylistic/`                            | `lines-around-comment`, `lines-between-class-members`, `no-multiple-empty-lines`, `padded-blocks`, `padding-line-between-statements`                                                                         |
| Deprecated `@typescript-eslint/` aliases | `lines-around-comment`, `lines-between-class-members`                                                                                                                                                        |

The config turns off those rule IDs whether or not they are installed, and disables each rule entirely, including gaps not covered by this plugin. It does not disable custom namespaces, formatters, sorters, or test-formatting plugins; configure those separately. Place it after other ESLint configs so their rules stay off. Later configs or inline ESLint comments can turn them back on.
