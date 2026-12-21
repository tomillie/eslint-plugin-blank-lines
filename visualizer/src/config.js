import { presets } from "../../index.js";


export { presets };


/** Configuration forms accepted by the spacing rule. */
export const FORMS = ["after", "around", "before", "between"];


/** Construct keywords and the configuration forms each one supports. */
export const KEYWORDS = {
    imports: { label: "Imports", forms: ["after", "between"] },
    exports: { label: "Exports", forms: ["around", "between"] },
    functions: { label: "Functions", forms: ["around"] },
    classes: { label: "Classes", forms: ["around"] },
    blocks: { label: "Blocks", forms: ["around"] },
    returns: { label: "Returns", forms: ["before"] },
    constructor: { label: "Constructor", forms: ["before"] },
    "test-calls": { label: "Test calls", forms: ["between"] },
    "class-methods": { label: "Class methods", forms: ["between"] },
    "class-fields": { label: "Class fields", forms: ["between"] },
    "top-level-variables": { label: "Top-level variables", forms: ["between"] },
    anything: { label: "Anything", forms: ["between"], maxOnly: true }
};


/** Default function names recognized as test calls. */
export const DEFAULT_TEST_CALL_NAMES = ["describe", "it", "test"];


let entrySequence = 0;


/**
 * Creates a visualizer entry, filling omitted values with editor defaults.
 * @param {object} [overrides] Entry values that override the defaults.
 * @returns {object} New visualizer entry with a unique id.
 */
export function createEntry(overrides = {}) {
    entrySequence += 1;
    const form = overrides.form ?? "around";
    const keywords = [...(overrides.keywords ?? [form === "around" ? "functions" : "imports"])];
    const supported = Object.keys(KEYWORDS).filter((keyword) => KEYWORDS[keyword].forms.includes(form));

    const retained = keywords.filter((keyword) => supported.includes(keyword));
    keywords.splice(0, keywords.length, ...(form === "around" ? retained : retained.slice(0, 1)));

    if (keywords.length === 0) {
        keywords.push(form === "around" ? "functions" : supported[0]);
    }

    return {
        id: overrides.id ?? `entry-${entrySequence}`,
        enabled: overrides.enabled ?? true,
        expanded: overrides.expanded ?? false,
        form,
        keywords: [...keywords],
        countMode: overrides.countMode ?? (keywords.includes("anything") ? "max" : "exact"),
        exact: overrides.exact ?? 1,
        min: overrides.min ?? 1,
        max: overrides.max ?? 2
    };
}


/**
 * Creates the initial empty visualizer state.
 * @returns {object} Initial rule configuration state.
 */
export function createInitialState() {
    return {
        entries: [],
        severity: "error",
        testCallNamesEnabled: false,
        testCallNames: DEFAULT_TEST_CALL_NAMES.join(", "),
        preset: ""
    };
}


/**
 * Infers a spacing entry's count mode from its configured bounds.
 * @param {object} entry Spacing entry to inspect.
 * @returns {string} Count mode: exact, range, min, or max.
 */
function getCountMode(entry) {
    if (entry.exact !== undefined) {
        return "exact";
    }

    return entry.min !== undefined && entry.max !== undefined ? "range" : entry.min !== undefined ? "min" : "max";
}


/**
 * Creates visualizer state from a named plugin preset.
 * @param {string} name Preset name exported by the plugin.
 * @returns {object} State representing the selected preset.
 * @throws {Error} If the preset name is not supported.
 */
export function createPresetState(name) {
    if (!Object.hasOwn(presets, name)) {
        throw new Error(`Unknown preset: ${name}`);
    }

    const state = createInitialState();
    state.severity = "warn";
    state.preset = name;
    state.entries = presets[name].map((entry, index) => {
        const [form] = FORMS.filter((candidate) => entry[candidate] !== undefined);
        const value = entry[form];
        const keywords = Array.isArray(value) ? value : [value];
        const countMode = getCountMode(entry);

        return createEntry({
            id: `preset-${name}-${index + 1}`,
            enabled: true,
            expanded: false,
            form,
            keywords,
            countMode,
            exact: entry.exact,
            min: entry.min,
            max: entry.max
        });
    });

    return state;
}


/**
 * Creates state containing one enabled entry for every supported keyword form.
 * @returns {object} State containing all supported spacing entries.
 */
