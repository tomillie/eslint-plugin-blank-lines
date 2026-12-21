import { isKeywordAllowed, isTestCallExpression, matchesAnyKeyword, matchesKeyword } from "./spacing-ast.js";
import {
    applyGlobalMaximum,
    DEFAULT_TEST_CALL_NAMES,
    getKeywords,
    validateEntries
} from "./spacing-config.js";
import { checkSpacing, getContentLines, isBlankLine, removeBlankLine } from "./spacing-source.js";

/**
 * State shared by visitors while one file is being linted.
 * @typedef {object} RuleState
 * @property {object} context ESLint rule context.
 * @property {string[]} testCallNames Names treated as test-call functions.
 * @property {object[]} specificEntries Spacing entries other than the file-wide maximum.
 * @property {object|undefined} globalEntry File-wide maximum entry, if configured.
 * @property {object|undefined} returnEntry Return-spacing entry, if configured.
 * @property {Set<string>} checkedPairs Previously checked AST-node pairs.
 * @property {Set<number>} specificallyCheckedLines Lines handled by specific rules.
 * @property {object[]} statementsToCheck Registered statement lists.
 * @property {object[]} returnStatementLists Statement lists eligible for return checks.
 * @property {Set<object[]>} registeredStatementLists Statement-list arrays already registered.
 * @property {Set<number>|undefined} contentLines Lines occupied by source content.
 * @property {object|undefined} importSectionEnd Last import before top-level code.
 */

/**
 * Builds per-file state from the rule options.
 * @param {object} context ESLint rule context.
 * @returns {RuleState} Initialized traversal state.
 */
export function createRuleState(context) {
    const entries = context.options[0] ?? [];
    const { testCallNames = DEFAULT_TEST_CALL_NAMES } = context.options[1] ?? {};

    validateEntries(entries);

    return {
        context,
        testCallNames,
        specificEntries: entries.filter((entry) => entry.between !== "anything"),
        globalEntry: entries.find((entry) => entry.between === "anything"),
        returnEntry: entries.find((entry) => entry.before === "returns"),
        checkedPairs: new Set(),
        specificallyCheckedLines: new Set(),
        statementsToCheck: [],
        returnStatementLists: [],
        registeredStatementLists: new Set(),
        contentLines: undefined,
        importSectionEnd: undefined
    };
}


/**
 * Creates a stable key for an ordered pair of AST nodes.
 * @param {object} previous Preceding AST node.
 * @param {object} next Following AST node.
 * @returns {string} Pair key derived from node ranges.
 */
function pairKey(previous, next) {
    return `${previous.range[0]}:${previous.range[1]}:${next.range[0]}:${next.range[1]}`;
}


/**
 * Finds the first configured entry matching a node pair and its scope.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} previous Preceding AST node.
 * @param {object} next Following AST node.
 * @param {Set<string>} allowedForms Spacing forms enabled for this statement list.
 * @param {string} scope Current statement-list scope.
 * @param {Set<string>|null} allowedKeywords Keywords enabled for this scope.
 * @returns {object|undefined} Matching spacing entry, if any.
 */
function findMatchingEntry(state, previous, next, allowedForms, scope, allowedKeywords) {
    const { importSectionEnd, specificEntries, testCallNames } = state;

    return specificEntries.find((entry) => {
        if (scope !== "program" && entry.between === "top-level-variables") {
            return false;
        }

        if (entry.after === "imports") {
            return allowedForms.has("after") && previous === importSectionEnd &&
                !matchesKeyword(next, "imports", testCallNames);
        }

        if (entry.before === "constructor") {
            return allowedForms.has("before") &&
                matchesKeyword(next, "constructor", testCallNames);
        }

        if (entry.before === "returns") {
            return scope !== "program" && next.type === "ReturnStatement";
        }

        if (entry.around !== undefined) {
            const keywords = getKeywords(entry.around);

            return allowedForms.has("around") &&
                (matchesAnyKeyword(previous, keywords, testCallNames, allowedKeywords) ||
                    matchesAnyKeyword(next, keywords, testCallNames, allowedKeywords));
        }

        if (entry.between !== undefined) {
            return allowedForms.has("between") &&
                isKeywordAllowed(entry.between, allowedKeywords) &&
                matchesKeyword(previous, entry.between, testCallNames) &&
                matchesKeyword(next, entry.between, testCallNames);
        }

        return false;
    });
}


/**
 * Describes a statement-list scope for user-facing diagnostics.
 * @param {string} scope Current statement-list scope.
 * @returns {string} Human-readable scope description.
 */
function getScopeDescription(scope) {
    if (scope === "program") {
        return "at the top level";
    }

    if (scope === "test-callback") {
        return "inside a test callback";
    }

    if (scope === "class") {
        return "inside a class";
    }

    return "inside a block";
}


