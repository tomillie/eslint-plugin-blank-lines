/** Default function names recognized as test calls. */
export const DEFAULT_TEST_CALL_NAMES = ["describe", "it", "test"];


/** JSON Schema properties shared by exact, minimum, and maximum spacing. */
const spacingProperties = {
    exact: {
        type: "integer",
        minimum: 0
    },
    min: {
        type: "integer",
        minimum: 0
    },
    max: {
        type: "integer",
        minimum: 0
    }
};

/** JSON Schema constraint requiring a valid spacing bound combination. */
const spacingRequirements = {
    anyOf: [
        {
            required: ["exact"],
            not: {
                anyOf: [
                    { required: ["min"] },
                    { required: ["max"] }
                ]
            }
        },
        {
            required: ["min"],
            not: { required: ["exact"] }
        },
        {
            required: ["max"],
            not: { required: ["exact"] }
        }
    ]
};

/** Spacing forms supported for each configuration keyword. */
const SUPPORTED_FORMS = {
    imports: new Set(["after", "between"]),
    exports: new Set(["around", "between"]),
    functions: new Set(["around"]),
    classes: new Set(["around"]),
    blocks: new Set(["around"]),
    returns: new Set(["before"]),
    constructor: new Set(["before"]),
    "test-calls": new Set(["between"]),
    "class-methods": new Set(["between"]),
    "class-fields": new Set(["between"]),
    "top-level-variables": new Set(["between"]),
    anything: new Set(["between"])
};


/**
 * Creates a keyword schema limited to forms supported for that keyword.
 * @param {string} form Spacing form to match.
 * @returns {object} JSON Schema for keywords supporting the form.
 */
function getKeywordSchema(form) {
    return {
        enum: Object.entries(SUPPORTED_FORMS)
            .filter(([, forms]) => forms.has(form))
            .map(([keyword]) => keyword)
    };
}


/** JSON Schema for one spacing configuration entry. */
export const entrySchema = {
    type: "object",
    properties: {
        after: getKeywordSchema("after"),
        before: getKeywordSchema("before"),
        around: {
            anyOf: [
                getKeywordSchema("around"),
                {
                    type: "array",
                    minItems: 1,
                    uniqueItems: true,
                    items: getKeywordSchema("around")
                }
            ]
        },
        between: getKeywordSchema("between"),
        ...spacingProperties
    },
    additionalProperties: false,
    oneOf: [
        { required: ["after"] },
        { required: ["around"] },
        { required: ["before"] },
        { required: ["between"] }
    ],
    ...spacingRequirements
};


/**
 * Normalizes one keyword or a list of keywords to an array.
 * @param {string|string[]} value Keyword value from a configuration entry.
 * @returns {string[]} Normalized keyword list.
 */
export function getKeywords(value) {
    return Array.isArray(value) ? value : [value];
}


/**
 * Applies the global maximum to a specific spacing entry.
 * @param {object} entry Specific spacing configuration entry.
 * @param {number|undefined} globalMaximum Configured file-wide maximum.
 * @returns {object} Effective spacing configuration entry.
 */
export function applyGlobalMaximum(entry, globalMaximum) {
    if (globalMaximum === undefined || entry.exact !== undefined) {
        return entry;
    }

    return {
        ...entry,
        max: Math.min(entry.max ?? globalMaximum, globalMaximum)
    };
}


/**
 * Validates one entry's supported form and spacing bounds.
 * @param {object} entry Configuration entry to validate.
 * @param {number} index Zero-based entry index.
 * @returns {void}
 * @throws {Error} If the entry combines an unsupported form or bound.
 */
function validateEntry(entry, index) {
    const form = ["after", "around", "before", "between"].find((key) => entry[key] !== undefined);
    const keywords = getKeywords(entry[form]);

    for (const keyword of keywords) {
        if (!SUPPORTED_FORMS[keyword].has(form)) {
            throw new Error(`Entry ${index + 1} does not support ${form}: ${keyword}.`);
        }
    }

    if (form === "around" && keywords.includes("anything")) {
        throw new Error(`Entry ${index + 1} does not support around: anything.`);
    }

    if (entry.min !== undefined && entry.max !== undefined && entry.min > entry.max) {
        throw new Error(`Entry ${index + 1} has a minimum greater than its maximum.`);
    }

    if (keywords.includes("anything") && (entry.exact !== undefined || entry.min !== undefined)) {
        throw new Error(`Entry ${index + 1} supports only max for between: anything.`);
    }
}


/**
 * Validates configuration entries against the file-wide maximum.
 * @param {object[]} entries Configured spacing entries.
 * @returns {void}
 * @throws {Error} If global maximum constraints conflict with a specific entry.
 */
function validateGlobalMaximum(entries) {
    const globalEntries = entries.filter((entry) => entry.between === "anything");

    if (globalEntries.length > 1) {
        throw new Error("Only one between: anything entry is allowed.");
    }

    const globalMaximum = globalEntries[0]?.max;

    if (globalMaximum !== undefined) {
        entries.forEach((entry, index) => {
            if (entry.between === "anything") {
                return;
            }

            const minimum = entry.exact ?? entry.min;

            if (minimum !== undefined && minimum > globalMaximum) {
                throw new Error(`Entry ${index + 1} requires more blank lines than between: anything allows.`);
            }
        });
    }
}


/**
 * Validates all spacing-entry combinations and their interaction with the global maximum.
 * @param {object[]} entries Configured spacing entries.
 * @returns {void}
 * @throws {Error} If an entry uses an unsupported or conflicting combination.
 */
export function validateEntries(entries) {
    for (const [index, entry] of entries.entries()) {
        validateEntry(entry, index);
    }

    validateGlobalMaximum(entries);
}