export function createAllSupportedState() {
    const state = createInitialState();
    state.preset = "all";
    const entries = [];
    let index = 0;

    for (const [keyword, definition] of Object.entries(KEYWORDS)) {
        for (const form of definition.forms) {
            index += 1;
            entries.push(createEntry({
                id: `all-${index}`,
                enabled: true,
                expanded: false,
                form,
                keywords: [keyword],
                countMode: keyword === "anything" ? "max" : "exact",
                exact: 1,
                max: 3
            }));
        }
    }

    state.entries = entries;

    return state;
}


/**
 * Returns the keywords that apply to an entry's selected form.
 * @param {object} entry Spacing entry to inspect.
 * @returns {string[]} Applicable keyword names.
 */
export function getEntryKeywords(entry) {
    return entry.form === "around" ? entry.keywords : entry.keywords.slice(0, 1);
}


/**
 * Converts an editor value to a numeric count, preserving empty values as invalid.
 * @param {*} value Editor value to convert.
 * @returns {number} Numeric count or NaN for an empty value.
 */
function toCount(value) {
    return value === "" || value === null || value === undefined ? Number.NaN : Number(value);
}


/**
 * Returns the spacing bounds represented by an entry.
 * @param {object} entry Spacing entry to convert.
 * @returns {object} Exact, minimum, and/or maximum count values.
 */
export function getSpacing(entry) {
    switch (entry.countMode) {
        case "exact":
            return { exact: toCount(entry.exact) };
        case "min":
            return { min: toCount(entry.min) };
        case "max":
            return { max: toCount(entry.max) };
        case "range":
            return { min: toCount(entry.min), max: toCount(entry.max) };
        default:
            return {};
    }
}


/**
 * Validates one enabled entry against its keyword, count, and global constraints.
 * @param {object} entry Entry to validate.
 * @param {object[]} entries All entries in the current state.
 * @returns {string} Validation message, or an empty string when valid.
 */
export function getEntryError(entry, entries) {
    if (!entry.enabled) {
        return "";
    }

    const keywords = getEntryKeywords(entry).filter(Boolean);

    if (keywords.length === 0) {
        return "Choose at least one construct.";
    }

    if (new Set(keywords).size !== keywords.length) {
        return "Remove duplicate constructs.";
    }

    for (const keyword of keywords) {
        if (!KEYWORDS[keyword]?.forms.includes(entry.form)) {
            return `${KEYWORDS[keyword]?.label ?? keyword} does not support ${entry.form}.`;
        }
    }

    if (keywords.includes("anything") && entry.countMode !== "max") {
        return "Anything supports only a maximum.";
    }

    if (!["exact", "min", "max", "range"].includes(entry.countMode)) {
        return "Choose a supported spacing mode.";
    }

    const values = getSpacing(entry);

    if (Object.keys(values).length === 0 || Object.values(values).some((value) => !Number.isInteger(value) || value < 0)) {
        return "Blank-line counts must be non-negative integers.";
    }

    if (values.min !== undefined && values.max !== undefined && values.min > values.max) {
        return "Minimum cannot exceed maximum.";
    }

    const globalEntries = entries.filter((candidate) =>
        candidate.enabled && candidate.form === "between" && getEntryKeywords(candidate).includes("anything")
    );

    if (globalEntries.length > 1 && globalEntries[0].id !== entry.id) {
        return "Only one Anything entry is allowed.";
    }

    const globalMaximum = globalEntries[0] ? getSpacing(globalEntries[0]).max : undefined;

    if (globalMaximum !== undefined && globalEntries[0].id !== entry.id) {
        const minimum = values.exact ?? values.min;

        if (minimum !== undefined && Number.isInteger(minimum) && minimum > globalMaximum) {
            return `This requires more blank lines than Anything allows (${globalMaximum}).`;
        }
    }

    return "";
}


/**
 * Converts a visualizer entry to the spacing rule's option format.
 * @param {object} entry Entry to convert.
 * @returns {object} Rule configuration entry.
 */
export function toRuleEntry(entry) {
    const keywords = getEntryKeywords(entry);
    const value = entry.form === "around" && keywords.length > 1 ? [...keywords] : keywords[0];

    return {
        [entry.form]: value,
        ...getSpacing(entry)
    };
}


/**
 * Parses a comma-separated list of test-call names.
 * @param {string} value Input text.
 * @returns {string[]} Names in their entered order.
 */
export function parseTestCallNames(value) {
    if (value.trim() === "") {
        return [];
    }

    return value.split(",").map((name) => name.trim());
}


/**
 * Validates the optional test-call names setting.
 * @param {object} state Current visualizer state.
 * @returns {string} Validation message, or an empty string when valid.
 */