/**
 * Creates the description used for a matched spacing entry.
 * @param {object} entry Matching spacing entry.
 * @param {string} scope Current statement-list scope.
 * @returns {string} Human-readable spacing description.
 */
function getSpacingDescription(entry, scope) {
    const description = getScopeDescription(scope);

    if (entry.after === "imports") {
        return "after imports";
    }

    if (entry.before === "constructor") {
        return "inside a class before constructor";
    }

    if (entry.before === "returns") {
        return "before returns";
    }

    if (entry.around !== undefined) {
        return `${description} around ${getKeywords(entry.around).join(", ")}`;
    }

    return `${description} between ${entry.between.replaceAll("-", " ")}`;
}


/**
 * Checks a node pair when a configured entry applies to it.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} previous Preceding AST node.
 * @param {object} next Following AST node.
 * @param {Set<string>} allowedForms Spacing forms enabled for this statement list.
 * @param {string} scope Current statement-list scope.
 * @param {Set<string>|null} [allowedKeywords] Keywords enabled for this scope.
 * @returns {void}
 */
function checkPair(state, previous, next, allowedForms, scope, allowedKeywords = null) {
    const key = pairKey(previous, next);

    if (state.checkedPairs.has(key)) {
        return;
    }

    const entry = findMatchingEntry(state, previous, next, allowedForms, scope, allowedKeywords);

    if (entry === undefined) {
        return;
    }

    state.checkedPairs.add(key);
    const effectiveEntry = applyGlobalMaximum(entry, state.globalEntry?.max);
    const blankLines = checkSpacing(
        state.context,
        previous,
        next,
        getSpacingDescription(entry, scope),
        effectiveEntry,
        state.contentLines
    );

    if (state.globalEntry !== undefined) {
        for (const line of blankLines) {
            state.specificallyCheckedLines.add(line);
        }
    }
}


/**
 * Registers a statement list for spacing and leading-return checks.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node AST node owning the statement list.
 * @param {object[]} statements Statements to check.
 * @param {Set<string>} allowedForms Spacing forms enabled for this statement list.
 * @param {string} scope Current statement-list scope.
 * @param {Set<string>|null} [allowedKeywords] Keywords enabled for this scope.
 * @returns {void}
 */
function checkStatements(state, node, statements, allowedForms, scope, allowedKeywords = null) {
    if (state.registeredStatementLists.has(statements)) {
        return;
    }

    state.registeredStatementLists.add(statements);
    state.statementsToCheck.push({ statements, allowedForms, scope, allowedKeywords });
    state.returnStatementLists.push({ node, statements });
}


/**
 * Registers a nested block for spacing around blocks, functions, and classes.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node AST node owning the statement list.
 * @param {object[]} statements Statements to check.
 * @returns {void}
 */
function checkNestedStatements(state, node, statements) {
    checkStatements(
        state,
        node,
        statements,
        new Set(["around"]),
        "nested",
        new Set(["blocks", "functions", "classes"])
    );
}


/**
 * Registers the program body and records the end of its import section.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node Program AST node.
 * @returns {void}
 */
export function registerProgram(state, node) {
    state.contentLines = getContentLines(state.context.sourceCode);
    const firstCodeIndex = node.body.findIndex((statement) => statement.type !== "ImportDeclaration");

    if (firstCodeIndex > 0) {
        state.importSectionEnd = node.body[firstCodeIndex - 1];
    }

    checkStatements(
        state,
        node,
        node.body,
        new Set(["after", "around", "between"]),
        "program"
    );
}


/**
 * Registers a block for test-callback or nested-block spacing checks.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node Block statement AST node.
 * @returns {void}
 */
export function registerBlockStatement(state, node) {
    const parent = node.parent;
    const isTestCallback = (parent.type === "ArrowFunctionExpression" ||
        parent.type === "FunctionExpression") &&
        parent.parent.type === "CallExpression" &&
        isTestCallExpression(parent.parent, state.testCallNames) &&
        parent.parent.arguments.includes(parent);

    if (isTestCallback) {
        checkStatements(
            state,
            node,
            node.body,
            new Set(["around", "between"]),
            "test-callback"
        );

        return;
    }

    checkNestedStatements(state, node, node.body);
}


/**
 * Registers a nested block's statements for spacing checks.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node AST node containing the statements.
 * @param {object[]} statements Statements to check.
 * @returns {void}
 */
export function registerNestedStatements(state, node, statements) {
    checkNestedStatements(state, node, statements);
}


/**
 * Registers class members for constructor and member spacing checks.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node Class-body AST node.
 * @returns {void}
 */
