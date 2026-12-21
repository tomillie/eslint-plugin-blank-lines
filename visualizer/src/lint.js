import { Linter } from "eslint/universal";
import plugin from "../../index.js";
import { createLinterConfig, getEntryKeywords } from "./config.js";


const linter = new Linter();


/**
 * Converts a source character offset to a one-based line number.
 * @param {string} source Source text.
 * @param {number} offset Zero-based character offset.
 * @returns {number} One-based line number.
 */
function getLineNumberAtOffset(source, offset) {
    const prefix = source.slice(0, offset);

    return (prefix.match(/\r\n|\r|\n/g) ?? []).length + 1;
}


/**
 * Finds the enabled file-wide blank-line maximum in visualizer state.
 * @param {object} state Current visualizer state.
 * @returns {number|undefined} Maximum count, when configured.
 */
function getGlobalMaximum(state) {
    const entry = state.entries.find((candidate) =>
        candidate.enabled && candidate.form === "between" && getEntryKeywords(candidate).includes("anything")
    );

    return entry ? Number(entry.max) : undefined;
}


/**
 * Resolves an entry's effective minimum and maximum, including the global cap.
 * @param {object} entry Spacing entry to inspect.
 * @param {number|undefined} globalMaximum File-wide maximum count.
 * @returns {{min: number, max: number|undefined}} Effective spacing constraint.
 */
function getConstraint(entry, globalMaximum) {
    const min = entry.countMode === "max" ? 0 : Number(entry.min);
    const configuredMaximum = entry.countMode === "min" ? undefined : Number(entry.max);
    const maximum = configuredMaximum === undefined
        ? globalMaximum
        : Math.min(configuredMaximum, globalMaximum ?? configuredMaximum);

    return { min, max: maximum };
}


/**
 * Finds the closest preceding non-blank source line.
 * @param {string[]} sourceLines Source split into lines.
 * @param {number} line One-based line to search before.
 * @returns {number} One-based preceding code line, bounded to the source.
 */
function getPreviousCodeLine(sourceLines, line) {
    for (let candidate = Math.min(line - 1, sourceLines.length); candidate > 0; candidate -= 1) {
        if (sourceLines[candidate - 1].trim() !== "") {
            return candidate;
        }
    }

    return Math.max(1, line - 1);
}


/**
 * Uses exact-count probes to identify which flexible rule entries annotate the preview.
 * @param {string} source Source text being previewed.
 * @param {object} state Current visualizer state.
 * @returns {object[]} Line-level minimum and maximum annotations.
 */
function getConstraintAnnotations(source, state) {
    if (state.severity === "off" || !state.entries.some((entry) =>
        entry.enabled && entry.countMode !== "exact" &&
        !(entry.form === "between" && getEntryKeywords(entry).includes("anything"))
    )) {
        return [];
    }

    const sourceLines = source.split(/\r\n|\r|\n/);
    const probeBase = sourceLines.length + 1;
    const probes = state.entries
        .filter((entry) => entry.enabled &&
            !(entry.form === "between" && getEntryKeywords(entry).includes("anything")))
        .map((entry, index) => ({ entry, value: probeBase + index }));
    const probeState = {
        ...state,
        severity: "error",
        entries: probes.map(({ entry, value }) => ({ ...entry, countMode: "exact", exact: value }))
    };
    const probesByValue = new Map(probes.map((probe) => [probe.value, probe.entry]));
    const globalMaximum = getGlobalMaximum(state);
    const annotations = new Map();
    let messages;

    // A separate exact-count probe reveals the winning entry even when the real rule is compliant.
    try {
        messages = linter.verify(source, createLinterConfig(probeState, plugin));
    } catch {
        return [];
    }

    for (const message of messages) {
        const match = message.message?.match(/^Expected exactly (\d+) blank line/);
        const entry = probesByValue.get(Number(match?.[1]));

        if (!entry || entry.countMode === "exact") {
            continue;
        }

        const offset = message.fix?.range?.[0];

        if (offset === undefined) {
            continue;
        }

        const line = getLineNumberAtOffset(source, offset);
        const previousLine = getPreviousCodeLine(sourceLines, message.line);
        const key = `${line}:${previousLine}`;

        if (!annotations.has(key)) {
            annotations.set(key, { line, previousLine, ...getConstraint(entry, globalMaximum) });
        }
    }

    return [...annotations.values()];
}


/**
 * Lints and autofixes a sample, returning diagnostics and preview annotations.
 * @param {string} source Sample source text.
 * @param {object} state Current visualizer state.
 * @returns {object} Diagnostics, autofixed output, and spacing annotations.
 */
export function lintSample(source, state) {
    const config = createLinterConfig(state, plugin);

    const messages = linter.verify(source, config);
    const fixed = linter.verifyAndFix(source, config);

    return {
        diagnostics: messages,
        messages: fixed.messages,
        output: fixed.output,
        fixed: fixed.fixed,
        annotations: getConstraintAnnotations(source, state)
    };
}