export function getTestNamesError(state) {
    if (!state.testCallNamesEnabled) {
        return "";
    }

    const names = parseTestCallNames(state.testCallNames);

    return names.some((name) => !name) || new Set(names).size !== names.length
        ? "Use comma-separated, unique, non-empty names, or leave the field empty for none."
        : "";
}


/**
 * Builds the enabled rule entries and optional secondary rule options.
 * @param {object} state Current visualizer state.
 * @returns {{entries: object[], options: object|undefined}} Rule options for ESLint.
 */
export function getRuleOptions(state) {
    const entries = state.entries.filter((entry) => entry.enabled).map(toRuleEntry);
    const options = state.testCallNamesEnabled
        ? { testCallNames: parseTestCallNames(state.testCallNames) }
        : undefined;

    return { entries, options };
}


/**
 * Validates all entries, test-call names, and the selected severity.
 * @param {object} state Current visualizer state.
 * @returns {{errors: string[], namesError: string, valid: boolean}} Validation result.
 */
export function validateState(state) {
    const errors = state.entries.map((entry) => getEntryError(entry, state.entries));
    const namesError = getTestNamesError(state);

    return {
        errors,
        namesError,
        valid: errors.every((error) => !error) && !namesError && ["off", "warn", "error"].includes(state.severity)
    };
}


/**
 * Formats a JavaScript value as a readable, width-limited configuration literal.
 * @param {*} value Value to serialize.
 * @param {string} [indentation=""] Current indentation.
 * @param {number} [column=0] Current output column.
 * @returns {string} Formatted JavaScript literal.
 */
function formatValue(value, indentation = "", column = 0) {
    const childIndentation = `${indentation}  `;

    if (Array.isArray(value)) {
        if (value.length === 0) {
            return "[]";
        }

        const items = value.map((item) => formatValue(item, childIndentation, column + 2));
        const inline = `[${items.join(", ")}]`;

        if (!inline.includes("\n") && column + inline.length <= 88) {
            return inline;
        }

        return `[\n${items.map((item) => `${childIndentation}${item}`).join(",\n")}\n${indentation}]`;
    }

    if (value && typeof value === "object") {
        const properties = Object.entries(value);

        if (properties.length === 0) {
            return "{}";
        }

        const items = properties.map(([key, item]) => `${key}: ${formatValue(item, childIndentation, column + key.length + 4)}`);
        const inline = `{ ${items.join(", ")} }`;

        if (!inline.includes("\n") && column + inline.length <= 88) {
            return inline;
        }

        return `{\n${items.map((item) => `${childIndentation}${item}`).join(",\n")}\n${indentation}}`;
    }

    return JSON.stringify(value);
}


/**
 * Generates a flat ESLint configuration for the current valid state.
 * @param {object} state Current visualizer state.
 * @returns {string|null} Configuration source, or null when the state is invalid.
 */
export function generateFlatConfig(state) {
    const validation = validateState(state);

    if (!validation.valid) {
        return null;
    }

    const { entries, options } = getRuleOptions(state);
    const importLine = 'import blankLines from "eslint-plugin-blank-lines";\n';

    if (state.severity === "off") {
        return "export default [];\n";
    }

    const presetUnchanged = state.preset && Object.hasOwn(presets, state.preset) &&
        state.entries.length === presets[state.preset].length &&
        state.entries.every((entry) => entry.enabled) &&
        JSON.stringify(entries) === JSON.stringify(presets[state.preset]);

    if (presetUnchanged && state.severity === "warn" && !options) {
        return `${importLine}\nexport default [blankLines.configs.${state.preset}];\n`;
    }

    const rule = [state.severity, entries];

    if (options) {
        rule.push(options);
    }

    const ruleSource = formatValue(rule, "      ", 28);

    return `${importLine}\nexport default [\n  {\n    plugins: { "blank-lines": blankLines },\n    rules: {\n      "blank-lines/spacing": ${ruleSource}\n    }\n  }\n];\n`;
}


/**
 * Builds the in-memory flat config used to run ESLint in the visualizer.
 * @param {object} state Current visualizer state.
 * @param {object} plugin ESLint plugin containing the spacing rule.
 * @returns {object[]} Flat config array for the browser-oriented ESLint Linter.
 */
export function createLinterConfig(state, plugin) {
    const { entries, options } = getRuleOptions(state);
    const config = {
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module"
        },
        plugins: {
            "blank-lines": plugin
        }
    };

    if (state.severity !== "off") {
        const rule = [state.severity, entries];

        if (options) {
            rule.push(options);
        }

        config.rules = { "blank-lines/spacing": rule };
    }

    return [config];
}