export function registerClassBody(state, node) {
    state.statementsToCheck.push({
        statements: node.body,
        allowedForms: new Set(["before", "between"]),
        scope: "class"
    });
}


/**
 * Checks every adjacent statement pair registered during traversal.
 * @param {RuleState} state Current per-file rule state.
 * @returns {void}
 */
function runStatementChecks(state) {
    for (const { statements, allowedForms, scope, allowedKeywords } of state.statementsToCheck) {
        for (let index = 1; index < statements.length; index++) {
            const previous = statements[index - 1];
            const next = statements[index];

            checkPair(state, previous, next, allowedForms, scope, allowedKeywords);
        }
    }
}


/**
 * Gets the opening token or switch-case colon that precedes a statement list.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node AST node owning the statement list.
 * @returns {object} Boundary token.
 */
function getBlockBoundary(state, node) {
    const { sourceCode } = state.context;

    if (node.type === "SwitchCase") {
        return sourceCode.getTokenBefore(
            node.consequent[0],
            (token) => token.value === ":"
        );
    }

    return sourceCode.getFirstToken(node, (token) => token.value === "{");
}


/**
 * Checks whether a statement list starts with a return requiring no preceding blank line.
 * @param {RuleState} state Current per-file rule state.
 * @param {object} node AST node owning the statement list.
 * @param {object[]} statements Statements in the list.
 * @returns {void}
 */
function checkReturnStatements(state, node, statements) {
    if (state.returnEntry === undefined || node.type === "Program" || statements.length === 0) {
        return;
    }

    const statement = statements[0];

    if (statement.type !== "ReturnStatement") {
        return;
    }

    const blankLines = checkSpacing(
        state.context,
        getBlockBoundary(state, node),
        statement,
        "before returns at the start of a block",
        { exact: 0 },
        state.contentLines
    );

    if (state.globalEntry !== undefined) {
        for (const line of blankLines) {
            state.specificallyCheckedLines.add(line);
        }
    }
}


/**
 * Checks the first statement of each registered list for leading-return spacing.
 * @param {RuleState} state Current per-file rule state.
 * @returns {void}
 */
function runReturnChecks(state) {
    for (const { node, statements } of state.returnStatementLists) {
        checkReturnStatements(state, node, statements);
    }
}


/**
 * Gets the line immediately after a source line, capped at the end of the file.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based source line number.
 * @returns {number} One-based line number immediately after the given line.
 */
function getSourceLineAfter(sourceCode, line) {
    return Math.min(line + 1, sourceCode.lines.length + 1);
}


/**
 * Reports an overlong run of blank lines unless every line has a specific check.
 * @param {RuleState} state Current per-file rule state.
 * @param {number[]} run Consecutive blank line numbers.
 * @returns {void}
 */
function reportGlobalMaximumRun(state, run) {
    const { context, globalEntry, specificallyCheckedLines } = state;

    if (run.length <= globalEntry.max) {
        return;
    }

    const isSpecificallyChecked = run.every((line) => specificallyCheckedLines.has(line));

    if (isSpecificallyChecked) {
        return;
    }

    const excessLines = run.slice(globalEntry.max);
    const firstExcessLine = excessLines[0];

    context.report({
        loc: {
            start: { line: firstExcessLine, column: 0 },
            end: { line: getSourceLineAfter(context.sourceCode, firstExcessLine), column: 0 }
        },
        messageId: "maximumSpacing",
        data: {
            actual: run.length,
            maximum: globalEntry.max,
            description: "anywhere in the file"
        },
        fix: (fixer) => excessLines.map((line) =>
            removeBlankLine(fixer, context.sourceCode, line)
        )
    });
}


/**
 * Checks the file-wide maximum blank-line count.
 * @param {RuleState} state Current per-file rule state.
 * @returns {void}
 */
function checkGlobalMaximum(state) {
    const { context, globalEntry, contentLines } = state;

    if (globalEntry === undefined || context.sourceCode.text.length === 0) {
        return;
    }

    const lastLine = /[\r\n\u2028\u2029]$/.test(context.sourceCode.text)
        ? context.sourceCode.lines.length - 1
        : context.sourceCode.lines.length;
    let run = [];

    for (let line = 1; line <= lastLine; line++) {
        if (isBlankLine(context.sourceCode, line, contentLines)) {
            run.push(line);
        } else {
            reportGlobalMaximumRun(state, run);
            run = [];
        }
    }

    reportGlobalMaximumRun(state, run);
}


/**
 * Runs deferred spacing checks after all program visitors have completed.
 * @param {RuleState} state Current per-file rule state.
 * @returns {void}
 */
export function runChecks(state) {
    runStatementChecks(state);
    runReturnChecks(state);
    checkGlobalMaximum(state);
}
